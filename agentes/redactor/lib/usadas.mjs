import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  claveURL,
  escribirJson,
  leerJson,
  normalizarTexto,
} from './comun.mjs';

function valorYaml(bruto) {
  const t = String(bruto ?? '').trim();
  if (!t) return null;
  if (t.startsWith('"') || t.startsWith('[')) {
    try {
      return JSON.parse(t);
    } catch {
      /* sigue */
    }
  }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1);
  return t;
}

async function leerFrontmatter(ruta) {
  let crudo;
  try {
    crudo = await readFile(ruta, 'utf8');
  } catch {
    return null;
  }
  const lineas = crudo.split(/\r?\n/).slice(0, 40);
  if (lineas[0]?.trim() !== '---') return null;
  const datos = {};
  for (const linea of lineas.slice(1)) {
    if (linea.trim() === '---') break;
    const m = linea.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!m) continue;
    datos[m[1]] = valorYaml(m[2]);
  }
  if (!datos.titulo || !datos.fecha) return null;
  const fuentes = Array.isArray(datos.fuentes)
    ? datos.fuentes
    : typeof datos.fuentes === 'string'
      ? [...datos.fuentes.matchAll(/https?:\/\/[^\s\]]+/g)].map((m) => m[0])
      : [];
  return {
    titulo: String(datos.titulo),
    fecha: String(datos.fecha),
    ia: datos.ia ? String(datos.ia) : null,
    tipo: datos.tipo ? String(datos.tipo) : null,
    urls: fuentes,
  };
}

export async function leerBorradoresExistentes(dir) {
  let ficheros;
  try {
    ficheros = (await readdir(dir)).filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }

  const salida = [];
  for (const fichero of ficheros.slice(0, 200)) {
    const fm = await leerFrontmatter(path.join(dir, fichero));
    if (!fm) continue;
    salida.push({
      archivo: fichero,
      titulo: fm.titulo,
      fecha: fm.fecha,
      ia: fm.ia,
      tipo: fm.tipo,
      url: fm.urls[0] ?? null,
      clave: fm.urls[0] ? `url:${claveURL(fm.urls[0])}` : `titulo:${normalizarTexto(fm.titulo)}`,
    });
  }
  return salida;
}

export async function cargarUsadas({ fichero, dirBorradores }) {
  const crudo = await leerJson(fichero, { version: 1, usadas: [] });
  const guardadas = Array.isArray(crudo?.usadas) ? crudo.usadas : [];
  const existentes = await leerBorradoresExistentes(dirBorradores);

  const mapa = new Map();
  for (const entrada of [...guardadas, ...existentes]) {
    if (!entrada || typeof entrada !== 'object') continue;
    const clave =
      entrada.clave ??
      (entrada.url ? `url:${claveURL(entrada.url)}` : `titulo:${normalizarTexto(entrada.titulo)}`);
    if (!clave || clave === 'titulo:') continue;
    if (!mapa.has(clave)) mapa.set(clave, { ...entrada, clave });
  }

  return { version: 1, usadas: [...mapa.values()] };
}

export function estaUsada(candidato, usadas) {
  const lista = Array.isArray(usadas?.usadas) ? usadas.usadas : [];
  if (lista.some((u) => u.clave === candidato.claveDedupe)) return true;

  if (candidato.origen === 'robot') return false;

  const urls = new Set(
    lista
      .map((u) => u.url)
      .filter(Boolean)
      .map((u) => claveURL(u)),
  );
  for (const url of candidato.urls ?? []) {
    if (urls.has(claveURL(url))) return true;
  }

  const titulos = new Set(
    lista
      .flatMap((u) => [u.titulo, u.titulo_fuente])
      .filter(Boolean)
      .map((t) => normalizarTexto(t)),
  );
  return titulos.has(normalizarTexto(candidato.titulo));
}

export function contarBorradoresHoy(usadas, hoy) {
  const lista = Array.isArray(usadas?.usadas) ? usadas.usadas : [];
  const vistos = new Set();
  let total = 0;
  for (const entrada of lista) {
    if (entrada?.fecha !== hoy) continue;
    if (entrada?.tipo === 'actualizacion') continue;
    const clave = entrada.archivo ?? entrada.clave ?? entrada.url ?? entrada.titulo;
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    total += 1;
  }
  return total;
}

export function anadirUsada(usadas, { candidato, resultado, escrito, hoy }) {
  const entrada = {
    clave: candidato.claveDedupe,
    url: candidato.urls?.[0] ?? null,
    titulo: resultado.titulo,
    titulo_fuente: candidato.titulo ?? null,
    fecha: hoy,
    ia: candidato.slug,
    tipo: resultado.tipo,
    archivo: escrito.archivo,
  };
  const lista = Array.isArray(usadas.usadas) ? usadas.usadas : [];
  const indice = lista.findIndex((u) => u.clave === entrada.clave);
  if (indice === -1) lista.push(entrada);
  else lista[indice] = { ...lista[indice], ...entrada };
  usadas.usadas = lista.slice(-500);
  return usadas;
}

export async function guardarUsadas(fichero, usadas) {
  await escribirJson(fichero, usadas);
}
