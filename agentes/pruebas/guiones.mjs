// Pruebas de los guiones que Sergio aprueba en La cocina antes de hacer el vídeo, sin internet ni Gemini.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { hacerGuion } from '../videos/guion.mjs';
import { guardar, fallo } from '../videos/index.mjs';
import { fallosFrases } from '../videos/editar.mjs';
import { leerEscritos, preparar, reservados, siguienteEscrito } from '../videos/lib/escritos.mjs';
import { todosLosTemas } from '../videos/lib/temas.mjs';
import { textosRedes } from '../videos/lib/reglas.mjs';
import { comprobar as bluesky } from '../redes/lib/bluesky.mjs';

let mal = 0;
const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const F = (gancho, pulla, repregunta, solucion, reaccion, remate) => ({ gancho, pulla, repregunta, solucion, reaccion, remate });
const comun = { rotulo: ['¿Y ESO?', '¿QUÉ ES?'], pizarra: ['PRUEBA', 'DE GUION'], cartones: [], coge: false, icono: null, titulo: 'Una prueba con la inteligencia artificial', entradilla: 'Una prueba para ver si el guion escrito se usa como toca.', alt: 'Dibujos de papel recortado en un bar. Un cliente habla con el camarero y el camarero le contesta lo que toca en esta prueba.', fecha: 'f1' };
const LIBRE = { ...comun, id: 'libre', tema: 'Que te pregunte antes (La escuela: El prompt perfecto)', cliente: 'clienta-02', estado: 'vale', frases: F('La IA me ha montado una cena para veinte.', '¿Y cuántos sois?', 'Yo y el gato.', 'Pídele que te haga las preguntas que necesite antes de empezar.', 'Qué pereza. Ni que fuera una cita.', 'Con esas ganas, normal que cenes con el gato.') };
const CUNADO = { ...comun, id: 'cun', tema: 'El cuñado: Creerse todo (La escuela: El prompt perfecto)', cliente: 'cliente-02', estado: 'vale', frases: F('La IA me ha contado la historia del barrio.', '¿Y la has comprobado?', '¿Para qué? Suena muy bien.', 'Fechas, nombres y cifras se comprueban siempre en un sitio fiable.', 'Pues el alcalde era un pingüino.', 'Y tú, su concejal de cultura.') };
const temas = await todosLosTemas('.', '2026-12-26'); const series = { 3: 'cunado' }; const vacio = { hechos: [], fallos: {} };
const pide = (x) => siguienteEscrito({ temas, registro: vacio, hoy: '2026-12-29', series, escritos: [LIBRE, CUNADO], ...x });   // 29: martes; 30: miércoles
async function casa(escritos, registro = vacio) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'guiones-'));
  for (const d of ['agentes/videos', 'agentes/redes', 'agentes/registro', 'control', 'src/pages', 'src/lib', 'trabajo']) await mkdir(path.join(raiz, d), { recursive: true });
  await cp('data/trucos.json', path.join(raiz, 'data/trucos.json')); await cp('src/lib/escuela.ts', path.join(raiz, 'src/lib/escuela.ts')); await cp('src/pages/escuela', path.join(raiz, 'src/pages/escuela'), { recursive: true });
  for (const f of ['reparto.json', 'config.json']) await cp(`agentes/videos/${f}`, path.join(raiz, 'agentes/videos', f));
  const poner = (f, v) => writeFile(path.join(raiz, f), typeof v === 'string' ? v : JSON.stringify(v));
  await poner('control/guiones.json', escritos); await poner('agentes/registro/videos.json', registro); await poner('agentes/redes/videos.json', []); await poner('trabajo/informe.json', { bien: true, dur: 15, mb: 5 });
  return { raiz, poner, salida: path.join(raiz, 'trabajo/guion.json'), leer: async (f) => JSON.parse(await readFile(path.join(raiz, f), 'utf8')) };
}
const nunca = async () => { throw new Error('ha llamado a Gemini'); }; const callado = () => {};
const libres = [LIBRE, { ...LIBRE, id: 'libre-2', tema: 'Paso a paso (La escuela: El prompt perfecto)' }];

await prueba('los guiones que hay ahora en control/guiones.json cumplen las normas y tienen su página', async () => {
  for (const g of await leerEscritos('.')) { const t = temas.find((x) => x.titulo === g.tema); assert(t, `${g.id}: no existe el tema`); assert.equal(g.tipo, t.tipo, g.id);
    const { listo, fallos } = preparar(g, t); assert.deepEqual(fallos, [], g.id); assert.equal(listo.cartones.length, g.cartones.length, `${g.id}: cartones`); assert(listo.icono, `${g.id}: icono`);
    for (const inv of ['test-1', 'barra-1', 'duelo']) assert.deepEqual(bluesky({ id: g.id, aprobado: true, archivo: 'https://x/x.mp4', bytes: 5e6, ancho: 1080, alto: 1920, idioma: 'es', alt: listo.alt, textos: textosRedes(listo, t, inv) }), [], g.id); }
});
await prueba('solo se usan los que tienen Vale, por orden, y los de serie en su día', () => {
  assert.equal(pide({}).elegido.g.id, 'libre'); assert.equal(pide({ hoy: '2026-12-30' }).elegido.g.id, 'cun');
  assert.equal(pide({ escritos: [CUNADO] }).elegido, null); assert.equal(pide({ escritos: [{ ...LIBRE, estado: 'espera' }, { ...LIBRE, estado: 'no' }] }).elegido, null);
  assert.equal(pide({ registro: { hechos: [{ escrito: 'libre' }] } }).elegido, null);
});
await prueba('uno que no cumple se salta, se dice por qué, y se vuelve a intentar si Sergio lo cambia', () => {
  const feo = { ...LIBRE, id: 'feo', frases: { ...LIBRE.frases, remate: 'Eso son 20 euros.' } }; const r = pide({ escritos: [feo, LIBRE] });
  assert.equal(r.elegido.g.id, 'libre'); assert.match(r.mal.feo.motivo, /números/);
  const reg = { hechos: [], escritos_mal: { libre: { fecha: 'f1', motivo: 'x' } } }; assert.equal(pide({ registro: reg }).elegido, null); assert.equal(pide({ registro: reg, escritos: [{ ...LIBRE, fecha: 'f2' }] }).elegido.g.id, 'libre');
  assert.match(pide({ escritos: [{ ...LIBRE, tema: 'Uno que ya no existe' }] }).mal.libre.motivo, /ha cambiado/);
});
await prueba('Gemini no toca los temas que tienen un guion escrito', () => { assert.deepEqual([...reservados([LIBRE, { ...CUNADO, estado: 'no' }], vacio)], [LIBRE.tema]); assert.equal(reservados([LIBRE], { hechos: [{ escrito: 'libre' }] }).size, 0); });
await prueba('el vídeo sale con las frases aprobadas, las dos voces y sin llamar a Gemini, y queda apuntado', async () => {
  const c = await casa(libres); const g = await hacerGuion({ raiz: c.raiz, salida: c.salida, pedir: nunca, avisar: callado });
  assert.equal(g.escrito, 'libre'); assert.deepEqual(g.frases.slice(0, 6).map((f) => f.texto), Object.values(LIBRE.frases)); assert.deepEqual([...new Set(g.frases.map((f) => f.personaje))], ['clienta-02', 'camarero']); assert.equal(g.tercero, undefined); assert.equal(g.pagina, '/escuela/el-prompt-perfecto/');
  await guardar({ raiz: c.raiz, carpeta: path.join(c.raiz, 'trabajo'), url: 'https://raw.githubusercontent.com/Shicodiez/tokentapas/videos/x.mp4' });
  const h = (await c.leer('agentes/registro/videos.json')).hechos[0]; assert.equal(h.escrito, 'libre'); assert.equal(h.solo, true); assert.equal(h.aprobado, false);
  await c.poner('trabajo/guion.json', {}); assert.equal((await hacerGuion({ raiz: c.raiz, salida: c.salida, pedir: nunca, avisar: callado })).escrito, 'libre-2');
});
await prueba('si la voz no puede con uno, pasa al siguiente y La cocina sabe cuál ha sido', async () => {
  const c = await casa(libres); await hacerGuion({ raiz: c.raiz, salida: c.salida, pedir: nunca, avisar: callado });
  const g = await hacerGuion({ raiz: c.raiz, salida: c.salida, pedir: nunca, avisar: callado }); assert.equal(g.escrito, 'libre-2');
  await fallo({ raiz: c.raiz, carpeta: path.join(c.raiz, 'trabajo'), motivo: 'prueba' }); const r = await c.leer('agentes/registro/videos.json'); assert.equal(r.escritos_mal.libre.fecha, 'f1'); assert.match(r.escritos_mal.libre.motivo, /voz/);
});
await prueba('sin guiones aprobados escribe Gemini, con la fórmula de un solo cliente y los aprobados de ejemplo', async () => {
  const c = await casa([{ ...LIBRE, estado: 'vale' }], { hechos: [{ id: 'x', truco: 'otro', escrito: 'libre' }], fallos: {} }); let visto = '';
  await assert.rejects(hacerGuion({ raiz: c.raiz, salida: c.salida, pedir: async (p) => { visto = p; throw new Error('basta'); }, avisar: callado }), /basta/);
  assert.match(visto, /LA FÓRMULA/); assert.match(visto, /normal que cenes con el gato/); assert(!/tercero|undefined|\$\{/.test(visto), visto.match(/.{60}(tercero|undefined|\$\{).{60}/)?.[0]);
});
await prueba('un archivo de guiones roto no para el vídeo del día', async () => { const c = await casa('{roto'); await assert.rejects(hacerGuion({ raiz: c.raiz, salida: c.salida, pedir: async () => { throw new Error('basta'); }, avisar: callado }), /basta/); });
await prueba('al rehacer un vídeo de un solo cliente valen las frases cortas', () => { assert.deepEqual(fallosFrases(LIBRE.frases, { nombra: [], solo: true }), []); assert.notDeepEqual(fallosFrases(LIBRE.frases, { nombra: [] }), []); });
console.log(mal ? `${mal} pruebas mal` : 'Todo bien'); process.exitCode = mal ? 1 : 0;
