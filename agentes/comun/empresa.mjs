import { normalizar } from './util.mjs';

// xAI pasó a llamarse SpaceXSI (16 dic 2026). Las dos formas son la misma
// empresa para deduplicar y para reconocer avisos de fuentes.
const ALIAS_EMPRESA = new Map([
  ['xai', 'spacexsi'],
  ['spacexsi', 'spacexsi'],
  ['spacex', 'spacexsi'],
]);

export function empresaCanonica(valor) {
  const normal = normalizar(valor);
  return ALIAS_EMPRESA.get(normal) ?? normal;
}

export function mismaEmpresa(a, b) {
  const ca = empresaCanonica(a);
  const cb = empresaCanonica(b);
  return Boolean(ca && cb && ca === cb);
}

export function restoEsVariante(resto) {
  if (!resto) return true;
  const compacto = String(resto).replace(/\s+/g, '');
  const sufijos = /^(high|xhigh|max|low|medium|minimal|thinking|preview|latest|beta|alpha|reasoning|nonreasoning)/;
  if (sufijos.test(compacto)) return true;
  const sinFecha = compacto.replace(/^\d{8}/, '');
  return sinFecha !== compacto && (sinFecha === '' || sufijos.test(sinFecha));
}

// Productos que su compañía ha cerrado aunque sigan en los rankings (Claude, 17 dic 2026).
// Sora: app y web cerradas el 26 abr 2026 y API el 24 sep 2026. https://help.openai.com/en/articles/20001152
const CERRADOS = [/^sora\b/i];
export const estaCerrado = (modelo) => CERRADOS.some((r) => r.test(String(modelo ?? '')));

export function orgsDe(appCfg) {
  return new Set((appCfg?.lmarena_orgs ?? []).map((o) => normalizar(o)));
}

export function mejorEmpresaEnCategorias({ categorias, orgs }) {
  let mejor = null;
  for (const [clave, bloque] of Object.entries(categorias ?? {})) {
    for (const fila of bloque?.filas ?? []) {
      if (!orgs.has(normalizar(fila.organizacion ?? ''))) continue;
      if (!Number.isFinite(Number(fila.posicion)) || estaCerrado(fila.modelo)) continue;
      const candidato = {
        ...fila,
        categoria: clave,
        fecha_datos: fila.fecha ?? bloque.fecha_datos ?? null,
      };
      if (
        !mejor ||
        candidato.posicion < mejor.posicion ||
        (candidato.posicion === mejor.posicion && Number(candidato.puntuacion ?? 0) > Number(mejor.puntuacion ?? 0))
      ) {
        mejor = candidato;
      }
    }
  }
  return mejor;
}

export function mejorGlobal({ lmarena, orgs }) {
  const overall = lmarena?.categorias?.['text:overall'];
  if (overall) {
    const r = mejorEmpresaEnCategorias({ categorias: { 'text:overall': overall }, orgs });
    if (r) return r;
  }
  return mejorEmpresaEnCategorias({ categorias: lmarena?.categorias, orgs });
}

export function modelosEmpresaPorTarea({ lmarena, tareas, equivalencias }) {
  const nombres = new Set();
  for (const tarea of tareas ?? []) {
    const categorias = {};
    for (const clave of tarea.lmarena ?? []) {
      if (lmarena?.categorias?.[clave]) categorias[clave] = lmarena.categorias[clave];
    }
    for (const appCfg of Object.values(equivalencias?.apps ?? {})) {
      if (appCfg?.pagando_auto === false) continue;
      const r = mejorEmpresaEnCategorias({ categorias, orgs: orgsDe(appCfg) });
      if (r) nombres.add(r.modelo);
    }
  }
  return [...nombres];
}
