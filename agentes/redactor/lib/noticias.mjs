import { cargarPagina } from '../../explorador/lib/paginas.mjs';
import {
  contarPalabras,
  diasEntre,
  enVentana,
  esFecha,
  esperar,
  limpiar,
  normalizarTexto,
  claveURL,
} from './comun.mjs';
import { esURLDeNovedad, hostsDe, reposDe, urlsDeNovedades } from './fuentes.mjs';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';

const DEBUG = process.env.REDACTOR_DEBUG === '1';

const MESES = {
  jan: 1, january: 1, ene: 1, enero: 1,
  feb: 2, february: 2, febrero: 2,
  mar: 3, march: 3, marzo: 3,
  apr: 4, april: 4, abr: 4, abril: 4,
  may: 5, mayo: 5,
  jun: 6, june: 6, junio: 6,
  jul: 7, july: 7, julio: 7,
  aug: 8, august: 8, ago: 8, agosto: 8,
  sep: 9, sept: 9, september: 9, septiembre: 9, set: 9,
  oct: 10, october: 10, octubre: 10,
  nov: 11, november: 11, noviembre: 11,
  dec: 12, december: 12, dic: 12, diciembre: 12,
};

const ETIQUETAS_NAV = new Set(
  [
    'products', 'solutions', 'pricing', 'company', 'research', 'blog', 'docs', 'about',
    'careers', 'get in touch', 'try', 'learn more', 'read more', 'view all', 'see all',
    'contact sales', 'log in', 'sign up', 'download', 'customers', 'partners', 'trust',
    'developers', 'support', 'security', 'news', 'announcements', 'features', 'api',
    'platform', 'overview', 'resources', 'community', 'account', 'menu', 'more',
    'productos', 'soluciones', 'precios', 'empresa', 'investigación', 'blog', 'docs',
    'acerca de', 'empleo', 'contacto', 'iniciar sesión', 'registrarse', 'descargar',
  ],
);

const PROHIBIDOS =
  /(?:\/tag\/|\/tags\/|\/category\/|\/categories\/|\/author\/|\/authors\/|\/page\/|\/search|\/login|\/signin|\/sign-in|\/signup|\/sign-up|\/register|\/pricing|\/privacy|\/terms|\/legal|\/cookies|\/careers|\/jobs|\/contact|\/about|\/docs|\/support|\/help|\/status|\/sitemap|\/rss|\/feed|\/download|\/account|\/billing|\/checkout|\/cart)/i;

function anioDeURL(url) {
  try {
    const m = new URL(url).pathname.match(/\/(20\d\d)(?:[/-]|$)/);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}

function fechaISO(anio, mes, dia) {
  const mm = String(mes).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  const fecha = `${anio}-${mm}-${dd}`;
  return esFecha(fecha) ? fecha : null;
}

export function parseFechaTexto(texto, anioPorDefecto = null) {
  const s = String(texto ?? '');
  if (!s.trim()) return null;

  let m = s.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m) return fechaISO(Number(m[1]), Number(m[2]), Number(m[3]));

  m = s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d{2})\b/);
  if (m) {
    const uno = Number(m[1]);
    const dos = Number(m[2]);
    if (uno > 12 && dos <= 12) return fechaISO(Number(m[3]), dos, uno);
    return fechaISO(Number(m[3]), dos, uno);
  }

  const meses = Object.keys(MESES).sort((a, b) => b.length - a.length).join('|');
  m = s.match(new RegExp(`\\b(${meses})\\.?\\s+(\\d{1,2})(?:,)?\\s+(20\\d{2})\\b`, 'i'));
  if (m) {
    const mes = MESES[m[1].toLowerCase()];
    if (mes) return fechaISO(Number(m[3]), mes, Number(m[2]));
  }

  m = s.match(new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+)?(${meses})\\.?,?\\s+(?:de\\s+)?(20\\d{2})\\b`, 'i'));
  if (m) {
    const mes = MESES[m[2].toLowerCase()];
    if (mes) return fechaISO(Number(m[3]), mes, Number(m[1]));
  }

  if (anioPorDefecto) {
    m = s.match(new RegExp(`\\b(${meses})\\.?\\s+(\\d{1,2})\\b`, 'i'));
    if (m) {
      const mes = MESES[m[1].toLowerCase()];
      if (mes) return fechaISO(Number(anioPorDefecto), mes, Number(m[2]));
    }
    m = s.match(new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+)?(${meses})\\b`, 'i'));
    if (m) {
      const mes = MESES[m[2].toLowerCase()];
      if (mes) return fechaISO(Number(anioPorDefecto), mes, Number(m[1]));
    }
  }

  return null;
}

function atributos(tag) {
  const salida = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*["']([^"']*)["']/g;
  let m;
  while ((m = re.exec(tag)) !== null) {
    salida[m[1].toLowerCase()] = m[2];
  }
  return salida;
}

function fechasJSONLD(valor, salida) {
  if (!valor) return;
  if (Array.isArray(valor)) {
    for (const v of valor) fechasJSONLD(v, salida);
    return;
  }
  if (typeof valor !== 'object') return;
  for (const [k, v] of Object.entries(valor)) {
    if (['datePublished', 'dateCreated', 'uploadDate', 'dateModified'].includes(k) && typeof v === 'string') {
      salida.push(v);
    } else {
      fechasJSONLD(v, salida);
    }
  }
}

export function extraerFecha(html, texto, url, pista = null) {
  const candidatos = [];

  if (html) {
    const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
    for (const tag of metas) {
      const a = atributos(tag);
      const nombre = String(a.property ?? a.name ?? a.itemprop ?? '').toLowerCase();
      if (!['article:published_time', 'datepublished', 'date', 'pubdate', 'publish-date', 'datecreated'].includes(nombre)) {
        continue;
      }
      if (a.content) candidatos.push(a.content);
    }

    const bloques = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const bloque of bloques) {
      try {
        const datos = JSON.parse(bloque[1]);
        const fechas = [];
        fechasJSONLD(datos, fechas);
        candidatos.push(...fechas);
      } catch {
        /* nada */
      }
    }

    for (const m of html.matchAll(/<time\b[^>]*datetime=["']([^"']+)["']/gi)) candidatos.push(m[1]);
  }

  if (pista) candidatos.push(pista);

  const anioURL = anioDeURL(url);
  const mURL = String(url ?? '').match(/\/(20\d\d)[/-](\d{1,2})[/-](\d{1,2})(?:\/|$)/);
  if (mURL) candidatos.push(fechaISO(Number(mURL[1]), Number(mURL[2]), Number(mURL[3])));

  const primeros = String(texto ?? '').slice(0, 8000);
  const deTexto = parseFechaTexto(primeros, anioURL);
  if (deTexto) candidatos.push(deTexto);

  for (const candidato of candidatos) {
    const fecha = parseFechaTexto(candidato, anioURL) ?? (esFecha(String(candidato).slice(0, 10)) ? String(candidato).slice(0, 10) : null);
    if (fecha) return fecha;
  }
  return null;
}

export function limpiarTextoEnlace(texto) {
  let t = String(texto ?? '').replace(/\s+/g, ' ').trim();
  t = t.replace(
    /^(?:News|Product|Company|Research|Announcements|Features|Open Source|API|Events|Solutions|Engineering|Policy|Science|Security|Intelligence Age|Global Affairs|AI Adoption|Applied AI|Report|Article|Blog)\s+/i,
    '',
  );
  t = t.replace(/^(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2},?\s+20\d{2}\s+/i, '');
  t = t.replace(/^\d{1,2}\s+(?:de\s+)?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?,?\s+(?:de\s+)?20\d{2}\s+/i, '');
  t = t.replace(/^\d{4}-\d{2}-\d{2}\s+/, '');
  t = t.replace(/\s+(?:Read post|Read article|Read more|Leer más|Ver más)$/i, '').trim();
  if (t.length > 190) {
    const corte = t.slice(0, 190);
    const punto = corte.lastIndexOf('. ');
    t = (punto > 70 ? corte.slice(0, punto + 1) : corte).trim();
  }
  return t;
}

function tituloGenerico(titulo) {
  return /^(news|blog|research|latest news|newsroom|qwen|kimi|mistral|ai at meta|microsoft copilot blog|deepseek \| research & news)$/i.test(
    String(titulo ?? '').trim(),
  );
}

export function limpiarTitulo(tituloPagina, textoEnlace, cfg) {
  const sitio = [
    'OpenAI', 'Anthropic', 'Google', 'Microsoft', 'Mistral AI', 'Mistral', 'Meta',
    'xAI', 'SpaceXSI', 'DeepSeek', 'Qwen', 'Moonshot AI', 'Kimi', 'AI at Meta',
    'Microsoft Copilot Blog', 'Google Blog',
  ].join('|');
  let t = String(tituloPagina ?? '').trim();
  t = t.replace(new RegExp(`\\s*[|\\\\\\-–—]\\s*(?:${sitio}).*$`, 'i'), '').trim();
  t = limpiarTextoEnlace(t);
  if (!t || tituloGenerico(t)) t = limpiarTextoEnlace(textoEnlace);
  if (!t) t = String(tituloPagina ?? '').trim();
  if (t.length > 160) {
    const corte = t.slice(0, 160);
    const punto = corte.lastIndexOf('. ');
    t = (punto > 60 ? corte.slice(0, punto + 1) : corte).trim();
  }
  return limpiar(t, 160);
}

function esNav(texto) {
  const t = normalizarTexto(texto);
  return !t || ETIQUETAS_NAV.has(t) || contarPalabras(t) <= 1;
}

export function candidatosDeListado(pagina, ia, cfg, urlListado, hoy = null) {
  const vistos = new Set();
  const salida = [];
  const anioHoy = hoy ? Number(hoy.slice(0, 4)) : new Date().getUTCFullYear();

  for (const enlace of pagina?.enlaces ?? []) {
    if (!enlace?.url || !enlace?.texto) continue;
    if (!esURLDeNovedad(enlace.url, ia, cfg)) continue;
    const url = claveURL(enlace.url);
    if (vistos.has(url) || url === claveURL(urlListado)) continue;
    let u;
    try {
      u = new URL(enlace.url);
    } catch {
      continue;
    }
    if (u.pathname === '/' || u.pathname === '') continue;
    if (PROHIBIDOS.test(u.pathname)) continue;

    const textoOriginal = String(enlace.texto ?? '').replace(/\s+/g, ' ').trim();
    const texto = limpiarTextoEnlace(textoOriginal);
    if (esNav(texto)) continue;

    let fechaPista = parseFechaTexto(textoOriginal, anioDeURL(enlace.url) ?? anioHoy);
    if (!fechaPista) {
      const m = u.pathname.match(/\/(20\d\d)[/-](\d{1,2})[/-](\d{1,2})(?:\/|$)/);
      if (m) fechaPista = fechaISO(Number(m[1]), Number(m[2]), Number(m[3]));
    }

    let puntos = 0;
    if (texto.length >= 20) puntos += 2;
    if (texto.length >= 40) puntos += 1;
    if (texto.length < 14) puntos -= 3;
    if (/\d{4}/.test(textoOriginal)) puntos += 1;
    if (/\/(20\d\d)[/-]\d{1,2}[/-]\d{1,2}(?:\/|$)/.test(u.pathname)) puntos += 3;
    if (/\/(news|blog|index|posts?|articles?|research)\/[^/]+/i.test(u.pathname)) puntos += 2;
    if (/\/(news|blog|research|products?)\/?$/i.test(u.pathname)) puntos -= 4;
    if (/\?/.test(u.search)) puntos -= 1;
    if (u.pathname.split('/').filter(Boolean).length >= 2) puntos += 1;

    if (fechaPista && hoy) {
      const dias = diasEntre(fechaPista, hoy);
      if (dias !== null && dias >= 0 && dias <= 2) puntos += 12;
      else if (dias !== null && dias >= 0 && dias <= 7) puntos += 3;
      else if (dias !== null && dias > 7) puntos -= 4;
      else if (dias !== null && dias < 0) puntos -= 6;
    }

    if (puntos < 2) continue;
    vistos.add(url);
    salida.push({ url: enlace.url, texto, textoOriginal, fechaPista, puntos });
  }

  return salida.sort((a, b) => b.puntos - a.puntos).slice(0, 20);
}

const cachePaginas = new Map();
let ultimoAcceso = 0;

export async function abrir(url) {
  const clave = claveURL(url);
  if (cachePaginas.has(clave)) return cachePaginas.get(clave);
  const desde = Date.now() - ultimoAcceso;
  if (desde < 1500) await esperar(1500 - desde);
  console.log(`  → ${url}`);
  const resultado = await cargarPagina(url);
  ultimoAcceso = Date.now();
  cachePaginas.set(clave, resultado);
  return resultado;
}

const cacheHtml = new Map();

export async function htmlDe(url) {
  const clave = claveURL(url);
  if (cacheHtml.has(clave)) return cacheHtml.get(clave);
  let html = null;
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(25000),
    });
    const tipo = r.headers.get('content-type') ?? '';
    if (r.ok && /html|xml|text/i.test(tipo)) html = await r.text();
  } catch {
    html = null;
  }
  cacheHtml.set(clave, html);
  return html;
}

export function clasificar({ titulo, texto }) {
  const t = normalizarTexto(`${titulo ?? ''} ${String(texto ?? '').slice(0, 4000)}`);
  const tituloN = normalizarTexto(titulo);

  if (
    /\b(trends?|how people shop|shopping|shoppers|shop|consumer|consumers|retail|holiday season)\b/.test(tituloN) &&
    !/\b(plan|pricing|price|subscription|discount|offer|free trial|model|feature|privacy)\b/.test(tituloN)
  ) {
    return 'otra';
  }

  if (
    /\b(price|pricing|precio|precios|cost|costs|subscription|suscripcion|tarifa)\b/.test(t) &&
    /\b(increase|increases|rise|rises|raise|raises|sube|suben|aumenta|aumentan|more expensive|price hike|subida)\b/.test(t)
  ) {
    return 'sube-precio';
  }

  if (
    /\b(price|pricing|precio|precios|cost|costs|subscription|suscripcion|tarifa)\b/.test(t) &&
    /\b(cut|cuts|lower|lowers|reduce|reduces|drop|drops|cheaper|baja|bajan|rebaja|price drop|mas barato)\b/.test(t)
  ) {
    return 'baja-precio';
  }

  const modeloTitulo = /\b(gpt|claude|gemini|grok|deepseek|mistral|llama|qwen|kimi)[\s-]?\d/.test(tituloN);
  const lanzamiento = /\b(introducing|launch|launches|launched|release|releases|released|preview|available now|now available|nuevo modelo|modelo nuevo|presenta|presentamos|lanzamiento)\b/.test(t);
  const modelo = /\b(model|modelo|gpt|claude|gemini|grok|deepseek|mistral|llama|qwen|kimi)\b/.test(t);
  if ((lanzamiento && modelo) || (modeloTitulo && /\b(new|nuevo|introducing|launch|release|preview)\b/.test(t))) {
    return 'modelo-nuevo';
  }

  if (
    /\b(plan|plans|tier|tiers|subscription|suscripcion|premium|plus|pro|max|ultra)\b/.test(t) &&
    /\b(new|adds?|introduces?|launch|available|cambia|nuevo|nueva|elimina|remove|removes|disappears?|desaparece)\b/.test(t)
  ) {
    return 'cambio-planes';
  }

  if (/\b(discount|discounts|% off|free trial|prueba gratis|promo|promotion|deal on|offer on|descuento|oferta|rebaja)\b/.test(t)) {
    return 'oferta';
  }

  if (/\b(free plan|free tier|plan gratis|free for everyone|free access|gratis|free usage|free version)\b/.test(t)) {
    return 'gratis';
  }

  if (/\b(privacy|privacidad|data policy|training data|entrena|rgpd|gdpr|data boundary|data protection)\b/.test(t)) {
    return 'privacidad';
  }

  if (/\b(feature|features|capability|capabilities|function|now you can|new way|update|improvement|tool|funcion|novedad|canvas|voice|image|video|agent|agents)\b/.test(t)) {
    return 'funcion-nueva';
  }

  return 'otra';
}

export function esRelevante({ titulo, texto, tipo }) {
  if (tipo === 'otra') return false;
  const t = normalizarTexto(`${titulo ?? ''} ${String(texto ?? '').slice(0, 3000)}`);
  const finanzas = /\b(ipo|initial public offering|funding|fundraising|raises?|series [a-z]|valuation|acquisition|acquires?|merger|partnership|partner network|investors?|revenue|earnings|stock|shares|hiring|careers|office|hub|government|lawsuit|regulation|politics|election)\b/.test(t);
  const producto = /\b(app|chat|assistant|model|modelo|copilot|gemini|gpt|claude|grok|deepseek|mistral|llama|qwen|kimi|feature|plan|price|pricing|subscription|free|privacy|data|api|tool|studio|canvas|search|image|video|voice|agent|agents)\b/.test(t);
  if (finanzas && !producto) return false;

  const compras = /\b(black friday|cyber monday|shopping|shoppers|how people shop|shop|trends?|retail|consumer|consumers|holiday season|gift guide|gifts)\b/.test(t);
  const productoReal = /\b(plan|planes|pricing|price change|subscription|suscripcion|new model|model launch|modelo nuevo|feature|funcion|privacy policy|politica de privacidad|free plan|plan gratis|app update|release|discount on|offer on|plus|pro|max|ultra|premium)\b/.test(t);
  if (compras && !productoReal) return false;
  if (tipo === 'funcion-nueva' && /\b(sdk|cli|changelog|pull request|repository|repo)\b/.test(t) && !/\b(chat|app|assistant|everyone|user|users|plan|precio|price)\b/.test(t)) {
    return false;
  }
  return true;
}

export async function recolectarBlog({ ia, cfg, hoy, deadline, limiteArticulos = 10, limiteItems = 3 }) {
  const fuentes = [];
  const items = [];

  for (const urlListado of urlsDeNovedades(cfg)) {
    if (Date.now() > deadline) break;
    const pagina = await abrir(urlListado);
    if (!pagina?.ok || !pagina.texto || pagina.texto.length < 200) {
      fuentes.push({
        tipo: 'blog',
        url: urlListado,
        ok: false,
        items: 0,
        motivo: pagina?.motivo ?? 'la página de novedades no se ha podido leer',
      });
      continue;
    }

    const candidatos = candidatosDeListado(pagina, ia, cfg, urlListado, hoy).slice(0, limiteArticulos);
    if (DEBUG) {
      console.log(`  [debug] ${urlListado}: ${candidatos.length} candidatos`);
      for (const c of candidatos.slice(0, 6)) console.log(`    [debug] ${c.puntos} ${c.url}`);
    }
    if (candidatos.length === 0) {
      fuentes.push({
        tipo: 'blog',
        url: urlListado,
        ok: true,
        items: 0,
        motivo: 'la página se ha leído, pero no tiene artículos que se puedan abrir',
      });
      continue;
    }

    const antes = items.length;
    for (const cand of candidatos) {
      if (Date.now() > deadline) break;
      const anio = anioDeURL(cand.url) ?? Number(hoy.slice(0, 4));
      const pista = cand.fechaPista ?? parseFechaTexto(cand.textoOriginal ?? cand.texto, anio);
      if (pista && !enVentana(pista, hoy, 2)) {
        if (DEBUG) console.log(`    [debug] fuera de plazo: ${pista} ${cand.url}`);
        continue;
      }

      const articulo = await abrir(cand.url);
      if (!articulo?.ok || !articulo.texto || articulo.texto.length < 250) {
        if (DEBUG) console.log(`    [debug] no se abre: ${cand.url}`);
        continue;
      }

      const html = await htmlDe(cand.url);
      const fecha = extraerFecha(html, articulo.texto, cand.url, pista);
      if (!fecha || !enVentana(fecha, hoy, 2)) {
        if (DEBUG) console.log(`    [debug] sin fecha válida (${fecha}): ${cand.url}`);
        continue;
      }

      const titulo = limpiarTitulo(articulo.titulo, cand.texto, cfg);
      if (!titulo) continue;

      const tipo = clasificar({ titulo, texto: articulo.texto });
      if (DEBUG) console.log(`    [debug] ${fecha} [${tipo}] ${titulo}`);
      if (!esRelevante({ titulo, texto: articulo.texto, tipo })) {
        if (DEBUG) console.log('    [debug] descartado por relevancia');
        continue;
      }

      const clave = `blog:${claveURL(cand.url)}`;
      if (items.some((i) => i.claveDedupe === clave)) continue;

      items.push({
        origen: 'blog',
        slug: ia.slug,
        nombre: ia.nombre,
        empresa: ia.empresa,
        orden: ia.orden ?? 99,
        tipo,
        fecha,
        titulo,
        urls: [cand.url],
        textoFuente: articulo.texto,
        contexto: `Artículo oficial de ${cfg?.nombre ?? ia.nombre} publicado el ${fecha}.`,
        datos: {
          articulo: { titulo, fecha, url: cand.url },
          empresa: ia.empresa,
        },
        claveDedupe: clave,
      });

      if (items.length - antes >= limiteItems) break;
    }

    fuentes.push({
      tipo: 'blog',
      url: urlListado,
      ok: true,
      items: items.length - antes,
      motivo: items.length - antes === 0 ? 'sin noticias de los últimos 2 días que merezcan la pena' : null,
    });
  }

  return { items, fuentes };
}

function esSoloVersion(texto) {
  return /^v?\d+(?:\.\d+){1,3}(?:[-+][a-z0-9.-]+)?$/i.test(String(texto ?? '').trim());
}

function primerTitulo(texto) {
  for (const linea of String(texto ?? '').split('\n')) {
    const t = linea.replace(/^#+\s*/, '').replace(/^[-*+]\s*/, '').trim();
    if (t.length > 8 && !/^https?:\/\//i.test(t)) return t;
  }
  return null;
}

function clasificarRelease({ tipoRepo, nombre, tag, texto }) {
  const bruto = String(texto ?? '');
  if (/\b(archival purposes|doi generation|archived release)\b/i.test(bruto)) return null;
  const t = normalizarTexto(`${nombre ?? ''} ${tag ?? ''} ${bruto.slice(0, 4000)}`);
  const modelo = /\b(model|modelo|gpt|claude|gemini|grok|deepseek|mistral|llama|qwen|kimi)\b/.test(t);
  const lanzamiento = /\b(introducing|launch|launches|launched|release|released|available|preview|new model|nuevo modelo)\b/.test(t);
  if (tipoRepo === 'modelo') {
    return modelo || lanzamiento ? 'modelo-nuevo' : null;
  }
  const cabecera = normalizarTexto(`${nombre ?? ''} ${tag ?? ''} ${String(texto ?? '').slice(0, 700)}`);
  const anuncioEnCabecera = /\b(introducing|launch|launches|launched|new model|nuevo modelo|now available|preview)\b/.test(cabecera);
  if (anuncioEnCabecera && /\b(model|modelo|gpt|claude|gemini|grok|deepseek|mistral|llama|qwen|kimi)\b/.test(cabecera)) {
    return 'modelo-nuevo';
  }
  return null;
}

export async function recolectarGithub({ ia, cfg, hoy, deadline, token }) {
  const fuentes = [];
  const items = [];
  const repos = reposDe(cfg);
  let bloqueado = false;

  for (const { repo, tipo } of repos) {
    if (Date.now() > deadline || bloqueado) break;
    const urlApi = `https://api.github.com/repos/${repo}/releases?per_page=10`;
    const cabeceras = {
      'User-Agent': 'TokenTapas-Redactor/1.0',
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) cabeceras.Authorization = `Bearer ${token}`;

    let respuesta;
    try {
      respuesta = await fetch(urlApi, { headers: cabeceras, signal: AbortSignal.timeout(30000) });
    } catch (error) {
      fuentes.push({
        tipo: 'github',
        url: `https://github.com/${repo}/releases`,
        ok: false,
        items: 0,
        motivo: `GitHub no ha respondido: ${error.message}`,
      });
      continue;
    }

    if (!respuesta.ok) {
      if (respuesta.status === 403 || respuesta.status === 429) bloqueado = true;
      fuentes.push({
        tipo: 'github',
        url: `https://github.com/${repo}/releases`,
        ok: false,
        items: 0,
        motivo: respuesta.status === 404 ? 'el repositorio no existe' : `GitHub respondió ${respuesta.status}`,
      });
      continue;
    }

    let releases;
    try {
      releases = await respuesta.json();
    } catch {
      fuentes.push({
        tipo: 'github',
        url: `https://github.com/${repo}/releases`,
        ok: false,
        items: 0,
        motivo: 'GitHub devolvió algo que no se puede leer',
      });
      continue;
    }

    const antes = items.length;
    let descartados = 0;
    for (const release of Array.isArray(releases) ? releases : []) {
      if (release?.draft || !release?.html_url) continue;
      const fecha = String(release?.published_at ?? '').slice(0, 10);
      if (!esFecha(fecha) || !enVentana(fecha, hoy, 2)) continue;

      const texto = [release?.name, release?.body].filter(Boolean).join('\n\n').trim();
      if (texto.length < 120) {
        descartados += 1;
        continue;
      }

      const tipoRelease = clasificarRelease({
        tipoRepo: tipo,
        nombre: release?.name,
        tag: release?.tag_name,
        texto,
      });
      if (!tipoRelease) {
        descartados += 1;
        continue;
      }

      const nombreRelease = limpiar(release?.name, 120);
      const titulo =
        nombreRelease && !esSoloVersion(nombreRelease)
          ? nombreRelease
          : primerTitulo(release?.body) ?? `${ia.nombre}: ${release?.tag_name ?? 'novedad'}`;

      items.push({
        origen: 'github',
        slug: ia.slug,
        nombre: ia.nombre,
        empresa: ia.empresa,
        orden: ia.orden ?? 99,
        tipo: tipoRelease,
        fecha,
        titulo,
        urls: [release.html_url],
        textoFuente: texto,
        contexto: `Lanzamiento oficial en GitHub de ${repo} (${ia.empresa}), publicado el ${fecha}.`,
        datos: {
          repo,
          tag: release.tag_name ?? null,
          publicado: fecha,
          tipo_repo: tipo,
        },
        claveDedupe: `github:${claveURL(release.html_url)}`,
      });
    }

    fuentes.push({
      tipo: 'github',
      url: `https://github.com/${repo}/releases`,
      ok: true,
      items: items.length - antes,
      motivo: items.length - antes === 0
        ? `${descartados} lanzamientos técnicos o antiguos, ninguno es una novedad de modelo`
        : null,
    });
  }

  if (bloqueado) {
    fuentes.push({
      tipo: 'github',
      url: 'https://api.github.com',
      ok: false,
      items: 0,
      motivo: 'GitHub ha limitado las peticiones; se deja para la próxima pasada',
    });
  }

  return { items, fuentes };
}
