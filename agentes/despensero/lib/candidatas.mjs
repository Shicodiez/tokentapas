// Busca candidatas nuevas. De la prensa y de Hacker News solo se usan el
// título y el enlace. Si el enlace no es la web oficial (o su dominio no está
// en la lista blanca), no se abre: queda como propuesta para Claude.

import { pedir } from '../../comun/red.mjs';
import { parsearFeed } from '../../comun/rss.mjs';
import { normalizarTexto } from '../../comun/util.mjs';
import { dominio, esChatGeneral } from './tematicas.mjs';

const RE_PISTA_NUEVA =
  /\b(?:launch|launches|launched|introduc|announc|presenta|presentan|lanza|lanzan|llega|llegan|arrives|available|disponible|new\s+(?:ai|tool|app)|nueva\s+(?:ia|herramienta|app)|show\s+hn|estrena|sale)\b/i;

const HOSTS_PRENSA = new Set([
  'techcrunch.com', 'www.techcrunch.com', 'theverge.com', 'www.theverge.com',
  'arstechnica.com', 'feeds.arstechnica.com', 'venturebeat.com', 'www.venturebeat.com',
]);

// El título tiene que hablar de IA. Si no, no es una herramienta para
// «Por temática» (por ejemplo, una app de piano o un cliente de Git).
const RE_HABLA_DE_IA =
  /\b(?:ai|a\.i\.|ia|llms?|gpts?|genai|agents?|agentic|chatbots?|machine\s+learning|neural|inteligencia\s+artificial|artificial\s+intelligence|text[-\s]to[-\s](?:image|video|speech|music))\b/i;

function hostsDeCompanias(fuentes) {
  const set = new Set();
  for (const f of fuentes?.descubrimiento?.rss ?? []) {
    const h = dominio(f?.url);
    if (h) set.add(h);
    const extra = String(f?.host ?? '').toLowerCase().replace(/^www\./, '');
    if (extra) set.add(extra);
  }
  return set;
}

// Motivo para no proponer nunca una candidata (ni a Claude ni a la web), o null.
// Sirve también para limpiar las propuestas viejas que ya estaban guardadas.
export function motivoDescarte({ titulo, url } = {}, fuentes = {}) {
  const host = dominio(url);
  if (!host) return 'sin enlace válido';
  const companias = hostsDeCompanias(fuentes);
  if ([...companias].some((h) => host === h || host.endsWith(`.${h}`))) {
    return 'es una noticia del blog de una compañía, no una herramienta';
  }
  if (!RE_HABLA_DE_IA.test(String(titulo ?? ''))) return 'el título no habla de IA';
  return null;
}

function limpiar(valor, max = 120) {
  const s = String(valor ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function nombreDeTitulo(titulo) {
  let t = limpiar(titulo, 200)
    .replace(/^\s*(?:show|launch|ask)\s+hn\s*:\s*/i, '')
    .replace(/^\s*(?:introducing|announcing|presenting|presentamos|nuevo|nueva)\s+/i, '')
    .trim();
  if (!t) return null;

  const corte = t.split(/\s+[-–—|:]\s+/)[0] ?? t;
  const patrones = [
    /^([A-Z][\w.+-]*(?:\s+[A-Z][\w.+-]*){0,3})\s+(?:launches|introduces|announces|arrives|is\s+here|lets|helps|now|presenta|lanza|llega)\b/,
    /^(?:launch(?:es)?|introduces?|announces?|presenta|lanza)\s+([A-Z][\w.+-]*(?:\s+[A-Z][\w.+-]*){0,3})\b/,
  ];
  for (const re of patrones) {
    const m = corte.match(re);
    if (m?.[1]) return limpiar(m[1], 60);
  }

  const palabras = corte.split(/\s+/).filter(Boolean);
  if (palabras.length >= 2 && /^[A-Z]/.test(palabras[0])) return limpiar(palabras.slice(0, 4).join(' '), 60);
  return limpiar(corte, 60) || null;
}

// Candidata que no se puede dar de alta sola (sin Wikidata o sin una
// descripción que baste): va a la lista de Claude, nunca a la web.
export function candidataParaClaude(item, motivo = 'sin Wikidata: revisión a mano de Claude') {
  return {
    nombre: item?.nombre ?? null,
    titulo: item?.titulo ?? null,
    url: item?.url ?? null,
    dominio: dominio(item?.url),
    fuente: item?.fuente ?? null,
    motivo,
    rutas_sugeridas: [],
    visto: item?.visto ?? null,
  };
}

export function fechaDesde(texto, hoy) {
  if (!texto) return hoy;
  const m = String(texto).match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : hoy;
}

function hostDe(url) {
  return dominio(url);
}

function urlOficialDeCatalogo(url, oficiales) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const ruta = (u.pathname || '/').replace(/\/+$/, '') || '/';
  return (oficiales ?? []).find((o) => {
    let c;
    try {
      c = new URL(o.url);
    } catch {
      return false;
    }
    const ch = c.hostname.toLowerCase().replace(/^www\./, '');
    const cr = (c.pathname || '/').replace(/\/+$/, '') || '/';
    if (host !== ch) return false;
    if (cr === '/') return true;
    return ruta === cr || ruta.startsWith(`${cr}/`);
  }) ?? null;
}

function mencionaNombre(titulo, nombre) {
  const t = normalizarTexto(titulo);
  const palabras = normalizarTexto(nombre).split(' ').filter((w) => w.length >= 3);
  return palabras.length === 0 || palabras.some((w) => t.includes(w));
}

async function leerHN({ consultas, puntosMin, dias, hoy, pedirImpl, limite }) {
  const salida = [];
  if (!Array.isArray(consultas) || consultas.length === 0) return salida;
  const desde = Date.parse(`${hoy}T00:00:00Z`) - Math.max(1, dias) * 86400000;
  const desdeSeg = Number.isFinite(desde) ? Math.floor(desde / 1000) : 0;

  for (const consulta of consultas.slice(0, 6)) {
    if (salida.length >= limite) break;
    const url =
      `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(consulta)}&tags=story` +
      `&numericFilters=points>=${puntosMin},created_at_i>${desdeSeg}&hitsPerPage=30`;
    const r = await pedirImpl(url, { timeoutMs: 30000, headers: { Accept: 'application/json' } });
    if (!r?.ok || !r.texto) continue;
    let datos;
    try {
      datos = JSON.parse(r.texto);
    } catch {
      continue;
    }
    for (const hit of Array.isArray(datos?.hits) ? datos.hits : []) {
      if (salida.length >= limite) break;
      const titulo = limpiar(hit?.title, 200);
      if (!titulo || !RE_PISTA_NUEVA.test(titulo)) continue;
      if (!hit?.url || !/^https?:\/\//i.test(String(hit.url))) continue;
      salida.push({
        titulo,
        url: String(hit.url),
        fuente: `https://news.ycombinator.com/item?id=${hit.objectID}`,
        fecha: fechaDesde(hit.created_at, hoy),
        puntos: Number(hit.points ?? 0),
        origen: 'hacker-news',
      });
    }
  }
  return salida;
}

async function leerRss({ feeds, hoy, pedirImpl, parsearImpl, limite }) {
  const salida = [];
  for (const feedCfg of feeds ?? []) {
    if (salida.length >= limite) break;
    const r = await pedirImpl(feedCfg.url, { timeoutMs: 45000 });
    if (!r?.ok || !r.texto) continue;
    let feed;
    try {
      feed = parsearImpl(r.texto);
    } catch {
      continue;
    }
    for (const item of feed.items ?? []) {
      if (salida.length >= limite) break;
      const titulo = limpiar(item.titulo, 200);
      if (!titulo || !item.enlace || !RE_PISTA_NUEVA.test(titulo)) continue;
      salida.push({
        titulo,
        url: String(item.enlace),
        fuente: feedCfg.url,
        fecha: item.fecha ?? hoy,
        origen: feedCfg.nombre ?? 'rss',
      });
    }
  }
  return salida;
}

export async function descubrir({
  fuentes,
  hoy,
  limite = 12,
  pedirImpl = pedir,
  parsearImpl = parsearFeed,
} = {}) {
  const cfg = fuentes?.descubrimiento ?? {};
  const oficiales = Array.isArray(fuentes?.oficiales) ? fuentes.oficiales : [];
  const bloqueados = fuentes?.bloqueados ?? {};
  const max = Math.max(1, Math.min(20, Number(limite) || 12));

  const crudas = [];
  if (cfg.hn?.habilitado !== false) {
    const hn = await leerHN({
      consultas: cfg.hn?.consultas ?? [],
      puntosMin: Number(cfg.hn?.puntos_min ?? 15),
      dias: Number(cfg.hn?.dias ?? 21),
      hoy,
      pedirImpl,
      limite: max,
    });
    crudas.push(...hn);
  }
  const rss = await leerRss({
    feeds: cfg.rss ?? [],
    hoy,
    pedirImpl,
    parsearImpl,
    limite: max,
  });
  crudas.push(...rss);

  const candidatos = [];
  const propuestas = [];
  const descartes = [];
  const vistos = new Set();

  for (const cruda of crudas) {
    const host = hostDe(cruda.url);
    if (!host) continue;
    const nombre = nombreDeTitulo(cruda.titulo);
    if (!nombre) continue;
    const clave = `${host}|${nombre.toLowerCase()}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);

    const descarte = motivoDescarte(cruda, fuentes);
    if (descarte) {
      descartes.push({ ...cruda, nombre, motivo: descarte });
      continue;
    }

    if (
      (bloqueados.nombres ?? []).some((n) => String(n).toLowerCase() === nombre.toLowerCase()) ||
      (bloqueados.hosts ?? []).some((h) => host === h || host.endsWith(`.${h}`)) ||
      esChatGeneral({ nombre, url: cruda.url })
    ) {
      descartes.push({ ...cruda, nombre, motivo: 'chat general, una de las 10 o una suite' });
      continue;
    }

    if (HOSTS_PRENSA.has(host)) {
      // De la prensa solo se usa el título y el enlace. El artículo no se abre
      // nunca: sin una web oficial que coincida con Wikidata, va a Claude.
      propuestas.push({
        nombre,
        titulo: cruda.titulo,
        url: cruda.url,
        fuente: cruda.fuente,
        motivo: 'sin Wikidata: revisión a mano de Claude (artículo de prensa, no se abre)',
      });
      continue;
    }

    const catalogo = urlOficialDeCatalogo(cruda.url, oficiales);
    if (catalogo) {
      if (!mencionaNombre(cruda.titulo, catalogo.nombre)) {
        descartes.push({ ...cruda, nombre, motivo: 'el título no menciona la herramienta que hay en el enlace' });
        continue;
      }
      candidatos.push({
        nombre: catalogo.nombre,
        titulo: cruda.titulo,
        url: catalogo.url,
        tema: catalogo.tema ?? null,
        fuente: cruda.fuente,
        origen: cruda.origen,
        fecha: cruda.fecha,
      });
      continue;
    }

    // El dominio de la herramienta ya no está en la lista blanca porque no se
    // abre. La candidata sigue: se busca en Wikidata por nombre y su dominio.
    candidatos.push({
      nombre,
      titulo: cruda.titulo,
      url: cruda.url,
      tema: null,
      fuente: cruda.fuente,
      origen: cruda.origen,
      fecha: cruda.fecha,
    });
  }

  return { candidatos, propuestas, descartes };
}
