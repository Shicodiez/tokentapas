import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function existe(ruta) {
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

export async function leerJson(ruta, porDefecto = null) {
  try {
    const crudo = await readFile(ruta, 'utf8');
    return JSON.parse(crudo.replace(/^\uFEFF/, ''));
  } catch {
    return porDefecto;
  }
}

export async function escribirJson(ruta, valor) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, `${JSON.stringify(valor, null, 2)}\n`, 'utf8');
}

export function esFecha(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function hoyMadrid() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
}

export function fechaHoraMadrid(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(fecha);
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`;
}

export function proximoLunes(horaUTC = 6) {
  const ahora = new Date();
  const hh = String(horaUTC).padStart(2, '0');
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T${hh}:00:00Z`);
  const dia = objetivo.getUTCDay();
  const faltan = (1 - dia + 7) % 7;
  objetivo.setUTCDate(objetivo.getUTCDate() + faltan);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 7);
  return fechaHoraMadrid(objetivo);
}

export function mezclarAvisos(existentes, nuevos, max = 30) {
  const porClave = new Map();
  for (const aviso of [...(Array.isArray(existentes) ? existentes : []), ...(Array.isArray(nuevos) ? nuevos : [])]) {
    if (!aviso || typeof aviso.texto !== 'string') continue;
    const clave = `${aviso.slug ?? ''}|${aviso.tipo ?? ''}|${aviso.texto}`;
    const previo = porClave.get(clave);
    if (!previo || String(aviso.fecha ?? '') >= String(previo.fecha ?? '')) porClave.set(clave, aviso);
  }
  return [...porClave.values()]
    .sort((a, b) => String(a.fecha ?? '').localeCompare(String(b.fecha ?? '')))
    .slice(-max);
}

export function corto(texto, max = 220) {
  const s = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function decodificarHtml(texto) {
  const entidades = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€',
    aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
    Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
    hellip: '…', ndash: '–', mdash: '—', middot: '·', ordm: 'º', ordf: 'ª',
    laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™',
  };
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
    return entidades[clave] ?? entidades[clave.toLowerCase()] ?? todo;
  });
}
