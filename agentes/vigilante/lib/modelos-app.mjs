// Vigila data/modelos-app.json (fallo 5, 23 dic 2026): qué modelo toca en la app gratis de cada IA. Lo escribe solo Claude.
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { diasEntre } from './comun.mjs';
export const DIAS_PARA_REVISAR = 35;

// rankings: { tarea: [filas del ranking de hoy, solo de las 10 IAs] }
export function avisosModelosApp(datos, rankings, hoy) {
  const avisos = [];
  const anadir = (nivel, texto) => avisos.push({ nivel, texto, agente: 'vigilante', tipo: 'modelos-app' });
  if (!datos?.tareas || !Object.keys(datos.tareas).length) {
    anadir('urgente', 'data/modelos-app.json no existe o está roto: las tareas no dicen qué modelo toca en la app gratis.');
    return avisos;
  }
  const viejas = new Set(), faltan = new Set();
  for (const [tarea, tipo] of Object.entries(datos.tareas)) {
    for (const f of rankings[tarea] ?? []) if (!datos[tipo]?.[f.slug]) faltan.add(`${f.slug} (${tipo})`);
  }
  for (const tipo of new Set(Object.values(datos.tareas))) {
    for (const [slug, x] of Object.entries(datos[tipo] ?? {})) {
      if (!x.nota || !/^https:\/\//.test(x.fuente ?? '') || !x.comprobado) { anadir('urgente', `Modelo de la app de ${slug} (${tipo}): le falta la nota, la fuente o la fecha.`); continue; }
      const m = motivosDePago(x.nota);
      if (m.length) anadir('urgente', `Modelo de la app de ${slug} (${tipo}): la nota habla de precios o de un plan con nombre («${m[0].texto}»).`);
      const dias = diasEntre(x.comprobado, hoy);
      if (dias === null || dias > DIAS_PARA_REVISAR) viejas.add(`${slug} (${tipo}, ${x.comprobado})`);
    }
  }
  if (faltan.size) anadir('info', `Han entrado en el ranking y no se ha mirado qué modelo da su app gratis: ${[...faltan].join(', ')}. Salen como «Por confirmar» hasta que Claude lo mire.`);
  if (viejas.size) anadir('info', `Modelo de la app gratis sin comprobar hace más de ${DIAS_PARA_REVISAR} días: ${[...viejas].join(', ')}. Claude tiene que volver a mirarlo en la ayuda oficial (data/modelos-app.json).`);
  return avisos;
}
