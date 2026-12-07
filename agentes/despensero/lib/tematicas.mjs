// Reglas de «Por temática»: estructura, frases, citas y cambios.
// Desde el 4 dic 2026 no hay etiqueta de precio: cada herramienta lleva una
// cita literal corta de su web oficial que diga qué hace. Todo es código puro
// para poder probarlo sin red.

import { paisMencionado } from '../../comun/paises.mjs';
import { contarPalabras, normalizarTexto } from '../../comun/util.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';

const RE_URL = /(?:https?:\/\/|www\.)/i;
const RE_CIFRA = /\d/;
const RE_PUNTUACION_FINAL = /[.!?]+(?:["'”’»)]*)\s*$/;

const CHATS_GENERALES = new Set([
  'chatgpt', 'openai chatgpt', 'claude', 'anthropic claude', 'gemini', 'google gemini',
  'copilot', 'microsoft copilot', 'grok', 'deepseek', 'deepseek chat', 'mistral vibe',
  'le chat', 'meta ai', 'qwen', 'qwen chat', 'kimi', 'moonshot kimi',
]);

const HOSTS_CHAT_GENERAL = [
  'chatgpt.com', 'chat.openai.com', 'claude.ai', 'gemini.google.com', 'copilot.microsoft.com',
  'grok.com', 'chat.deepseek.com', 'chat.mistral.ai', 'meta.ai', 'qwen.ai', 'kimi.com',
];

const SUITES = new Set(['adobe firefly', 'firefly', 'descript', 'canva', 'capcut', 'microsoft 365 copilot']);
const HOSTS_SUITE = ['firefly.adobe.com', 'descript.com', 'canva.com', 'capcut.com'];

export function dominio(url) {
  try {
    return new URL(String(url).trim()).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

const PARES_OFICIALES = new Set([
  // remove.bg pasa a Canva y su web oficial vive en canva.com.
  'remove.bg|canva.com',
  'canva.com|remove.bg',
]);

// Plataformas donde cada usuario vive en un subdominio distinto. Dos
// subdominios distintos de estas plataformas nunca son el mismo sitio.
const SUFIJOS_COMPARTIDOS = new Set([
  'vercel.app',
  'netlify.app',
  'github.io',
  'pages.dev',
  'web.app',
  'firebaseapp.com',
  'herokuapp.com',
  'glitch.me',
  'onrender.com',
  'fly.dev',
  'surge.sh',
  'workers.dev',
  'blogspot.com',
  'wordpress.com',
]);

const SUFIJOS_PUBLICOS = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'com.au', 'co.jp', 'com.br', 'com.mx', 'com.ar',
  'co.nz', 'co.za', 'com.es', 'gob.es', 'edu.es', 'com.co', 'com.pe', 'com.cl',
]);

function registrable(host) {
  const partes = String(host ?? '').split('.').filter(Boolean);
  if (partes.length <= 2) return partes.join('.');
  const dos = partes.slice(-2).join('.');
  if (SUFIJOS_PUBLICOS.has(dos)) return partes.slice(-3).join('.');
  return dos;
}

function estaEnPlataformaCompartida(host) {
  return [...SUFIJOS_COMPARTIDOS].some((s) => host === s || host.endsWith(`.${s}`));
}

export function mismoSitio(urlA, urlB) {
  const a = dominio(urlA);
  const b = dominio(urlB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (PARES_OFICIALES.has(`${a}|${b}`)) return true;

  // Dos subdominios de una plataforma compartida no son el mismo sitio.
  if (estaEnPlataformaCompartida(a) || estaEnPlataformaCompartida(b)) return false;

  if (a.endsWith(`.${b}`) || b.endsWith(`.${a}`)) return true;

  // Mismo dominio de empresa (por ejemplo, notebooklm.google.com y
  // support.google.com son los dos de Google).
  return registrable(a) === registrable(b);
}

export function esChatGeneral({ nombre, url } = {}) {
  const host = dominio(url);
  if (host && HOSTS_CHAT_GENERAL.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  if (host && HOSTS_SUITE.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  const n = normalizarTexto(nombre);
  const nSinEspacios = n.replace(/\s+/g, '');
  if (SUITES.has(n)) return true;
  for (const chat of CHATS_GENERALES) {
    const c = chat.replace(/\s+/g, '');
    if (nSinEspacios === c) return true;
    if (c.length >= 4 && nSinEspacios.includes(c)) {
      if (c === 'copilot' && nSinEspacios.includes('github')) continue;
      // NotebookLM pasa a llamarse «Gemini Notebook» en Wikidata: es una
      // herramienta concreta, no el chat general de Gemini.
      if (c === 'gemini' && nSinEspacios.includes('notebook')) continue;
      return true;
    }
  }
  return false;
}

function unaSolaFrase(texto) {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return false;
  const trozos = limpio.split(/[.!?]+/).map((t) => t.trim()).filter(Boolean);
  return trozos.length <= 1;
}

export function validarFrase(frase) {
  const errores = [];
  const texto = typeof frase === 'string' ? frase.replace(/\s+/g, ' ').trim() : '';
  if (!texto) return ['falta la frase'];
  if (texto.length < 8) errores.push('la frase es demasiado corta');
  if (texto.length > 160) errores.push('la frase tiene más de 160 caracteres');
  if (contarPalabras(texto) > 20) errores.push('la frase tiene más de 20 palabras');
  if (!unaSolaFrase(texto)) errores.push('la frase tiene que ser una sola frase');
  if (RE_URL.test(texto)) errores.push('la frase no puede llevar enlaces');
  if (/[#>*_`|]/.test(texto)) errores.push('la frase no puede llevar marcas de formato');
  if (/\n/.test(texto)) errores.push('la frase no puede tener saltos de línea');
  if (RE_CIFRA.test(texto)) errores.push('la frase no puede llevar cifras de precio');
  if (paisMencionado(texto)) errores.push('la frase no puede nombrar países, regiones ni ciudades');
  const pagos = motivosDePago(texto);
  if (pagos.length > 0) {
    errores.push(`la frase habla de dinero o planes («${pagos[0].texto}»)`);
  }
  return errores;
}

// La cita es la prueba de que la herramienta existe y es exclusiva: un trozo
// literal de su web oficial, de 4 a 25 palabras, que diga qué hace.
export function validarCitaWeb(cita, { texto = null } = {}) {
  const errores = [];
  const limpia = typeof cita === 'string' ? cita.replace(/\s+/g, ' ').trim() : '';
  if (!limpia) return ['falta la cita literal de la web oficial'];
  const palabras = contarPalabras(limpia);
  if (palabras < 4) errores.push('la cita es demasiado corta (mínimo 4 palabras)');
  if (palabras > 25) errores.push('la cita tiene más de 25 palabras');
  if (/\.{3}|…/.test(limpia)) errores.push('la cita lleva puntos suspensivos');
  if (paisMencionado(limpia)) errores.push('la cita no puede nombrar países, regiones ni ciudades');
  if (texto !== null && !normalizarTexto(texto).includes(normalizarTexto(limpia))) {
    errores.push('la cita no aparece literalmente en la web oficial');
  }
  const pagos = motivosDePago(limpia);
  if (pagos.length > 0) {
    errores.push(`la cita habla de dinero o planes («${pagos[0].texto}»)`);
  }
  return errores;
}

export function validarHerramienta(herramienta, {
  temas = [],
  exigirCita = false,
  esNueva = false,
  leniente = false,
} = {}) {
  const errores = [];
  if (!herramienta || typeof herramienta !== 'object' || Array.isArray(herramienta)) {
    return { errores: ['la herramienta no es un objeto'], herramienta: null };
  }

  const nombre = typeof herramienta.nombre === 'string' ? herramienta.nombre.replace(/\s+/g, ' ').trim() : '';
  const url = typeof herramienta.url === 'string' ? herramienta.url.trim() : '';
  const frase = typeof herramienta.frase === 'string' ? herramienta.frase.replace(/\s+/g, ' ').trim() : '';
  const fuente = typeof herramienta.fuente === 'string' ? herramienta.fuente.trim() : '';
  const cita = typeof herramienta.cita === 'string' ? herramienta.cita.replace(/\s+/g, ' ').trim() : '';
  const alta = typeof herramienta.alta === 'string' ? herramienta.alta.trim() : null;
  const comprobado = typeof herramienta.comprobado === 'string' ? herramienta.comprobado.trim() : null;
  const wikidata = typeof herramienta.wikidata === 'string' ? herramienta.wikidata.trim() : '';
  const esFichaWikidata = /^Q\d+$/.test(wikidata);
  const fuenteWikidata = esFichaWikidata ? `https://www.wikidata.org/wiki/${wikidata}` : null;

  if (nombre.length < 2) errores.push('falta el nombre');
  if (nombre.length > 60) errores.push('el nombre tiene más de 60 caracteres');
  if (!/^https?:\/\//i.test(url)) errores.push('la dirección de la herramienta no es válida');
  if (url && esChatGeneral({ nombre, url })) {
    errores.push('es un chat general, una de las 10 de la carta o una suite que hace de todo');
  }
  if (leniente) {
    if (!frase) errores.push('falta la frase');
    else if (paisMencionado(frase)) errores.push('la frase no puede nombrar países, regiones ni ciudades');
  } else {
    errores.push(...validarFrase(frase));
  }

  if (wikidata && !esFichaWikidata) {
    errores.push('el identificador de Wikidata no es válido (tiene que ser Q…)');
  }
  if (esFichaWikidata) {
    if (!fuente) errores.push('falta la fuente de Wikidata');
    else if (fuente !== fuenteWikidata) {
      errores.push('la fuente de una ficha de Wikidata tiene que ser su página de Wikidata');
    }
    if (exigirCita && !comprobado) errores.push('falta la fecha de comprobación');
  } else {
    if (/^https?:\/\/www\.wikidata\.org\/wiki\/Q\d+$/.test(fuente)) {
      errores.push('falta el identificador de Wikidata');
    }
    if (exigirCita) {
      if (!/^https?:\/\//i.test(fuente)) errores.push('falta la web oficial de la herramienta');
      if (fuente && url && !mismoSitio(fuente, url)) {
        errores.push('la web oficial de la cita no es del mismo sitio que la herramienta');
      }
      if (!cita) errores.push('falta la cita literal de qué hace la herramienta');
      if (!comprobado) errores.push('falta la fecha de comprobación');
    }
  }
  if (cita) errores.push(...validarCitaWeb(cita, { texto: null }));
  if (fuente && !/^https?:\/\//i.test(fuente)) errores.push('la fuente no es una dirección válida');
  if (alta !== null && !/^\d{4}-\d{2}-\d{2}$/.test(alta)) errores.push('la fecha de alta no es válida');
  if (comprobado !== null && !/^\d{4}-\d{2}-\d{2}$/.test(comprobado)) errores.push('la fecha de comprobación no es válida');

  const tema = temas.find((t) => normalizarTexto(t.slug) === normalizarTexto(herramienta.tema ?? ''));
  if (esNueva && !tema) errores.push('el tema no es uno de los 8 de la web');

  const salida = {
    nombre,
    url,
    frase,
    fuente: fuente || undefined,
    cita: cita || undefined,
    wikidata: wikidata || undefined,
    alta: alta || undefined,
    comprobado: comprobado || undefined,
  };
  return { errores: [...new Set(errores)], herramienta: salida };
}

export function herramientasPorDominio(tematicas) {
  const mapa = new Map();
  for (const tema of Array.isArray(tematicas) ? tematicas : []) {
    for (const h of Array.isArray(tema?.herramientas) ? tema.herramientas : []) {
      const d = dominio(h?.url);
      if (d) mapa.set(d, { tema: tema.slug, herramienta: h });
    }
  }
  return mapa;
}

export function validarListaTematicas(lista, { actual = null } = {}) {
  const errores = [];
  if (!Array.isArray(lista)) return ['el archivo de temáticas no es una lista'];
  if (lista.length !== 8) errores.push(`hay ${lista.length} temáticas; tienen que ser 8`);

  const antes = herramientasPorDominio(actual);
  const slugs = new Set();
  const temas = [];
  for (const tema of lista) {
    if (!tema || typeof tema !== 'object') {
      errores.push('hay una temática que no es un objeto');
      continue;
    }
    const slug = String(tema.slug ?? '').trim();
    if (!/^[a-z0-9-]+$/.test(slug)) errores.push(`el slug «${slug}» no es válido`);
    if (slugs.has(slug)) errores.push(`el slug «${slug}» está repetido`);
    slugs.add(slug);
    temas.push({ slug, nombre: tema.nombre, emoji: tema.emoji });
    if (!Array.isArray(tema.herramientas)) errores.push(`la temática «${slug}» no tiene lista de herramientas`);
    for (const [i, h] of (Array.isArray(tema.herramientas) ? tema.herramientas : []).entries()) {
      const previo = antes.get(dominio(h?.url));
      const sinCambios =
        previo &&
        previo.tema === slug &&
        ['nombre', 'url', 'frase', 'fuente', 'cita', 'wikidata'].every((k) => previo.herramienta?.[k] === h?.[k]);
      const r = validarHerramienta(
        { ...h, tema: slug },
        { temas: lista, exigirCita: false, leniente: Boolean(sinCambios) },
      );
      for (const e of r.errores) errores.push(`${slug}[${i}]: ${e}`);
    }
  }

  if (Array.isArray(actual) && actual.length > 0) {
    const esperados = actual.map((t) => `${t.slug}|${t.nombre}|${t.emoji}`);
    const recibidos = lista.map((t) => `${t.slug}|${t.nombre}|${t.emoji}`);
    for (const e of esperados) {
      if (!recibidos.includes(e)) errores.push('se ha cambiado el slug, el nombre o el emoji de una temática');
    }
  }

  const vistos = new Map();
  for (const tema of lista) {
    for (const h of Array.isArray(tema?.herramientas) ? tema.herramientas : []) {
      const d = dominio(h?.url);
      if (!d) continue;
      if (vistos.has(d)) {
        errores.push(`la herramienta ${d} está repetida en «${vistos.get(d)}» y «${tema.slug}»`);
      } else {
        vistos.set(d, tema.slug);
      }
    }
  }

  return [...new Set(errores)];
}

export function ponerHerramienta(tematicas, temaSlug, herramienta) {
  const d = dominio(herramienta.url);
  const salida = tematicas.map((t) => ({ ...t, herramientas: [...(t.herramientas ?? [])] }));
  for (const tema of salida) {
    const i = tema.herramientas.findIndex((h) => dominio(h.url) === d);
    if (i !== -1) {
      tema.herramientas[i] = { ...herramienta };
      return salida;
    }
  }
  const tema = salida.find((t) => t.slug === temaSlug);
  if (!tema) return tematicas;
  tema.herramientas.push({ ...herramienta });
  return salida;
}

export function quitarHerramienta(tematicas, urlODominio) {
  const d = dominio(urlODominio) ?? String(urlODominio ?? '').toLowerCase();
  return tematicas.map((t) => ({
    ...t,
    herramientas: (t.herramientas ?? []).filter((h) => dominio(h.url) !== d),
  }));
}

export function camposComparables(h) {
  return JSON.stringify({
    nombre: h?.nombre ?? null,
    url: h?.url ?? null,
    frase: h?.frase ?? null,
    fuente: h?.fuente ?? null,
    cita: h?.cita ?? null,
    wikidata: h?.wikidata ?? null,
  });
}

export function cambiosEntre(actual, propuesta) {
  const antes = herramientasPorDominio(actual);
  const despues = herramientasPorDominio(propuesta);
  const altas = [];
  const bajas = [];
  const cambios = [];
  const actualizaciones = [];

  for (const [d, { tema, herramienta }] of despues) {
    const previo = antes.get(d);
    if (!previo) {
      altas.push({ dominio: d, tema, herramienta });
      continue;
    }
    if (previo.tema !== tema || camposComparables(previo.herramienta) !== camposComparables(herramienta)) {
      cambios.push({
        dominio: d,
        tema_anterior: previo.tema,
        tema,
        antes: previo.herramienta,
        despues: herramienta,
      });
    } else if (previo.herramienta.comprobado !== herramienta.comprobado) {
      actualizaciones.push({
        dominio: d,
        tema,
        antes: previo.herramienta,
        despues: herramienta,
      });
    }
  }
  for (const [d, { tema, herramienta }] of antes) {
    if (!despues.has(d)) bajas.push({ dominio: d, tema, herramienta });
  }
  return { altas, bajas, cambios, actualizaciones };
}
