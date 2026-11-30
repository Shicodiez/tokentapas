const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';

const CABECERAS = {
  'User-Agent': UA,
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.6',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', middot: '·', ordm: 'º', ordf: 'ª',
  deg: '°', copy: '©', reg: '®', trade: '™', times: '×', shy: '', zwnj: '', zwj: '',
};

export function decodificar(texto) {
  return texto.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (todo, clave) => {
    if (clave[0] === '#') {
      const esHex = clave[1] === 'x' || clave[1] === 'X';
      const num = Number.parseInt(esHex ? clave.slice(2) : clave.slice(1), esHex ? 16 : 10);
      if (Number.isFinite(num) && num > 0 && num < 0x110000) {
        try {
          return String.fromCodePoint(num);
        } catch {
          return todo;
        }
      }
      return todo;
    }
    const valor = ENTIDADES[clave] ?? ENTIDADES[clave.toLowerCase()];
    return valor === undefined ? todo : valor;
  });
}

export function htmlATexto(html) {
  let s = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<template\b[\s\S]*?<\/template>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|li|ul|ol|h[1-6]|tr|td|th|header|footer|main|nav|aside|figcaption|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  s = decodificar(s);
  s = s
    .split('\n')
    .map((linea) => linea.replace(/[ \t\u00a0\u200b]+/g, ' ').trim())
    .filter((linea) => linea.length > 0)
    .join('\n');

  const vistas = new Set();
  s = s
    .split('\n')
    .filter((linea) => {
      if (linea.length > 60) return true;
      if (vistas.has(linea)) return false;
      vistas.add(linea);
      return true;
    })
    .join('\n');

  return s.replace(/\n{3,}/g, '\n\n').trim();
}

export function extraerEnlaces(html, base) {
  const enlaces = [];
  const re = /<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[1].trim();
    if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    let url;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    url.hash = '';
    const texto = decodificar(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    enlaces.push({ url: url.toString(), texto });
  }
  return enlaces;
}

export function hostPermitido(url, hosts) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return false;
  }
  return (hosts ?? []).some((h) => {
    const limpio = String(h).toLowerCase().replace(/^www\./, '');
    return host === limpio || host.endsWith('.' + limpio);
  });
}

async function intentarPaisEspana(pagina) {
  const selects = pagina.locator('select');
  const total = await selects.count().catch(() => 0);

  for (let i = 0; i < total; i += 1) {
    const select = selects.nth(i);
    const valor = await select
      .evaluate((el) => {
        const opcion = [...el.options].find(
          (o) => /^(ES|ESP)$/i.test(o.value) || /^(españa|spain)$/i.test(o.textContent.trim()),
        );
        return opcion ? opcion.value : null;
      })
      .catch(() => null);

    if (!valor) continue;

    const ok = await select
      .selectOption(valor, { force: true, timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    if (ok) return true;
  }

  return false;
}

async function intentarMonedaEuros(pagina) {
  const botones = pagina
    .locator('button, [role="button"], [role="tab"], [role="radio"]')
    .filter({ hasText: /^EUR(\s*\(€\))?$/ });
  const total = await botones.count().catch(() => 0);

  let pulsados = 0;
  for (let i = 0; i < Math.min(total, 3); i += 1) {
    const ok = await botones
      .nth(i)
      .click({ timeout: 4000, force: true })
      .then(() => true)
      .catch(() => false);
    if (ok) pulsados += 1;
  }

  return pulsados;
}

let navegador = null;
let avisoNavegador = false;

async function obtenerNavegador() {
  if (navegador) return navegador;
  try {
    const { chromium } = await import('playwright');
    navegador = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    return navegador;
  } catch (error) {
    if (!avisoNavegador) {
      avisoNavegador = true;
      console.warn('[explorador] No hay navegador (Playwright):', error.message);
    }
    return null;
  }
}

export async function cerrarNavegador() {
  if (!navegador) return;
  const n = navegador;
  navegador = null;
  try {
    await n.close();
  } catch {
    /* nada */
  }
}

async function conNavegador(url) {
  const n = await obtenerNavegador();
  if (!n) return null;

  let contexto;
  try {
    contexto = await n.newContext({
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
      userAgent: UA,
      viewport: { width: 1366, height: 900 },
      extraHTTPHeaders: { 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.6' },
    });
    const pagina = await contexto.newPage();
    await pagina.route('**/*', (ruta) => {
      const tipo = ruta.request().resourceType();
      if (tipo === 'image' || tipo === 'media') return ruta.abort();
      return ruta.continue();
    });

    const respuesta = await pagina.goto(url, { waitUntil: 'domcontentloaded', timeout: 35000 });
    const estado = respuesta ? respuesta.status() : null;
    await pagina.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    await pagina.waitForTimeout(3000);

    await pagina
      .evaluate(async () => {
        const alto = Math.min(document.body ? document.body.scrollHeight : 0, 30000);
        for (let y = 0; y < alto; y += 900) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
      })
      .catch(() => {});

    await pagina.waitForTimeout(1200);

    await pagina
      .evaluate(() => {
        const re =
          /^(aceptar todo|aceptar todas( las cookies)?|aceptar|accept all( cookies)?|allow all|alle akzeptieren|tout accepter|accetta tutto)$/i;
        for (const b of document.querySelectorAll('button, [role="button"]')) {
          const t = (b.textContent || '').replace(/\s+/g, ' ').trim();
          if (re.test(t)) {
            b.click();
            return;
          }
        }
      })
      .catch(() => {});

    await pagina.waitForLoadState('load', { timeout: 8000 }).catch(() => {});
    await pagina.waitForTimeout(1000);

    const paisCambiado = await intentarPaisEspana(pagina);
    if (paisCambiado) await pagina.waitForTimeout(1500);
    if (process.env.EXPLORADOR_DEBUG) console.log('[dbg] pais cambiado:', paisCambiado);

    const hayPreciosEnEuros = () =>
      pagina
        .evaluate(() => /\d[\d.,\s]*\s?€|€\s?\d/.test(document.body ? document.body.innerText : ''))
        .catch(() => false);

    for (let intento = 0; intento < 4; intento += 1) {
      const hay = await hayPreciosEnEuros();
      if (process.env.EXPLORADOR_DEBUG) console.log(`[dbg] intento ${intento}: hay euros = ${hay}`);
      if (hay) break;
      const pulsados = await intentarMonedaEuros(pagina);
      if (process.env.EXPLORADOR_DEBUG) console.log(`[dbg] intento ${intento}: pulsados = ${pulsados}`);
      await pagina.waitForTimeout(1800);
      if (pulsados === 0) break;
    }

    await pagina.waitForTimeout(1000);

    const texto = await pagina.evaluate(() => (document.body ? document.body.innerText : ''));
    const html = await pagina.content();
    const base = pagina.url();
    const titulo = await pagina.title();

    return {
      url,
      ok: true,
      metodo: 'navegador',
      estado,
      titulo,
      texto: String(texto ?? '').trim(),
      enlaces: extraerEnlaces(html, base),
    };
  } catch (error) {
    return { url, ok: false, metodo: 'navegador', motivo: error.message, enlaces: [], texto: '' };
  } finally {
    if (contexto) await contexto.close().catch(() => {});
  }
}

async function conFetch(url) {
  try {
    const respuesta = await fetch(url, {
      redirect: 'follow',
      headers: CABECERAS,
      signal: AbortSignal.timeout(30000),
    });
    const tipo = respuesta.headers.get('content-type') ?? '';
    const html = await respuesta.text();

    if (!respuesta.ok) {
      return {
        url,
        ok: false,
        metodo: 'fetch',
        estado: respuesta.status,
        motivo: `La página respondió ${respuesta.status}`,
        html,
        texto: '',
        enlaces: [],
      };
    }
    if (!/html|xml|text/i.test(tipo)) {
      return { url, ok: false, metodo: 'fetch', estado: respuesta.status, motivo: `No es una página (${tipo})`, texto: '', enlaces: [] };
    }

    const texto = htmlATexto(html);
    const titulo = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();
    return {
      url,
      ok: true,
      metodo: 'fetch',
      estado: respuesta.status,
      titulo: decodificar(titulo),
      texto,
      enlaces: extraerEnlaces(html, url),
    };
  } catch (error) {
    return { url, ok: false, metodo: 'fetch', motivo: error.message, texto: '', enlaces: [] };
  }
}

export async function cargarPagina(url) {
  const conNav = await conNavegador(url);

  if (conNav && conNav.ok && conNav.texto.length >= 250) return conNav;

  const fetched = await conFetch(url);

  if (fetched.ok) {
    if (conNav && !conNav.ok && !fetched.motivo) fetched.motivo = conNav.motivo;
    return fetched;
  }

  if (conNav) return { ...conNav, motivo: fetched.motivo ?? conNav.motivo };
  return fetched;
}
