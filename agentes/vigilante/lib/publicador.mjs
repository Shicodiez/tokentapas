// Pasos del Publicador que tienen que dejar su registro cada día. Si GitHub
// se salta uno (porque el anterior falló), el Vigilante lo avisa como urgente.
// Un paso que corrió bien pero no tenía nada que publicar no es un fallo.

import path from 'node:path';
import { leerJson } from './comun.mjs';

export const PASOS_PUBLICADOR = [
  { archivo: 'publicador.json', nombre: 'Novedades' },
  { archivo: 'publicador-guias.json', nombre: 'Guías' },
  { archivo: 'publicador-tematicas.json', nombre: 'Por temática' },
  { archivo: 'publicador-trucos-gente.json', nombre: 'Trucos de la gente' },
  { archivo: 'publicador-montajes.json', nombre: 'Montajes' },
  { archivo: 'publicador-complementos.json', nombre: 'Complementos' },
];

export async function avisosDePasosPublicador({ raiz, hoy } = {}) {
  const avisos = [];
  for (const paso of PASOS_PUBLICADOR) {
    const ruta = path.join(raiz, 'agentes', 'registro', paso.archivo);
    const registro = await leerJson(ruta, null);
    let motivo = null;
    if (!registro) {
      motivo = 'no hay registro';
    } else if (registro.fecha_dia !== hoy) {
      motivo = `su último registro es del ${registro.fecha_dia ?? 'día desconocido'}`;
    } else if (registro.estado !== 'ok') {
      motivo = `su estado es «${registro.estado ?? 'sin estado'}»`;
    }
    if (!motivo) continue;
    avisos.push({
      nivel: 'urgente',
      texto: `El paso “${paso.nombre}” del Publicador no ha corrido hoy: ${motivo}.`,
      agente: 'publicador',
      tipo: 'publicador',
    });
  }
  return avisos;
}
