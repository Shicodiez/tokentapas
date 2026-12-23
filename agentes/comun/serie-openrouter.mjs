// Serie diaria de OpenRouter (Claude, 23 dic 2026). `data/openrouter.json` se machaca cada día; aquí se guarda cada
// día aparte en `data/historico/openrouter.json`. Cada fila de OpenRouter es el total de UN día completo (UTC).
// En cada pasada se vuelven a pedir los últimos 7 días y, si falta alguno antes, desde el primero que falte
// (OpenRouter deja pedir hasta 366 días): un día perdido se rellena solo. Código puro, sin red.
import { diasEntre, esFecha, sumarDias } from './util.mjs';

export const RUTA_SERIE = 'data/historico/openrouter.json';
export const INICIO_SERIE = '2026-11-01';
export const DIAS_REPASO = 7;
const MAX_DIAS_PETICION = 366;

const diasDe = (serie) => (Array.isArray(serie?.dias) ? serie.dias.filter((d) => esFecha(d?.fecha)) : []);

// Días que faltan entre el inicio y `hasta` (incluidos los dos).
export function huecosDeSerie(serie, hasta, inicio = INICIO_SERIE) {
  const hay = new Set(diasDe(serie).map((d) => d.fecha));
  const faltan = [];
  for (let f = inicio; f <= hasta; f = sumarDias(f, 1)) if (!hay.has(f)) faltan.push(f);
  return faltan;
}

export function desdeParaPedir(serie, ayer, inicio = INICIO_SERIE) {
  const repaso = sumarDias(ayer, -(DIAS_REPASO - 1));
  const desde = [repaso, huecosDeSerie(serie, ayer, inicio)[0] ?? repaso].sort()[0];
  const tope = sumarDias(ayer, -(MAX_DIAS_PETICION - 1));
  return desde < tope ? tope : desde;
}

// Junta lo guardado con lo recién bajado. Lo nuevo manda (OpenRouter puede corregir un día);
// un día que no venga en la descarga nunca se borra.
export function juntarSerie(serie, datos, dias) {
  const porFecha = new Map(diasDe(serie).map((d) => [d.fecha, d]));
  for (const d of dias ?? []) {
    if (esFecha(d?.fecha) && Object.keys(d.modelos ?? {}).length > 0) porFecha.set(d.fecha, { fecha: d.fecha, modelos: d.modelos });
  }
  return {
    fuente: datos.fuente,
    url: datos.url,
    licencia: datos.licencia,
    cita: datos.cita,
    as_of: datos.as_of,
    dias: [...porFecha.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}

// Avisos para el Vigilante. Lo normal es que el último día guardado sea ayer.
export function avisosSerieOpenrouter(serie, hoy, inicio = INICIO_SERIE) {
  const fechas = diasDe(serie).map((d) => d.fecha).sort();
  if (fechas.length === 0) return ['La serie diaria de OpenRouter no existe o está rota (data/historico/openrouter.json).'];
  const avisos = [];
  const ultima = fechas.at(-1);
  const dias = diasEntre(ultima, hoy);
  if (dias > 2) avisos.push(`La serie diaria de OpenRouter está parada: el último día guardado es el ${ultima}. Mirar la clave OPENROUTER_API_KEY y el Verificador.`);
  const huecos = huecosDeSerie(serie, ultima, inicio);
  if (huecos.length) avisos.push(`A la serie diaria de OpenRouter le faltan ${huecos.length} días (el primero, ${huecos[0]}) y no se han rellenado solos.`);
  return avisos;
}
