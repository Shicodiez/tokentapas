// LMArena puede dar dos filas con el mismo nombre: no deben parar el ranking, y un cambio de verdad sí. Sin internet.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { verificarLmarena } from '../verificador/lib/fuentes.mjs';
import { descargarLmarena } from '../explorador/lib/lmarena.mjs';
import { rankingParado } from '../vigilante/lib/datos.mjs';
let mal = 0; const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const propuesta = JSON.parse(await readFile('agentes/bandeja/_lmarena.json', 'utf8')); const copia = () => structuredClone(propuesta);
const verificar = (nueva) => verificarLmarena({ propuesta, tareas: [], descargar: async () => nueva });
await prueba('la descarga de hoy, con sus nombres repetidos, coincide consigo misma', async () => { const r = await verificar(copia()); assert.equal(r.ok, true, r.motivo); assert.deepEqual(r.avisos, []); });
await prueba('da igual el orden de las filas', async () => { const n = copia(); for (const b of Object.values(n.categorias)) b.filas.reverse(); assert.equal((await verificar(n)).ok, true); });
await prueba('si las cifras cambian de verdad, se sigue parando', async () => { const n = copia(); for (const f of Object.values(n.categorias)[0].filas.slice(0, 12)) f.puntuacion += 40; const r = await verificar(n); assert.equal(r.ok, false); assert.match(r.motivo, /12 graves/); });
await prueba('si uno de los repetidos cambia mucho, se nota', async () => { const n = copia(); const f = n.categorias['text:overall'].filas.filter((x) => x.modelo === 'Qwen3.8-27B'); if (f.length < 2) return; f.forEach((x) => { x.puntuacion += 60; }); const r = await verificar(n); assert(r.motivos.some((m) => m.includes('Qwen3.8-27B')), 'no lo ve'); });
await prueba('un 429 al mirar la licencia se repite; si sigue, no se publica', async () => {
  let n = 0; const r = await descargarLmarena({ tareas: [], log() {}, pedirImpl: async () => (n++ < 1 ? { ok: false, motivo: '429', estado: 429 } : { ok: true, texto: '{"tags":["license:cc-by-4.0"]}' }) }); assert.equal(n, 2); assert.doesNotMatch(r.motivo ?? '', /licencia/);
  n = 0; const s = await descargarLmarena({ tareas: [], log() {}, pedirImpl: async () => { n++; return { ok: false, motivo: '429', estado: 429 }; } }); assert.equal(n, 3); assert.match(s.motivo, /licencia/);
});
await prueba('el Vigilante avisa a los dos días sin ranking, y no antes', () => { const d = { descargado: '2026-12-23T12:10:46Z' }; assert.equal(rankingParado(d, '2026-12-24'), null); assert.match(rankingParado(d, '2026-12-25'), /2 días/); assert(rankingParado(null, '2026-12-25')); });
console.log(mal ? `${mal} pruebas mal` : 'Todo bien'); process.exitCode = mal ? 1 : 0;
