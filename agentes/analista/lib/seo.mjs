// Revisión SEO del Analista (Claude, 23 dic 2026).
// Desde el 21 dic, Cloudflare pide a los robots una comprobación («Just a moment...», 403) y el
// Analista tomaba esa pantalla por nuestras páginas. No se rodea ni se baja esa seguridad:
//   1. Títulos, descripciones, enlaces y sitemap se miran en la web recién compilada (`dist/`).
//   2. Si Google puede entrar lo dice Google (Inspección de URLs de Search Console).
//   3. A la web publicada se le hace UNA visita, identificándose, para saber si contesta.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { corto, decodificarHtml, existe } from './comun.mjs';

const UA = 'TokenTapas-Analista/1.0 (https://tokentapas.com; tokentapas@gmail.com)';

const PAGINAS = ['/', '/ias/', '/novedades/', '/tematicas/', '/guias/', '/legal/privacidad/'];
const PAGINAS_GOOGLE = ['/', '/ias/', '/novedades/', '/guias/'];
const ENDPOINT_INSPECCION = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';

function absolutizar(url, base) {
  try {
    const u = new URL(url, base);
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

function esInterno(url, host) {
  try {
    return new URL(url).hostname.replace(/^www\./, '') === host.replace(/^www\./, '');
  } catch {
    return false;
  }
}

function esRecurso(url) {
  return /\.(?:png|jpe?g|gif|webp|svg|ico|css|js|mjs|json|xml|txt|woff2?|ttf|otf|pdf)(?:\?|$)/i.test(url);
}

// Dirección de la web -> archivo de `dist/`. null si se sale de la carpeta.
export function archivoDeUrl(url, dist) {
  let ruta;
  try {
    ruta = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
  const raiz = path.resolve(dist);
  const destino = path.resolve(raiz, `.${ruta.endsWith('/') ? `${ruta}index.html` : ruta}`);
  return destino === raiz || destino.startsWith(raiz + path.sep) ? destino : null;
}

async function leerDeDist(url, dist) {
  const archivo = archivoDeUrl(url, dist);
  if (!archivo) return { ok: false, texto: '' };
  // Cloudflare Pages sirve /pagina, /pagina.html y /pagina/index.html.
  const candidatos = path.extname(archivo) ? [archivo] : [`${archivo}.html`, path.join(archivo, 'index.html')];
  for (const candidato of candidatos) {
    try {
      return { ok: true, texto: await readFile(candidato, 'utf8') };
    } catch {
      /* se prueba el siguiente */
    }
  }
  return { ok: false, texto: '' };
}

// Una sola visita a la portada publicada. Que pida la comprobación antirrobots NO es un fallo.
export async function mirarPuerta({ base, fetchImpl = fetch }) {
  try {
    const r = await fetchImpl(new URL('/', base).toString(), {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(25000),
    });
    const texto = await r.text();
    const comprobacion =
      r.headers.get('cf-mitigated') === 'challenge' || (r.status === 403 && /just a moment/i.test(texto));
    if (comprobacion) return { estado: 'antirrobots', http: r.status };
    return { estado: r.ok ? 'abierta' : 'fallo', http: r.status };
  } catch (error) {
    return { estado: 'fallo', http: null, motivo: corto(error.message, 160) };
  }
}

const FALLOS_GOOGLE = {
  ACCESS_FORBIDDEN: 'recibe un 403',
  ACCESS_DENIED: 'recibe un 401',
  BLOCKED_4XX: 'recibe un error 4xx',
  BLOCKED_ROBOTS_TXT: 'está bloqueado por robots.txt',
  NOT_FOUND: 'recibe un 404',
  SOFT_404: 'la ve como página vacía',
  SERVER_ERROR: 'recibe un error del servidor',
  REDIRECT_ERROR: 'se pierde en una redirección',
};

// Lo que vio Google la última vez que pasó por nuestras páginas principales.
export async function preguntarAGoogle({ token, sitio, base, fetchImpl = fetch } = {}) {
  if (!token) return { estado: 'sin-acceso', paginas: [] };
  const paginas = [];
  let motivo = null;
  for (const ruta of PAGINAS_GOOGLE) {
    try {
      const r = await fetchImpl(ENDPOINT_INSPECCION, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspectionUrl: new URL(ruta, base).toString(), siteUrl: sitio, languageCode: 'es' }),
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) {
        motivo = `Search Console responde ${r.status}`;
        if (r.status === 401 || r.status === 403) break;
        continue;
      }
      const dato = (await r.json())?.inspectionResult?.indexStatusResult ?? {};
      paginas.push({
        ruta,
        entra: dato.pageFetchState === 'SUCCESSFUL' ? true : FALLOS_GOOGLE[dato.pageFetchState] ? false : null,
        resultado: dato.pageFetchState ?? null,
        ultima_visita: dato.lastCrawlTime ? String(dato.lastCrawlTime).slice(0, 10) : null,
        situacion: dato.coverageState ?? null,
      });
    } catch (error) {
      motivo = corto(error.message, 160);
    }
  }
  return { estado: paginas.length > 0 ? 'ok' : 'sin-datos', ...(motivo ? { motivo } : {}), paginas };
}

export function tituloDe(html) {
  const m = String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? corto(decodificarHtml(m[1].replace(/<[^>]+>/g, ' ')), 200) : null;
}

export function descripcionDe(html) {
  const s = String(html ?? '');
  const metas = [...s.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  for (const tag of metas) {
    const attrs = {};
    for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*["']([^"']*)["']/g)) {
      attrs[m[1].toLowerCase()] = m[2];
    }
    if (String(attrs.name ?? '').toLowerCase() === 'description' && attrs.content) {
      return corto(decodificarHtml(attrs.content), 300);
    }
  }
  return null;
}

function enlacesInternos(html, base, host) {
  const salida = new Set();
  const re = /<a\b[^>]*?href\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(String(html ?? ''))) !== null) {
    const href = m[1].trim();
    if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    const url = absolutizar(href, base);
    if (!url || !esInterno(url, host) || esRecurso(url)) continue;
    salida.add(url);
  }
  return [...salida];
}

export function urlsDelSitemap(xml, basePublicada) {
  const locs = [...String(xml ?? '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decodificarHtml(m[1].trim()));
  return locs.map((loc) => {
    if (!/^https?:\/\//i.test(loc)) return absolutizar(loc, basePublicada) ?? loc;
    try {
      const u = new URL(loc);
      if (/^tokentapas\.(?:com|es)$/i.test(u.hostname)) {
        const publicado = new URL(basePublicada);
        u.protocol = publicado.protocol;
        u.host = publicado.host;
      }
      return u.toString();
    } catch {
      return loc;
    }
  });
}

export async function revisarSeo({
  base = 'https://tokentapas.com',
  dist,
  tokenGoogle = null,
  sitioGoogle = null,
  fetchImpl = fetch,
} = {}) {
  const host = new URL(base).hostname;
  const problemas = [];
  const paginas = [];
  const htmls = new Map();

  const puerta = await mirarPuerta({ base, fetchImpl });
  if (puerta.estado === 'fallo') {
    problemas.push(`la web publicada no contesta bien (${puerta.http ?? puerta.motivo})`);
  }
  const google = await preguntarAGoogle({ token: tokenGoogle, sitio: sitioGoogle, base, fetchImpl });
  for (const p of google.paginas.filter((x) => x.entra === false)) {
    problemas.push(`${p.ruta}: Google ${FALLOS_GOOGLE[p.resultado]} (última visita: ${p.ultima_visita ?? 'sin fecha'})`);
  }

  // Sin la web compilada no se inventa nada: se dice que no se ha podido mirar.
  if (!dist || !(await existe(path.join(dist, 'index.html')))) {
    problemas.push('esta semana no se han podido revisar las páginas: la web no se ha compilado');
    return {
      base,
      paginas,
      enlaces: { revisados: 0, rotos: [] },
      sitemap: null,
      robots: null,
      puerta,
      google,
      problemas,
      ok: false,
    };
  }

  for (const ruta of PAGINAS) {
    const url = new URL(ruta, base).toString();
    const r = await leerDeDist(url, dist);
    const html = r.texto;
    htmls.set(url, html);
    const titulo = tituloDe(html);
    const descripcion = descripcionDe(html);
    const fallos = [];
    if (!r.ok) {
      fallos.push('la página no existe');
    } else {
      if (!titulo) fallos.push('no tiene título');
      else if (titulo.length > 70) fallos.push('el título es demasiado largo');
      if (!descripcion) fallos.push('no tiene descripción para buscadores');
      else if (descripcion.length < 50) fallos.push('la descripción es demasiado corta');
      else if (descripcion.length > 175) fallos.push('la descripción es demasiado larga');
    }
    paginas.push({ ruta, estado: r.ok ? 200 : 404, titulo, descripcion, problemas: fallos });
    for (const fallo of fallos) problemas.push(`${ruta}: ${fallo}`);
  }

  const enlaces = new Set();
  for (const [url, html] of htmls) {
    for (const enlace of enlacesInternos(html, url, host)) enlaces.add(enlace);
  }
  const faltan = async (urls) => {
    const lista = [];
    for (const url of urls) {
      if (!(await leerDeDist(url, dist)).ok) lista.push({ url, estado: 404, motivo: 'la página no existe' });
    }
    return lista;
  };
  const rotos = await faltan(enlaces);
  if (rotos.length > 0) problemas.push(`${rotos.length} ${rotos.length === 1 ? 'enlace roto' : 'enlaces rotos'} dentro de la web`);

  const sitemapResp = await leerDeDist(new URL('/sitemap.xml', base).toString(), dist);
  const urlsSitemap = urlsDelSitemap(sitemapResp.texto, base);
  const sitemapRotas = await faltan(urlsSitemap);
  if (!sitemapResp.ok) problemas.push('no hay sitemap');
  else if (urlsSitemap.length === 0) problemas.push('el sitemap no tiene direcciones');
  else if (sitemapRotas.length > 0) {
    problemas.push(`${sitemapRotas.length} ${sitemapRotas.length === 1 ? 'dirección del sitemap no existe' : 'direcciones del sitemap no existen'}`);
  }

  const robotsResp = await leerDeDist(new URL('/robots.txt', base).toString(), dist);
  const robotsOk = robotsResp.ok && /user-agent\s*:/i.test(robotsResp.texto);
  const robotsSitemap = /sitemap\s*:/i.test(robotsResp.texto);
  if (!robotsOk) problemas.push('robots.txt no existe o no parece válido');
  else if (!robotsSitemap) problemas.push('robots.txt no menciona el sitemap');

  return {
    base,
    paginas,
    enlaces: { revisados: enlaces.size, rotos: rotos.slice(0, 40) },
    sitemap: {
      ok: sitemapResp.ok,
      urls: urlsSitemap.length,
      revisadas: urlsSitemap.length,
      rotas: sitemapRotas.slice(0, 40),
    },
    robots: { ok: robotsOk, menciona_sitemap: robotsSitemap },
    puerta,
    google,
    problemas: problemas.slice(0, 20),
    ok: problemas.length === 0,
  };
}
