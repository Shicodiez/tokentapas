import { sinPrefijo } from '../../comun/marcas-redes.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const UA = 'TokenTapas-Analista/1.0';

function limpiarHost(valor) {
  return String(valor ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
}

async function pedir(url, opciones = {}) {
  const respuesta = await fetch(url, {
    ...opciones,
    headers: {
      'User-Agent': UA,
      ...(opciones.headers ?? {}),
    },
    signal: AbortSignal.timeout(30000),
  });
  const texto = await respuesta.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {
    json = null;
  }
  if (!respuesta.ok) {
    throw new Error(`Cloudflare respondió ${respuesta.status}: ${texto.slice(0, 300)}`);
  }
  if (!json) throw new Error('Cloudflare devolvió algo que no es JSON');
  return json;
}

export async function listarSitios({ token, account }) {
  const url = `${API}/accounts/${encodeURIComponent(account)}/rum/site_info/list?per_page=50`;
  const json = await pedir(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (json.success === false) {
    const errores = (json.errors ?? []).map((e) => e.message).join('; ');
    throw new Error(errores || 'Cloudflare no ha devuelto la lista de sitios');
  }
  return Array.isArray(json.result) ? json.result : [];
}

export function elegirSitio(sitios, host) {
  const buscado = limpiarHost(host);
  for (const sitio of sitios ?? []) {
    const hosts = [sitio?.host, ...(Array.isArray(sitio?.rules) ? sitio.rules.map((r) => r?.host) : [])]
      .map(limpiarHost)
      .filter(Boolean);
    if (hosts.some((h) => h === buscado || h.endsWith(`.${buscado}`) || buscado.endsWith(`.${h}`))) {
      return sitio;
    }
  }
  return null;
}

function literal(valor) {
  return JSON.stringify(String(valor));
}

export async function consultar({ token, account, siteTag, desde, hasta }) {
  const query = `query {
  viewer {
    accounts(filter: {accountTag: ${literal(account)}}) {
      rumPageloadEventsAdaptiveGroups(
        limit: 10000
        filter: {siteTag: ${literal(siteTag)}, date_geq: ${literal(desde)}, date_leq: ${literal(hasta)}}
      ) {
        count
        dimensions { date requestPath refererHost }
      }
    }
  }
}`;

  const json = await pedir(`${API}/graphql`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query }),
  });

  if (Array.isArray(json.errors) && json.errors.length > 0) {
    throw new Error(json.errors.map((e) => e.message).join('; '));
  }
  const cuentas = json?.data?.viewer?.accounts;
  if (!Array.isArray(cuentas) || cuentas.length === 0) {
    throw new Error('Cloudflare no ha devuelto datos de la cuenta');
  }
  const filas = cuentas[0]?.rumPageloadEventsAdaptiveGroups;
  if (!Array.isArray(filas)) throw new Error('Cloudflare no ha devuelto la lista de visitas');
  return filas;
}

function rutaLimpia(ruta) {
  let s = String(ruta ?? '/').trim();
  if (!s) return '/';
  try {
    if (/^https?:\/\//i.test(s)) s = new URL(s).pathname;
  } catch {
    /* sigue */
  }
  s = s.split('?')[0].split('#')[0];
  if (!s.startsWith('/')) s = `/${s}`;
  return sinPrefijo(s).ruta;   // /ig/trucos/x/ y /trucos/x/ son la misma página
}

function hostLimpio(host) {
  const h = limpiarHost(host);
  return h || 'directo';
}

// De qué red llega cada visita: por la marca de la dirección (/ig/, /tt/) o por la web de la que viene.
// La marca «?de=<red>» de las otras redes no sirve aquí: Cloudflare no guarda lo que va detrás de «?». Se deja por si un día lo hace.
// Quien ve el vídeo y escribe solo «tokentapas.com» sigue contando como «directo»: eso no se puede saber.
const REDES_HOST = [[/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'], [/(^|\.)bsky\.app$/, 'bluesky'], [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)threads\.(net|com)$/, 'threads'], [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)pinterest\.[a-z.]+$|^pin\.it$/, 'pinterest']];
const REDES = new Set(REDES_HOST.map(([, r]) => r));
export function redDe(fila) {
  const marca = sinPrefijo(String(fila?.dimensions?.requestPath ?? '').split(/[?#]/)[0]).red;
  if (marca) return marca;
  const de = /[?&]de=([a-z]+)/.exec(String(fila?.dimensions?.requestPath ?? ''))?.[1];
  if (de && REDES.has(de)) return de;
  const h = limpiarHost(fila?.dimensions?.refererHost);
  return REDES_HOST.find(([re]) => re.test(h))?.[1] ?? null;
}

export function agregar(filas) {
  const total = { visitas: 0 };
  const dias = new Map();
  const paginas = new Map();
  const referentes = new Map();
  const redes = new Map();

  for (const fila of filas ?? []) {
    const n = Number(fila?.count ?? 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    total.visitas += n;
    const fecha = fila?.dimensions?.date ?? null;
    if (fecha) dias.set(fecha, (dias.get(fecha) ?? 0) + n);
    const ruta = rutaLimpia(fila?.dimensions?.requestPath);
    paginas.set(ruta, (paginas.get(ruta) ?? 0) + n);
    const origen = hostLimpio(fila?.dimensions?.refererHost);
    referentes.set(origen, (referentes.get(origen) ?? 0) + n);
    const red = redDe(fila); if (red) redes.set(red, (redes.get(red) ?? 0) + n);
  }

  const ordenar = (mapa, limite) =>
    [...mapa.entries()]
      .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
      .slice(0, limite);

  return {
    visitas: total.visitas,
    por_dia: [...dias.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(([fecha, visitas]) => ({ fecha, visitas })),
    paginas: ordenar(paginas, 10).map(([ruta, visitas]) => ({ ruta, visitas })),
    referentes: ordenar(referentes, 10).map(([origen, visitas]) => ({ origen, visitas })),
    por_red: ordenar(redes, 10).map(([red, visitas]) => ({ red, visitas })),
    filas: Array.isArray(filas) ? filas.length : 0,
    truncado: Array.isArray(filas) && filas.length >= 10000,
  };
}
