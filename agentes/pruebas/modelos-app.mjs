// Guardián del fallo 5 (23 dic 2026): cada tarea de la prueba distingue el modelo del ranking y el de la app gratis.
// Uso: node agentes/pruebas/modelos-app.mjs   (sin internet y sin paquetes)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compararConApp } from '../../src/lib/modelos-app.mjs';
import { avisosModelosApp } from '../vigilante/lib/modelos-app.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const datos = JSON.parse(leer('data/modelos-app.json'));
const canon = JSON.parse(leer('agentes/tareas.json')).tareas.map((t) => t.slug);

// 1. El archivo está bien y las tareas existen
for (const [t, tipo] of Object.entries(datos.tareas)) { assert.ok(canon.includes(t), `${t} no es una tarea`); assert.ok(datos[tipo], `falta el grupo ${tipo}`); }
assert.ok(leer('src/pages/que-ia-uso/[tarea].astro').includes('<ModeloApp '), 'la página de tarea ya no lleva el recuadro');
assert.deepEqual(avisosModelosApp(datos, {}, '2026-12-23').filter((a) => a.nivel === 'urgente'), []);

// 2. Compara bien: igual aunque piense más, otro si cambia la versión, y sin dato = por confirmar
const d = { tareas: { a: 'chat' }, chat: { x: { modelo: 'Uno 2', mismos: ['Uno-2'], nota: 'n', fuente: 'https://a.b', comprobado: '2026-01-01' }, y: { modelo: null } } };
const estado = (slug, modelo) => compararConApp(d, 'a', [{ slug, modelo }])[0].estado;
assert.equal(estado('x', 'Uno 2 (Max)'), 'igual');
assert.equal(estado('x', 'Uno 2 Grande'), 'otro');
assert.equal(estado('y', 'Dos'), 'confirmar');
assert.equal(estado('z', 'Tres'), 'confirmar');
assert.equal(compararConApp(d, 'otra', []), null);

// 3. Avisa de lo viejo, de lo que falta y de un archivo roto
const textos = (x, r, hoy) => avisosModelosApp(x, r, hoy).map((a) => a.texto).join('\n');
assert.match(textos({ tareas: { a: 'chat' }, chat: { x: d.chat.x } }, { a: [{ slug: 'z' }] }, '2026-03-01'), /z \(chat\)[\s\S]*sin comprobar/);
assert.match(textos(null, {}, '2026-03-01'), /roto/);
console.log('bien: el modelo del ranking y el de la app gratis no se confunden');
