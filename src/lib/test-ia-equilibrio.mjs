// Equilibrio del test «¿Qué IA te pega?» (fallo 7, 23 dic 2026).
// Los puestos de la pizarra cambian cada día, así que unos puntos fijos se descompensan solos: ChatGPT llegó a salir el 25,7 % de las veces y Gemini el 4,1 %.
// Al construir la web se prueban TODAS las combinaciones de respuestas con los puestos de hoy y se busca un peso por IA para que cada una salga entre MINIMO y MAXIMO.
// El peso multiplica: quien no suma nada sigue en cero, así que nunca gana una IA sin un motivo que enseñar.
// Solo se usa al construir y en la prueba; al navegador va el resultado (`ajuste`), no esta cuenta.
import { puntuar } from './test-ia-cuentas.mjs';
export const MINIMO = .07, MAXIMO = .16;
const VUELTAS = 400, PASO = .12;

/** Puntos sin ajustar de cada combinación de respuestas: una fila de slugs.length números por combinación. */
export function todas(orden, pesos, slugs) {
  // Los puntos solo se suman, así que basta con los de cada opción por separado.
  const porOpcion = pesos.map((ops, p) => ops.map((_, o) => { const solo = pesos.map((x, i) => (i === p ? x : [{}])); const { puntos } = puntuar(pesos.map((_, i) => (i === p ? o : 0)), orden, solo, slugs); return slugs.map((s) => puntos[s]); }));
  return porOpcion.reduce((filas, ops) => filas.flatMap((f) => ops.map((o) => f.map((v, i) => v + o[i]))), [slugs.map(() => 0)]);
}
/** Qué parte de las veces gana cada IA. En un empate gana la primera de la lista, igual que en puntuar(). */
export function reparto(filas, factores) {
  const gana = factores.map(() => 0);
  for (const f of filas) { let g = 0, max = f[0] * factores[0]; for (let i = 1; i < f.length; i++) { const v = f[i] * factores[i]; if (v > max) { max = v; g = i; } } gana[g] += 1; }
  return gana.map((n) => n / filas.length);
}
/** Peso de cada IA para hoy. Solo toca a las que se salen, y poco a poco. */
export function equilibrar(orden, pesos, slugs) {
  const filas = todas(orden, pesos, slugs);
  const fuera = (r) => r.reduce((t, x) => t + Math.max(0, MINIMO - x) + Math.max(0, x - MAXIMO), 0);
  let factores = slugs.map(() => 1), mejor = { factores, fuera: Infinity, r: [] };
  for (let v = 0; v < VUELTAS; v++) {
    const r = reparto(filas, factores), f = fuera(r);
    if (f < mejor.fuera) mejor = { factores, fuera: f, r };
    if (f === 0) break;
    const paso = PASO / (1 + v / 40);
    factores = factores.map((x, i) => Math.round(1e4 * x * (r[i] < MINIMO ? 1 + paso * Math.min(1, (MINIMO - r[i]) / MINIMO + .1) : r[i] > MAXIMO ? 1 - paso * Math.min(1, (r[i] - MAXIMO) / MAXIMO + .1) : 1)) / 1e4);
  }
  return { ajuste: Object.fromEntries(slugs.map((s, i) => [s, mejor.factores[i]])), reparto: Object.fromEntries(slugs.map((s, i) => [s, mejor.r[i]])), conseguido: mejor.fuera === 0 };
}
