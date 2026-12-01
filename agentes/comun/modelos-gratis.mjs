import path from 'node:path';
import { esFecha, escribirJson, leerJson, limpiar, normalizar } from './util.mjs';
import { restoEsVariante } from './empresa.mjs';

const NOTA_ARCHIVO =
  'Lo mantiene Claude. Cada app: nombre, id_lmarena, fuente, nota corta y fecha. Si una app no está aquí, su plan gratis queda por confirmar.';

export function rutaModelosGratis(raiz) {
  return path.join(raiz, 'data', 'modelos-gratis.json');
}

export async function leerModelosGratis(raiz) {
  const datos = await leerJson(rutaModelosGratis(raiz), null);
  if (!datos || typeof datos !== 'object') {
    return { version: 1, actualizado: null, nota: NOTA_ARCHIVO, apps: {} };
  }
  return {
    version: Number.isFinite(Number(datos.version)) ? Number(datos.version) : 1,
    actualizado: esFecha(datos.actualizado) ? datos.actualizado : null,
    nota: typeof datos.nota === 'string' && datos.nota.trim() ? datos.nota.trim() : NOTA_ARCHIVO,
    apps: datos.apps && typeof datos.apps === 'object' && !Array.isArray(datos.apps) ? datos.apps : {},
  };
}

export async function escribirModelosGratis(raiz, datos) {
  await escribirJson(rutaModelosGratis(raiz), datos);
}

export function entradaDeApp(datos, slug) {
  const entrada = datos?.apps?.[slug];
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return null;
  return normalizarEntrada(entrada);
}

export function normalizarEntrada(entrada) {
  if (!entrada || typeof entrada !== 'object') return null;
  const nombre = limpiar(entrada.nombre, 120);
  const idLmarena = limpiar(entrada.id_lmarena, 160);
  if (!nombre || !idLmarena) return null;
  return {
    nombre,
    id_lmarena: idLmarena,
    fuente: limpiar(entrada.fuente, 500),
    nota: limpiar(entrada.nota, 160),
    fecha: esFecha(entrada.fecha) ? entrada.fecha : null,
  };
}

export function idsLmarenaDe(lmarena) {
  const ids = new Set();
  for (const bloque of Object.values(lmarena?.categorias ?? {})) {
    for (const fila of bloque?.filas ?? []) ids.add(normalizar(fila.modelo));
  }
  return ids;
}

export function existeEnLmarena(id, ids) {
  const clave = normalizar(id ?? '');
  if (!clave) return false;
  if (ids.has(clave)) return true;
  for (const otro of ids) {
    if (otro.startsWith(clave) && restoEsVariante(otro.slice(clave.length))) return true;
  }
  return false;
}

export function actualizarConRss({ datos, propuestas, hoy }) {
  const salida = {
    version: datos?.version ?? 1,
    actualizado: datos?.actualizado ?? null,
    nota: datos?.nota ?? NOTA_ARCHIVO,
    apps: { ...(datos?.apps ?? {}) },
  };
  const cambios = [];
  const ignorados = [];

  for (const propuesta of propuestas ?? []) {
    const actual = entradaDeApp(salida, propuesta.slug);
    const nueva = normalizarEntrada({
      nombre: propuesta.nombre,
      id_lmarena: propuesta.id_lmarena,
      fuente: propuesta.fuente,
      nota: propuesta.nota ?? propuesta.cita,
      fecha: propuesta.fecha,
    });

    if (!nueva) {
      ignorados.push({ slug: propuesta.slug, motivo: 'faltan el modelo o el id de LMArena' });
      continue;
    }
    if (!nueva.fecha) {
      ignorados.push({ slug: propuesta.slug, motivo: 'el anuncio no trae fecha' });
      continue;
    }
    if (actual?.fecha && nueva.fecha <= actual.fecha) {
      ignorados.push({
        slug: propuesta.slug,
        motivo: `el anuncio (${nueva.fecha}) no es más nuevo que el dato actual (${actual.fecha})`,
      });
      continue;
    }
    salida.apps[propuesta.slug] = nueva;
    cambios.push({ slug: propuesta.slug, ...nueva });
  }

  if (cambios.length > 0) salida.actualizado = hoy;
  return { datos: salida, cambios, ignorados };
}

