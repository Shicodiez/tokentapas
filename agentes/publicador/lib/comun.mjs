import { access, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const normalizar = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');

export const normalizarTexto = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function limpiar(valor, max = 300) {
  if (typeof valor !== 'string') return null;
  const s = valor.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function esFecha(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function claveURL(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    return u.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(url ?? '').trim().toLowerCase();
  }
}

export async function existe(ruta) {
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

export async function leerTexto(ruta) {
  try {
    return await readFile(ruta, 'utf8');
  } catch {
    return null;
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

export async function escribirTexto(ruta, texto) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, String(texto).replace(/\r\n/g, '\n'), 'utf8');
}

export async function escribirJson(ruta, valor) {
  await escribirTexto(ruta, `${JSON.stringify(valor, null, 2)}\n`);
}

export async function borrar(ruta) {
  await unlink(ruta).catch(() => {});
}

export async function listarJson(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
}

export async function listarMd(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }
}

// Misma huella que agentes/revisor/lib/comun.mjs (sha256 en hexadecimal): el Publicador
// la compara con la que guardó el Revisor para no publicar algo cambiado después.
export const hash = (texto) => createHash('sha256').update(String(texto ?? '')).digest('hex');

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

export function proximaEjecucion(horaUTC = 6) {
  const ahora = new Date();
  const hh = String(horaUTC).padStart(2, '0');
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T${hh}:00:00Z`);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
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

export function correrBuild(raiz, timeoutMs = 300000) {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const conCli = existsSync(npmCli);
  const comando = conCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const argumentos = conCli ? [npmCli, 'run', 'build'] : ['run', 'build'];
  const resultado = spawnSync(comando, argumentos, {
    cwd: raiz,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
    shell: !conCli && process.platform === 'win32',
    env: process.env,
  });
  const salida = `${resultado.stdout ?? ''}\n${resultado.stderr ?? ''}`.trim();
  return {
    ok: resultado.status === 0,
    error: resultado.error?.message ?? null,
    salida: salida.slice(-2500),
    status: resultado.status,
  };
}
