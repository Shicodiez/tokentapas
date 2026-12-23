import { pedirJson } from '../../comun/red.mjs';

const URL_RANKING = 'https://openrouter.ai/api/v1/datasets/rankings-daily';
const DOCUMENTACION = 'https://openrouter.ai/docs/cookbook/administration/data-api';
const LICENCIA = 'CC BY 4.0';
const DIAS_VENTANA = 7;

function fechaUTC(diasAtras = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - diasAtras);
  return d.toISOString().slice(0, 10);
}

// `desde` (AAAA-MM-DD): además del último día, devuelve en `dias` todos los días desde esa fecha.
export async function descargarOpenrouter({ limite = 50, desde = null, log = console.log } = {}) {
  const clave = String(process.env.OPENROUTER_API_KEY ?? '').trim();
  if (!clave) {
    return {
      ok: false,
      saltada: true,
      motivo: 'falta el secreto OPENROUTER_API_KEY; se salta esta fuente sin fallar',
    };
  }

  // Hasta ayer: el día de hoy está a medias y no se puede comparar con uno entero.
  const start = desde ?? fechaUTC(DIAS_VENTANA);
  const end = fechaUTC(1);
  const url = `${URL_RANKING}?start_date=${start}&end_date=${end}`;

  const r = await pedirJson(url, {
    timeoutMs: 90000,
    headers: { Authorization: `Bearer ${clave}` },
  });
  if (!r.ok) {
    const estado = r.respuesta?.estado ?? null;
    if (estado === 401 || estado === 403) {
      return {
        ok: false,
        saltada: true,
        motivo: `OpenRouter rechazó la clave (${estado}); no se publica y no se borra lo anterior`,
        documentacion: DOCUMENTACION,
      };
    }
    return {
      ok: false,
      motivo: `OpenRouter no ha respondido: ${r.motivo}`,
      documentacion: DOCUMENTACION,
    };
  }

  const filas = Array.isArray(r.datos?.data) ? r.datos.data : [];
  const meta = r.datos?.meta ?? null;
  if (filas.length === 0) {
    return { ok: false, motivo: 'OpenRouter no ha devuelto datos de ranking', documentacion: DOCUMENTACION };
  }

  const fechas = filas.map((f) => String(f?.date ?? '').slice(0, 10)).filter(Boolean).sort();
  const fecha = fechas[fechas.length - 1] ?? null;
  const modelosDe = (dia) => filas
    .filter((f) => String(f?.date ?? '').slice(0, 10) === dia && String(f?.model_permaslug ?? '') !== 'other')
    .map((f) => ({
      modelo: String(f.model_permaslug ?? ''),
      tokens: Number(f.total_tokens ?? 0),
    }))
    .filter((m) => m.modelo && Number.isFinite(m.tokens) && m.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, limite);
  const modelos = modelosDe(fecha).map((m, i) => ({
    posicion: i + 1,
    modelo: m.modelo,
    proveedor: m.modelo.includes('/') ? m.modelo.split('/')[0] : null,
    tokens: m.tokens,
  }));
  const dias = desde
    ? [...new Set(fechas)].map((f) => ({ fecha: f, modelos: Object.fromEntries(modelosDe(f).map((m) => [m.modelo, m.tokens])) }))
    : null;

  const asOf = String(meta?.as_of ?? '').trim() || `${fecha}T00:00:00.000Z`;
  const cita = `Source: OpenRouter (openrouter.ai/rankings), as of ${asOf}. Licensed under CC BY 4.0.`;

  log(`  OpenRouter: ${modelos.length} modelos del ${fecha}`);

  return {
    ok: true,
    fuente: 'OpenRouter',
    url: 'https://openrouter.ai/rankings',
    url_api: URL_RANKING,
    documentacion: DOCUMENTACION,
    licencia: LICENCIA,
    cita,
    fecha,
    as_of: asOf,
    meta,
    descargado: new Date().toISOString(),
    modelos,
    ...(dias ? { dias } : {}),
  };
}
