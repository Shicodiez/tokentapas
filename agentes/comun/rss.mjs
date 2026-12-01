const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', middot: '·', ordm: 'º', ordf: 'ª',
  deg: '°', copy: '©', reg: '®', trade: '™', times: '×', euro: '€', pound: '£', yen: '¥',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•',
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
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|li|ul|ol|h[1-6]|tr|td|th|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  s = decodificar(s);
  return s
    .replace(/[ \t\u00a0\u200b]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

function etiqueta(xml, nombre) {
  const re = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, 'i');
  const m = re.exec(xml);
  return m ? m[1].trim() : '';
}

function atributo(xml, etiquetaNombre, atributoNombre) {
  const re = new RegExp(`<${etiquetaNombre}\\b([^>]*)>`, 'i');
  const m = re.exec(xml);
  if (!m) return '';
  const a = new RegExp(`${atributoNombre}\\s*=\\s*["']([^"']+)["']`, 'i').exec(m[1]);
  return a ? a[1].trim() : '';
}

function fechaISO(texto) {
  if (!texto) return null;
  const limpio = String(texto).trim();
  const m = limpio.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const fecha = new Date(limpio);
  if (!Number.isNaN(fecha.getTime())) return fecha.toISOString().slice(0, 10);
  return null;
}

export function parsearFeed(xml) {
  const contenido = String(xml ?? '').replace(/^\uFEFF/, '').trim();
  if (!contenido) return { formato: null, titulo: null, items: [] };

  const esAtom = /<feed\b/i.test(contenido) && /<entry\b/i.test(contenido);
  const bloques = [...contenido.matchAll(esAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi)].map(
    (m) => m[0],
  );

  const canal = esAtom ? (contenido.match(/<feed\b[\s\S]*?>/i)?.[0] ?? '') : (contenido.match(/<channel\b[\s\S]*?>/i)?.[0] ?? '');
  const tituloCanal = htmlATexto(etiqueta(contenido, 'title') || '');

  const items = [];
  for (const bloque of bloques) {
    const titulo = htmlATexto(etiqueta(bloque, 'title'));
    let enlace = '';
    if (esAtom) {
      enlace = atributo(bloque, 'link', 'href') || htmlATexto(etiqueta(bloque, 'link'));
    } else {
      enlace = htmlATexto(etiqueta(bloque, 'link'));
    }
    const guid = htmlATexto(etiqueta(bloque, 'guid') || etiqueta(bloque, 'id'));
    const fecha =
      fechaISO(etiqueta(bloque, 'pubDate')) ||
      fechaISO(etiqueta(bloque, 'published')) ||
      fechaISO(etiqueta(bloque, 'updated')) ||
      fechaISO(etiqueta(bloque, 'dc:date'));
    const bruto =
      etiqueta(bloque, 'content:encoded') ||
      etiqueta(bloque, 'content') ||
      etiqueta(bloque, 'description') ||
      etiqueta(bloque, 'summary');
    const texto = htmlATexto(bruto);
    if (!titulo && !texto) continue;
    items.push({
      titulo,
      enlace: enlace || guid || null,
      guid: guid || null,
      fecha,
      contenido: texto,
      crudo: bruto,
    });
  }

  return { formato: esAtom ? 'atom' : 'rss', titulo: tituloCanal, items };
}

export function buscarItem(feed, enlace) {
  if (!feed || !Array.isArray(feed.items)) return null;
  const objetivo = String(enlace ?? '').trim().replace(/\/+$/, '').toLowerCase();
  for (const item of feed.items) {
    const candidato = String(item.enlace ?? item.guid ?? '').trim().replace(/\/+$/, '').toLowerCase();
    if (candidato && candidato === objetivo) return item;
  }
  return null;
}

export function textoDeItem(item) {
  if (!item) return '';
  return [item.titulo, item.contenido].filter(Boolean).join('\n\n').trim();
}
