// Alarma de Google (Claude, 1 ene 2027). El 21 dic 2026 las apariciones cayeron de 928 a 34 y nadie lo vio en diez días.
// Lee control/indexacion.json, que se pone al día cada mañana, y devuelve los avisos.
import { diasEntre } from '../../comun/util.mjs';

const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const SALTO_MAXIMO = 20; // direcciones nuevas para Google en una semana

export function avisosGoogle(datos, hoy) {
  const avisos = [];
  const dias = datos?.busquedas?.dia;
  const frescos = datos?.busquedas_fecha ?? datos?.fecha;
  if (!Array.isArray(dias) || !frescos || diasEntre(frescos, hoy) > 3) {
    return [{ nivel: 'ojo', clave: 'google:sin-datos', texto: 'La alarma de Google está a ciegas: hace más de tres días que no llegan las apariciones. Mirar el workflow «Indexación en Google».' }];
  }
  // Google tarda unos dos días en cerrar las cifras: los últimos no se cuentan.
  // Un día sin fila es un día con cero apariciones, no un dato que falte.
  const por = new Map(dias.map(([f, , imp]) => [f, imp]));
  const serie = [];
  for (let n = 3; n <= 12; n++) {
    const f = new Date(Date.parse(`${hoy}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
    serie.push(por.get(f) ?? 0); // de más nuevo a más viejo
  }
  const ahora = media(serie.slice(0, 2)), antes = media(serie.slice(3, 10));
  if (antes >= 20 && ahora < antes / 2) {
    avisos.push({ nivel: 'urgente', clave: 'google:caida', texto: `Google nos enseña mucho menos: de unas ${Math.round(antes)} apariciones al día a ${Math.round(ahora)}. No publicar nada nuevo hasta saber por qué (docs/ANTES-DE-PUBLICAR.md).` });
  }
  const h = datos.historia ?? [], [a, b] = h.slice(-2);
  if (a && b && b.total - a.total > SALTO_MAXIMO) {
    avisos.push({ nivel: 'urgente', clave: 'google:salto', texto: `Google ve ${b.total - a.total} direcciones más que la última vez (de ${a.total} a ${b.total}). Es demasiado de golpe.` });
  }
  if (a && b && a.guardadas >= 20 && b.guardadas < a.guardadas * 0.7 && b.total >= a.total * 0.9) {
    avisos.push({ nivel: 'urgente', clave: 'google:expulsa', texto: `Google ha soltado páginas: de ${a.guardadas} guardadas a ${b.guardadas}.` });
  }
  return avisos;
}
