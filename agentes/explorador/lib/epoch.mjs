import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pedir } from '../../comun/red.mjs';
import { leerCSV } from '../../comun/csv.mjs';
import { leerZip } from '../../comun/zip.mjs';
import { limpiar, normalizarTexto } from '../../comun/util.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RUTA_CONFIG = path.join(AQUI, '..', 'epoch-benchmarks.json');
const MAX_FILAS = 80;

function numero(valor) {
  const limpio = String(valor ?? '').replace(/%/g, '').replace(',', '.').trim();
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

export async function descargarEpoch({ log = console.log } = {}) {
  const config = JSON.parse(await readFile(RUTA_CONFIG, 'utf8'));
  const esperada = String(config.licencia_esperada ?? 'CC BY 4.0');

  const respuesta = await pedir(config.url_zip, { timeoutMs: 180000 });
  if (!respuesta.ok || !respuesta.buffer) {
    return { ok: false, motivo: `no se ha podido descargar Epoch: ${respuesta.motivo}`, licencia: null };
  }

  let zip;
  try {
    zip = leerZip(respuesta.buffer);
  } catch (error) {
    return { ok: false, motivo: `el ZIP de Epoch no se puede leer: ${error.message}`, licencia: null };
  }

  const readme = zip.texto('README.md') ?? '';
  const licenciaOk =
    /Creative Commons Attribution/i.test(readme) &&
    /(creativecommons\.org\/licenses\/by\/4\.0|CC BY 4\.0)/i.test(readme);
  if (!licenciaOk) {
    return {
      ok: false,
      licencia_cambiada: true,
      licencia: null,
      motivo: 'el README de Epoch ya no declara CC BY 4.0; no se publica nada de Epoch',
    };
  }

  const benchmarks = {};
  const avisos = [];
  let fechaDatos = null;

  for (const [id, def] of Object.entries(config.benchmarks ?? {})) {
    if (String(def.licencia ?? '') !== esperada) {
      avisos.push(`Epoch ${id}: licencia «${def.licencia}» distinta de ${esperada}; se salta.`);
      continue;
    }
    const texto = zip.texto(def.archivo);
    if (texto === null) {
      avisos.push(`Epoch ${id}: no está el archivo ${def.archivo} en el paquete; se salta.`);
      continue;
    }

    const { columnas, filas } = leerCSV(texto);
    const colModelo = columnas.find((c) => /^model version$/i.test(c)) ?? columnas[0];
    const colScore =
      columnas.find((c) => c === def.columna) ??
      columnas.find((c) => /best score/i.test(c)) ??
      columnas.find((c) => /mean_score/i.test(c));
    const colFecha = columnas.find((c) => /^release date$/i.test(c));
    const colOrg = columnas.find((c) => /^organization$/i.test(c));

    if (!colModelo || !colScore) {
      avisos.push(`Epoch ${id}: el CSV no tiene las columnas esperadas; se salta.`);
      continue;
    }

    const resultados = [];
    for (const fila of filas) {
      const modelo = limpiar(fila[colModelo], 160);
      const puntuacion = numero(fila[colScore]);
      if (!modelo || puntuacion === null) continue;
      const fecha = limpiar(fila[colFecha], 10);
      if (fecha && (!fechaDatos || fecha > fechaDatos)) fechaDatos = fecha;
      resultados.push({
        modelo,
        organizacion: colOrg ? limpiar(fila[colOrg], 80) : null,
        puntuacion: Math.round(puntuacion * 10000) / 10000,
        fecha: fecha || null,
      });
    }

    if (resultados.length === 0) {
      avisos.push(`Epoch ${id}: no hay resultados con puntuación; se salta.`);
      continue;
    }
    resultados.sort((a, b) => b.puntuacion - a.puntuacion);
    const unicos = new Map();
    for (const fila of resultados) {
      const clave = normalizarTexto(fila.modelo);
      if (!unicos.has(clave)) unicos.set(clave, fila);
    }
    benchmarks[id] = {
      nombre: def.nombre ?? id,
      archivo: def.archivo,
      tarea: def.tarea ?? null,
      licencia: def.licencia,
      atribucion: config.atribucion,
      columna: colScore,
      resultados: [...unicos.values()].slice(0, MAX_FILAS),
    };
    log(`  Epoch ${id}: ${resultados.length} modelos`);
  }

  return {
    ok: Object.keys(benchmarks).length > 0,
    fuente: 'Epoch AI',
    url: config.url,
    url_zip: config.url_zip,
    licencia: esperada,
    atribucion: config.atribucion,
    fecha_datos: fechaDatos,
    descargado: new Date().toISOString(),
    benchmarks,
    avisos,
  };
}

export function indiceEpoch(benchmarks) {
  const mapa = new Map();
  for (const [id, bloque] of Object.entries(benchmarks ?? {})) {
    for (const fila of bloque?.resultados ?? []) {
      const clave = normalizarTexto(fila.modelo);
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave).push({ benchmark: id, ...fila });
    }
  }
  return mapa;
}
