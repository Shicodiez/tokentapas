import { pedirJson } from '../../comun/red.mjs';
import { limpiar, normalizarTexto } from '../../comun/util.mjs';

const DATASET = 'lmarena-ai/leaderboard-dataset';
const URL_DATASET = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';
const URL_API = 'https://huggingface.co/api/datasets/lmarena-ai/leaderboard-dataset';
const URL_ROWS = 'https://datasets-server.huggingface.co/filter';
const LICENCIA_ESPERADA = 'CC BY 4.0';
const MAX_FILAS = 450;
const CONCURRENCIA = 4;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function urlCategoria(conjunto, categoria, offset) {
  const where = encodeURIComponent(`"category"='${categoria}'`);
  return `${URL_ROWS}?dataset=${encodeURIComponent(DATASET)}&config=${encodeURIComponent(conjunto)}&split=latest&where=${where}&offset=${offset}&length=100`;
}

async function licenseDelDataset() {
  const r = await pedirJson(URL_API, { timeoutMs: 60000 });
  if (!r.ok) return { ok: false, motivo: r.motivo, licencia: null };
  const etiquetas = Array.isArray(r.datos?.tags) ? r.datos.tags : [];
  const licencia = etiquetas.find((t) => /^license:/i.test(String(t)))?.split(':')[1] ?? null;
  return {
    ok: true,
    licencia,
    esCCBY: /^cc-by-4\.0$/i.test(String(licencia ?? '')),
    gated: r.datos?.gated === true,
    private: r.datos?.private === true,
  };
}

export async function descargarLmarena({ tareas, log = console.log, maxFilas = MAX_FILAS, sinCache = false } = {}) {
  const lic = await licenseDelDataset();
  if (!lic.ok) {
    return { ok: false, motivo: `no se ha podido comprobar la licencia de LMArena: ${lic.motivo}`, licencia: null };
  }
  if (!lic.esCCBY) {
    return {
      ok: false,
      licencia_cambiada: true,
      licencia: lic.licencia,
      motivo: `la licencia de LMArena ya no es CC BY 4.0 (ahora: ${lic.licencia ?? 'desconocida'})`,
    };
  }

  const claves = new Set();
  for (const tarea of tareas) {
    for (const clave of tarea.lmarena ?? []) claves.add(String(clave));
  }

  const categorias = {};
  const avisos = [];
  let fechaDatos = null;

  const pendientes = [...claves].filter((clave) => {
    const [conjunto, categoria] = String(clave).split(':');
    if (!conjunto || !categoria) {
      avisos.push(`LMArena: la categoría «${clave}» no tiene el formato conjunto:categoría.`);
      return false;
    }
    return true;
  });

  async function unaCategoria(clave) {
    const [conjunto, categoria] = String(clave).split(':');
    const filas = [];
    let total = null;
    let offset = 0;
    let errores = 0;

    while (offset < maxFilas) {
      let r = await pedirJson(urlCategoria(conjunto, categoria, offset), { timeoutMs: 90000, sinCache });
      for (let intento = 1; !r.ok && intento <= 3; intento += 1) {
        await esperar(2000 * intento);
        r = await pedirJson(urlCategoria(conjunto, categoria, offset), { timeoutMs: 90000, sinCache: true });
      }
      if (!r.ok) {
        errores += 1;
        avisos.push(`LMArena ${clave}: ${r.motivo}`);
        break;
      }
      const datos = r.datos;
      if (total === null) total = Number(datos?.num_rows_total ?? 0);
      const bloque = Array.isArray(datos?.rows) ? datos.rows : [];
      for (const entrada of bloque) {
        const f = entrada?.row ?? {};
        const modelo = limpiar(f.model_name, 160);
        if (!modelo) continue;
        filas.push({
          posicion: Number.isFinite(Number(f.rank)) ? Math.round(Number(f.rank)) : null,
          modelo,
          organizacion: limpiar(f.organization, 80),
          puntuacion: Number.isFinite(Number(f.rating)) ? Math.round(Number(f.rating) * 100) / 100 : null,
          intervalo: {
            inferior: Number.isFinite(Number(f.rating_lower)) ? Math.round(Number(f.rating_lower) * 100) / 100 : null,
            superior: Number.isFinite(Number(f.rating_upper)) ? Math.round(Number(f.rating_upper) * 100) / 100 : null,
          },
          votos: Number.isFinite(Number(f.vote_count)) ? Math.round(Number(f.vote_count)) : null,
          fecha: limpiar(f.leaderboard_publish_date, 10),
        });
        if (f.leaderboard_publish_date && (!fechaDatos || String(f.leaderboard_publish_date) > fechaDatos)) {
          fechaDatos = String(f.leaderboard_publish_date).slice(0, 10);
        }
      }
      offset += bloque.length;
      if (bloque.length === 0 || offset >= Number(total ?? 0)) break;
      await esperar(50);
    }

    if (filas.length === 0) {
      avisos.push(`LMArena ${clave}: no ha devuelto filas (la categoría puede haber desaparecido).`);
      return null;
    }

    filas.sort((a, b) => (a.posicion ?? 9999) - (b.posicion ?? 9999));
    log(`  LMArena ${clave}: ${filas.length} modelos${errores ? ` (${errores} error(es))` : ''}`);
    return {
      conjunto,
      categoria,
      fecha_datos: filas.find((f) => f.fecha)?.fecha ?? null,
      filas: filas.slice(0, maxFilas),
    };
  }

  let siguiente = 0;
  async function trabajador() {
    while (siguiente < pendientes.length) {
      const i = siguiente;
      siguiente += 1;
      const bloque = await unaCategoria(pendientes[i]);
      if (bloque) categorias[pendientes[i]] = bloque;
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCIA, pendientes.length) }, () => trabajador()));

  return {
    ok: Object.keys(categorias).length > 0,
    fuente: 'LMArena',
    dataset: DATASET,
    url: URL_DATASET,
    licencia: LICENCIA_ESPERADA,
    atribucion: 'LMArena (lmarena-ai/leaderboard-dataset), CC BY 4.0',
    fecha_datos: fechaDatos,
    descargado: new Date().toISOString(),
    categorias,
    avisos,
  };
}

export function modelosLmarena(categorias) {
  const mapa = new Map();
  for (const [clave, bloque] of Object.entries(categorias ?? {})) {
    for (const fila of bloque?.filas ?? []) {
      const id = normalizarTexto(`${fila.modelo} ${fila.organizacion}`);
      if (!mapa.has(id)) {
        mapa.set(id, {
          modelo: fila.modelo,
          organizacion: fila.organizacion,
          categorias: new Set(),
        });
      }
      mapa.get(id).categorias.add(clave);
    }
  }
  return [...mapa.values()].map((m) => ({ ...m, categorias: [...m.categorias] }));
}

