import { corto, decodificarHtml } from './comun.mjs';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';

const PAGINAS = ['/', '/ias/', '/novedades/', '/tematicas/', '/guias/', '/legal/privacidad/'];
const MAX_ENLACES = 40;
const MAX_SITEMAP = 40;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function pedir(url) {
  try {
    const respuesta = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(25000),
    });
    const texto = await respuesta.text();
    return { ok: respuesta.ok, estado: respuesta.status, texto, url: respuesta.url };
  } catch (error) {
    return { ok: false, estado: null, texto: '', url, error: error.message };
  }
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
    if (salida.size >= MAX_ENLACES) break;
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

export async function revisarSeo({ base = 'https://tokentapas.pages.dev' } = {}) {
  const host = new URL(base).hostname;
  const problemas = [];
  const paginas = [];
  const htmls = new Map();

  for (const ruta of PAGINAS) {
    const url = new URL(ruta, base).toString();
    const r = await pedir(url);
    await esperar(150);
    const html = r.texto;
    htmls.set(url, html);
    const titulo = tituloDe(html);
    const descripcion = descripcionDe(html);
    const fallos = [];
    if (!r.ok) fallos.push(`la página responde ${r.estado ?? r.error}`);
    if (!titulo) fallos.push('no tiene título');
    else if (titulo.length > 70) fallos.push('el título es demasiado largo');
    if (!descripcion) fallos.push('no tiene descripción para buscadores');
    else if (descripcion.length < 50) fallos.push('la descripción es demasiado corta');
    else if (descripcion.length > 175) fallos.push('la descripción es demasiado larga');
    paginas.push({ ruta, estado: r.estado, titulo, descripcion, problemas: fallos });
    for (const fallo of fallos) problemas.push(`${ruta}: ${fallo}`);
  }

  const enlaces = new Set();
  for (const [url, html] of htmls) {
    for (const enlace of enlacesInternos(html, url, host)) enlaces.add(enlace);
  }
  const listaEnlaces = [...enlaces].slice(0, MAX_ENLACES);
  const rotos = [];
  for (const url of listaEnlaces) {
    const r = await pedir(url);
    await esperar(120);
    if (!r.ok) rotos.push({ url, estado: r.estado, motivo: r.error ?? `responde ${r.estado}` });
  }
  if (rotos.length > 0) problemas.push(`${rotos.length} ${rotos.length === 1 ? 'enlace roto' : 'enlaces rotos'} dentro de la web`);

  const sitemapUrl = new URL('/sitemap.xml', base).toString();
  const sitemapResp = await pedir(sitemapUrl);
  const urlsSitemap = urlsDelSitemap(sitemapResp.texto, base).slice(0, MAX_SITEMAP);
  const sitemapRotas = [];
  if (!sitemapResp.ok) {
    problemas.push('el sitemap no responde');
  } else if (urlsSitemap.length === 0) {
    problemas.push('el sitemap no tiene direcciones');
  } else {
    for (const url of urlsSitemap) {
      const r = await pedir(url);
      await esperar(100);
      if (!r.ok) sitemapRotas.push({ url, estado: r.estado, motivo: r.error ?? `responde ${r.estado}` });
    }
    if (sitemapRotas.length > 0) {
      problemas.push(`${sitemapRotas.length} ${sitemapRotas.length === 1 ? 'dirección del sitemap no responde' : 'direcciones del sitemap no responden'}`);
    }
  }

  const robotsUrl = new URL('/robots.txt', base).toString();
  const robotsResp = await pedir(robotsUrl);
  const robotsTexto = String(robotsResp.texto ?? '');
  const robotsOk = robotsResp.ok && /user-agent\s*:/i.test(robotsTexto);
  const robotsSitemap = /sitemap\s*:/i.test(robotsTexto);
  if (!robotsOk) problemas.push('robots.txt no responde o no parece válido');
  else if (!robotsSitemap) problemas.push('robots.txt no menciona el sitemap');

  return {
    base,
    paginas,
    enlaces: { revisados: listaEnlaces.length, rotos },
    sitemap: {
      ok: sitemapResp.ok,
      urls: urlsSitemap.length,
      revisadas: urlsSitemap.length,
      rotas: sitemapRotas,
    },
    robots: { ok: robotsOk, menciona_sitemap: robotsSitemap },
    problemas: problemas.slice(0, 20),
    ok: problemas.length === 0,
  };
}
