// Herramientas de «Por temática» que no están en Wikidata y que revisa Claude
// a mano. Claude las deja en control/tematicas-para-sergio.json con su frase
// y su cita; Sergio pulsa Vale o No en «La cocina» y esa decisión se guarda en
// control/decisiones.json. Solo las que llevan «Vale» entran en la web.
//
// Formato de una decisión que escribe la cocina:
//   { "tipo": "tematica", "orden": "vale" | "no", "dominio": "ejemplo.com",
//     "fecha": "2026-12-08T10:00", "texto": "Diste el Vale a Ejemplo (Vídeo)." }
// Si hay varias decisiones para el mismo dominio, vale la última.

import path from 'node:path';
import { leerJson } from '../../comun/util.mjs';
import { dominio } from './tematicas.mjs';

export const RUTA_PARA_SERGIO = path.join('control', 'tematicas-para-sergio.json');
export const RUTA_DECISIONES = path.join('control', 'decisiones.json');

// Última decisión de Sergio para cada dominio: Map(dominio -> 'vale' | 'no').
export function decisionesTematicas(decisiones) {
  const mapa = new Map();
  for (const d of Array.isArray(decisiones) ? decisiones : []) {
    if (d?.tipo !== 'tematica') continue;
    // También vale el formato antiguo del panel: «decision»: «si» | «no».
    const crudo = String(d.orden ?? d.decision ?? '').toLowerCase();
    const orden = crudo === 'si' || crudo === 'sí' ? 'vale' : crudo;
    if (orden !== 'vale' && orden !== 'no') continue;
    const dom = String(d.dominio ?? '').toLowerCase().replace(/^www\./, '') || dominio(d.url);
    if (!dom) continue;
    mapa.set(dom, orden);
  }
  return mapa;
}

export function entradasParaSergio(archivo) {
  const lista = Array.isArray(archivo?.herramientas) ? archivo.herramientas : [];
  return lista
    .filter((h) => h && typeof h === 'object')
    .map((h) => ({ ...h, dominio: dominio(h.url) }))
    .filter((h) => h.dominio);
}

// La herramienta que entra en la web: exactamente lo que revisó Claude.
export function herramientaDeEntrada(entrada, hoy) {
  return {
    nombre: entrada.nombre,
    url: entrada.url,
    frase: entrada.frase,
    fuente: entrada.fuente,
    cita: entrada.cita,
    ...(entrada.wikidata ? { wikidata: entrada.wikidata } : {}),
    ...(entrada.revisado_a_mano ? { revisado_a_mano: entrada.revisado_a_mano } : {}),
    comprobado: entrada.comprobado,
    alta: hoy,
  };
}

// Las que tienen «Vale» de Sergio, en el orden de la lista de Claude.
export function aprobadasPorSergio({ paraSergio, decisiones }) {
  const mapa = decisionesTematicas(decisiones);
  return entradasParaSergio(paraSergio).filter((e) => mapa.get(e.dominio) === 'vale');
}

// Dominios que ya no tienen que volver a la lista de propuestas para Claude:
// los que Claude ya revisó y los que Sergio ya decidió.
export function dominiosYaRevisados({ paraSergio, decisiones }) {
  const set = new Set(entradasParaSergio(paraSergio).map((e) => e.dominio));
  for (const d of decisionesTematicas(decisiones).keys()) set.add(d);
  for (const d of Array.isArray(paraSergio?.descartadas) ? paraSergio.descartadas : []) {
    const dom = String(d?.dominio ?? '').toLowerCase().replace(/^www\./, '') || dominio(d?.url);
    if (dom) set.add(dom);
  }
  return set;
}

// El Revisor solo acepta un alta sin Wikidata si coincide al pie de la letra
// con lo que revisó Claude y Sergio le dio el Vale.
export function altaAprobadaPorSergio({ alta, paraSergio, decisiones }) {
  const d = dominio(alta?.herramienta?.url);
  if (!d) return false;
  if (decisionesTematicas(decisiones).get(d) !== 'vale') return false;
  const entrada = entradasParaSergio(paraSergio).find((e) => e.dominio === d);
  if (!entrada) return false;
  if (entrada.tema !== alta.tema) return false;
  return ['nombre', 'url', 'frase', 'fuente', 'cita'].every((k) => entrada[k] === alta.herramienta[k]);
}

export async function cargarAprobacion(raiz) {
  const paraSergio = await leerJson(path.join(raiz, RUTA_PARA_SERGIO), null);
  const decisiones = await leerJson(path.join(raiz, RUTA_DECISIONES), []);
  return { paraSergio, decisiones };
}
