// Pruebas de lo que Sergio cambia en La cocina antes del Vale: textos de las redes y guion (agentes/videos/editar.mjs).
// No gasta nada: ni Gemini, ni voces, ni vídeos. Uso: node agentes/pruebas/editar-cocina.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { aplicarTextos, fallosTextos, fallosFrases, mezclar, prepararRehacer, claveDe } from '../videos/editar.mjs';
import { decidir, guardar, falloRehacer } from '../videos/index.mjs';
import { textosRedes } from '../videos/lib/reglas.mjs';
import { correccionesDe, escribir } from '../videos/guion.mjs';

let mal = 0;
const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const trucos = JSON.parse(await readFile('data/trucos.json', 'utf8'));
const T = trucos.find((t) => t.titulo.startsWith('Pide a Gemini que use una app'));
const B = { gancho: '¡Camarero! Tengo el correo, la agenda y el mapa abiertos y no me aclaro.', pulla: 'Vas de app en app como yo de mesa en mesa.', repregunta: '¿Y no hay un atajo?', solucion: 'Truco de la casa: en Gemini escribes arroba, eliges la app y va él a buscarlo.', reaccion: 'Yo escribo arroba y me traen otra caña.', remate: 'Esa app se llama camarero. Y cobra.',
  rotulo: ['¿SALTAS DE', 'APP EN APP?'], titulo: 'El truco de la arroba en Gemini', entradilla: 'En Gemini escribes arroba, eliges la app y va él a buscarlo.' };
const TEXTOS = textosRedes(B, { ...T, pagina: '/trucos/pide-a-gemini/' }, 'test-1');
const ACTIVAS = ['bluesky', 'youtube', 'instagram', 'threads', 'tiktok'];
const ID = 'camarero-2026-12-18-prueba';
const URL_V = `https://raw.githubusercontent.com/Shicodiez/tokentapas/videos/${ID}.mp4`;
const VIDEO = { id: ID, aprobado: false, truco: T.titulo, archivo: URL_V, ancho: 1080, alto: 1920, idioma: 'es', alt: 'Dibujos de papel recortado en un bar. Una clienta se queja de sus apps y el camarero le cuenta el truco de la arroba en Gemini.', textos: TEXTOS };
const FRASES_VIEJAS = ['gancho', 'pulla', 'repregunta', 'solucion', 'reaccion', 'remate'].map((id) => ({ id, personaje: 'x', texto: B[id] }));
const GUION_VIEJO = { id: ID, fecha: '2026-12-18', truco: T.titulo, ia: 'gemini', semilla: 5, frases: [...FRASES_VIEJAS, { id: 'cierre', personaje: 'camarero', texto: '¿Y a ti cuál te pega? Haz el test en tokentapas.com.' }],
  cartones: [{ texto: 'AGENDA', palabra: 'app' }, { texto: 'MAPA', palabra: 'eliges' }], icono: { id: 'arroba', palabra: 'arroba' }, coge: true, textos: TEXTOS, alt: VIDEO.alt };

async function casa(extra = {}) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'cocina-'));
  for (const d of ['agentes/videos', 'agentes/redes', 'agentes/registro', 'control', 'data']) await mkdir(path.join(raiz, d), { recursive: true });
  const poner = (f, v) => writeFile(path.join(raiz, f), JSON.stringify(v));
  await poner('data/trucos.json', trucos); await poner('agentes/redes/activas.json', ACTIVAS); await poner('agentes/redes/videos.json', [VIDEO]);
  await poner('agentes/videos/config.json', { dias: [1, 3, 5], publicar_solo: true }); await poner('agentes/registro/videos.json', { agente: 'videos', hechos: [{ id: ID, fecha: '2026-12-18', truco: T.titulo, guion: B }], fallos: {}, estado: 'ok', fecha_dia: '2026-12-18' });
  for (const [f, v] of Object.entries(extra)) await poner(f, v);
  return { raiz, poner, leer: async (f) => JSON.parse(await readFile(path.join(raiz, f), 'utf8')) };
}
const textos = (t, fecha = '2026-12-18T17:00') => ({ tipo: 'textos', id: ID, textos: t, fecha });
const rehacer = (frases, fecha = '2026-12-18T17:05') => ({ tipo: 'rehacer', id: ID, frases, fecha });

// ===== Textos =====
await prueba('los textos que hace el agente pasan los filtros', () => assert.deepEqual(fallosTextos(VIDEO, [...ACTIVAS, 'pinterest']), []));
await prueba('cambiar un texto no toca las etiquetas, el tema ni el enlace', () => {
  const t = mezclar(TEXTOS, { youtube: { titulo: 'Otro título para YouTube' }, threads: { texto: 'Nuevo' }, pinterest: { descripcion: 'x' }, instagram: '  Hola\r\nadiós  ' });
  assert.equal(t.youtube.titulo, 'Otro título para YouTube'); assert.equal(t.youtube.descripcion, TEXTOS.youtube.descripcion); assert.deepEqual(t.youtube.etiquetas, TEXTOS.youtube.etiquetas);
  assert.equal(t.threads.tema, TEXTOS.threads.tema); assert.equal(t.pinterest.enlace, TEXTOS.pinterest.enlace); assert.equal(t.instagram, 'Hola\nadiós'); assert.equal(t.bluesky, TEXTOS.bluesky);
});
for (const [n, cambio, re] of [
  ['un precio', { instagram: TEXTOS.instagram.replace('Vídeo hecho', 'Cuesta 20 euros. Vídeo hecho') }, /Instagram: habla de precios/],
  ['sin la marca de IA', { tiktok: TEXTOS.tiktok.replace('Vídeo hecho con ayuda de IA.', '') }, /TikTok: falta «Vídeo hecho/],
  ['sin el enlace', { bluesky: '¿Saltas de app en app? 🍢\n\nVídeo hecho con ayuda de IA. #IA' }, /Bluesky: falta el enlace/],
  ['demasiado largo para Bluesky', { bluesky: `${'muy '.repeat(80)}tokentapas.com Vídeo hecho con ayuda de IA.` }, /Bluesky: el texto pasa de 300/],
  ['signos < >', { youtube: { titulo: 'El <truco> de Gemini' } }, /YouTube: quita los signos/],
  ['un título de YouTube vacío', { youtube: { titulo: '   ' } }, /YouTube: falta el título/],
]) await prueba(`no deja pasar textos con ${n}`, () => assert.match(fallosTextos({ ...VIDEO, textos: mezclar(TEXTOS, cambio) }, ACTIVAS).join('|'), re));
await prueba('«gratis» y «de pago» sí se pueden decir', () => assert.deepEqual(fallosTextos({ ...VIDEO, textos: mezclar(TEXTOS, { instagram: TEXTOS.instagram.replace('Vídeo hecho', 'Es gratis, y hay plan de pago. Vídeo hecho') }) }, ACTIVAS), []));

await prueba('los textos buenos se aplican tal cual, una sola vez', async () => {
  const c = await casa({ 'control/decisiones.json': [textos({ instagram: TEXTOS.instagram.replace('🍢', '🍢🍢'), youtube: { titulo: 'Mi título, el de Sergio' } })] });
  const r = await aplicarTextos({ raiz: c.raiz, ahora: '2026-12-18T17:01' }); assert.equal(r.cambios, true);
  const [v] = await c.leer('agentes/redes/videos.json'); assert.match(v.textos.instagram, /🍢🍢/); assert.equal(v.textos.youtube.titulo, 'Mi título, el de Sergio'); assert.equal(v.editado, '2026-12-18T17:01'); assert.equal(v.textos.bluesky, TEXTOS.bluesky);
  assert.equal((await c.leer('agentes/registro/textos.json'))[ID].estado, 'ok');
  assert.equal((await aplicarTextos({ raiz: c.raiz })).cambios, false, 'lo ha hecho dos veces');
});
await prueba('si un texto no pasa, no se cambia nada y queda dicho por qué', async () => {
  const c = await casa({ 'control/decisiones.json': [textos({ youtube: { titulo: 'Bien' }, tiktok: 'Sin enlace ni marca' })] });
  await aplicarTextos({ raiz: c.raiz }); assert.deepEqual((await c.leer('agentes/redes/videos.json'))[0].textos, TEXTOS);
  const reg = (await c.leer('agentes/registro/textos.json'))[ID]; assert.equal(reg.estado, 'fallo'); assert.match(reg.fallos.join('|'), /TikTok: falta «Vídeo hecho.*TikTok: falta el enlace/);
});
await prueba('los textos de un vídeo ya publicado no se tocan', async () => {
  const c = await casa({ 'control/decisiones.json': [textos({ youtube: { titulo: 'Bien, otro título' } })], 'agentes/registro/redes.json': { publicados: [{ video: ID, red: 'bluesky', fecha: '2026-12-18T09:00' }] } });
  await aplicarTextos({ raiz: c.raiz }); assert.equal((await c.leer('agentes/redes/videos.json'))[0].textos.youtube.titulo, TEXTOS.youtube.titulo); assert.match((await c.leer('agentes/registro/textos.json'))[ID].fallos[0], /ya ha salido/);
});

// ===== Guion =====
const nuevas = { ...B, remate: 'Esa app se llama camarero. Y no se jubila.' };
await prueba('el guion de siempre cumple las reglas de las frases', () => assert.deepEqual(fallosFrases(B, { ia: 'gemini' }), []));
for (const [n, cambio, re] of [
  ['una frase de más de la cuenta', { solucion: `${B.solucion} ${'y luego otra cosa más '.repeat(3)}lo hace.` }, /solucion: tiene \d+ palabras/],
  ['números con cifras', { gancho: '¡Camarero! Tengo 3 apps abiertas y no me aclaro con nada.' }, /gancho: escribe los números/],
  ['la solución sin decir Gemini', { solucion: 'Truco de la casa: escribes arroba, eliges la app y va él a buscarlo solito.' }, /la solución no dice «Gemini»/],
  ['un precio', { remate: 'Esa app cuesta diez euros.' }, /remate: dinero/],
  ['una frase vacía', { pulla: '' }, /falta «pulla»/],
]) await prueba(`no rehace un guion con ${n}`, () => assert.match(fallosFrases({ ...B, ...cambio }, { ia: 'gemini' }).join('|'), re));

const pedirViejo = (guion = GUION_VIEJO) => { const p = async (url) => { p.urls.push(url); return { ok: true, json: async () => ({ guion }) }; }; p.urls = []; return p; };
await prueba('prepara el guion con las frases de Sergio, sin Gemini, y guarda lo demás', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer({ ...nuevas, solucion: 'Truco de la casa: en Gemini escribes arroba y eliges la app que quieras.' })] });
  const p = pedirViejo(); const r = await prepararRehacer({ raiz: c.raiz, pedir: p });
  assert.equal(p.urls[0], URL_V.replace('.mp4', '.json'));
  const f = Object.fromEntries(r.guion.frases.map((x) => [x.id, x.texto])); assert.equal(f.remate, nuevas.remate); assert.equal(f.cierre, GUION_VIEJO.frases.at(-1).texto); assert.equal(r.guion.semilla, 5);
  assert.deepEqual(r.guion.cartones.map((x) => x.texto), ['MAPA', 'AGENDA'], 'los cartones siguen a sus palabras');
  assert.equal(r.guion.coge, true); assert.equal(r.guion.icono.id, 'arroba'); assert.equal(r.guion.rehecho.vez, 1); assert.deepEqual(r.guion.textos, TEXTOS);
});
await prueba('si una palabra de un cartón desaparece, el cartón se va', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer({ ...B, solucion: 'Truco de la casa: en Gemini escribes arroba y él te lo busca solito.' })] });
  const { guion } = await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() }); assert.deepEqual(guion.cartones, []); assert.equal(guion.coge, false); assert.equal(guion.icono.id, 'arroba');
});
await prueba('si el guion de Sergio no cumple, no se rehace y queda dicho por qué', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer({ ...B, gancho: 'Hola.' })] });
  const r = await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() }); assert.equal(r.guion, undefined); assert.match(r.fallos.join(), /gancho: tiene 1 palabras/);
});
await prueba('no rehace un vídeo que ya tiene Vale o No, ni dos veces lo mismo', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer(nuevas), { tipo: 'video', id: ID, orden: 'vale' }] });
  assert.equal(await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() }), null);
  const d = rehacer(nuevas); await c.poner('control/decisiones.json', [d]);
  const reg = await c.leer('agentes/registro/videos.json'); await c.poner('agentes/registro/videos.json', { ...reg, rehechos: { [ID]: { clave: claveDe(d), estado: 'ok' } } });
  assert.equal(await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() }), null);
});
await prueba('la orden «rehacer» arranca el agente aunque el vídeo del día ya esté hecho', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer(nuevas)], 'agentes/videos/orden.json': { accion: 'rehacer', fecha: '2026-12-18T17:05' } });
  assert.deepEqual(await decidir({ raiz: c.raiz, evento: 'push', hoy: '2026-12-18' }), { cuantos: 1, rehacer: 'si', motivo: 'Rehacer con el guion de Sergio.' });
  await c.poner('control/decisiones.json', []); assert.equal((await decidir({ raiz: c.raiz, evento: 'push', hoy: '2026-12-18' })).cuantos, 0);
});
await prueba('el vídeo rehecho vuelve a La cocina sin aprobar, con sus textos y sin tocar el estado del agente', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer(nuevas)] });
  const vTextos = { ...VIDEO, textos: mezclar(TEXTOS, { youtube: { titulo: 'Título cambiado por Sergio' } }) }; await c.poner('agentes/redes/videos.json', [vTextos]);
  const { guion } = await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() });
  const carpeta = await mkdtemp(path.join(os.tmpdir(), 'trabajo-')); await writeFile(path.join(carpeta, 'guion.json'), JSON.stringify(guion)); await writeFile(path.join(carpeta, 'informe.json'), JSON.stringify({ bien: true, dur: 25.1, mb: 9 }));
  const nueva = URL_V.replace('.mp4', '-r1.mp4'); const d = await guardar({ raiz: c.raiz, carpeta, url: nueva }); assert.equal(d.aprobado, false);
  const [v] = await c.leer('agentes/redes/videos.json'); assert.equal(v.archivo, nueva); assert.equal(v.textos.youtube.titulo, 'Título cambiado por Sergio'); assert.equal(v.aprobado, false);
  const reg = await c.leer('agentes/registro/videos.json'); assert.equal(reg.estado, 'ok'); assert.equal(reg.fecha_dia, '2026-12-18'); assert.equal(reg.rehechos[ID].estado, 'ok'); assert.equal(reg.hechos.at(-1).guion.remate, nuevas.remate); assert.equal(reg.hechos.length, 1);
  assert.equal(await c.leer('agentes/redes/orden.json').catch(() => null), null, 'no ha mandado publicar');
});
await prueba('si el vídeo rehecho no pasa los controles, el original se queda y se dice por qué', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer(nuevas)] });
  const { guion } = await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() });
  const carpeta = await mkdtemp(path.join(os.tmpdir(), 'trabajo-')); await writeFile(path.join(carpeta, 'guion.json'), JSON.stringify(guion)); await writeFile(path.join(carpeta, 'informe.json'), JSON.stringify({ bien: false, fallos: ['dura 36.0 s y va de 14 a 34'] }));
  await falloRehacer({ raiz: c.raiz, carpeta, motivo: 'El vídeo no ha pasado los controles.' });
  const reg = await c.leer('agentes/registro/videos.json'); assert.equal(reg.rehechos[ID].estado, 'fallo'); assert.match(reg.rehechos[ID].fallos.join('|'), /dura 36/); assert.equal(reg.estado, 'ok'); assert.deepEqual(reg.fallos, {});
  assert.equal((await c.leer('agentes/redes/videos.json'))[0].archivo, URL_V);
});
await prueba('el guionista ve cómo corrige Sergio', async () => {
  const c = await casa({ 'control/decisiones.json': [rehacer(nuevas)] });
  const { guion } = await prepararRehacer({ raiz: c.raiz, pedir: pedirViejo() });
  const carpeta = await mkdtemp(path.join(os.tmpdir(), 'trabajo-')); await writeFile(path.join(carpeta, 'guion.json'), JSON.stringify(guion)); await writeFile(path.join(carpeta, 'informe.json'), JSON.stringify({ bien: true, dur: 25, mb: 9 }));
  await guardar({ raiz: c.raiz, carpeta, url: URL_V.replace('.mp4', '-r1.mp4') });
  const h = (await c.leer('agentes/registro/videos.json')).hechos; assert.equal(h[0].original.remate, B.remate);
  assert.deepEqual(correccionesDe(h), [{ frase: 'remate', antes: B.remate, despues: nuevas.remate }]);
  const p = async (prompt) => { p.visto = prompt; throw new Error('basta'); }; await escribir({ truco: T, r: { cliente: 'cliente-01', tercero: 'clienta-01' }, anteriores: h, pedir: p, avisar() {} }).catch(() => {});
  assert.match(p.visto, /ASÍ CORRIGE EL DUEÑO[\s\S]*no se jubila/);
});
await prueba('hacer.sh se puede leer', () => execFileSync('bash', ['-n', 'agentes/videos/hacer.sh']));

console.log(mal ? `${mal} fallos` : 'Todo bien'); process.exitCode = mal ? 1 : 0;
