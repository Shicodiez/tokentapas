// Trocea una página HTML ya compilada en «segmentos» (frases completas, con sus enlaces y negritas dentro)
// y la vuelve a montar traducida. Lo usan la web (integraciones/idiomas.mjs) y el agente traductor.
//
// Cómo es un segmento: el texto en español, con
//   <1>…</1>  etiquetas de dentro (enlace, negrita…), numeradas por orden de aparición; <1/> si es un trozo que no se toca
//   {n1}      un número        {o1}  un puesto («3.º»)
//   {d1}      una fecha larga  {c1}  una fecha corta («15 dic»)
// La traducción lleva las mismas marcas (pueden cambiar de orden). Así, cuando solo cambia el número o la fecha, sirve la misma.
import { parse } from 'parse5';

const EN_LINEA = new Set(['a', 'strong', 'b', 'em', 'i', 'span', 'code', 'br', 'time', 'sup', 'sub', 'small', 'kbd', 'abbr', 'mark', 'wbr', 'cite', 'q']);
const SALTAR = new Set(['script', 'style', 'svg', 'noscript', 'template']);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept?', 'oct', 'nov', 'dic'];
const hayLetras = (t) => /\p{L}{2,}|\d\.º/u.test(t);
// Segmento que es solo una fecha o un puesto («15 dic», «3.º»): no hay nada que traducir, basta con escribirlo a la manera del idioma.
export const soloMarcas = (es) => !/\p{L}{2,}/u.test(es.replace(/<[^>]*>|\{\w+\}/g, ''));
const attr = (n, k) => n.attrs?.find((a) => a.name === k)?.value;
const intocable = (n) => attr(n, 'translate') === 'no';
const escapar = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escaparAttr = (t) => escapar(t).replace(/"/g, '&quot;');

const RE = new RegExp([
  `(\\d{1,2}) de (${MESES.join('|')}) de (\\d{4})`,
  `(\\d{1,2}) (${CORTOS.join('|')})(?![\\p{L}])`,
  `(\\d+)\\.º`,
  `(?<![\\p{L}\\d{<\\/._-])(\\d+(?:[.,]\\d+)*)(?![\\p{L}\\d}>])`,
].join('|'), 'gu');

// Cambia números y fechas por marcas. Devuelve el texto con marcas y los valores.
function marcar(texto, valores) {
  return texto.replace(RE, (todo, d, mes, a, dc, mc, ord, num) => {
    const poner = (letra, v) => { const k = `${letra}${Object.keys(valores).filter((x) => x[0] === letra).length + 1}`; valores[k] = v; return `{${k}}`; };
    if (d) return poner('d', [Number(d), MESES.indexOf(mes), Number(a)]);
    if (dc) return poner('c', [Number(dc), CORTOS.findIndex((m) => new RegExp(`^${m}$`).test(mc))]);
    if (ord) return poner('o', Number(ord));
    return poner('n', num);
  });
}
const limpiarEspacios = (t) => t.replace(/[ \t\r\n]+/g, ' ');

// Recorre la página y devuelve sus segmentos, con su sitio (ini, fin) en el HTML. En `.bloques` van los trozos marcados con
// data-idioma: «completa» (se quita si algo de dentro no está traducido o enlaza a una página sin traducir), «con-hijos» (se quita si
// se han quitado todos los de dentro) e «imprescindible» (igual, pero entonces no sale la página entera).
export function segmentos(html) {
  const bloques = [];
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const lista = [];
  const deTexto = (texto) => { const valores = {}; const es = marcar(limpiarEspacios(texto).trim(), valores); return { es, valores, tags: {} }; };
  const atributo = (n, nombre) => {
    const v = attr(n, nombre);
    if (!v || !hayLetras(v)) return;
    const loc = n.sourceCodeLocation?.attrs?.[nombre] ?? n.sourceCodeLocation?.startTag?.attrs?.[nombre];
    if (loc) lista.push({ ...deTexto(v), ini: loc.startOffset, fin: loc.endOffset, clase: 'atributo', nombre, clave: attr(n, 'property') ?? attr(n, 'name') ?? n.tagName });
  };
  const esBloque = (n) => n.tagName && !EN_LINEA.has(n.tagName);
  const tieneBloque = (n) => (n.childNodes ?? []).some((h) => (esBloque(h) && !SALTAR.has(h.tagName)) || tieneBloque(h));
  const textoDirecto = (hijos) => hijos.some((h) => h.nodeName === '#text' && hayLetras(h.value));

  function corrida(nodos, pre = false) { // nodos seguidos, todos en línea; dentro de <pre> se respetan los saltos
    const limpiar = pre ? (t) => t.replace(/\r\n/g, '\n') : limpiarEspacios;
    while (nodos.length && nodos[0].nodeName === '#text' && !nodos[0].value.trim()) nodos.shift();
    while (nodos.length && nodos.at(-1).nodeName === '#text' && !nodos.at(-1).value.trim()) nodos.pop();
    if (!nodos.length) return;
    if (!textoDirecto(nodos)) { for (const n of nodos) if (n.tagName) visitar(n); return; }
    const valores = {}, tags = {}; let k = 0;
    const serie = (n) => {
      if (n.nodeName === '#text') return marcar(escapar(limpiar(n.value)), valores);
      if (!n.tagName) return '';
      const i = ++k, l = n.sourceCodeLocation;
      if (intocable(n) || SALTAR.has(n.tagName) || !l.endTag || !(n.childNodes ?? []).some((h) => h.tagName || h.value?.trim())) {
        tags[i] = [html.slice(l.startOffset, l.endOffset), '']; return `<${i}/>`;
      }
      tags[i] = [html.slice(l.startTag.startOffset, l.startTag.endOffset), html.slice(l.endTag.startOffset, l.endTag.endOffset)];
      return `<${i}>${n.childNodes.map(serie).join('')}</${i}>`;
    };
    const crudo = nodos.map(serie).join('');
    const es = limpiar(crudo).trim();
    const ini = nodos[0].sourceCodeLocation.startOffset, fin = nodos.at(-1).sourceCodeLocation.endOffset;
    const a = html.slice(ini, fin);
    if (!soloMarcas(es) || /\{[odc]\d/.test(es)) lista.push({ es, valores, tags, ini, fin, clase: 'texto', antes: /^\s/.test(a) ? ' ' : '', despues: /\s$/.test(a) ? ' ' : '' });
  }
  function visitar(n) {
    if (n.tagName) {
      if (SALTAR.has(n.tagName) || intocable(n)) return;
      const tipo = attr(n, 'data-idioma');
      if (tipo) bloques.push({ tipo, ini: n.sourceCodeLocation.startOffset, fin: n.sourceCodeLocation.endOffset });
      for (const a of ['title', 'alt', 'aria-label', 'placeholder', 'data-ok', 'data-error']) atributo(n, a);
    }
    let acum = [];
    const pre = n.tagName === 'pre';
    for (const h of n.childNodes ?? []) {
      if (h.nodeName === '#comment') { corrida(acum, pre); acum = []; continue; }
      if (h.nodeName === '#text' || (h.tagName && !esBloque(h) && !tieneBloque(h))) acum.push(h);
      else { corrida(acum, pre); acum = []; visitar(h); }
    }
    corrida(acum, pre);
  }
  const raiz = doc.childNodes.find((n) => n.tagName === 'html');
  for (const n of raiz.childNodes.find((x) => x.tagName === 'head').childNodes) {
    if (n.tagName === 'title') {
      const l = n.sourceCodeLocation;
      lista.push({ ...deTexto(n.childNodes[0]?.value ?? ''), ini: l.startTag.endOffset, fin: l.endTag.startOffset, clase: 'titulo' });
    }
    if (n.tagName === 'meta' && ['description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description'].includes(attr(n, 'name') ?? attr(n, 'property'))) atributo(n, 'content');
  }
  visitar(raiz.childNodes.find((x) => x.tagName === 'body'));
  return Object.assign(lista, { bloques });
}

// Texto suelto (JSON-LD) → segmento.
export function segmentoSuelto(texto) { const valores = {}; return { es: marcar(limpiarEspacios(texto).trim(), valores), valores, tags: {} }; }

// Una traducción vale si lleva exactamente las mismas marcas que el original.
export function marcasDe(t) { return (t.match(/<\/?\d+\/?>|\{[ndoc]\d+\}/g) ?? []).sort().join(' '); }
export const traduccionValida = (es, tr) => typeof tr === 'string' && tr.trim().length > 0 && marcasDe(es) === marcasDe(tr)
  && (!/<\d/.test(es) || !/[<>]/.test(tr.replace(/<\/?\d+\/?>/g, ''))) && !/<(?!\/?\d+\/?>)/.test(tr);

// Monta la traducción con sus etiquetas y valores. `fmt` = formatos del idioma.
export function montar(seg, tr, fmt) {
  const valor = (k) => {
    const v = seg.valores[k];
    return k[0] === 'd' ? fmt.fecha(...v) : k[0] === 'c' ? fmt.fechaCorta(...v) : k[0] === 'o' ? fmt.ordinal(v) : fmt.numero(v);
  };
  return tr
    .replace(/<(\/?)(\d+)(\/?)>/g, (_, cierra, i, sola) => (sola ? seg.tags[i][0] : seg.tags[i][cierra ? 1 : 0]))
    .replace(/\{([ndoc]\d+)\}(\.?)/g, (m, k, punto) => {
      if (!(k in seg.valores)) return m;
      const v = valor(k);
      return punto && v.endsWith('.') ? v : v + punto; // «3.» + «.» no son dos puntos seguidos
    });
}
