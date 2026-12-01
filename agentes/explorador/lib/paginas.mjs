import { pedir } from '../../comun/red.mjs';

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', middot: '·', ordm: 'º', ordf: 'ª',
  deg: '°', copy: '©', reg: '®', trade: '™', times: '×', shy: '', zwnj: '', zwj: '',
};

export function decodificar(texto) {
  return String(texto ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (todo, clave) => {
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
  let s = String(html ?? '')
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
  while ((m = re.exec(String(html ?? ''))) !== null) {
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

export async function cargarPagina(url) {
  const r = await pedir(url, { timeoutMs: 45000 });
  if (!r.ok) {
    return {
      url,
      ok: false,
      metodo: 'fetch',
      estado: r.estado ?? null,
      motivo: r.motivo ?? 'No se pudo abrir',
      texto: '',
      enlaces: [],
    };
  }
  const html = String(r.texto ?? '');
  const texto = htmlATexto(html);
  const titulo = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();
  return {
    url,
    ok: true,
    metodo: 'fetch',
    estado: r.estado ?? null,
    titulo: decodificar(titulo),
    texto,
    enlaces: extraerEnlaces(html, url),
  };
}

export async function cerrarNavegador() {
  /* Ya no se usa navegador: todas las peticiones pasan por la lista blanca. */
}
