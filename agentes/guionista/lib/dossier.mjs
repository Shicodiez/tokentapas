// Dossier del Guionista (bloque 5, 16 dic 2026).
// Lee las páginas propias ya compiladas en dist/ (con SIN_IMAGENES=1) y la
// ayuda oficial de Google que el tema indique. De aquí salen todos los datos:
// el Guionista no puede usar otra cosa.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pedir } from '../../comun/red.mjs';

const HOSTS_NO_OFICIALES = new Set([
  'huggingface.co',
  'us.aws.cdn.hf.co',
  'epoch.ai',
  'openrouter.ai',
  'models.dev',
  'tokentapas.com',
  'www.tokentapas.com',
]);

const MESES = {
  enero: '01',
  febrero: '02',
  marzo: '03',
  abril: '04',
  mayo: '05',
  junio: '06',
  julio: '07',
  agosto: '08',
  septiembre: '09',
  setiembre: '09',
  octubre: '10',
  noviembre: '11',
  diciembre: '12',
};

const ENTIDADES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ordm: 'º',
  ordf: 'ª',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  laquo: '«',
  raquo: '»',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  uuml: 'ü',
};

export function decodificarEntidades(texto) {
  return String(texto ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (todo, clave) => {
    if (clave[0] === '#') {
      const n = clave[1].toLowerCase() === 'x' ? parseInt(clave.slice(2), 16) : parseInt(clave.slice(1), 10);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : todo;
    }
    return ENTIDADES[clave] ?? ENTIDADES[clave.toLowerCase()] ?? todo;
  });
}

export function htmlATexto(html) {
  let t = String(html ?? '');
  t = t.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ');
  t = t.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
  t = t.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ');
  t = t.replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ');
  t = t.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ');
  t = t.replace(/<!--[\s\S]*?-->/g, ' ');
  t = t.replace(/<\/?(?:p|div|section|article|li|ul|ol|h[1-6]|tr|td|th|table|thead|tbody|blockquote|pre|br|hr|header|footer|main|aside|figcaption|figure)\b[^>]*>/gi, '\n');
  t = t.replace(/<[^>]+>/g, ' ');
  t = decodificarEntidades(t);
  return t
    .split(/\r?\n/)
    .map((linea) => linea.replace(/[ \t\f\v\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const VACIOS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);

export function extraerElementoPorId(html, id) {
  const fuente = String(html ?? '');
  const buscado = String(id ?? '').trim();
  if (!buscado) return null;
  const escapado = buscado.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const apertura = new RegExp(`<([a-zA-Z][a-zA-Z0-9:-]*)\\b[^>]*\\bid\\s*=\\s*(["'])${escapado}\\2[^>]*>`, 'i');
  const m = apertura.exec(fuente);
  if (!m) return null;
  const etiqueta = m[1].toLowerCase();
  const inicio = m.index;
  if (VACIOS.has(etiqueta) || /\/>\s*$/.test(m[0])) return m[0];
  const re = new RegExp(`<\\/?${etiqueta}\\b[^>]*>`, 'gi');
  re.lastIndex = inicio + m[0].length;
  let nivel = 1;
  let cierre = fuente.length;
  let t;
  while ((t = re.exec(fuente)) !== null) {
    if (t[0].startsWith('</')) nivel -= 1;
    else if (!/\/>\s*$/.test(t[0])) nivel += 1;
    if (nivel === 0) {
      cierre = t.index + t[0].length;
      break;
    }
  }
  return fuente.slice(inicio, cierre);
}

export function extraerMain(html) {
  const fuente = String(html ?? '');
  const m = fuente.match(/<main\b[^>]*>[\s\S]*?<\/main>/i);
  if (m) return m[0];
  const body = fuente.match(/<body\b[^>]*>[\s\S]*?<\/body>/i);
  if (body) return body[0];
  return fuente;
}

export function fechaSpanishAIso(texto) {
  const m = String(texto ?? '').match(/(\d{1,2})\s+de\s+([a-záéíóúñ]+)\s+de\s+(\d{4})/i);
  if (!m) return null;
  const mes = MESES[m[2].toLowerCase()];
  if (!mes) return null;
  const dia = m[1].padStart(2, '0');
  const iso = `${m[3]}-${mes}-${dia}`;
  const comprobacion = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(comprobacion.getTime()) || comprobacion.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

export function fechasDeTexto(texto) {
  const fechas = new Set();
  const t = String(texto ?? '');
  const re = /(?:comprobados?|mirado|le[ií]do|b[uú]squeda|actualizado|revisado|datos)\s+(?:el|del)?\s*(\d{1,2}\s+de\s+[a-záéíóúñ]+\s+de\s+\d{4})/gi;
  let m;
  while ((m = re.exec(t)) !== null) {
    const iso = fechaSpanishAIso(m[1]);
    if (iso) fechas.add(iso);
  }
  if (fechas.size === 0) {
    const reTodas = /(\d{1,2}\s+de\s+[a-záéíóúñ]+\s+de\s+\d{4})/gi;
    while ((m = reTodas.exec(t)) !== null) {
      const iso = fechaSpanishAIso(m[1]);
      if (iso) fechas.add(iso);
    }
  }
  return [...fechas].sort();
}

export function extraerEnlaces(html, base = 'https://tokentapas.com') {
  const enlaces = [];
  const t = String(html ?? '');
  for (const m of t.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const href = decodificarEntidades(m[1]).trim();
    if (!href || href.startsWith('#') || /^(?:mailto|tel|javascript):/i.test(href)) continue;
    try {
      const u = new URL(href, base);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = '';
      enlaces.push(u.toString());
    } catch {
      /* enlace raro: se ignora */
    }
  }
  return [...new Set(enlaces)];
}

export function esEnlaceOficial(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (HOSTS_NO_OFICIALES.has(host) || HOSTS_NO_OFICIALES.has('www.' + host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function rutaLocalDePagina(pagina, distDir) {
  const texto = String(pagina ?? '').trim();
  if (!texto) throw new Error('página vacía');
  let pathname = texto;
  let hash = '';
  if (/^https?:\/\//i.test(texto)) {
    const u = new URL(texto);
    if (!/(?:^|\.)tokentapas\.com$/i.test(u.hostname)) throw new Error(`la página no es de TokenTapas: ${texto}`);
    pathname = u.pathname;
    hash = u.hash.replace(/^#/, '');
  } else {
    const i = texto.indexOf('#');
    if (i !== -1) {
      hash = texto.slice(i + 1);
      pathname = texto.slice(0, i);
    }
  }
  const limpio = pathname.split('?')[0];
  const relativo = limpio.replace(/^\/+/, '');
  const destino = relativo.endsWith('.html')
    ? path.join(distDir, relativo)
    : path.join(distDir, relativo, 'index.html');
  const raiz = path.resolve(distDir);
  const resuelto = path.resolve(destino);
  if (resuelto !== raiz && !resuelto.startsWith(`${raiz}${path.sep}`)) {
    throw new Error(`ruta fuera de dist: ${pagina}`);
  }
  return { ruta: resuelto, hash, pathname: limpio, pagina: texto };
}

export function compilarParaDossier({ raiz, timeoutMs = 600000 } = {}) {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const conCli = fs.existsSync(npmCli);
  const comando = conCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const argumentos = conCli ? [npmCli, 'run', 'build'] : ['run', 'build'];
  const r = spawnSync(comando, argumentos, {
    cwd: raiz,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
    shell: !conCli && process.platform === 'win32',
    env: { ...process.env, SIN_IMAGENES: '1' },
  });
  const salida = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim();
  return {
    ok: r.status === 0,
    error: r.error?.message ?? null,
    status: r.status,
    salida: salida.slice(-2000),
  };
}

export async function construirDossier({
  raiz,
  tema,
  distDir = path.join(raiz, 'dist'),
  pedirImpl = pedir,
} = {}) {
  const paginas = [];
  const errores = [];
  const enlaces = new Set();
  const fechas = new Set();

  const paginasTema = Array.isArray(tema?.dossier)
    ? tema.dossier
    : Array.isArray(tema?.paginas)
      ? tema.paginas
      : [];
  for (const pagina of paginasTema) {
    try {
      const local = rutaLocalDePagina(pagina, distDir);
      if (!fs.existsSync(local.ruta)) {
        errores.push(`no existe la página compilada de ${pagina}`);
        continue;
      }
      const htmlCompleto = fs.readFileSync(local.ruta, 'utf8');
      const html = local.hash ? extraerElementoPorId(htmlCompleto, local.hash) : extraerMain(htmlCompleto);
      if (!html) {
        errores.push(`no se encuentra la sección #${local.hash} en ${pagina}`);
        continue;
      }
      const texto = htmlATexto(html);
      if (!texto || texto.length < 40) {
        errores.push(`la página ${pagina} no tiene texto suficiente`);
        continue;
      }
      for (const enlace of extraerEnlaces(html, 'https://tokentapas.com')) {
        if (/^https?:\/\/(?:www\.)?tokentapas\.com$/i.test(new URL(enlace).origin)) continue;
        enlaces.add(enlace);
      }
      for (const f of fechasDeTexto(texto)) fechas.add(f);
      paginas.push({ pagina, pathname: local.pathname, hash: local.hash || null, texto, enlaces: extraerEnlaces(html) });
    } catch (error) {
      errores.push(`página ${pagina}: ${error.message}`);
    }
  }

  const ayuda = [];
  const listaAyuda = Array.isArray(tema?.ayuda_google) ? tema.ayuda_google : [];
  for (const item of listaAyuda) {
    const url = typeof item === 'string' ? item.trim() : String(item?.url ?? '').trim();
    if (!url) continue;
    try {
      const r = await pedirImpl(url, { timeoutMs: 45000 });
      if (!r?.ok || typeof r.texto !== 'string' || r.texto.length < 100) {
        errores.push(`no se ha podido leer la ayuda de Google ${url}: ${r?.motivo ?? 'sin texto'}`);
        continue;
      }
      const texto = htmlATexto(r.texto);
      if (!texto || texto.length < 40) {
        errores.push(`la ayuda de Google ${url} no tiene texto suficiente`);
        continue;
      }
      enlaces.add(url);
      for (const f of fechasDeTexto(texto)) fechas.add(f);
      ayuda.push({ url, texto });
    } catch (error) {
      errores.push(`ayuda de Google ${url}: ${error.message}`);
    }
  }

  const textos = [
    ...paginas.map((p, i) => `=== PÁGINA ${i + 1}: ${p.pagina} ===\n${p.texto}`),
    ...ayuda.map((a, i) => `=== AYUDA OFICIAL GOOGLE ${i + 1}: ${a.url} ===\n${a.texto}`),
  ];
  const texto = textos.join('\n\n').trim();
  const fechasOrdenadas = [...fechas].sort();
  const enlacesTodos = [...enlaces];
  const enlacesOficiales = enlacesTodos.filter(esEnlaceOficial);

  return {
    ok: paginas.length > 0 || ayuda.length > 0,
    tema: tema?.slug ?? null,
    paginas,
    ayuda_google: ayuda,
    texto,
    enlaces: enlacesTodos,
    enlaces_oficiales: enlacesOficiales,
    fechas: fechasOrdenadas,
    comprobado: fechasOrdenadas[0] ?? null,
    errores,
    motivo: paginas.length === 0 && ayuda.length === 0 ? (errores[0] ?? 'el dossier está vacío') : null,
  };
}
