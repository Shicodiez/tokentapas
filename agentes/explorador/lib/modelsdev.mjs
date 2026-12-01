import { pedirJson } from '../../comun/red.mjs';
import { normalizarTexto } from '../../comun/util.mjs';

const URL_API = 'https://models.dev/api.json';
const LICENCIA = 'MIT';

function capacidades(proveedor, id, modelo) {
  const entradas = Array.isArray(modelo?.modalities?.input) ? modelo.modalities.input : [];
  return {
    id: `${proveedor}/${id}`,
    nombre: modelo?.name ?? id,
    proveedor,
    lee_imagenes: entradas.includes('image'),
    lee_archivos: modelo?.attachment === true,
    lee_audio: entradas.includes('audio'),
    lee_video: entradas.includes('video'),
    razona: modelo?.reasoning === true,
    herramientas: modelo?.tool_call === true,
    memoria_contexto: Number.isFinite(Number(modelo?.limit?.context)) ? Number(modelo.limit.context) : null,
    fecha_lanzamiento: modelo?.release_date ?? null,
    actualizado: modelo?.last_updated ?? null,
  };
}

export async function descargarModelsdev({ ids = [], proveedores = [], log = console.log } = {}) {
  const r = await pedirJson(URL_API, { timeoutMs: 90000 });
  if (!r.ok) return { ok: false, motivo: `models.dev no ha respondido: ${r.motivo}`, licencia: LICENCIA };

  const datos = r.datos && typeof r.datos === 'object' ? r.datos : {};
  const modelos = {};

  for (const completo of ids) {
    const texto = String(completo ?? '').trim();
    if (!texto.includes('/')) continue;
    const corte = texto.indexOf('/');
    const proveedor = texto.slice(0, corte);
    const id = texto.slice(corte + 1);
    const bloque = datos[proveedor];
    if (!bloque?.models) continue;

    let modelo = bloque.models[id];
    if (!modelo) {
      const buscado = normalizarTexto(id);
      const encontrado = Object.entries(bloque.models).find(([clave, valor]) => {
        const nombre = normalizarTexto(`${clave} ${valor?.name ?? ''}`);
        return nombre.includes(buscado) || buscado.includes(normalizarTexto(clave));
      });
      if (encontrado) modelo = encontrado[1];
    }
    if (!modelo) continue;
    modelos[`${proveedor}/${id}`] = capacidades(proveedor, id, modelo);
  }

  if (ids.length === 0) {
    for (const proveedor of proveedores) {
      const bloque = datos[proveedor];
      if (!bloque?.models) continue;
      for (const [id, modelo] of Object.entries(bloque.models)) {
        modelos[`${proveedor}/${id}`] = capacidades(proveedor, id, modelo);
      }
    }
  }

  log(`  models.dev: ${Object.keys(modelos).length} modelos con capacidades`);

  return {
    ok: true,
    fuente: 'models.dev',
    url: URL_API,
    licencia: LICENCIA,
    descargado: new Date().toISOString(),
    modelos,
  };
}
