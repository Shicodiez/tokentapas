// Las cuentas del test «¿Qué IA te pega?». Las usan la página (en el navegador) y agentes/pruebas/test-ia.mjs.
// Lo que se llevan las tres primeras de la carta en cada tarea. Las demás, nada.
const PARTE = [1, .6, .35];
/** @param {number[]} elegidas opción de cada pregunta  @param {Record<string,string[]>} orden tarea → slugs, de mejor a peor  @param {{tareas?:any,rasgos?:any}[][]} pesos  @param {Record<string,number>} ajuste peso de cada IA para hoy (src/lib/test-ia-equilibrio.mjs) */
export function puntuar(elegidas, orden, pesos, slugs, ajuste = {}) {
  const puntos = Object.fromEntries(slugs.map((s) => [s, 0])), tareas = {}, rasgos = new Set();
  elegidas.forEach((o, p) => {
    const op = pesos[p][o];
    for (const [t, v] of Object.entries(op.tareas ?? {})) { tareas[t] = (tareas[t] ?? 0) + v; (orden[t] ?? []).forEach((s, i) => { if (s in puntos) puntos[s] += v * (PARTE[i] ?? 0); }); }
    for (const [r, quien] of Object.entries(op.rasgos ?? {})) for (const [s, v] of Object.entries(quien)) if (s in puntos) { puntos[s] += v; rasgos.add(`${r}:${s}`); }
  });
  for (const s of slugs) puntos[s] *= ajuste[s] ?? 1;
  return { puesto: [...slugs].sort((a, b) => puntos[b] - puntos[a]), puntos, tareas: Object.keys(tareas).sort((a, b) => tareas[b] - tareas[a]), rasgos: [...rasgos] };
}
