// Ideas de artículos: no repite, no cuela temas delicados y nunca toca la cola de Sergio. Sin internet ni claves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { avisoIdeas, lunesDe, procesar, seParecen, SISTEMA } from '../ideas/index.mjs';

let mal = 0;
const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal += 1; console.log(`FALLO ${n}: ${e.message}`); } };
const casa = (extra = {}) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'ideas-'));
  const poner = (f, v) => { fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true }); fs.writeFileSync(path.join(raiz, f), JSON.stringify(v)); };
  poner('data/guias-fondo/a.json', { titulo: '¿Qué es Copilot y para qué sirve?' });
  poner('data/tareas.json', { tareas: [{ titulo: 'Crear vídeos' }] });
  poner('control/analista.json', { search_console: { consultas: [{ consulta: 'menu semanal ia', impresiones: 12 }] } });
  for (const [f, v] of Object.entries(extra)) poner(f, v);
  return { raiz, leer: (f) => JSON.parse(fs.readFileSync(path.join(raiz, f), 'utf8')) };
};
const TEMAS = ['organizar la mudanza', 'preparar una entrevista', 'ordenar fotos familiares', 'escribir una reclamación', 'planear un viaje barato en tren', 'crear fichas de repaso', 'hacer un inventario del trastero', 'preparar un discurso de boda', 'resumir una reunión grabada', 'montar un huerto en el balcón', 'corregir un cartel del negocio', 'inventar juegos para niños', 'comparar dos contratos de alquiler', 'aprender acordes de guitarra', 'planificar la limpieza semanal'];
const idea = (t, extra = {}) => ({ titulo: `Cómo ${t} con IA`, enfoque: 'Aprenderá a hacerlo paso a paso con un ejemplo que puede copiar y cambiar.', porque: 'Le sirve a quien no sabe por dónde empezar.', consulta: '', ...extra });
const ia = (ideas, visto = []) => async (p) => { visto.push(p); return { json: { ideas } }; };
const log = () => {};

await prueba('salen 10, con su semana, y la cola de Sergio no se toca', async () => {
  const cola = [{ id: 'x', titulo: 'Cómo analizar tu Instagram con IA', estado: 'cola' }];
  const c = casa({ 'control/articulos.json': cola });
  const r = await procesar({ raiz: c.raiz, hoy: '2026-12-30', preguntar: ia(TEMAS.map((t) => idea(t))), log });
  assert.equal(r.hecho, true);
  const s = c.leer('control/ideas.json');
  assert.equal(s.ideas.length, 10); assert.equal(s.semana, '2026-12-28'); assert.equal(new Set(s.ideas.map((i) => i.id)).size, 10);
  assert.deepEqual(c.leer('control/articulos.json'), cola);
});
await prueba('no repite lo que hay, lo de la cola, lo rechazado ni lo ya propuesto', async () => {
  const c = casa({ 'control/articulos.json': [{ id: 'x', titulo: 'Cómo analizar tu Instagram con IA', estado: 'cola' }, { id: 'y', titulo: 'Cómo organizar la mudanza con IA', estado: 'no', consejo: 'muy soso' }], 'control/ideas.json': { semana: '2026-12-21', ideas: [], anteriores: ['Cómo preparar una entrevista con IA'] } });
  const visto = [];
  await procesar({ raiz: c.raiz, hoy: '2026-12-28', preguntar: ia([idea('analizar Instagram'), ...TEMAS.map((t) => idea(t))], visto), log });
  const t = c.leer('control/ideas.json').ideas.map((i) => i.titulo).join('|');
  assert.doesNotMatch(t, /Instagram|mudanza|entrevista/); assert.match(visto[0].usuario, /muy soso/); assert.equal(visto[0].sistema, SISTEMA);
});
await prueba('fuera precios, lugares, «la mejor IA» y temas a medias', async () => {
  const c = casa();
  await procesar({ raiz: c.raiz, hoy: '2026-12-28', preguntar: ia([idea('vender por 20 euros'), idea('viajar a Francia'), { ...idea('x'), titulo: '¿Cuál es la mejor IA para reels?' }, idea('hacer pan casero', { enfoque: 'Pan.' }), ...TEMAS.slice(0, 3).map((t) => idea(t))]), log });
  assert.equal(c.leer('control/ideas.json').ideas.length, 3); assert.equal(c.leer('agentes/registro/ideas.json').estado, 'ojo');
});
await prueba('la cifra de búsquedas la pone el código y solo si la búsqueda existe', async () => {
  const c = casa();
  await procesar({ raiz: c.raiz, hoy: '2026-12-28', preguntar: ia([idea('hacer el menú de la semana', { consulta: 'menu semanal ia' }), idea(TEMAS[0], { consulta: 'me lo invento' })]), log });
  const [a, b] = c.leer('control/ideas.json').ideas; assert.deepEqual(a.busqueda, { texto: 'menu semanal ia', veces: 12 }); assert.equal(b.busqueda, undefined);
});
await prueba('una vez por semana, y lo no decidido aguanta solo una semana más', async () => {
  const v = (id, semana) => ({ id, semana, titulo: id, enfoque: '', porque: '' });
  const c = casa({ 'control/articulos.json': [{ id: 'decidida', titulo: 'zzz', estado: 'no' }], 'control/ideas.json': { semana: '2026-12-21', anteriores: [], ideas: [v('decidida', '2026-12-21'), v('pendiente', '2026-12-21'), v('vieja', '2026-12-14')] } });
  await procesar({ raiz: c.raiz, hoy: '2026-12-28', preguntar: ia(TEMAS.map((t) => idea(t))), log });
  const ids = c.leer('control/ideas.json').ideas.map((i) => i.id);
  assert.ok(ids.includes('pendiente')); assert.ok(!ids.includes('decidida') && !ids.includes('vieja')); assert.equal(ids.length, 11);
  assert.equal((await procesar({ raiz: c.raiz, hoy: '2026-12-31', preguntar: () => assert.fail('ha vuelto a gastar'), log })).hecho, false);
});
await prueba('si la IA falla, no se pierden las ideas de antes', async () => {
  const antes = { semana: '2026-12-21', ideas: [], anteriores: ['a'] }; const c = casa({ 'control/ideas.json': antes });
  const r = await procesar({ raiz: c.raiz, hoy: '2026-12-28', preguntar: async () => { throw new Error('caída'); }, log });
  assert.equal(r.error, 'caída'); assert.deepEqual(c.leer('control/ideas.json'), antes); assert.equal(c.leer('agentes/registro/ideas.json').estado, 'fallo');
});
await prueba('el Vigilante avisa desde el martes si no han salido', () => {
  assert.equal(lunesDe('2027-01-03'), '2026-12-28'); assert.equal(avisoIdeas({ semana: '2026-12-21' }, '2026-12-28'), null);
  assert.ok(avisoIdeas({ semana: '2026-12-21' }, '2026-12-29')); assert.equal(avisoIdeas({ semana: '2026-12-28' }, '2026-12-29'), null); assert.equal(avisoIdeas(null, '2026-12-29'), null);
  assert.ok(seParecen('Cómo analizar tu Instagram con IA', '¿Cómo analizar Instagram con IA gratis?')); assert.ok(!seParecen('Cómo hacer un reel con IA', 'Cómo hacer un menú con IA'));
});
if (mal) process.exitCode = 1; else console.log('Todo bien.');
