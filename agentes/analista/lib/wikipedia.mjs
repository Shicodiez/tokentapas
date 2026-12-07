// Wikipedia: visitas a artículos con la API oficial de Wikimedia.
// Datos CC0, gratis y sin clave. Solo se lee la ruta de métricas.
//
// Fuente: Wikimedia pageviews (https://wikimedia.org/api/rest_v1/metrics/pageviews/)

import { pedir } from '../../comun/red.mjs';
import { sumarDias } from '../../comun/util.mjs';
import { corto } from './comun.mjs';
import { normalizarTema } from './tendencias.mjs';

export const URL_WIKIMEDIA = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/';
export const CITA_WIKIMEDIA = 'Wikimedia pageviews (CC0)';

const UA_DEFECTO =
  'TokenTapas-Analista/1.0 (https://tokentapas.pages.dev; https://github.com/Shicodiez/tokentapas)';
const ESPERA_MS = 120;
const UMBRAL = 30;

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function rangoSemana(hoy) {
  const actualHasta = sumarDias(hoy, -1);
  const actualDesde = sumarDias(actualHasta, -6);
  const anteriorHasta = sumarDias(actualDesde, -1);
  const anteriorDesde = sumarDias(anteriorHasta, -6);
  return {
    actual: { desde: actualDesde, hasta: actualHasta },
    anterior: { desde: anteriorDesde, hasta: anteriorHasta },
  };
}

function fechaApi(fecha) {
  return String(fecha).replace(/-/g, '');
}

export function urlPageviews({ proyecto, titulo, desde, hasta, acceso = 'all-access', agente = 'user' }) {
  const articulo = encodeURIComponent(String(titulo ?? '').trim().replace(/ /g, '_'));
  return `${URL_WIKIMEDIA}per-article/${encodeURIComponent(proyecto)}/${acceso}/${agente}/${articulo}/daily/${fechaApi(desde)}/${fechaApi(hasta)}`;
}

export async function visitasArticulo({
  proyecto,
  titulo,
  desde,
  hasta,
  pedirImpl = pedir,
  ua = UA_DEFECTO,
}) {
  const url = urlPageviews({ proyecto, titulo, desde, hasta });
  if (typeof pedirImpl !== 'function') {
    return { ok: false, motivo: 'no hay lector de red', url };
  }
  const respuesta = await pedirImpl(url, {
    headers: {
      'User-Agent': ua,
      Accept: 'application/json',
    },
    timeoutMs: 30000,
  });
  if (!respuesta?.ok) {
    return {
      ok: false,
      motivo: respuesta?.motivo ?? `respondió ${respuesta?.estado ?? 'sin estado'}`,
      url,
    };
  }
  let json;
  try {
    json = JSON.parse(respuesta.texto);
  } catch (error) {
    return { ok: false, motivo: `no es JSON: ${error.message}`, url };
  }
  const items = Array.isArray(json?.items) ? json.items : [];
  let visitas = 0;
  for (const item of items) {
    const n = Number(item?.views);
    if (Number.isFinite(n)) visitas += n;
  }
  return { ok: true, visitas, dias: items.length, url };
}

export function calcularMovimiento(actual, anterior, umbral = UMBRAL) {
  const a = Number(actual);
  const b = Number(anterior);
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return { actual: a, anterior: b, diferencia: null, porcentaje: null, nuevo: false, sube: false, baja: false };
  }
  const diferencia = a - b;
  const porcentaje = b > 0 ? Math.round((diferencia / b) * 1000) / 10 : null;
  return {
    actual: a,
    anterior: b,
    diferencia,
    porcentaje,
    nuevo: b === 0 && a > 0,
    sube: porcentaje !== null && porcentaje >= umbral,
    baja: porcentaje !== null && porcentaje <= -umbral,
  };
}

export function resumirWikipedia({ filas, umbral = UMBRAL }) {
  const porTema = new Map();
  let errores = 0;

  for (const fila of filas ?? []) {
    if (fila?.error) {
      errores += 1;
      continue;
    }
    const actual = Number(fila?.actual);
    const anterior = Number(fila?.anterior);
    if (!Number.isFinite(actual) || !Number.isFinite(anterior)) {
      errores += 1;
      continue;
    }
    const tema = String(fila?.tema ?? fila?.titulo ?? '').trim();
    const clave = normalizarTema(tema);
    if (!clave) continue;
    const previo = porTema.get(clave) ?? {
      tema,
      actual: 0,
      anterior: 0,
      proyectos: [],
    };
    previo.actual += actual;
    previo.anterior += anterior;
    previo.proyectos.push({
      proyecto: fila?.proyecto ?? null,
      titulo: fila?.titulo ?? null,
      actual,
      anterior,
    });
    porTema.set(clave, previo);
  }

  const temas = [...porTema.values()].map((tema) => ({
    ...tema,
    ...calcularMovimiento(tema.actual, tema.anterior, umbral),
  }));
  temas.sort(
    (a, b) =>
      (b.porcentaje ?? -Infinity) - (a.porcentaje ?? -Infinity) ||
      String(a.tema).localeCompare(String(b.tema)),
  );

  const subidas = temas
    .filter((tema) => tema.porcentaje !== null && tema.porcentaje >= umbral)
    .sort((a, b) => b.porcentaje - a.porcentaje);
  const bajadas = temas
    .filter((tema) => tema.porcentaje !== null && tema.porcentaje <= -umbral)
    .sort((a, b) => a.porcentaje - b.porcentaje);

  return {
    ok: temas.length > 0,
    motivo:
      temas.length === 0
        ? errores > 0
          ? `no se ha podido leer ningún artículo (${errores} errores)`
          : 'no hay artículos configurados'
        : null,
    temas,
    subidas,
    bajadas,
    errores,
  };
}

export async function leerWikipedia({
  config,
  hoy,
  pedirImpl = pedir,
  // Revisión de Claude (7 dic): el dominio tokentapas.com aún no es nuestro, así que no se
  // usa ningún correo de ese dominio aunque venga en la variable del workflow.
  ua = /@tokentapas\.com/i.test(process.env.WIKIMEDIA_USER_AGENT ?? '')
    ? UA_DEFECTO
    : process.env.WIKIMEDIA_USER_AGENT || UA_DEFECTO,
  log = () => {},
}) {
  const articulos = Array.isArray(config?.articulos) ? config.articulos : [];
  const periodo = rangoSemana(hoy);
  const filas = [];

  for (const articulo of articulos) {
    const base = {
      tema: articulo?.tema ?? articulo?.titulo ?? '',
      proyecto: articulo?.proyecto ?? '',
      titulo: articulo?.titulo ?? '',
    };
    if (!base.proyecto || !base.titulo) {
      filas.push({ ...base, error: 'artículo sin proyecto o sin título' });
      continue;
    }
    try {
      const actual = await visitasArticulo({
        ...base,
        desde: periodo.actual.desde,
        hasta: periodo.actual.hasta,
        pedirImpl,
        ua,
      });
      await esperar(ESPERA_MS);
      const anterior = await visitasArticulo({
        ...base,
        desde: periodo.anterior.desde,
        hasta: periodo.anterior.hasta,
        pedirImpl,
        ua,
      });
      await esperar(ESPERA_MS);
      if (!actual.ok || !anterior.ok) {
        filas.push({ ...base, error: actual.motivo ?? anterior.motivo });
      } else {
        filas.push({ ...base, actual: actual.visitas, anterior: anterior.visitas });
      }
      log(`  Wikipedia ${base.proyecto}/${base.titulo}: ${actual.ok && anterior.ok ? `${actual.visitas} vs ${anterior.visitas}` : 'sin datos'}`);
    } catch (error) {
      filas.push({ ...base, error: corto(error.message, 200) });
    }
  }

  const resumen = resumirWikipedia({ filas });
  return {
    ok: resumen.ok,
    motivo: resumen.motivo,
    fuente: 'Wikipedia (Wikimedia pageviews)',
    cita: CITA_WIKIMEDIA,
    periodo,
    articulos: filas,
    temas: resumen.temas,
    subidas: resumen.subidas,
    bajadas: resumen.bajadas,
    errores: resumen.errores,
  };
}
