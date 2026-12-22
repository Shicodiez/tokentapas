import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RUTA_LISTA = process.env.TOKENTAPAS_DOMINIOS
  ? path.resolve(process.env.TOKENTAPAS_DOMINIOS)
  : path.join(AQUI, 'dominios-permitidos.json');

const UA =
  'TokenTapas/2.0 (+https://tokentapas.com; tokentapas@gmail.com; robot de datos; respeta robots.txt)';

const CABECERAS = {
  'User-Agent': UA,
  Accept: 'application/json, application/xml, text/xml, text/html, text/plain, */*',
};

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_REDIRECCIONES = 5;

let listaCache = null;
const cacheRespuestas = new Map();
const cacheRobots = new Map();
const avisos = [];

function normalizarHost(host) {
  return String(host ?? '').toLowerCase().replace(/^www\./, '');
}

function patronARegExp(patron) {
  const escapado = String(patron)
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*');
  return new RegExp(`^${escapado}$`);
}

async function lista() {
  if (listaCache) return listaCache;
  const crudo = await readFile(RUTA_LISTA, 'utf8');
  const datos = JSON.parse(crudo.replace(/^\uFEFF/, ''));
  const destinos = (Array.isArray(datos?.destinos) ? datos.destinos : []).map((d) => ({
    host: normalizarHost(d.host),
    subdominios: d.subdominios === true,
    motivo: d.motivo ?? null,
    rutas: Array.isArray(d.rutas) && d.rutas.length > 0 ? d.rutas.map(patronARegExp) : null,
    rutasTexto: Array.isArray(d.rutas) ? d.rutas : [],
  }));
  const prohibidos = (Array.isArray(datos?.prohibidos) ? datos.prohibidos : []).map((d) => ({
    host: normalizarHost(d.host),
    subdominios: true,
    motivo: d.motivo ?? null,
  }));
  listaCache = { destinos, prohibidos, version: datos?.version ?? 1 };
  return listaCache;
}

export async function recargarLista() {
  listaCache = null;
  return lista();
}

export async function comprobarDominio(url) {
  let u;
  try {
    u = new URL(String(url ?? '').trim());
  } catch {
    return { permitido: false, motivo: 'la dirección no es válida', host: null };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { permitido: false, motivo: `protocolo no permitido (${u.protocol})`, host: u.hostname };
  }
  const host = normalizarHost(u.hostname);
  const { destinos, prohibidos } = await lista();

  for (const p of prohibidos) {
    if (host === p.host || host.endsWith(`.${p.host}`)) {
      return { permitido: false, motivo: p.motivo ?? 'dominio prohibido', host, regla: 'prohibido' };
    }
  }

  const candidatos = destinos.filter(
    (d) => host === d.host || (d.subdominios && host.endsWith(`.${d.host}`)),
  );
  if (candidatos.length === 0) {
    return {
      permitido: false,
      motivo: 'el dominio no está en la lista blanca (los robots no abren webs de compañías)',
      host,
      regla: 'lista-blanca',
    };
  }

  const ruta = `${u.pathname || '/'}${u.search || ''}`;
  const conRuta = candidatos.filter((d) => {
    if (!d.rutas) return true;
    return d.rutas.some((re) => re.test(u.pathname || '/'));
  });
  if (conRuta.length === 0) {
    const permitidas = candidatos.flatMap((d) => d.rutasTexto).slice(0, 8).join(', ');
    return {
      permitido: false,
      motivo: `la ruta no está permitida en ${host}${permitidas ? ` (solo: ${permitidas})` : ''}`,
      host,
      regla: 'ruta',
    };
  }

  return { permitido: true, host, motivo: null, regla: conRuta[0].motivo };
}

export function apuntarAviso({ tipo, url, motivo, nivel = 'ojo' }) {
  avisos.push({
    fecha: new Date().toISOString(),
    nivel,
    tipo,
    url: typeof url === 'string' ? url : null,
    motivo: String(motivo ?? 'petición rechazada'),
  });
}

export function consumirAvisos() {
  const copia = avisos.splice(0, avisos.length);
  return copia;
}

export function avisosPendientes() {
  return [...avisos];
}

function grupoAplica(agente, reglas) {
  const buscado = String(agente ?? '').toLowerCase();
  return reglas.some((r) => {
    const ua = String(r.agente ?? '').toLowerCase();
    return ua === '*' || buscado.includes(ua) || ua.includes('tokentapas');
  });
}

function masLarga(rutas, ruta) {
  let mejor = null;
  for (const regla of rutas) {
    if (!regla.patron.test(ruta)) continue;
    if (!mejor || regla.patron.source.length > mejor.patron.source.length) mejor = regla;
  }
  return mejor;
}

export function valorarRobots(texto, ruta) {
  const lineas = String(texto ?? '').split(/\r?\n/);
  const grupos = [];
  let actual = null;

  for (const lineaBruta of lineas) {
    const linea = lineaBruta.replace(/#.*$/, '').trim();
    if (!linea) continue;
    const m = linea.match(/^([a-zA-Z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const clave = m[1].toLowerCase();
    const valor = m[2].trim();

    if (clave === 'user-agent') {
      if (!actual || actual.cerrado) {
        actual = { agentes: [], reglas: [], cerrado: false };
        grupos.push(actual);
      }
      actual.agentes.push(valor);
      continue;
    }
    if (!actual) continue;
    if (clave === 'disallow' || clave === 'allow') {
      actual.cerrado = true;
      if (!valor) {
        if (clave === 'disallow') actual.reglas.push({ tipo: 'allow', patron: /^.*$/ });
        continue;
      }
      actual.reglas.push({
        tipo: clave,
        patron: new RegExp(
          `^${valor
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*')
            .replace(/\\\$$/, '$')}`,
        ),
      });
    }
  }

  const aplicables = grupos.filter((g) => grupoAplica(UA, g.agentes));
  const reglas = aplicables.flatMap((g) => g.reglas);
  if (reglas.length === 0) return { permitido: true, regla: null };

  const allow = masLarga(reglas.filter((r) => r.tipo === 'allow'), ruta);
  const disallow = masLarga(reglas.filter((r) => r.tipo === 'disallow'), ruta);

  if (!disallow) return { permitido: true, regla: allow?.patron.source ?? null };
  if (!allow) return { permitido: false, regla: disallow.patron.source };
  if (allow.patron.source.length >= disallow.patron.source.length) {
    return { permitido: true, regla: allow.patron.source };
  }
  return { permitido: false, regla: disallow.patron.source };
}

async function leerRobots(u) {
  const origen = `${u.protocol}//${u.host}`;
  if (cacheRobots.has(origen)) return cacheRobots.get(origen);

  let promesa;
  try {
    // api.github.com limita a 60 peticiones por hora a quien llega sin
    // identificarse y, al pasarse, responde 403 también a robots.txt. Desde el
    // 20 dic 2026 eso dejaba sin Complementos ni Trucos de la gente. Con la
    // clave del propio repositorio (la misma que ya usan las demás peticiones
    // a la API) el límite es mucho mayor y robots.txt se lee bien.
    const cabeceras = { 'User-Agent': UA, Accept: 'text/plain, */*' };
    if (u.host === 'api.github.com' && process.env.GITHUB_TOKEN) {
      cabeceras.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const respuesta = await fetch(`${origen}/robots.txt`, {
      headers: cabeceras,
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });
    if (respuesta.status === 404) {
      promesa = { ok: true, texto: '', motivo: 'sin robots.txt (404): se permite' };
    } else if ((respuesta.status === 403 || respuesta.status === 429)
      && respuesta.headers.get('x-ratelimit-remaining') === '0') {
      // Límite de peticiones agotado: no es una prohibición, es «vuelve luego».
      // No se guarda en la caché para que el siguiente intento lo repita.
      return { ok: false, motivo: `límite de peticiones agotado en ${u.host} (se reintentará)` };
    } else if (respuesta.status === 401 || respuesta.status === 403) {
      promesa = { ok: false, motivo: `robots.txt respondió ${respuesta.status}: no se permite leer` };
    } else if (!respuesta.ok) {
      promesa = { ok: false, motivo: `robots.txt respondió ${respuesta.status}` };
    } else {
      promesa = { ok: true, texto: (await respuesta.text()).slice(0, 512000), motivo: null };
    }
  } catch (error) {
    promesa = { ok: false, motivo: `no se ha podido leer robots.txt (${error.message})` };
  }

  cacheRobots.set(origen, promesa);
  return promesa;
}

export async function comprobarRobots(url) {
  let u;
  try {
    u = new URL(String(url ?? '').trim());
  } catch {
    return { permitido: false, motivo: 'dirección no válida' };
  }
  if (u.pathname === '/robots.txt') return { permitido: true, motivo: null };

  const robots = await leerRobots(u);
  if (!robots.ok) return { permitido: false, motivo: robots.motivo };
  const resultado = valorarRobots(robots.texto, `${u.pathname}${u.search}`);
  return { permitido: resultado.permitido, motivo: resultado.permitido ? null : `robots.txt prohíbe ${u.pathname}`, regla: resultado.regla };
}

async function descargarSola(url, opciones, redirecciones = 0) {
  const respuesta = await fetch(url, {
    ...opciones,
    headers: { ...CABECERAS, ...(opciones.headers ?? {}) },
    redirect: 'manual',
    signal: AbortSignal.timeout(opciones.timeoutMs ?? 60000),
  });

  if ([301, 302, 303, 307, 308].includes(respuesta.status)) {
    const destino = respuesta.headers.get('location');
    if (!destino) {
      return { ok: false, estado: respuesta.status, motivo: 'redirección sin destino', texto: '' };
    }
    if (redirecciones >= MAX_REDIRECCIONES) {
      return { ok: false, estado: respuesta.status, motivo: 'demasiadas redirecciones', texto: '' };
    }
    const siguiente = new URL(destino, url).toString();
    const permiso = await comprobarDominio(siguiente);
    if (!permiso.permitido) {
      const motivo = `la redirección no está permitida: ${permiso.motivo} (${permiso.host ?? siguiente})`;
      apuntarAviso({ tipo: 'redireccion', url: siguiente, motivo });
      return {
        ok: false,
        estado: respuesta.status,
        motivo,
        texto: '',
        urlFinal: siguiente,
        rechazada: true,
        regla: permiso.regla,
      };
    }
    return descargarSola(siguiente, opciones, redirecciones + 1);
  }

  const tipo = respuesta.headers.get('content-type') ?? '';
  const retryAfter = respuesta.headers.get('retry-after');
  const longitud = Number(respuesta.headers.get('content-length') ?? 0);
  if (longitud > MAX_BYTES) {
    return { ok: false, estado: respuesta.status, motivo: `respuesta demasiado grande (${longitud} bytes)`, texto: '', retryAfter };
  }

  const buffer = Buffer.from(await respuesta.arrayBuffer());
  if (buffer.byteLength > MAX_BYTES) {
    return { ok: false, estado: respuesta.status, motivo: `respuesta demasiado grande (${buffer.byteLength} bytes)`, texto: '', retryAfter };
  }

  const texto = /text|json|xml|html|csv|plain/i.test(tipo) || !tipo
    ? buffer.toString('utf8')
    : '';
  return {
    ok: respuesta.ok,
    estado: respuesta.status,
    tipo,
    texto,
    buffer,
    retryAfter,
    urlFinal: respuesta.url || url,
    motivo: respuesta.ok ? null : `la fuente respondió ${respuesta.status}`,
  };
}

// Única excepción a robots.txt (revisión de Claude, 7 dic 2026): la API
// oficial de Wikidata para programas. Cualquier otra dirección respeta
// siempre robots.txt, aunque alguien pase sinRobots.
function esApiWikidata(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'www.wikidata.org' && u.pathname === '/w/api.php';
  } catch {
    return false;
  }
}

export async function pedir(url, opciones = {}) {
  const crudo = String(url ?? '').trim();
  const permiso = await comprobarDominio(crudo);
  if (!permiso.permitido) {
    const motivo = `${permiso.motivo} (${permiso.host ?? crudo})`;
    apuntarAviso({ tipo: 'dominio', url: crudo, motivo });
    return { ok: false, rechazada: true, regla: permiso.regla, motivo, texto: '', url: crudo };
  }

  // La API de Wikidata es el acceso oficial para programas; su robots.txt
  // está pensado para rastreadores de páginas. Solo se salta cuando el código
  // lo pide expresamente (sinRobots) y la lista blanca ya ha permitido la ruta.
  const robots = opciones.sinRobots === true && esApiWikidata(crudo)
    ? { permitido: true, motivo: null }
    : await comprobarRobots(crudo);
  if (!robots.permitido) {
    apuntarAviso({ tipo: 'robots', url: crudo, motivo: robots.motivo });
    return { ok: false, rechazada: true, regla: 'robots', motivo: robots.motivo, texto: '', url: crudo };
  }

  const clave = `${crudo}${opciones.sinRobots === true && esApiWikidata(crudo) ? '|sinRobots' : ''}`;
  if (!opciones.sinCache && cacheRespuestas.has(clave)) return cacheRespuestas.get(clave);

  let resultado;
  try {
    resultado = await descargarSola(crudo, opciones);
  } catch (error) {
    resultado = { ok: false, motivo: `no se ha podido descargar: ${error.message}`, texto: '', url: crudo };
  }

  const salida = { ...resultado, url: crudo };
  if (!opciones.sinCache) cacheRespuestas.set(clave, salida);
  return salida;
}

export async function pedirTexto(url, opciones = {}) {
  const r = await pedir(url, opciones);
  return r.ok && typeof r.texto === 'string' ? r.texto : null;
}

export async function pedirJson(url, opciones = {}) {
  const r = await pedir(url, opciones);
  if (!r.ok) return { ok: false, motivo: r.motivo, datos: null, respuesta: r };
  try {
    return { ok: true, datos: JSON.parse(r.texto.replace(/^\uFEFF/, '')), respuesta: r };
  } catch (error) {
    return { ok: false, motivo: `la respuesta no es JSON: ${error.message}`, datos: null, respuesta: r };
  }
}

export function limpiarCache() {
  cacheRespuestas.clear();
  cacheRobots.clear();
}
