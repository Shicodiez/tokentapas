import { parquetReadObjects } from 'hyparquet';
import { pedir } from '../../comun/red.mjs';
import { limpiar, normalizarTexto } from '../../comun/util.mjs';

const DATASET = 'lmarena-ai/leaderboard-dataset';
const URL_DATASET = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';
const URL_API = 'https://huggingface.co/api/datasets/lmarena-ai/leaderboard-dataset';
const URL_ARCHIVOS = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/resolve/main';
const LICENCIA_ESPERADA = 'CC BY 4.0';
const MAX_FILAS = 450;
const CONCURRENCIA = 3;
const ESPERA_LICENCIA = Number(process.env.ESPERA_LICENCIA_MS ?? 20000);
const COLUMNAS = [
  'model_name',
  'organization',
  'rating',
  'rating_lower',
  'rating_upper',
  'vote_count',
  'rank',
  'category',
  'leaderboard_publish_date',
];

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function urlConjunto(conjunto) {
  return `${URL_ARCHIVOS}/${encodeURIComponent(conjunto)}/latest-00000-of-00001.parquet`;
}

function numero(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function redondear(valor, decimales = 2) {
  const n = numero(valor);
  if (n === null) return null;
  const factor = 10 ** decimales;
  return Math.round(n * factor) / factor;
}

function fechaTexto(valor) {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return valor.toISOString().slice(0, 10);
  }
  if (typeof valor === 'string') {
    const m = valor.match(/^\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : null;
  }
  return null;
}

function aArrayBuffer(buffer) {
  if (buffer instanceof ArrayBuffer) return buffer;
  if (ArrayBuffer.isView(buffer)) {
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  }
  return buffer;
}

async function licenseDelDataset(pedirImpl) {
  // Hugging Face contesta a veces 429 (demasiadas peticiones): se espera y se repite, como con los conjuntos.
  let r = await pedirImpl(URL_API, { timeoutMs: 60000 });
  for (let intento = 1; !r.ok && intento <= 2; intento += 1) {
    await esperar(ESPERA_LICENCIA * intento);
    r = await pedirImpl(URL_API, { timeoutMs: 60000, sinCache: true });
  }
  if (!r.ok) return { ok: false, motivo: r.motivo, licencia: null };
  let datos;
  try {
    datos = JSON.parse(String(r.texto ?? '').replace(/^\uFEFF/, ''));
  } catch (error) {
    return { ok: false, motivo: `la respuesta de la licencia no es JSON: ${error.message}`, licencia: null };
  }
  const etiquetas = Array.isArray(datos?.tags) ? datos.tags : [];
  const licencia = etiquetas.find((t) => /^license:/i.test(String(t)))?.split(':')[1] ?? null;
  return {
    ok: true,
    licencia,
    esCCBY: /^cc-by-4\.0$/i.test(String(licencia ?? '')),
    gated: datos?.gated === true,
    private: datos?.private === true,
  };
}

function conjuntosNecesarios(tareas) {
  const porConjunto = new Map();
  const avisos = [];
  for (const tarea of tareas ?? []) {
    for (const clave of tarea.lmarena ?? []) {
      const [conjunto, categoria] = String(clave).split(':');
      if (!conjunto || !categoria) {
        avisos.push(`LMArena: la categoría «${clave}» no tiene el formato conjunto:categoría.`);
        continue;
      }
      if (!porConjunto.has(conjunto)) porConjunto.set(conjunto, new Set());
      porConjunto.get(conjunto).add(categoria);
    }
  }
  return { porConjunto, avisos };
}

function estadosDe(fallos) {
  return [...new Set(fallos.map((f) => (f.estado ? String(f.estado) : 'sin respuesta')))];
}

function motivoSinDatos({ fallos, total }) {
  if (total === 0) return 'no hay categorías de LMArena que descargar';
  if (fallos.length === total) {
    const soloRed = fallos.every((f) => f.estado && Number(f.estado) >= 400);
    if (soloRed) {
      return `Hugging Face no responde (${estadosDe(fallos).join(', ')}) en ${total} de ${total} conjuntos`;
    }
    const detalle = fallos
      .slice(0, 3)
      .map((f) => `${f.conjunto}: ${f.motivo}`)
      .join('; ');
    return `no se ha podido leer ningún conjunto de LMArena (${fallos.length} de ${total}): ${detalle}`;
  }
  const detalle = fallos
    .slice(0, 3)
    .map((f) => `${f.conjunto}: ${f.motivo}`)
    .join('; ');
  return `no se ha podido leer ningún conjunto de LMArena (${fallos.length} de ${total} fallaron): ${detalle}`;
}

export async function descargarLmarena({
  tareas,
  log = console.log,
  maxFilas = MAX_FILAS,
  sinCache = false,
  pedirImpl = pedir,
} = {}) {
  const lic = await licenseDelDataset(pedirImpl);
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

  const { porConjunto, avisos } = conjuntosNecesarios(tareas);
  const total = porConjunto.size;
  const categorias = {};
  const fallos = [];
  let fechaDatos = null;

  async function descargarConjunto(conjunto) {
    let respuesta = null;
    for (let intento = 0; intento <= 2; intento += 1) {
      respuesta = await pedirImpl(urlConjunto(conjunto), {
        timeoutMs: 120000,
        sinCache: sinCache || intento > 0,
      });
      if (respuesta.ok) break;
      if (intento < 2) await esperar(2000 * (intento + 1));
    }
    if (!respuesta?.ok) {
      const motivo = respuesta?.motivo ?? 'sin respuesta';
      fallos.push({ conjunto, motivo, estado: respuesta?.estado ?? null });
      avisos.push(`LMArena ${conjunto}: ${motivo}`);
      return;
    }

    let filas;
    try {
      filas = await parquetReadObjects({ file: aArrayBuffer(respuesta.buffer) });
    } catch (error) {
      fallos.push({ conjunto, motivo: `el Parquet no se puede leer: ${error.message}`, estado: respuesta.estado ?? null });
      avisos.push(`LMArena ${conjunto}: el Parquet no se puede leer (${error.message}).`);
      return;
    }

    if (!Array.isArray(filas) || filas.length === 0) {
      fallos.push({ conjunto, motivo: 'el Parquet está vacío', estado: respuesta.estado ?? null });
      avisos.push(`LMArena ${conjunto}: el Parquet está vacío.`);
      return;
    }

    const columnas = new Set(Object.keys(filas[0] ?? {}));
    const faltan = COLUMNAS.filter((c) => !columnas.has(c));
    if (faltan.length > 0) {
      fallos.push({
        conjunto,
        motivo: `faltan columnas (${faltan.join(', ')})`,
        estado: respuesta.estado ?? null,
      });
      avisos.push(`LMArena ${conjunto}: faltan columnas (${faltan.join(', ')}).`);
      return;
    }

    const necesarias = porConjunto.get(conjunto) ?? new Set();
    const agrupadas = new Map();
    for (const fila of filas) {
      const categoria = String(fila.category ?? '').trim();
      if (!necesarias.has(categoria)) continue;
      const modelo = limpiar(fila.model_name, 160);
      if (!modelo) continue;
      const fecha = fechaTexto(fila.leaderboard_publish_date);
      if (fecha && (!fechaDatos || fecha > fechaDatos)) fechaDatos = fecha;
      if (!agrupadas.has(categoria)) agrupadas.set(categoria, []);
      agrupadas.get(categoria).push({
        posicion: Number.isFinite(Number(fila.rank)) ? Math.round(Number(fila.rank)) : null,
        modelo,
        organizacion: limpiar(fila.organization, 80),
        puntuacion: redondear(fila.rating, 2),
        intervalo: {
          inferior: redondear(fila.rating_lower, 2),
          superior: redondear(fila.rating_upper, 2),
        },
        votos: Number.isFinite(Number(fila.vote_count)) ? Math.round(Number(fila.vote_count)) : null,
        fecha,
      });
    }

    for (const categoria of necesarias) {
      const lista = agrupadas.get(categoria);
      if (!lista || lista.length === 0) {
        avisos.push(`LMArena ${conjunto}:${categoria}: no aparece en el archivo latest.`);
        continue;
      }
      lista.sort((a, b) => (a.posicion ?? 9999) - (b.posicion ?? 9999));
      const clave = `${conjunto}:${categoria}`;
      categorias[clave] = {
        conjunto,
        categoria,
        fecha_datos: lista.find((f) => f.fecha)?.fecha ?? null,
        filas: lista.slice(0, maxFilas),
      };
      log(`  LMArena ${clave}: ${Math.min(lista.length, maxFilas)} modelos`);
    }
  }

  let siguiente = 0;
  async function trabajador() {
    while (siguiente < total) {
      const indice = siguiente;
      siguiente += 1;
      await descargarConjunto([...porConjunto.keys()][indice]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCIA, total) }, () => trabajador()));

  const ok = Object.keys(categorias).length > 0;
  if (!ok) {
    return {
      ok: false,
      motivo: motivoSinDatos({ fallos, total }),
      fuente: 'LMArena',
      dataset: DATASET,
      url: URL_DATASET,
      licencia: LICENCIA_ESPERADA,
      fecha_datos: fechaDatos,
      descargado: new Date().toISOString(),
      categorias,
      avisos,
      fallos,
    };
  }

  return {
    ok: true,
    fuente: 'LMArena',
    dataset: DATASET,
    url: URL_DATASET,
    licencia: LICENCIA_ESPERADA,
    atribucion: 'LMArena (lmarena-ai/leaderboard-dataset), CC BY 4.0',
    fecha_datos: fechaDatos,
    descargado: new Date().toISOString(),
    categorias,
    avisos,
    fallos,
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
