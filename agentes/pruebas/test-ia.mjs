// Control del test «¿Qué IA te pega?»: prueba TODAS las combinaciones de respuestas con los resultados de hoy.
// Falla si alguna IA no sale casi nunca, si una se lo lleva casi todo, si un resultado sale sin motivos o si un texto habla de pago o de lugares.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { PREGUNTAS, RASGOS, RESULTADOS, pesos, textosTest } from '../../src/lib/test-ia.mjs';
import { puntuar } from '../../src/lib/test-ia-cuentas.mjs';
import { equilibrar } from '../../src/lib/test-ia-equilibrio.mjs';
import { paisMencionado } from '../comun/paises.mjs';
import { motivoEstilo } from '../comun/estilo.mjs';
const leer = (f) => JSON.parse(fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
const slugs = fs.readdirSync(new URL('../../data/ias/', import.meta.url)).map((f) => f.replace('.json', ''));
const tareas = leer('agentes/tareas.json').tareas.map((t) => t.slug);
const orden = Object.fromEntries(tareas.map((t) => [t, [...leer(`data/resultados/${t}.json`).ranking].sort((a, b) => a.posicion - b.posicion || b.nota - a.nota).map((f) => f.slug)]));
assert.deepEqual(Object.keys(RESULTADOS).sort(), [...slugs].sort(), 'hay un resultado por cada IA de la carta');
for (const p of PREGUNTAS) for (const o of p.opciones) {
  for (const t of Object.keys(o.tareas ?? {})) assert.ok(tareas.includes(t), `tarea desconocida: ${t}`);
  for (const [r, quien] of Object.entries(o.rasgos ?? {})) for (const s of Object.keys(quien)) assert.ok(RASGOS[r]?.[s], `falta el motivo: ${r} de ${s}`);
}
for (const t of textosTest()) {
  assert.ok(!/gratis|de pago|\bpag(o|ar|as)\b|\bcobr|precio|suscrip|€|\$/i.test(t), `habla de pago: ${t}`);
  assert.equal(paisMencionado(t), null, `nombra un lugar: ${t}`);
  assert.equal(motivoEstilo(t), null, t);
}
const { ajuste } = equilibrar(orden, pesos, slugs);
const gana = Object.fromEntries(slugs.map((s) => [s, 0])); let total = 0, sinMotivo = 0;
const recorrer = (e) => {
  if (e.length < PREGUNTAS.length) { PREGUNTAS[e.length].opciones.forEach((_, i) => recorrer([...e, i])); return; }
  const r = puntuar(e, orden, pesos, slugs, ajuste), g = r.puesto[0]; gana[g] += 1; total += 1;
  if (!r.rasgos.some((x) => x.endsWith(`:${g}`)) && !r.tareas.some((t) => orden[t].indexOf(g) >= 0 && orden[t].indexOf(g) < 3)) sinMotivo += 1;
};
recorrer([]);
for (const [s, n] of Object.entries(gana).sort((a, b) => b[1] - a[1])) console.log(`${s.padEnd(9)} ${(100 * n / total).toFixed(1)} %`);
console.log(`${total} combinaciones, ${sinMotivo} sin motivo`);
for (const [s, n] of Object.entries(gana)) assert.ok(n / total > .05 && n / total < .25, `${s} sale en el ${(100 * n / total).toFixed(1)} %`);
assert.equal(sinMotivo, 0);
// Que aguante mañana: una IA primera en todas las tareas, y puestos barajados (siempre los mismos, para que la prueba no baile)
const aguanta = (caso, o) => assert.ok(equilibrar(o, pesos, slugs).conseguido, `el test se descompensa con ${caso}`);
for (const s of slugs) aguanta(`${s} primera en todo`, Object.fromEntries(tareas.map((t) => [t, [s, ...orden[t].filter((x) => x !== s)]])));
let semilla = 7; const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
for (let i = 1; i <= 100; i++) aguanta(`los puestos barajados (${i})`, Object.fromEntries(tareas.map((t) => [t, slugs.map((s) => [azar(), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1])])));
console.log('Test «¿Qué IA te pega?»: correcto');
