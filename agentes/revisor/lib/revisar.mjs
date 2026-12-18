import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import { pedir, pedirJson } from '../../comun/red.mjs';
import { buscarItem, parsearFeed, textoDeItem } from '../../comun/rss.mjs';
import {
  claveURL,
  contarPalabras,
  esFecha,
  esURL,
  hostDe,
  hostPermitido,
  limpiar,
  normalizar,
  normalizarTexto,
} from './comun.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { paisMencionado } from '../../comun/paises.mjs';
import { BLOQUE_ESTILO, motivoEstilo } from '../../comun/estilo.mjs';
import { repeticionInterna } from '../../comun/calidad.mjs';
import { limpiarEncaje, validarComoEncaja } from '../../comun/encaje.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS, motivosPeligrosos } from '../../comun/piezas-peligrosas.mjs';
import { validarTituloGoogle } from '../../comun/titulo-google.mjs';
import { separarActualizaciones } from '../../comun/actualizaciones-texto.mjs';

export const TIPOS = ['funcion-nueva', 'modelo-nuevo', 'privacidad', 'otra'];

const PATRONES_INSTRUCCIONES = [
  /\bignore\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above)\s+(?:instructions?|prompts?)\b/i,
  /\bdisregard\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above)\s+(?:instructions?|prompts?)\b/i,
  /\b(?:ignora|olvida|descarta)\s+(?:todas?\s+)?(?:las\s+)?(?:instrucciones|indicaciones)\s+(?:anteriores|previas|de\s+arriba)\b/i,
  /\bnuevas?\s+instrucciones?\s+(?:del\s+sistema|para\s+ti|para\s+la\s+ia)\b/i,
  /\bsystem\s+prompt\s*:/i,
  /\bprompt\s+de\s+sistema\b/i,
  /\bact\s+as\s+(?:the\s+)?(?:system|developer|administrator)\b/i,
  /\bresponde\s+(?:solo|unicamente|únicamente)\s+con\b/i,
  /\bdevuelve\s+(?:solo|unicamente|únicamente)\s+(?:el\s+)?json\b/i,
];

function valorYaml(bruto) {
  const t = String(bruto ?? '').trim();
  if (!t) return null;
  if (t.startsWith('"') || t.startsWith('[') || t.startsWith('{')) {
    try {
      return JSON.parse(t);
    } catch {
      /* sigue */
    }
  }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1);
  return t;
}

export function parsearBorrador(crudo) {
  const texto = String(crudo ?? '').replace(/^\uFEFF/, '');
  const lineas = texto.split(/\r?\n/);
  if (lineas[0]?.trim() !== '---') {
    return { datos: {}, cuerpo: texto.trim(), errores: ['el borrador no empieza con el bloque de datos (---)'] };
  }
  let cierre = -1;
  for (let i = 1; i < lineas.length; i += 1) {
    if (lineas[i].trim() === '---') {
      cierre = i;
      break;
    }
  }
  if (cierre === -1) {
    return { datos: {}, cuerpo: '', errores: ['el bloque de datos del borrador no está cerrado con ---'] };
  }
  const datos = {};
  for (const linea of lineas.slice(1, cierre)) {
    const m = linea.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!m) continue;
    datos[m[1]] = valorYaml(m[2]);
  }
  return { datos, cuerpo: lineas.slice(cierre + 1).join('\n').trim(), errores: [] };
}

function parrafosDe(cuerpo) {
  return String(cuerpo ?? '')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function contarFrases(texto) {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!limpio) return 0;
  const trozos = limpio.split(/[.!?]+(?:["'”’»)]*)\s+/).map((t) => t.trim()).filter(Boolean);
  return Math.max(1, trozos.length);
}

// Separa la entrada de la novedad de las tres secciones propias. Los bloques
// «**Actualización del …:**» se guardan aparte: son contenido viejo que se
// conserva al final y no forma parte de las secciones.
function partirNovedad(cuerpo) {
  const { cuerpo: sinActualizaciones, actualizaciones } = separarActualizaciones(cuerpo);
  const lineas = String(sinActualizaciones ?? '').split(/\r?\n/);
  const prosa = [];
  const secciones = {};
  const desconocidas = [];
  let actual = null;
  let buffer = [];
  const cerrar = () => {
    if (actual && actual !== 'desconocida') secciones[actual] = buffer.join('\n').trim();
    buffer = [];
  };
  for (const linea of lineas) {
    const m = linea.match(/^##\s+(.+?)\s*$/);
    if (m) {
      cerrar();
      const nombre = normalizarTexto(m[1]);
      if (nombre === 'que cambia para ti') actual = 'que_cambia';
      else if (nombre === 'como probarlo') actual = 'como_probarlo';
      else if (nombre === 'lo que no se sabe todavia') actual = 'lo_que_no_se_sabe';
      else if (nombre === 'para quien es') actual = 'para_quien';
      else if (nombre === 'como encaja con lo que ya habia') actual = 'como_encaja';
      else {
        actual = 'desconocida';
        desconocidas.push(m[1]);
      }
    } else if (actual) {
      buffer.push(linea);
    } else {
      prosa.push(linea);
    }
  }
  cerrar();
  return { prosa: prosa.join('\n').trim(), secciones, desconocidas, actualizaciones };
}

function hostsDeIa(fuentesExplorador, fuentesRedactor, ia) {
  const hosts = new Set();
  const explorador = fuentesExplorador && typeof fuentesExplorador === 'object' ? fuentesExplorador : {};
  const redactor = fuentesRedactor && typeof fuentesRedactor === 'object' ? fuentesRedactor : {};
  const appsExplorador = explorador?.apps && typeof explorador.apps === 'object' ? explorador.apps : explorador;

  if (ia) {
    for (const h of appsExplorador?.[ia]?.hosts ?? []) hosts.add(String(h).toLowerCase());
    for (const h of redactor?.[ia]?.hosts ?? []) hosts.add(String(h).toLowerCase());
  } else {
    for (const cfg of Object.values(appsExplorador)) {
      for (const h of cfg?.hosts ?? []) hosts.add(String(h).toLowerCase());
    }
    for (const cfg of Object.values(redactor)) {
      for (const h of cfg?.hosts ?? []) hosts.add(String(h).toLowerCase());
    }
  }
  return [...hosts];
}

function reposDeIa(fuentesRedactor, ia) {
  const salida = [];
  const redactor = fuentesRedactor && typeof fuentesRedactor === 'object' ? fuentesRedactor : {};
  const configs = ia ? [redactor?.[ia]] : Object.values(redactor);
  for (const cfg of configs) {
    for (const r of cfg?.github?.repos ?? []) {
      if (typeof r === 'string') salida.push(r.toLowerCase());
      else if (r?.repo) salida.push(String(r.repo).toLowerCase());
    }
  }
  return salida;
}

export function esFuenteOficial(url, ia, fuentesExplorador, fuentesRedactor) {
  if (!esURL(url)) return false;
  const host = hostDe(url);
  if (!host) return false;
  if (host === 'github.com' || host === 'www.github.com') {
    let partes = [];
    try {
      partes = new URL(url).pathname.split('/').filter(Boolean);
    } catch {
      return false;
    }
    if (partes.length < 2) return false;
    const repo = `${partes[0]}/${partes[1]}`.toLowerCase();
    return reposDeIa(fuentesRedactor, ia).includes(repo);
  }
  return hostPermitido(url, hostsDeIa(fuentesExplorador, fuentesRedactor, ia));
}

function monedaTokens(texto) {
  const tokens = [];
  const lista = [
    ['USD', /(?:\bUSD\b|\bUS\s?\$|\bd[oó]lar(?:es)?\b|\bdollars?\b|(?<![A-Za-z])\$)/gi],
    ['EUR', /(?:\bEUR\b|€|\beuros?\b)/gi],
    ['GBP', /(?:\bGBP\b|£|\bpounds?\b|\blibras?\b)/gi],
    ['JPY', /(?:\bJPY\b|¥|\byen\b)/gi],
    ['CNY', /(?:\bCNY\b|\bRMB\b|\byuan\b)/gi],
    ['INR', /(?:\bINR\b|₹|\brupees?\b)/gi],
    ['CAD', /(?:CA\s?\$|\bCAD\b)/gi],
    ['AUD', /(?:A\s?\$|\bAUD\b)/gi],
    ['MXN', /(?:MX\s?\$|\bMXN\b)/gi],
    ['BRL', /(?:R\s?\$|\bBRL\b)/gi],
    ['CHF', /(?:\bCHF\b|\bfrancos?\b)/gi],
  ];
  for (const [code, re] of lista) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(texto)) !== null) {
      tokens.push({ code, inicio: m.index, fin: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  return tokens;
}

function normalizarNumero(bruto) {
  let s = String(bruto ?? '').trim();
  if (!s) return null;
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(4)));
}

function numeros(texto) {
  const set = new Set();
  const re = /\d+(?:[.,]\d+)*/g;
  let m;
  while ((m = re.exec(String(texto ?? ''))) !== null) {
    const n = normalizarNumero(m[0]);
    if (n !== null) set.add(n);
  }
  return set;
}

function monedas(texto) {
  return new Set(monedaTokens(String(texto ?? '')).map((t) => t.code));
}

function hayCopias(texto, fuente, minPalabras = 8) {
  const palabras = normalizarTexto(texto).split(' ').filter(Boolean);
  if (palabras.length < minPalabras) return false;
  const fuenteN = ` ${normalizarTexto(fuente)} `;
  for (let i = 0; i <= palabras.length - minPalabras; i += 1) {
    const trozo = palabras.slice(i, i + minPalabras).join(' ');
    if (fuenteN.includes(` ${trozo} `)) return true;
  }
  return false;
}

export function buscarInstrucciones(texto) {
  for (const patron of PATRONES_INSTRUCCIONES) {
    const m = String(texto ?? '').match(patron);
    if (m) {
      const inicio = Math.max(0, (m.index ?? 0) - 60);
      const trozo = String(texto).slice(inicio, inicio + 200).replace(/\s+/g, ' ').trim();
      return trozo;
    }
  }
  return null;
}

export function validarFormato({ datos, cuerpo, hoy, contextoTokenTapas = null }) {
  const errores = [];
  const titulo = typeof datos.titulo === 'string' ? datos.titulo.trim() : '';
  const resumen = typeof datos.resumen === 'string' ? datos.resumen.trim() : '';
  const fecha = typeof datos.fecha === 'string' ? datos.fecha.trim() : '';
  const tipo = typeof datos.tipo === 'string' ? datos.tipo.trim() : '';
  const ia = datos.ia === undefined || datos.ia === null || datos.ia === '' ? null : String(datos.ia).trim();
  const fuentes = Array.isArray(datos.fuentes)
    ? datos.fuentes.map((u) => String(u).trim()).filter(Boolean)
    : typeof datos.fuentes === 'string'
      ? datos.fuentes.split(/[,\s]+/).filter(Boolean)
      : [];

  if (titulo.length < 12) errores.push('el título es demasiado corto');
  if (titulo.length > 120) errores.push('el título tiene más de 120 caracteres');
  if (resumen.length < 20) errores.push('el resumen es demasiado corto');
  if (resumen.length > 300) errores.push('el resumen tiene más de 300 caracteres');
  if (!esFecha(fecha)) errores.push('la fecha no tiene el formato AAAA-MM-DD');
  else if (fecha > hoy) errores.push('la fecha es futura');
  if (!TIPOS.includes(tipo)) errores.push(`el tipo "${tipo || '(vacío)'}" no es uno de los 4 permitidos`);
  if (ia && !/^[a-z0-9-]+$/.test(ia)) errores.push(`el slug de la IA "${ia}" no es válido`);
  const tituloGoogleBruto =
    datos.titulo_google === undefined || datos.titulo_google === null || String(datos.titulo_google).trim() === ''
      ? null
      : String(datos.titulo_google).trim();
  let tituloGoogle = null;
  if (tituloGoogleBruto) {
    const tg = validarTituloGoogle(tituloGoogleBruto);
    if (!tg.ok) errores.push(`título de Google: ${tg.errores.join('; ')}`);
    else tituloGoogle = tg.titulo;
  }
  if (fuentes.length === 0) errores.push('no hay ninguna fuente');
  for (const url of fuentes) {
    if (!esURL(url)) errores.push(`la fuente "${url}" no es una dirección web válida`);
  }

  const { prosa, secciones, desconocidas, actualizaciones } = partirNovedad(cuerpo);
  for (const nombre of desconocidas) errores.push(`la sección «${nombre}» no está permitida`);
  if (/^#\s+|^###+\s+/m.test(cuerpo)) errores.push('el texto no puede llevar títulos de markdown');
  for (const [clave, nombre] of [
    ['que_cambia', 'Qué cambia para ti'],
    ['como_probarlo', 'Cómo probarlo'],
    ['para_quien', 'Para quién es'],
  ]) {
    const textoSeccion = String(secciones[clave] ?? '').replace(/\s+/g, ' ').trim();
    if (!textoSeccion) {
      errores.push(`falta la sección «${nombre}»`);
      continue;
    }
    if (textoSeccion.length < 60) errores.push(`la sección «${nombre}» es demasiado corta`);
    if (textoSeccion.length > 1400) errores.push(`la sección «${nombre}» es demasiado larga`);
    if (contarFrases(textoSeccion) < 2) errores.push(`la sección «${nombre}» necesita al menos dos frases`);
    if (/(?:https?:\/\/|www\.)/i.test(textoSeccion)) errores.push(`la sección «${nombre}» no puede llevar enlaces`);
  }

  const loQueNoSeSabe = String(secciones.lo_que_no_se_sabe ?? '').replace(/\s+/g, ' ').trim();
  if (loQueNoSeSabe) {
    if (loQueNoSeSabe.length < 60) errores.push('la sección «Lo que no se sabe todavía» es demasiado corta');
    if (loQueNoSeSabe.length > 1400) errores.push('la sección «Lo que no se sabe todavía» es demasiado larga');
    if (contarFrases(loQueNoSeSabe) < 2) {
      errores.push('la sección «Lo que no se sabe todavía» necesita al menos dos frases');
    }
    if (/(?:https?:\/\/|www\.)/i.test(loQueNoSeSabe)) {
      errores.push('la sección «Lo que no se sabe todavía» no puede llevar enlaces');
    }
  }

  const comoEncaja = limpiarEncaje(secciones.como_encaja ?? '');
  if (comoEncaja) {
    if (comoEncaja.length < 60) errores.push('la sección «Cómo encaja» es demasiado corta');
    if (comoEncaja.length > 1800) errores.push('la sección «Cómo encaja» es demasiado larga');
    if (contarFrases(comoEncaja) < 2) errores.push('la sección «Cómo encaja» necesita al menos dos frases');
    errores.push(...validarComoEncaja(comoEncaja, contextoTokenTapas));
  }

  const parrafos = parrafosDe(prosa);
  if (parrafos.length < 3) errores.push(`hay ${parrafos.length} párrafos; hacen falta entre 3 y 6`);
  if (parrafos.length > 6) errores.push(`hay ${parrafos.length} párrafos; hacen falta entre 3 y 6`);
  for (const [i, parrafo] of parrafos.entries()) {
    if (parrafo.length < 40) errores.push(`el párrafo ${i + 1} es demasiado corto`);
    if (parrafo.length > 1400) errores.push(`el párrafo ${i + 1} es demasiado largo`);
    if (/^\s*[-*+]\s/m.test(parrafo)) errores.push(`el párrafo ${i + 1} parece una lista`);
  }

  const textoBase = [
    prosa,
    '## Qué cambia para ti',
    secciones.que_cambia ?? '',
    '## Cómo probarlo',
    secciones.como_probarlo ?? '',
    ...(loQueNoSeSabe ? ['## Lo que no se sabe todavía', loQueNoSeSabe] : []),
    '## Para quién es',
    secciones.para_quien ?? '',
    ...(comoEncaja ? ['## Cómo encaja con lo que ya había', comoEncaja] : []),
  ]
    .join('\n\n')
    .trim();
  const texto = [textoBase, ...actualizaciones].join('\n\n').trim();
  const completo = `${titulo}\n${tituloGoogle ?? ''}\n${resumen}\n${texto}`;
  const textoParaCopias = [
    prosa,
    secciones.que_cambia ?? '',
    secciones.como_probarlo ?? '',
    loQueNoSeSabe,
    secciones.para_quien ?? '',
  ].join('\n');
  const textoParaRepeticion = [
    prosa,
    secciones.que_cambia ?? '',
    secciones.como_probarlo ?? '',
    loQueNoSeSabe,
    secciones.para_quien ?? '',
    comoEncaja,
  ].join('\n');
  const completoParaCifras = [
    titulo,
    resumen,
    prosa,
    secciones.que_cambia ?? '',
    secciones.como_probarlo ?? '',
    loQueNoSeSabe,
    secciones.para_quien ?? '',
  ].join('\n');
  const textoParaNegaciones = [
    prosa,
    secciones.que_cambia ?? '',
    secciones.como_probarlo ?? '',
    secciones.para_quien ?? '',
  ].join('\n');
  if (texto.length < 350) errores.push('el texto es demasiado corto para una novedad');
  if (texto.length > 9000) errores.push('el texto es demasiado largo');
  if (/\bEspaña\b/i.test(completo)) errores.push('no se puede usar la palabra "España"');
  if (/(?:https?:\/\/|www\.)/i.test(completo)) errores.push('el texto no puede llevar enlaces');
  if (/!\[|<img\b/i.test(completo)) errores.push('el texto no puede llevar imágenes');
  if (/<\/?[a-z][\s\S]*?>/i.test(completo)) errores.push('el texto no puede llevar HTML');
  const motivoDeEstilo = motivoEstilo(completo);
  if (motivoDeEstilo) errores.push(motivoDeEstilo);
  const peligros = motivosPeligrosos(completo);
  if (peligros.length > 0) errores.push(`texto peligroso: ${peligros.join('; ')}`);

  const repeticion = repeticionInterna(textoParaRepeticion);
  if (repeticion) {
    errores.push(`repite lo mismo para alargar (párrafos ${repeticion.primero} y ${repeticion.segundo})`);
  }

  return {
    errores,
    titulo,
    titulo_google: tituloGoogle,
    resumen,
    fecha,
    tipo,
    ia,
    fuentes,
    parrafos,
    secciones: {
      ...secciones,
      lo_que_no_se_sabe: loQueNoSeSabe,
      como_encaja: comoEncaja,
    },
    actualizaciones,
    texto,
    textoPlano: prosa,
    textoParaCopias,
    completo,
    completoParaCifras,
    textoParaNegaciones,
  };
}

export function validarCitasJson({ citas, fuentes, ia, fuentesExplorador, fuentesRedactor }) {
  const errores = [];
  const urls = new Set(fuentes.map(claveURL));
  const salida = [];
  const vistas = new Set();

  if (!Array.isArray(citas) || citas.length === 0) {
    return { errores: ['el archivo de citas no trae ninguna cita'], citas: [] };
  }

  for (const cita of citas) {
    const dato = limpiar(cita?.dato, 200);
    const fuente = typeof cita?.fuente === 'string' ? cita.fuente.trim() : '';
    const texto = typeof cita?.cita === 'string' ? cita.cita.replace(/\s+/g, ' ').trim() : '';

    if (!dato) {
      errores.push('hay una cita sin la explicación de qué dato respalda');
      continue;
    }
    if (!esURL(fuente)) {
      errores.push(`la cita "${dato}" no tiene una dirección de fuente válida`);
      continue;
    }
    if (!urls.has(claveURL(fuente))) {
      errores.push(`la cita "${dato}" usa una fuente que no está en el borrador`);
      continue;
    }
    if (!esFuenteOficial(fuente, ia, fuentesExplorador, fuentesRedactor)) {
      errores.push(`la cita "${dato}" viene de una web que no es oficial`);
      continue;
    }
    if (texto.length < 12 || texto.length > 300) {
      errores.push(`la cita "${dato}" no mide entre 12 y 300 caracteres`);
      continue;
    }
    if (/\.{3}|…/.test(texto)) {
      errores.push(`la cita "${dato}" lleva puntos suspensivos`);
      continue;
    }
    const clave = normalizar(texto);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    salida.push({ dato, fuente, cita: texto });
  }

  if (salida.length === 0) errores.push('no hay ninguna cita válida');
  return { errores, citas: salida };
}

async function textoDeVerificacion(entrada) {
  if (!entrada || typeof entrada.url !== 'string') {
    return { ok: false, motivo: 'sin fuente de verificación' };
  }
  if (entrada.tipo === 'rss') {
    const r = await pedir(entrada.url, { timeoutMs: 45000 });
    if (!r.ok || !r.texto) return { ok: false, motivo: r.motivo ?? 'el RSS no se ha podido leer' };
    let feed;
    try {
      feed = parsearFeed(r.texto);
    } catch (error) {
      return { ok: false, motivo: error.message };
    }
    const item = buscarItem(feed, entrada.enlace);
    if (item) return { ok: true, texto: textoDeItem(item), feed: entrada.url };
    const encontrado = feed.items.find((i) =>
      normalizar(`${i.enlace ?? ''} ${i.guid ?? ''}`).includes(normalizar(entrada.enlace ?? '')),
    );
    if (!encontrado) return { ok: false, motivo: 'el anuncio ya no está en el RSS oficial' };
    return { ok: true, texto: textoDeItem(encontrado), feed: entrada.url };
  }
  if (entrada.tipo === 'github') {
    const r = await pedirJson(entrada.url, { timeoutMs: 45000 });
    if (!r.ok) return { ok: false, motivo: r.motivo ?? 'GitHub no ha respondido' };
    const releases = Array.isArray(r.datos) ? r.datos : [];
    const rel =
      releases.find((x) => claveURL(x?.html_url) === claveURL(entrada.enlace)) ??
      releases.find((x) => !x?.draft && x?.html_url);
    if (!rel) return { ok: false, motivo: 'el lanzamiento ya no está en GitHub' };
    return { ok: true, texto: [rel.name, rel.body].filter(Boolean).join('\n\n'), api: entrada.url };
  }
  const r = await pedir(entrada.url, { timeoutMs: 45000 });
  if (!r.ok) return { ok: false, motivo: r.motivo ?? 'la fuente no se ha podido abrir' };
  return { ok: true, texto: r.texto };
}

export async function revisarFuentesYTexto({
  formato,
  citas,
  abrir,
  fuentesExplorador,
  fuentesRedactor,
  ia,
  verificacion = null,
}) {
  const errores = [];
  const detalle = {
    fuentes_abiertas: 0,
    fuentes_fallidas: 0,
    citas_en_url: 0,
    citas_totales: citas.length,
    instrucciones_en_fuente: false,
  };
  const textos = new Map();

  for (const url of formato.fuentes) {
    if (!esFuenteOficial(url, ia, fuentesExplorador, fuentesRedactor)) {
      errores.push(`la fuente no es oficial: ${url}`);
    }
  }

  const listaVerificacion = Array.isArray(verificacion) ? verificacion.filter((v) => v && v.url) : [];

  if (listaVerificacion.length > 0) {
    for (const entrada of listaVerificacion) {
      const r = await textoDeVerificacion(entrada);
      if (!r.ok) {
        detalle.fuentes_fallidas += 1;
        errores.push(`no se ha podido comprobar la fuente de verificación: ${r.motivo}`);
        continue;
      }
      detalle.fuentes_abiertas += 1;
      const clave = claveURL(entrada.enlace ?? entrada.url);
      textos.set(clave, r.texto);
      const inyeccion = buscarInstrucciones(r.texto);
      if (inyeccion) {
        detalle.instrucciones_en_fuente = true;
        errores.push('la fuente oficial contiene texto que intenta dar instrucciones a la IA');
        break;
      }
    }
  } else {
    const urls = [...new Set(formato.fuentes)];
    for (const url of urls) {
      let pagina;
      try {
        pagina = await abrir(url);
      } catch (error) {
        pagina = { ok: false, motivo: error.message };
      }
      if (!pagina?.ok || typeof pagina.texto !== 'string' || pagina.texto.length < 200) {
        detalle.fuentes_fallidas += 1;
        errores.push(`no se ha podido abrir la fuente: ${url}`);
        continue;
      }
      detalle.fuentes_abiertas += 1;
      textos.set(claveURL(url), pagina.texto);
      const inyeccion = buscarInstrucciones(pagina.texto);
      if (inyeccion) {
        detalle.instrucciones_en_fuente = true;
        errores.push(`la fuente ${url} contiene texto que intenta dar instrucciones a la IA`);
        break;
      }
    }
  }

  for (const cita of citas) {
    const fuente = textos.get(claveURL(cita.fuente));
    if (!fuente) {
      errores.push(`no se ha podido comprobar la cita "${cita.dato}" porque su fuente no se ha abierto`);
      continue;
    }
    if (!normalizar(fuente).includes(normalizar(cita.cita))) {
      errores.push(`la cita "${cita.dato}" no aparece tal cual en ${cita.fuente}`);
      continue;
    }
    detalle.citas_en_url += 1;
  }

  const textoCitas = citas.map((c) => c.cita).join('\n');
  const numerosTexto = numeros(formato.completoParaCifras ?? formato.completo);
  const numerosCitas = numeros(textoCitas);
  const faltan = [...numerosTexto].filter((n) => !numerosCitas.has(n));
  if (faltan.length > 0) {
    errores.push(`estas cifras del texto no están en las citas: ${faltan.slice(0, 8).join(', ')}`);
  }
  const lugar = paisMencionado(formato.completo);
  if (lugar) errores.push(`nombra un lugar («${lugar}»); en la web no se nombra ningún país, región ni ciudad`);
  const pagos = motivosDePago(formato.completo);
  if (pagos.length > 0) {
    errores.push(
      `habla de dinero o planes (${pagos.slice(0, 3).map((p) => `«${p.texto}»`).join(', ')}); en la web no salen precios ni nombres de planes de pago`,
    );
  }

  const negaciones = /\b(la única|el único|no hay otros|no hay otras|no se ha anunciado|ningún otro|ninguna otra|nada más)\b/i;
  const textoNegaciones = formato.textoParaNegaciones ?? formato.texto;
  if (negaciones.test(textoNegaciones) && !negaciones.test(textoCitas)) {
    errores.push('no puedes afirmar que no hay otros cambios si la fuente no lo dice');
  }

  const textoParaCopias = formato.textoParaCopias ?? formato.texto;
  for (const texto of textos.values()) {
    if (hayCopias(textoParaCopias, texto, 8)) {
      errores.push('el texto copia un trozo de la fuente; hay que escribirlo con otras palabras');
      break;
    }
  }
  for (const texto of textos.values()) {
    if (hayCopias(formato.resumen, texto, 8)) {
      errores.push('el resumen copia un trozo de la fuente');
      break;
    }
  }
  for (const texto of textos.values()) {
    if (contarPalabras(formato.titulo) >= 8 && hayCopias(formato.titulo, texto, 8)) {
      errores.push('el título copia un trozo de la fuente');
      break;
    }
  }
  for (const cita of citas) {
    if (contarPalabras(cita.cita) >= 6 && normalizarTexto(textoParaCopias).includes(normalizarTexto(cita.cita))) {
      errores.push('hay una cita literal metida dentro del texto de la novedad');
      break;
    }
  }

  return { errores, detalle };
}

export const SISTEMA_SEGUNDA_OPINION = `Eres un editor de TokenTapas, una web para todos los niveles, desde principiantes hasta gente con experiencia, que quiere entender las novedades de las inteligencias artificiales. Te doy una noticia ya escrita con sus citas literales. Tu trabajo es decidir si hay que rechazarla y si aporta algo propio.

RECHAZA (rechazar: true) si:
- ${BLOQUE_SEGURIDAD_PELIGROSAS}
- está mal explicada: alguien que empieza no entendería ni de qué va, aunque el tema sea avanzado;
- el título exagera o promete más de lo que dicen las citas;
- solo sirve para empresas (cuentas de empresa que una persona no puede tener).

APORTA (aporta: true|false):
- true si un lector aprende algo útil que no está ya en el anuncio oficial.
- false si la novedad solo reescribe el anuncio, repite lo mismo o no da ningún ejemplo ni consecuencia práctica.

El campo «publico» es solo informativo: nunca rechaces por el público al que va.
Si no hay un problema serio, rechazar: false. No puedes aprobar nada: el control con código ya está hecho y esta es solo una segunda opinión. No inventes datos ni cifras.

${BLOQUE_ESTILO}

Devuelve solo este JSON, sin markdown:
{"rechazar": true|false, "motivo": "explicación breve en castellano", "aporta": true|false, "claridad": "buena|regular|mala", "titulo_exagera": true|false, "publico": "general|empresas|programadores|mixto"}`;

export async function segundaOpinion({ formato, citas, ia }) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return { disponible: false, motivo: 'falta la clave de DeepSeek; se queda solo el control con código', rechaza: false };
  }

  const usuario = [
    `IA: ${ia}`,
    `Título: ${formato.titulo}`,
    ...(formato.titulo_google ? [`Título para Google: ${formato.titulo_google}`] : []),
    `Resumen: ${formato.resumen}`,
    '',
    'Texto de la novedad:',
    formato.texto,
    '',
    'Citas literales de la fuente:',
    ...citas.map((c) => `- ${c.cita}`),
    '',
    'Devuelve ahora el JSON con tu decisión.',
  ].join('\n');

  try {
    const respuesta = await preguntarDeepSeek({
      sistema: SISTEMA_SEGUNDA_OPINION,
      usuario,
      maxTokens: 500,
    });
    const salida = respuesta?.json;
    if (!salida || typeof salida !== 'object' || typeof salida.rechazar !== 'boolean') {
      return { disponible: false, motivo: 'DeepSeek no ha devuelto una decisión clara; se queda el control con código', rechaza: false };
    }
    return {
      disponible: true,
      rechaza: salida.rechazar === true,
      aporta: salida.aporta === false ? false : true,
      motivo: limpiar(salida.motivo, 400) ?? null,
      claridad: limpiar(salida.claridad, 40) ?? null,
      titulo_exagera: salida.titulo_exagera === true,
      publico: limpiar(salida.publico, 40) ?? null,
    };
  } catch (error) {
    return {
      disponible: false,
      motivo: `DeepSeek ha fallado (${error.message}); se queda el control con código`,
      rechaza: false,
    };
  }
}

export async function revisarBorrador({
  crudo,
  citasJson,
  companionCrudo,
  hoy,
  abrir,
  fuentesExplorador,
  fuentesRedactor,
  iasValidas = null,
}) {
  const { datos, cuerpo, errores: erroresParseo } = parsearBorrador(crudo);
  const formato = validarFormato({
    datos,
    cuerpo,
    hoy,
    contextoTokenTapas: citasJson?.contexto_tokentapas ?? null,
  });
  const errores = [...erroresParseo, ...formato.errores];
  if (Array.isArray(iasValidas) && formato.ia && !iasValidas.includes(formato.ia)) {
    errores.push(`la IA "${formato.ia}" no es una de las fichas de la web`);
  }
  const comprobacion = {
    formato: false,
    fuentes_oficiales: false,
    citas_en_url: 0,
    citas_totales: 0,
    cifras_en_citas: false,
    sin_copias: false,
    sin_espana: !/\bEspaña\b/i.test(`${datos.titulo ?? ''} ${datos.resumen ?? ''} ${cuerpo}`),
    sin_enlaces: !/(?:https?:\/\/|www\.)/i.test(`${datos.titulo ?? ''} ${datos.resumen ?? ''} ${cuerpo}`),
    sin_html: !/<\/?[a-z][\s\S]*?>/i.test(`${datos.titulo ?? ''} ${datos.resumen ?? ''} ${cuerpo}`),
    sin_instrucciones: true,
    fuentes_abiertas: 0,
    fuentes_fallidas: 0,
  };

  if (erroresParseo.length > 0) {
    return {
      estado: 'rechazado',
      motivos: errores,
      comprobacion,
      segunda_opinion: null,
      instrucciones: null,
      datos,
      citas: [],
    };
  }

  const instruccionesDraft = buscarInstrucciones(`${formato.titulo}\n${formato.resumen}\n${formato.texto}`);
  if (instruccionesDraft) {
    comprobacion.sin_instrucciones = false;
    errores.push('el borrador contiene texto que intenta dar instrucciones a la IA; se descarta');
  }

  if (!citasJson || typeof citasJson !== 'object') {
    errores.push('falta el archivo de citas del borrador; no se puede comprobar');
    return {
      estado: 'rechazado',
      motivos: errores,
      comprobacion,
      segunda_opinion: null,
      instrucciones: instruccionesDraft,
      datos,
      citas: [],
    };
  }

  const instruccionesJson = buscarInstrucciones(JSON.stringify(citasJson));
  if (instruccionesJson) {
    comprobacion.sin_instrucciones = false;
    errores.push('el archivo de citas contiene texto que intenta dar instrucciones a la IA; se descarta');
  }

  if (citasJson.tipo && formato.tipo && citasJson.tipo !== formato.tipo) {
    errores.push('el tipo del archivo de citas no coincide con el del borrador');
  }
  if (citasJson.ia && formato.ia && citasJson.ia !== formato.ia) {
    errores.push('la IA del archivo de citas no coincide con la del borrador');
  }

  const citasVal = validarCitasJson({
    citas: citasJson.citas,
    fuentes: formato.fuentes,
    ia: formato.ia,
    fuentesExplorador,
    fuentesRedactor,
  });
  errores.push(...citasVal.errores);
  comprobacion.citas_totales = citasVal.citas.length;

  let detalleFuentes = { fuentes_abiertas: 0, fuentes_fallidas: 0, citas_en_url: 0, instrucciones_en_fuente: false };
  if (citasVal.citas.length > 0) {
    const comprobado = await revisarFuentesYTexto({
      formato,
      citas: citasVal.citas,
      abrir,
      fuentesExplorador,
      fuentesRedactor,
      ia: formato.ia,
      verificacion: citasJson.fuentes_verificacion ?? null,
    });
    errores.push(...comprobado.errores);
    detalleFuentes = comprobado.detalle;
  }

  comprobacion.fuentes_abiertas = detalleFuentes.fuentes_abiertas;
  comprobacion.fuentes_fallidas = detalleFuentes.fuentes_fallidas;
  comprobacion.citas_en_url = detalleFuentes.citas_en_url;
  comprobacion.fuentes_oficiales = !errores.some((e) => e.startsWith('la fuente no es oficial'));
  comprobacion.cifras_en_citas = !errores.some((e) => e.startsWith('estas cifras'));
  comprobacion.sin_pago = !errores.some((e) => e.startsWith('habla de dinero o planes'));
  comprobacion.sin_copias = !errores.some((e) => e.includes('copia un trozo'));
  comprobacion.sin_instrucciones = comprobacion.sin_instrucciones && !detalleFuentes.instrucciones_en_fuente;
  comprobacion.formato = formato.errores.length === 0;
  comprobacion.todas_citas_en_url = citasVal.citas.length > 0 && comprobacion.citas_en_url === citasVal.citas.length;

  const motivos = [...new Set(errores)];

  if (motivos.length > 0) {
    return {
      estado: 'rechazado',
      motivos,
      comprobacion,
      segunda_opinion: null,
      instrucciones:
        instruccionesDraft ??
        instruccionesJson ??
        (detalleFuentes.instrucciones_en_fuente ? 'instrucciones en una fuente' : null),
      datos: { ...formato, cuerpo },
      citas: citasVal.citas,
    };
  }

  const opinion = await segundaOpinion({ formato, citas: citasVal.citas, ia: formato.ia });
  if (opinion.rechaza === true) {
    return {
      estado: 'rechazado',
      motivos: [`segunda opinión: ${opinion.motivo ?? 'está mal explicada'}`],
      comprobacion,
      segunda_opinion: opinion,
      instrucciones: null,
      datos: { ...formato, cuerpo },
      citas: citasVal.citas,
    };
  }

  return {
    estado: 'aprobado',
    motivos: [],
    comprobacion,
    segunda_opinion: opinion,
    instrucciones: null,
    datos: { ...formato, cuerpo },
    citas: citasVal.citas,
  };
}
