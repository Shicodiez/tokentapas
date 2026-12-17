// Pruebas de los vídeos automáticos, sin internet: guion, reparto, textos, permisos para publicar.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { elegirTruco, repartir, escribir, hacerGuion, ESPEJO, PUERTA } from '../videos/guion.mjs';
import { fallosGuion, ordenar, textosRedes } from '../videos/lib/reglas.mjs';
import { pedirJson } from '../videos/lib/gemini.mjs';
import { decidir, guardar, fallo } from '../videos/index.mjs';

let mal = 0;
const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const trucos = JSON.parse(await readFile('data/trucos.json', 'utf8'));
const { voces } = JSON.parse(await readFile('agentes/videos/reparto.json', 'utf8'));
const T = trucos.find((t) => t.titulo.startsWith('Pide a Gemini que use una app'));
const B = { gancho: '¡Camarero! Tengo el correo, la agenda y el mapa abiertos y no me aclaro.', pulla: 'Vas de app en app como yo de mesa en mesa.', repregunta: '¿Y no hay un atajo?', solucion: 'Truco de la casa: en Gemini escribes arroba, eliges la app y va él a buscarlo.', reaccion: 'Yo escribo arroba y me traen otra caña.', remate: 'Esa app se llama camarero. Y cobra.',
  rotulo: ['¿SALTAS DE', 'APP EN APP?'], pizarra: ['CONECTORES', 'DE GEMINI'], cartones: [{ texto: 'agenda', palabra: 'app' }, { texto: 'mapa', palabra: 'eliges' }, { texto: 'nada', palabra: 'lavadora' }], coge: true, icono: { id: 'arroba', palabra: 'arroba' },
  titulo: 'El truco de la arroba en Gemini', entradilla: 'En Gemini escribes arroba, eliges la app y va él a buscarlo.', alt: 'Dibujos de papel recortado en un bar. Una clienta se queja de sus apps y el camarero le cuenta el truco de la arroba en Gemini.' };
const vacio = { hechos: [], fallos: {} };
async function casa(extra = {}) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'videos-'));
  for (const d of ['agentes/videos', 'agentes/redes', 'agentes/registro', 'data']) await mkdir(path.join(raiz, d), { recursive: true });
  const poner = (f, v) => writeFile(path.join(raiz, f), JSON.stringify(v));
  await cp('agentes/videos/reparto.json', path.join(raiz, 'agentes/videos/reparto.json'));
  await poner('data/trucos.json', trucos); await poner('agentes/videos/config.json', { dias: [1, 3, 5], publicar_solo: false }); await poner('agentes/redes/videos.json', []); await poner('agentes/videos/orden.json', { accion: 'ninguna' });
  for (const [f, v] of Object.entries(extra)) await poner(f, v);
  return { raiz, poner, leer: async (f) => JSON.parse(await readFile(path.join(raiz, f), 'utf8')) };
}

await prueba('el guion aprobado por Sergio cumple las reglas', () => assert.deepEqual(fallosGuion(ordenar(B), T), []));
await prueba('los cartones que no casan se quitan y van en orden', () => assert.deepEqual(ordenar(B).cartones.map((c) => c.texto), ['MAPA', 'AGENDA']));
for (const [n, cambio, re] of [
  ['dinero', { remate: 'Eso son veinte euros.' }, /dinero/], ['taco', { remate: 'No seas gilipollas.' }, /insulto/], ['un país', { reaccion: 'En Francia no pasa eso.' }, /lugar/], ['otra marca', { reaccion: 'Yo se lo pido a Siri.' }, /otra marca/],
  ['cifras', { pulla: 'Como yo con 40 mesas.' }, /con letras/], ['rótulo largo', { rotulo: ['¿NO TE ACLARAS CON', 'TANTA APP?'] }, /rotulo/], ['sin nombrar la IA', { solucion: 'Truco de la casa: escribes arroba, eliges la app y va él solo a buscarlo.' }, /no dice «Gemini»/], ['demasiado largo', { gancho: `${'palabra '.repeat(22)}.` }, /palabras/],
]) await prueba(`tira un guion con ${n}`, () => assert.match(fallosGuion(ordenar({ ...B, ...cambio }), T).join('|'), re));
await prueba('«ridículo» no es una palabra fea, y «culo» sí', () => { assert.deepEqual(fallosGuion(ordenar({ ...B, remate: 'Qué ridículo.' }), T), []); assert.match(fallosGuion(ordenar({ ...B, remate: 'Mueve el culo.' }), T).join(), /sexo/); });
await prueba('no repite chistes', () => assert.match(fallosGuion(ordenar(B), T, [{ guion: { reaccion: 'Pues a mí escribo arroba y me traen un café.' } }]).join('|'), /repite un chiste/));
await prueba('elige trucos fáciles antes que los de programar, y nunca uno hecho', () => {
  const a = elegirTruco(trucos, vacio); assert.notEqual(a.dificultad, 'Avanzado'); assert.notEqual(a.indexar, false);
  assert.notEqual(elegirTruco(trucos, { hechos: [{ truco: a.titulo, ia: a.ia }], fallos: {} }).titulo, a.titulo);
  assert.equal(elegirTruco(trucos, { hechos: trucos.map((t) => ({ truco: t.titulo })), fallos: {} }), null);
});
await prueba('el reparto cambia de un vídeo a otro y nunca junta dos voces iguales', () => {
  const r = { hechos: [], fallos: {} };
  for (let i = 0; i < 30; i++) {
    const x = repartir(r, i, voces); assert.notEqual(voces[x.cliente], voces[x.tercero]); const u = r.hechos.slice(-4);
    assert(!u.some((h) => h.gag === x.gag), 'repite remate'); assert(!u.flatMap((h) => [h.cliente, h.tercero]).includes(x.cliente), 'repite cliente'); r.hechos.push(x);
  }
});
await prueba('los carteles del fondo caben', () => { for (const [a, b] of [...ESPEJO, ...PUERTA]) assert(a.length <= 15 && b.length <= 19, a + b); });
const gemini = (...r) => { const q = [...r]; const f = async (p) => { f.vistos.push(p); return { modelo: 'mentira', datos: q.length > 1 ? q.shift() : q[0] }; }; f.vistos = []; return f; };
const R = { cliente: 'clienta-02', tercero: 'cliente-01' }; const nota = (n) => ({ notas: [{ guion: 0, mentiras: [], se_entiende: 9, gracia: 8, encaja: 9, ofende: false, ...n }] });
await prueba('una mentira tumba el guion y se vuelve a escribir', async () => {
  const p = gemini({ guiones: [B] }, nota({ mentiras: ['dice que lo hace al instante'] }), { guiones: [B] }, nota());
  const g = await escribir({ truco: T, r: R, anteriores: [], pedir: p, avisar() {} }); assert.equal(g.nota.vuelta, 2); assert.match(p.vistos[2], /al instante/);
});
await prueba('si nada tiene gracia, no hay vídeo', async () => { await assert.rejects(escribir({ truco: T, r: R, anteriores: [], pedir: gemini({ guiones: [B] }, nota({ gracia: 5 }), { guiones: [B] }, nota({ gracia: 5 }), { guiones: [B] }, nota({ gracia: 5 }), { guiones: [B] }, nota({ gracia: 5 })), avisar() {} }), /dado la talla/); });
await prueba('si no sale guion, queda apuntado el truco', async () => { const c = await casa(); const t = path.join(c.raiz, 't'); await mkdir(t); await assert.rejects(hacerGuion({ raiz: c.raiz, salida: path.join(t, 'guion.json'), pedido: T.titulo, pedir: gemini({ guiones: [] }), avisar() {} })); await fallo({ raiz: c.raiz, carpeta: t, motivo: 'x' }); assert.equal((await c.leer('agentes/registro/videos.json')).fallos[T.titulo], 1); });
await prueba('la clave de Gemini no sale en los fallos', async () => {
  await assert.rejects(pedirJson('x', { clave: 'SECRETA', espera: 0, pedir: async () => new Response(JSON.stringify({ error: { message: 'mal SECRETA' } }), { status: 429 }) }), (e) => /429/.test(e.message) && !/SECRETA/.test(e.message));
});
const URL = 'https://raw.githubusercontent.com/Shicodiez/tokentapas/abc/x.mp4';
async function hecho(config, informe) {
  const c = await casa({ 'agentes/videos/config.json': config }); const carpeta = path.join(c.raiz, 't'); await mkdir(carpeta);
  await hacerGuion({ raiz: c.raiz, salida: path.join(carpeta, 'guion.json'), pedido: T.titulo, pedir: gemini({ guiones: [B] }, nota()), avisar() {} });
  await writeFile(path.join(carpeta, 'informe.json'), JSON.stringify(informe)); return { ...c, carpeta, d: await guardar({ raiz: c.raiz, carpeta, url: URL }) };
}
const BIEN = { bien: true, dur: 24, mb: 18, ojo: { graves: [] } };
await prueba('sin el sí de Sergio se guarda pero no se publica', async () => { const x = await hecho({ publicar_solo: false }, BIEN); assert.equal(x.d.aprobado, false); assert.equal((await x.leer('agentes/redes/videos.json'))[0].aprobado, false); await assert.rejects(x.leer('agentes/redes/orden.json')); });
await prueba('con el sí, deja la orden de publicar', async () => { const x = await hecho({ publicar_solo: true }, BIEN); assert.deepEqual(await x.leer('agentes/redes/orden.json'), { accion: 'publicar', video: x.d.id }); });
await prueba('con el sí, pero si Gemini no lo ha visto, no se publica', async () => { assert.equal((await hecho({ publicar_solo: true }, { ...BIEN, ojo: { error: '429' } })).d.aprobado, false); });
await prueba('un fallo se apunta y a la tercera se deja ese truco', async () => {
  const x = await hecho({ publicar_solo: false }, BIEN); const c = await casa(); for (let i = 0; i < 3; i++) await fallo({ raiz: c.raiz, carpeta: x.carpeta, motivo: 'Mal.' });
  const r = await c.leer('agentes/registro/videos.json'); assert.equal(r.estado, 'fallo'); assert.equal(r.fallos[T.titulo], 3); assert.notEqual(elegirTruco([T], r)?.titulo, T.titulo);
});
await prueba('los días, el freno y la orden', async () => {
  const c = await casa(); const d = (hoy, evento = 'workflow_run') => decidir({ raiz: c.raiz, evento, hoy }).then((x) => x.cuantos);
  assert.equal(await d('2026-12-18'), 1); assert.equal(await d('2026-12-19'), 0); assert.equal(await d('2026-12-18', 'push'), 0);
  await c.poner('agentes/registro/videos.json', { hechos: [], estado: 'fallo', fecha_dia: '2026-12-18' }); assert.equal(await d('2026-12-19'), 1); assert.equal(await d('2026-12-20'), 0);
  await c.poner('agentes/videos/orden.json', { accion: 'hacer', cuantos: 9 }); assert.equal(await d('2026-12-19', 'push'), 3);
  await c.poner('agentes/registro/videos.json', { hechos: [{ fecha: '2026-12-18' }] }); assert.equal(await d('2026-12-18'), 0); await c.poner('agentes/PARADA', ''); assert.equal(await d('2026-12-21', 'push'), 0);
});
await prueba('los textos caben en todas las redes', () => { const t = textosRedes({ ...B, entradilla: 'a'.repeat(170) }, T); assert([...t.bluesky].length <= 300, `bluesky ${[...t.bluesky].length}`); assert(/^¿Saltas de app en app\? 🍢/.test(t.tiktok)); });
console.log(mal ? `${mal} fallos` : 'Todo bien'); process.exitCode = mal ? 1 : 0;
