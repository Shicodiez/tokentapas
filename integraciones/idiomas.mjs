// La web en varios idiomas (Sergio, 15 dic 2026: «el máximo número de idiomas posible»).
// Las páginas se escriben UNA vez, en español. Al terminar el build, esto coge cada página de dist/, cambia sus frases por las de
// la memoria de cada idioma y la guarda en su dirección (/en/…, /pt/…), con su canonical, hreflang, sitemap y selector de idioma.
//   - src/idiomas/lista.json      qué idiomas hay (para abrir uno, añadir su línea: el agente traductor hace el resto)
//   - src/idiomas/<código>.json   textos revisados a mano por Claude (mandan)
//   - data/i18n/<código>.json     todo lo demás (lo escribe el agente traductor: agentes/traductor)
//   - src/idiomas/patrones.mjs    frases que el código escribe siempre igual
// Regla: nunca sale una página a medias. Si a un recuadro le falta algo, se quita el recuadro (data-idioma en las plantillas);
// si le falta a la página, esa página no existe en ese idioma y los enlaces llevan a la española.
// Lo que falta por traducir queda en pendientes-idiomas/<código>.json (no se sube a GitHub): es la lista de trabajo del traductor.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { segmentos, segmentoSuelto, traduccionValida, soloMarcas, montar, escaparAttr } from './idiomas/segmentos.mjs';
import { cargarIdiomas, cargarMemoria, cargarTitulos, ORIGEN, SUELTOS } from './idiomas/config.mjs';
import { esPatron, porPatron, textosDePatrones } from '../src/idiomas/patrones.mjs';

// Filtro para Google (Sergio, 16 dic 2026). Una página traducida solo se le enseña si:
//   - todos sus textos han pasado la revisión (data/i18n/revisados/<código>.json, lo escribe agentes/traductor/revisor.mjs), y
//   - aporta lo suficiente: las noticias y trucos muy cortos, y la recopilación «Lo que se cuece», se ven en la web pero llevan noindex.
// Las noticias y trucos muy cortos tampoco se le enseñan en español.
export const sello = (es, tr) => crypto.createHash('sha1').update(`${es}\0${tr}`).digest('hex').slice(0, 12);
const CORTA = 200;
// Qué se le enseña a Google (Claude, 1 ene 2027, a petición de Sergio: «mirar por qué no entran en la web y solucionarlo»).
// El 21 dic 2026 Google dejó de enseñar la web casi del todo: 1.441 direcciones en tres semanas, 1.320 de ellas traducciones hechas con IA,
// y su norma contra el «contenido a gran escala» nombra justo eso. Sin castigo manual. La web sigue entera y en los 12 idiomas para la gente
// y para los demás buscadores; solo Google deja de contar lo que no esté aquí. Para volver a enseñarle un idioma, añadir su código.
const EN_GOOGLE = new Set(['es', 'en']);
const FUERA_DE_GOOGLE = /^\/novedades\/./; // noticias sueltas: resumen de un anuncio ajeno. La portada de Novedades sí sale.
const SIN_GOOGLE = '<meta name="googlebot" content="noindex" />';
const SOLO_ORIGINAL = new Set(['/lo-que-se-cuece/']);
const palabras = (html) => (html.match(/<main[\s\S]*<\/main>/)?.[0] ?? '').replace(/<section class="racion ancha relacionado"[\s\S]*?<\/section>|<aside class="compartir"[\s\S]*?<\/aside>/g, ' ').replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

// Para og-paginas: de qué página española sale cada traducida. «en/ai/claude» → { origen: 'ia/claude', idioma }
export const paginasTraducidas = new Map();

const LETRAS = { ı: 'i', ß: 'ss', ø: 'o', ł: 'l', đ: 'd', æ: 'ae', œ: 'oe' };
const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ıßøłđæœ]/g, (c) => LETRAS[c]).replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
function* htmls(dir, raiz = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* htmls(p, raiz);
    else if (e.name === 'index.html' || (dir === raiz && e.name === '404.html')) yield path.relative(raiz, p).split(path.sep).join('/');
  }
}
// Título para el buscador: Google corta a partir de unas 65 letras. Si la traducción se pasa, se usa su versión corta (cargarTitulos).
export const TITULO_MAX = 65;
const esTitulo = (s) => s.clase === 'titulo' || (s.clase === 'atributo' && s.clave === 'og:title');
const dentro = (x, b) => x.ini >= b.ini && x.fin <= b.fin;

function traductor(idioma, raizProyecto) {
  const memoria = cargarMemoria(idioma.codigo, raizProyecto);
  const minusculas = new Map(Object.keys(memoria).map((k) => [k.toLowerCase(), k]));
  const tarea = (t) => { const k = minusculas.get(t); const v = k && memoria[k]; return v ? v.charAt(0).toLowerCase() + v.slice(1) : null; };
  return (es) => {
    if (soloMarcas(es)) return es;
    const propio = (x) => (Object.hasOwn(memoria, x) && traduccionValida(x, memoria[x]) ? memoria[x] : null);
    const v = propio(es) ?? porPatron(es, idioma.codigo, tarea, propio);
    return traduccionValida(es, v) ? v : null;
  };
}

export default function idiomas() {
  return {
    name: 'idiomas',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const raiz = fileURLToPath(dir);
        const proyecto = process.cwd();
        const sitio = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').match(/<link rel="canonical" href="([^"]+?)\/"/)[1];
        paginasTraducidas.clear();

        // 1. Páginas españolas, troceadas. `ruta` es la dirección: «/ia/claude/»
        const paginas = [...htmls(raiz)].map((archivo) => {
          const html = fs.readFileSync(path.join(raiz, archivo), 'utf8');
          const ruta = archivo === '404.html' ? '/404/' : `/${archivo.replace(/index\.html$/, '')}`;
          return { archivo, ruta, html };
        }).filter((p) => p.html.includes('data-idiomas')); // /guias/ solo redirige: no lleva plantilla
        for (const p of paginas) { p.segs = segmentos(p.html); p.noindex = /<meta name="robots" content="noindex"/.test(p.html);
          p.corta = /^\/(novedades|trucos)\/./.test(p.ruta) && palabras(p.html) < CORTA;
          p.tapada = { [ORIGEN.codigo]: p.noindex || p.corta }; // por idioma: ¿lleva noindex para todos los buscadores?
          p.oculta = { [ORIGEN.codigo]: p.tapada.es || FUERA_DE_GOOGLE.test(p.ruta) }; // por idioma: ¿Google no la cuenta?
        }

        // 2. Qué páginas existen en cada idioma y con qué dirección
        // Cuánto vale hoy cada {n1}, para que la IA acierte el plural (en polaco no es igual «3 meses» que «5 meses»)
        const numeros = new Map();
        for (const p of paginas) for (const s of p.segs) {
          const n = Object.entries(s.valores).filter(([k]) => k[0] === 'n');
          if (n.length && !numeros.has(s.es)) numeros.set(s.es, Object.fromEntries(n));
        }
        const conNumeros = (x) => (numeros.has(x.es) ? { ...x, numeros: numeros.get(x.es) } : x);
        const versiones = new Map(paginas.map((p) => [p.ruta, { [ORIGEN.codigo]: p.ruta }]));
        const listos = [];
        const IDIOMAS = cargarIdiomas(proyecto);
        for (const idioma of IDIOMAS) {
          const tr = traductor(idioma, proyecto);
          const faltan = new Map([...SUELTOS, ...textosDePatrones(idioma.codigo)].filter((t) => tr(t) === null).map((t) => [t, ['(texto suelto)']]));
          const cortos = cargarTitulos(idioma.codigo, proyecto), largos = new Map();
          const titulo = (s) => (traduccionValida(s.es, cortos[s.es]) ? cortos[s.es] : tr(s.es));
          const rutas = new Map(), usadas = new Set();
          for (const p of paginas) {
            const completas = p.segs.bloques.filter((b) => b.tipo === 'completa');
            p.malos = p.segs.filter((s) => tr(s.es) === null);
            for (const s of p.malos) if (!esPatron(s.es)) faltan.set(s.es, [...new Set([...(faltan.get(s.es) ?? []), p.ruta])].slice(0, 5));
            if (!idioma.secciones) continue; // idioma recién añadido: el traductor aún no ha puesto sus direcciones
            if (p.malos.some((s) => !completas.some((b) => dentro(s, b)))) continue;
            let r;
            if (p.ruta === '/') r = `/${idioma.codigo}/`;
            else if (p.ruta === '/404/') r = `/${idioma.codigo}/404/`;
            else {
              const [sec, ...resto] = p.ruta.split('/').filter(Boolean);
              const clave = [sec, ...resto].join('/');
              if (!idioma.secciones[sec]) throw new Error(`Idiomas: falta la sección «${sec}» en ${idioma.codigo} (src/idiomas/rutas/${idioma.codigo}.json)`);
              let ultimo = resto.length ? idioma.paginas[clave] : '';
              if (resto.length && !ultimo) {
                if (sec === 'ia' || sec === 'que-ia-te-pega') ultimo = resto[0]; // el nombre de la IA no se traduce
                else { // trucos y novedades: dirección sacada de su título traducido (sin «Cómo se hace:»)
                  const h1 = p.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
                  const ini = h1.index + h1[0].indexOf('>') + 1;
                  const s = p.segs.find((x) => x.clase === 'texto' && x.ini >= ini && x.fin <= h1.index + h1[0].length);
                  const fecha = resto[0].match(/^\d{4}-\d{2}-\d{2}-/)?.[0] ?? '';
                  const propia = slug(montar(s, tr(s.es), idioma.formato).replace(/<[^>]+>/g, ''));
                  // Alfabetos que no son el nuestro: la dirección inglesa y, si no hay, la española
                  ultimo = idioma.latino && propia ? fecha + propia : (versiones.get(p.ruta).en?.split('/').at(-2) ?? resto[0]);
                }
              }
              r = `/${idioma.codigo}/${idioma.secciones[sec]}/${ultimo ? `${ultimo}/` : ''}`;
              if (usadas.has(r)) r = r.replace(/\/$/, '-2/');
            }
            usadas.add(r); rutas.set(p.ruta, r);
          }
          if (!rutas.has('/')) rutas.clear(); // sin portada entera, el idioma todavía no se abre
          // Recuadros que se quitan y páginas que se quedan sin lo imprescindible (repetir hasta que no cambie nada)
          const quitar = new Map();
          for (let cambia = true; cambia;) {
            cambia = false;
            for (const p of paginas) {
              if (!rutas.has(p.ruta)) continue;
              const sinVersion = (b) => [...p.html.slice(b.ini, b.fin).matchAll(/href="(\/[^"#?]*)/g)].some(([, h]) => versiones.has(h) && !rutas.has(h));
              const completas = p.segs.bloques.filter((b) => b.tipo === 'completa');
              const fuera = completas.filter((b) => p.malos.some((s) => dentro(s, b)) || sinVersion(b));
              for (const b of p.segs.bloques.filter((x) => x.tipo !== 'completa')) {
                const hijos = completas.filter((h) => dentro(h, b));
                if (!hijos.length || !hijos.every((h) => fuera.includes(h))) continue;
                if (b.tipo === 'con-hijos') fuera.push(b);
                else { rutas.delete(p.ruta); cambia = true; }
              }
              quitar.set(p.ruta, fuera);
            }
          }
          for (const [es, r] of rutas) if (es !== '/404/') versiones.get(es)[idioma.codigo] = r;
          // Textos que salen de verdad en este idioma, para el revisor, y páginas con algo sin revisar
          const ficheroSellos = path.join(proyecto, 'data/i18n/revisados', `${idioma.codigo}.json`);
          const sellos = new Set(fs.existsSync(ficheroSellos) ? JSON.parse(fs.readFileSync(ficheroSellos, 'utf8')) : []); // sin revisar = sin enseñar
          const enUso = new Map();
          for (const p of paginas) {
            if (!rutas.has(p.ruta)) continue;
            const fuera = quitar.get(p.ruta) ?? [];
            let sinRevisar = 0;
            for (const s of p.segs) {
              if (soloMarcas(s.es) || esPatron(s.es) || fuera.some((b) => dentro(s, b))) continue;
              const t = tr(s.es);
              if (!enUso.has(s.es)) enUso.set(s.es, { es: s.es, tr: t, pagina: p.ruta });
              if (!sellos.has(sello(s.es, t))) sinRevisar += 1;
            }
            p.tapada[idioma.codigo] = p.tapada.es || sinRevisar > 0 || SOLO_ORIGINAL.has(p.ruta);
            p.oculta[idioma.codigo] = p.tapada[idioma.codigo] || p.oculta.es || !EN_GOOGLE.has(idioma.codigo);
          }
          for (const t of [...SUELTOS, ...textosDePatrones(idioma.codigo)]) if (tr(t) !== null && !enUso.has(t)) enUso.set(t, { es: t, tr: tr(t), pagina: '(texto suelto)' });
          for (const p of paginas) {
            const s = rutas.has(p.ruta) && !p.noindex && p.segs.find((x) => x.clase === 'titulo');
            const texto = s && montar(s, titulo(s), idioma.formato);
            if (s && texto.length > TITULO_MAX && !esPatron(s.es)) largos.set(s.es, { es: s.es, tr: tr(s.es), letras: texto.length, pagina: p.ruta });
          }
          listos.push({ idioma, tr, titulo, rutas, quitar, enUso });
          const dirPend = path.join(proyecto, 'pendientes-idiomas');
          fs.mkdirSync(dirPend, { recursive: true });
          fs.writeFileSync(path.join(dirPend, `${idioma.codigo}.json`), JSON.stringify([...faltan].map(([es, en]) => conNumeros({ es, paginas: en })), null, 1));
          fs.writeFileSync(path.join(dirPend, `${idioma.codigo}-en-uso.json`), JSON.stringify([...listos.at(-1).enUso.values()].map(conNumeros), null, 1));
          fs.writeFileSync(path.join(dirPend, `${idioma.codigo}-titulos.json`), JSON.stringify([...largos.values()], null, 1));
          const ocultas = paginas.filter((p) => rutas.has(p.ruta) && !p.noindex && p.oculta[idioma.codigo]).length;
          logger.info(`${idioma.nombre}: ${rutas.size} de ${paginas.length} páginas; faltan ${faltan.size} textos por traducir; ${ocultas} páginas no se enseñan a Google; ${largos.size} títulos largos`);
        }

        // 3. Piezas comunes a todas: selector y hreflang
        const todos = [{ codigo: ORIGEN.codigo, html: ORIGEN.codigo, nombre: ORIGEN.nombre }, ...IDIOMAS].filter((i) => i.codigo === ORIGEN.codigo || versiones.get('/')[i.codigo]);
        const opciones = (ruta, actual) => `<ul>${todos.map((i) => {
          const r = (ruta !== '/404/' && versiones.get(ruta)?.[i.codigo]) || versiones.get('/')[i.codigo];
          return `<li><a href="${r}" lang="${i.html}" hreflang="${i.html}" title="${i.nombre}"${i.codigo === actual ? ' aria-current="true"' : ''}>${todos.length > 4 ? i.nombre : i.codigo.toUpperCase()}</a></li>`;
        }).join('')}</ul>`;
        // Con más de 4 idiomas, la lista va en un desplegable (funciona sin JavaScript)
        const selector = (ruta, actual, etiqueta) => (todos.length > 4
          ? `<nav class="idiomas" aria-label="${etiqueta}"><details><summary title="${etiqueta}" aria-label="${etiqueta}: ${todos.find((i) => i.codigo === actual)?.nombre ?? actual}">${actual.toUpperCase()}</summary>${opciones(ruta, actual)}</details></nav>`
          : `<nav class="idiomas" aria-label="${etiqueta}">${opciones(ruta, actual)}</nav>`);
        const porRuta = new Map(paginas.map((p) => [p.ruta, p]));
        const htmlDe = (c) => (c === ORIGEN.codigo ? ORIGEN.codigo : IDIOMAS.find((i) => i.codigo === c)?.html ?? c);
        const ogDe = (c) => (c === ORIGEN.codigo ? 'es_ES' : IDIOMAS.find((i) => i.codigo === c)?.og ?? null);
        // og:locale:alternate: las otras versiones de esta página que existen
        const localesOtros = (ruta, codigo) => Object.keys(versiones.get(ruta) ?? {}).filter((c) => c !== codigo && !porRuta.get(ruta)?.oculta[c]).map(ogDe).filter(Boolean);
        // Marca en el título de la pestaña y del buscador (auditoría del 22 dic 2026), si cabe sin pasar de TITULO_MAX letras
        const MARCA = ' · TokenTapas';
        const conMarca = (html) => html.replace(/<title>([^<]*)<\/title>/, (todo, t) => (/TokenTapas/.test(t) || deAtributo(t).length + MARCA.length > TITULO_MAX ? todo : `<title>${t}${MARCA}</title>`));
        const alternas = (ruta) => {
          const p = porRuta.get(ruta);
          const v = Object.fromEntries(Object.entries(versiones.get(ruta)).filter(([c]) => !p.oculta[c])); // solo las que Google puede ver
          // hreflang con el código que lleva la página (pt-BR, no pt) y x-default a la versión original, la española (auditoría del 22 dic 2026)
          return Object.keys(v).length < 2 ? [] : [...Object.entries(v).map(([c, r]) => [htmlDe(c), r]), ['x-default', v[ORIGEN.codigo] ?? Object.values(v)[0]]].map(([c, r]) => [c, sitio + r]);
        };
        // Enlace de WhatsApp de Compartir.astro: «título + dirección» de esta página en este idioma
        const deAtributo = (t) => t.replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        const whatsapp = (html) => {
          const [, tit] = html.match(/<meta property="og:title" content="([^"]*)"/), [, dir] = html.match(/<link rel="canonical" href="([^"]*)"/);
          return `https://wa.me/?text=${encodeURIComponent(`${deAtributo(tit)} ${dir}`)}`;
        };
        // Descripción para el buscador: como mucho 160 letras, cortada por una palabra (auditoría del 22 dic 2026)
        const DESC_MAX = 160;
        const recortar = (t) => { const d = deAtributo(t); if (d.length <= DESC_MAX) return t; const c = d.slice(0, DESC_MAX - 1).replace(/[\s,;:.(«-]+\S*$/, ''); return escaparAttr(`${c}…`); };
        const vestir = (html, p, codigo, etiqueta) => conMarca(html).replace(/(<meta name="description" content=")([^"]*)/, (_, a, t) => a + recortar(t))
          .replaceAll('href="https://wa.me/"', () => `href="${whatsapp(html)}"`)
          .replace(/(<meta property="og:locale" content="[^"]*"\s*\/?>)/, (m) => m + localesOtros(p.ruta, codigo).map((l) => `<meta property="og:locale:alternate" content="${l}" />`).join(''))
          .replace(/<meta name="robots" content="max-image-preview:large"\/?>/, (m) => (p.tapada[codigo] ? '' : m))
          .replace(/<div data-idiomas[^>]*><\/div>/, () => selector(p.ruta, codigo, etiqueta))
          .replace('</head>', () => `${p.tapada[codigo] ? (p.noindex ? '' : '<meta name="robots" content="noindex" />') : p.oculta[codigo] ? SIN_GOOGLE : ''}${p.oculta[codigo] ? '' : alternas(p.ruta).map(([c, u]) => `<link rel="alternate" hreflang="${c}" href="${u}" />`).join('')}</head>`)
          .replace(/ data-idioma="[^"]*"/g, '');

        // 4. Escribir las traducidas
        for (const { idioma, tr, titulo, rutas, quitar } of listos) {
          const sueltas = (t) => { const s = segmentoSuelto(t); const v = tr(s.es); return v === null ? t : montar(s, v, idioma.formato); };
          // Dirección interna → la de este idioma (también la imagen de compartir de esa página). null si no existe.
          const enIdioma = (u) => {
            const [, camino, cola] = u.match(/^([^?#]*)(.*)$/);
            if (camino === '/rss.xml') return `/${idioma.codigo}/rss.xml`;
            const m = camino.match(/^(.*\/)(og\.png|imagen\.png|miniatura\.webp)?$/);
            if (!m || !rutas.has(m[1])) return null;
            if (m[2] === 'miniatura.webp') return idioma.latino ? `${rutas.get(m[1])}miniatura.webp` : null;
            if (m[2] && !idioma.latino) return '/og.png'; // la letra de tiza no tiene ese alfabeto
            return rutas.get(m[1]) + (m[2] ? 'og.png' : '') + cola;
          };
          for (const p of paginas) {
            const ruta = rutas.get(p.ruta);
            if (!ruta) continue;
            const fuera = quitar.get(p.ruta) ?? [];
            const cambios = fuera.filter((b) => !fuera.some((o) => o !== b && dentro(b, o) && !(dentro(o, b) && fuera.indexOf(o) > fuera.indexOf(b)))).map((b) => ({ ini: b.ini, fin: b.fin, por: '' }));
            for (const s of p.segs) {
              if (fuera.some((b) => dentro(s, b))) continue;
              const t = montar(s, esTitulo(s) ? titulo(s) : tr(s.es), idioma.formato);
              cambios.push({ ini: s.ini, fin: s.fin, por: s.clase === 'atributo' ? `${s.nombre}="${escaparAttr(t)}"` : s.clase === 'titulo' ? escaparAttr(t) : s.antes + t + s.despues });
            }
            cambios.sort((a, b) => b.ini - a.ini);
            let html = p.html;
            for (const c of cambios) html = html.slice(0, c.ini) + c.por + html.slice(c.fin);
            html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (_, j) => {
              const andar = (o, padre) => {
                if (Array.isArray(o)) return o.map((x) => andar(x, padre));
                if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, andar(v, { tipo: o['@type'], k })]));
                if (typeof o !== 'string') return o;
                if (padre?.k === 'inLanguage') return idioma.html;
                if (o.startsWith(`${sitio}/`)) { const u = enIdioma(o.slice(sitio.length)); return u ? sitio + u : o; }
                return ['headline', 'description', 'name'].includes(padre?.k) && !['Person', 'Organization'].includes(padre.tipo) ? sueltas(o) : o;
              };
              const obj = JSON.parse(j);
              if (obj['@type'] === 'FAQPage') return ''; // sus respuestas no pasan por la memoria de traducción: solo en español
              return `<script type="application/ld+json">${JSON.stringify(andar(obj)).replace(/</g, '\\u003c')}</script>`;
            });
            html = html
              .replace(/ (href|src|action)="(\/[^"/][^"]*|\/)"/g, (todo, a, u) => {
                const n = enIdioma(u);
                if (n) return ` ${a}="${n}"`;
                return a === 'href' && versiones.has(u.replace(/[?#].*$/, '')) ? `${todo} hreflang="${ORIGEN.codigo}"` : todo;
              })
              .replace(/(creativecommons\.org\/[^"]*\/deed\.)es"/g, `$1${idioma.html.toLowerCase()}"`)
              .replace(/<html lang="[^"]*"/, `<html lang="${idioma.html}"${idioma.dir === 'rtl' ? ' dir="rtl"' : ''}`)
              .replace(/(<link rel="canonical" href=")[^"]*/, `$1${sitio}${ruta}`)
              .replace(/(<meta property="og:url" content=")[^"]*/, `$1${sitio}${ruta}`)
              .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${idioma.og}`)
              .replace(/(<meta property="og:image" content=")[^"]*/, `$1${sitio}/og.png`); // og-paginas dibuja después la suya
            html = vestir(html, p, idioma.codigo, escaparAttr(tr('Idiomas') ?? 'Idiomas'));
            const archivo = p.ruta === '/404/' ? `${idioma.codigo}/404.html` : `${ruta.slice(1)}index.html`;
            fs.mkdirSync(path.join(raiz, path.dirname(archivo)), { recursive: true });
            fs.writeFileSync(path.join(raiz, archivo), html);
            if (p.ruta !== '/404/') paginasTraducidas.set(ruta.replace(/^\/|\/$/g, ''), { origen: p.ruta.replace(/^\/|\/$/g, ''), idioma, tr });
          }
        }
        // RSS de cada idioma: las mismas piezas que el español, si existen y están revisadas
        const rss = path.join(raiz, 'rss.xml');
        if (fs.existsSync(rss)) {
          const original = fs.readFileSync(rss, 'utf8');
          const leer = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
          fs.writeFileSync(rss, original.replace(/<item>[\s\S]*?<\/item>\n?/g, (item) => (porRuta.get(item.match(/<link>([^<]+)<\/link>/)[1].slice(sitio.length))?.tapada.es ? '' : item))); // fuera las muy cortas
          for (const { idioma, tr, rutas } of listos) {
            if (!rutas.size) continue;
            const texto = (t) => { const s = segmentoSuelto(leer(t)); const v = tr(s.es); return v === null ? null : escaparAttr(montar(s, v, idioma.formato)).replace(/&quot;/g, '"'); };
            const salida = original.replace(/<item>[\s\S]*?<\/item>\n?/g, (item) => {
              const ruta = item.match(/<link>([^<]+)<\/link>/)[1].slice(sitio.length);
              const [, tit] = item.match(/<title>([^<]*)<\/title>/), [, des] = item.match(/<description>([^<]*)<\/description>/);
              const t = texto(tit), d = texto(des);
              if (!rutas.has(ruta) || porRuta.get(ruta).tapada[idioma.codigo] || !t || !d) return '';
              return item.replace(`<title>${tit}<`, () => `<title>${t}<`).replace(`<description>${des}<`, () => `<description>${d}<`).replaceAll(`${sitio}${ruta}<`, `${sitio}${rutas.get(ruta)}<`);
            }).replace(/<description>([^<]*)<\/description>/, (todo, d) => `<description>${texto(d) ?? 'TokenTapas'}</description>`)
              .replace(`<link>${sitio}/</link>`, `<link>${sitio}/${idioma.codigo}/</link>`).replace('<language>es<', `<language>${idioma.html.toLowerCase()}<`).replace(`${sitio}/rss.xml"`, `${sitio}/${idioma.codigo}/rss.xml"`);
            fs.writeFileSync(path.join(raiz, idioma.codigo, 'rss.xml'), salida);
          }
        }
        for (const p of paginas) fs.writeFileSync(path.join(raiz, p.archivo), vestir(p.html, p, ORIGEN.codigo, 'Idiomas'));

        // 5. Sitemap: cada página con todas sus versiones
        const mapa = path.join(raiz, 'sitemap.xml');
        const entradas = [...fs.readFileSync(mapa, 'utf8').matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?((?:<image:image>[\s\S]*?<\/image:image>)*)/g)];
        const imagenes = new Map(entradas.map((m) => [new URL(m[1]).pathname, m[3] ?? '']));
        const rutasMapa = entradas.map((m) => new URL(m[1]).pathname);
        const lastmod = new Map(entradas.map((m) => [new URL(m[1]).pathname, m[2]]));
        const url = (r, es, original) => `  <url><loc>${sitio}${r}</loc>${lastmod.get(original) ? `<lastmod>${lastmod.get(original)}</lastmod>` : ''}${r === original ? imagenes.get(original) ?? '' : ''}${alternas(es).map(([c, u]) => `<xhtml:link rel="alternate" hreflang="${c}" href="${u}"/>`).join('')}</url>`;
        fs.writeFileSync(mapa, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rutasMapa.flatMap((es) => Object.entries(versiones.get(es) ?? { es }).filter(([c]) => !porRuta.get(es)?.oculta[c]).map(([, r]) => url(r, versiones.has(es) ? es : '/', es))).join('\n')}\n</urlset>`);
      },
    },
  };
}
