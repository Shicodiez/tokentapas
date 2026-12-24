// Pruebas de los vídeos automáticos, sin internet: guion, reparto, textos, permisos para publicar.
import { slugDe } from '../videos/lib/reglas.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { repartir, escribir, hacerGuion, ESPEJO, PUERTA } from '../videos/guion.mjs';
import { FINALES, INVITACIONES, fallosGuion, fallosRitmo, ordenar, textosRedes } from '../videos/lib/reglas.mjs';
import { TIPOS, elegirTema, seriesDe, paginaDe, preguntaLimpia, todosLosTemas } from '../videos/lib/temas.mjs';
import { pedirJson } from '../videos/lib/gemini.mjs';
import { decidir, guardar, fallo } from '../videos/index.mjs';

import { elegir, guardar as recopilar } from '../videos/recopilar.mjs';
import { facetas } from '../redes/lib/bluesky.mjs';
import { siguiente, cola, decisionesVideos } from '../redes/cola.mjs';

let mal = 0;
const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const trucos = JSON.parse(await readFile('data/trucos.json', 'utf8'));
const { voces } = JSON.parse(await readFile('agentes/videos/reparto.json', 'utf8'));
const T = trucos.find((t) => t.titulo.startsWith('Pide a Gemini que use una app'));
const B = { gancho: '¡Camarero! Tengo el correo, la agenda y el mapa abiertos y no me aclaro.', pulla: 'Vas de app en app como yo de mesa en mesa.', repregunta: '¿Y no hay un atajo?', solucion: 'Truco de la casa: en Gemini escribes arroba, eliges la app y va él a buscarlo.', reaccion: 'Yo escribo arroba y me traen otra caña.', remate: 'Esa app se llama camarero. Y cobra.',
  rotulo: ['¿SALTAS DE', 'APP EN APP?'], pizarra: ['CONECTORES', 'DE GEMINI'], cartones: [{ texto: 'agenda', palabra: 'app' }, { texto: 'mapa', palabra: 'eliges' }, { texto: 'nada', palabra: 'lavadora' }], coge: true, icono: { id: 'arroba', palabra: 'arroba' },
  titulo: 'El truco de la arroba en Gemini', entradilla: 'En Gemini escribes arroba, eliges la app y va él a buscarlo.', alt: 'Dibujos de papel recortado en un bar. Una clienta se queja de sus apps y el camarero le cuenta el truco de la arroba en Gemini.' };
const temas = await todosLosTemas(process.cwd(), '2026-12-18'); const TT = temas.find((t) => t.titulo === T.titulo);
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
await prueba('hay temas de todo el material de la web, con su fuente y su página', async () => {
  assert.deepEqual([...new Set(temas.map((t) => t.tipo)), 'publico'].sort(), Object.keys(TIPOS).sort());
  for (const t of temas) { assert(t.fuente.length >= 60 && !/undefined|null|\{|<\w/.test(t.fuente), `${t.titulo}: ${t.fuente.slice(0, 120)}`); assert(/^\/[a-z-]+\//.test(t.pagina)); }
  for (const [k, v] of Object.entries(TIPOS)) assert(v.rotulo.length <= 16, k);
  const indice = await readFile('src/lib/escuela.ts', 'utf8');   // cada clase con consejos da algún tema; la tabla «Quién tiene qué» no tiene
  for (const [, slug] of indice.matchAll(/slug: '([^']+)'/g)) if (slug !== 'quien-tiene-que') assert(temas.some((t) => t.pagina === `/escuela/${slug}/`), slug);
});
await prueba('lo que no se enseña a Google y las novedades viejas no van a las redes', async () => {
  const c = await casa({ 'data/trucos.json': [{ ...T, indexar: false }] }); await mkdir(path.join(c.raiz, 'data/novedades'));
  const nov = (fecha, extra = '') => `---\ntitulo: "Novedad del ${fecha}"\nfecha: "${fecha}"\nresumen: "Gemini hace algo nuevo y sirve para algo."\nia: "gemini"\n${extra}---\n\nTexto de la novedad.\n`;
  for (const [f, x] of [['2026-12-17'], ['2026-11-01'], ['2026-12-16', 'indexar: false\n']]) await writeFile(path.join(c.raiz, `data/novedades/${f}-x.md`), nov(f, x));
  assert.deepEqual((await todosLosTemas(c.raiz, '2026-12-18')).map((t) => t.titulo), ['Novedad del 2026-12-17']);
});
await prueba('va alternando el material, sin repetir tema, y lo nuevo entra solo', () => {
  const r = { hechos: [], fallos: {} }; const n = 60;
  for (let i = 0; i < n; i++) { const t = elegirTema(temas, r, null, new Map(), '2026-12-18'); assert.notEqual(t.tipo, r.hechos.at(-1)?.tipo, `dos seguidos de ${t.tipo}`); r.hechos.push({ truco: t.titulo, tipo: t.tipo, ia: t.ia, nombra: t.nombra }); }
  assert.equal(new Set(r.hechos.map((h) => h.truco)).size, n); assert.equal(new Set(r.hechos.slice(0, 21).map((h) => h.tipo)).size, Object.values(TIPOS).filter((x) => !x.serie).length, 'en tres semanas tiene que salir de todo');
  const nueva = { tipo: 'novedad', titulo: 'Recién llegada', ia: 'grok', nombra: ['Grok'], fecha: '2026-12-18', fuente: 'x', pagina: '/novedades/x/' };
  const sinNov = { ...r, hechos: r.hechos.filter((h) => h.tipo !== 'novedad') }; assert.equal(elegirTema([...temas.filter((t) => t.tipo !== 'novedad'), nueva], sinNov, null, new Map(), '2026-12-18').titulo, 'Recién llegada');
  assert.equal(elegirTema(temas, { hechos: temas.map((t) => ({ truco: t.titulo })), fallos: {} }), null);
});
await prueba('una comparativa nombra a las dos, y un consejo general, a ninguna', () => {
  const c = temas.find((t) => t.pagina === '/guias/chatgpt-o-claude/'); const e = temas.find((t) => t.tipo === 'escuela');
  const dos = { ...B, solucion: 'Para dibujar el cartel, ChatGPT. Claude no hace fotos, pero te monta la calculadora de las cuentas al lado del chat.', cartones: [{ texto: 'cartel', palabra: 'cartel' }], icono: null };
  assert.deepEqual(fallosGuion(ordenar(dos), c), []); assert.match(fallosGuion(ordenar(B), c).join('|'), /no dice «ChatGPT»/);
  const general = { ...B, solucion: 'Dile a tu inteligencia artificial que te pregunte lo que le falte antes de empezar, y deja de inventar.', cartones: [{ texto: 'pregunta', palabra: 'pregunte' }], icono: null };
  assert.deepEqual(fallosGuion(ordenar(general), e), []); assert.match(fallosGuion(ordenar(B), e).join('|'), /otra marca/);
  const t = textosRedes(dos, c); assert(t.instagram.includes('#ChatGPT #Claude') && t.youtube.descripcion.includes('https://tokentapas.com/guias/chatgpt-o-claude/')); assert(!/undefined|null/.test(JSON.stringify(textosRedes(general, e))));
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
  const r = await c.leer('agentes/registro/videos.json'); assert.equal(r.estado, 'fallo'); assert.equal(r.fallos[T.titulo], 3); assert.notEqual(elegirTema([TT], r)?.titulo, T.titulo);
});
await prueba('los días, el freno y la orden', async () => {
  const c = await casa(); const d = (hoy, evento = 'workflow_run') => decidir({ raiz: c.raiz, evento, hoy }).then((x) => x.cuantos);
  assert.equal(await d('2026-12-18'), 1); assert.equal(await d('2026-12-18', 'schedule'), 1); assert.equal(await d('2026-12-19'), 0); assert.equal(await d('2026-12-18', 'push'), 0);
  await c.poner('agentes/registro/videos.json', { hechos: [], estado: 'fallo', fecha_dia: '2026-12-18' }); assert.equal(await d('2026-12-19'), 1); assert.equal(await d('2026-12-20'), 0);
  await c.poner('agentes/videos/orden.json', { accion: 'hacer', cuantos: 9 }); assert.equal(await d('2026-12-19', 'push'), 3);
  await c.poner('agentes/registro/videos.json', { hechos: [{ fecha: '2026-12-18' }] }); assert.equal(await d('2026-12-18'), 0); assert.equal(await d('2026-12-18', 'schedule'), 0); await c.poner('agentes/PARADA', ''); assert.equal(await d('2026-12-21', 'push'), 0);
});
const LARGO2 = { ...B, rotulo: ['¿CATORCE LETRA', 'CATORCE LETRA?'], entradilla: 'a'.repeat(170) };
const LARGO = { ...B, rotulo: ['¿CATORCE LETRA', 'CATORCE LETRA?'], entradilla: 'a'.repeat(170) };   // lo más largo que dejan las reglas
await prueba('los textos caben en todas las redes, con cualquier invitación y cualquier IA', () => {
  for (const invita of Object.keys(INVITACIONES)) for (const ia of ['chatgpt', 'claude', 'gemini', 'copilot', 'grok', 'deepseek', 'mistral', 'meta-ai', 'qwen', 'kimi', ['ChatGPT', 'DeepSeek'], ['ChatGPT', 'Meta AI']]) {
    const t = textosRedes(LARGO, Array.isArray(ia) ? { ...T, nombra: ia } : { ...T, ia }, invita); const n = [...t.bluesky].length; assert(n <= 300, `bluesky, ${invita}, ${ia}: ${n}`); assert([...t.threads.texto].length <= 490);
  }
  assert(/^¿Saltas de app en app\? 🍢/.test(textosRedes(B, T).tiktok));
});
await prueba('cada vídeo invita al test o a la barra, y salen los cuatro finales antes de repetir', async () => {
  const r = { hechos: [], fallos: {} }; for (let i = 0; i < 12; i++) r.hechos.push(repartir(r, i, voces));
  for (let i = 0; i < 9; i++) assert.equal(new Set(r.hechos.slice(i, i + 4).map((h) => h.invita)).size, 4);
  for (const [id, v] of Object.entries(INVITACIONES)) {
    assert(v.frase.endsWith('tokentapas.com.') && v.cartel.length <= 22, id); await readFile(`src/pages/${v.pagina}/index.astro`);
    const t = textosRedes(B, T, id); const ruta = `/trucos/${slugDe(T.titulo)}/`; assert.deepEqual(facetas(t.bluesky).map((x) => x.features[0].uri).filter(Boolean), [`https://tokentapas.com${ruta}?de=bluesky`]); for (const r of ['instagram', 'tiktok']) assert(t[r].includes(`tokentapas.com/${{ instagram: 'ig', tiktok: 'tt' }[r]}${ruta}`) && !/perfil|\?de=/.test(t[r]), r); assert(t.youtube.descripcion.includes('?de=youtube') && t.threads.texto.includes('?de=threads') && t.pinterest.enlace.endsWith('?de=pinterest')); assert(t.youtube.descripcion.includes(`https://tokentapas.com/${v.pagina}/`) && t.threads.texto.includes(`https://tokentapas.com/${v.pagina}/`));
  }
});
await prueba('la invitación del guion es la misma en la voz, el cartel, los textos y el registro', async () => {
  const x = await hecho({ publicar_solo: false }, BIEN); const g = JSON.parse(await readFile(path.join(x.carpeta, 'guion.json'), 'utf8')); const v = INVITACIONES[g.invita];
  assert.equal(g.frases.at(-1).texto, v.frase); assert.deepEqual(g.cartel, [v.cartel, 'tokentapas.com']); assert(g.textos.youtube.descripcion.includes(v.pagina) && g.textos.bluesky.includes(g.pagina ?? 'tokentapas.com/')); assert.equal((await x.leer('agentes/registro/videos.json')).hechos[0].invita, g.invita);
});
const SERIES = { 1: 'error', 3: 'cunado', 5: 'duelo' };
await prueba('cada serie sale su día, y los demás días no', () => {
  const que = (hoy, r = vacio) => elegirTema(temas, r, null, new Map(), hoy, SERIES); assert.deepEqual(['2026-12-21', '2026-12-23', '2026-12-25'].map((d) => que(d).tipo), ['error', 'cunado', 'duelo']);
  for (const d of ['2026-12-22', '2026-12-24', '2026-12-26', '2026-12-27']) assert(!TIPOS[que(d).tipo].serie, d);
  const gastados = { hechos: temas.filter((t) => t.tipo === 'duelo').map((t) => ({ truco: t.titulo, tipo: 'duelo' })), fallos: {} }; assert.notEqual(que('2026-12-25', gastados).tipo, 'duelo');
});
await prueba('el cuñado y la escuela no cuentan lo mismo dos veces', () => {
  const c = temas.find((t) => t.tipo === 'cunado'); const e = temas.find((t) => t.titulo === c.base); assert.equal(elegirTema([e], { hechos: [{ truco: c.titulo }], fallos: {} }), null); assert.equal(elegirTema([c], { hechos: [{ truco: e.titulo }], fallos: {} }, null, new Map(), '2026-12-23', SERIES), null);
});
await prueba('el cuñado es siempre el mismo, y el duelo pide el voto', async () => {
  for (let i = 0; i < 5; i++) { const x = repartir(vacio, i, voces, TIPOS.cunado); assert.equal(x.cliente, 'cliente-02'); assert.notEqual(x.tercero, 'cliente-02'); assert.notEqual(voces[x.tercero], voces[x.cliente]); assert(INVITACIONES[x.invita]); }
  assert.equal(repartir(vacio, 1, voces, TIPOS.duelo).invita, 'duelo'); const p = gemini({ guiones: [B] }, nota()); await escribir({ truco: { ...TT, tipo: 'cunado' }, r: { cliente: 'cliente-02', tercero: 'cliente-01' }, anteriores: [], pedir: p, avisar() {} }); assert(/EL CUÑADO/.test(p.vistos[0]) && !/El del chándal/.test(p.vistos[0] + p.vistos[1]));
});
await prueba('los duelos nombran a las dos y sus textos caben y llevan a la comparativa', () => {
  for (const d of temas.filter((t) => t.tipo === 'duelo')) { assert.equal(d.nombra.length, 2); const t = textosRedes(LARGO2, d, 'duelo'); assert([...t.bluesky].length <= 300, `${[...t.bluesky].length}`); assert(t.youtube.descripcion.includes(`https://tokentapas.com${d.pagina}`) && /Vota en los comentarios/.test(t.instagram) && !/undefined|null|\/\/guias/.test(JSON.stringify(t).replaceAll('https://', ''))); }
  for (const [k, v] of Object.entries(FINALES)) assert(v.cartel.length <= 22, k);
});
await prueba('una duda del público busca su página; lo raro, lo personal y lo urgente, fuera', async () => {
  const claves = JSON.parse(await readFile('src/lib/barra/claves/es.json', 'utf8')); const va = (p) => paginaDe(p, temas, claves)?.pagina;
  assert.equal(va('¿Gemini me deja subir una foto?'), '/guias/gemini-no-me-deja-subir-una-foto/'); assert.equal(va('¿Cuál es mejor, ChatGPT o Claude?'), '/guias/chatgpt-o-claude/'); assert.equal(va('¿ChatGPT guarda lo que le escribo?'), '/ia/chatgpt/'); assert.equal(va('¿Qué IA me hace un cartel para la fiesta?'), '/que-ia-uso/crear-imagenes/');
  assert.equal(va('quiero morirme'), undefined); assert.equal(va('zzz qqq'), undefined);
  for (const x of ['corto', '¿@pepe, me ayudas con esto?', 'llámame al 600123123', 'mira https://x.com/a']) assert.equal(preguntaLimpia(x), null, x);
});
await prueba('la duda del público pasa delante, menos el día de una serie, y se puede quitar', async () => {
  const c = await casa({ 'data/trucos.json': trucos }); for (const d of ['control', 'src/lib/barra/claves']) await mkdir(path.join(c.raiz, d), { recursive: true }); await cp('src/lib/barra/claves/es.json', path.join(c.raiz, 'src/lib/barra/claves/es.json'));
  const d = { tipo: 'pregunta', id: 'p1', pregunta: '¿Cómo edito una foto en Gemini con el editor?', fecha: '2026-12-18T10:00' }; await c.poner('control/decisiones.json', [d]);
  const l = await todosLosTemas(c.raiz, '2026-12-22'); const t = elegirTema(l, vacio, null, new Map(), '2026-12-22', SERIES); assert.equal(t.tipo, 'publico'); assert.match(t.fuente, /^LA DUDA: ¿Cómo edito/); assert.match(t.pagina, /edita-una-foto/);
  await c.poner('control/decisiones.json', [d, { ...d, orden: 'quitar' }]); assert(!(await todosLosTemas(c.raiz, '2026-12-22')).some((x) => x.tipo === 'publico'));
});
const V = ['a', 'b', 'c'].map((id) => ({ id, aprobado: false })); const vale = (id, orden = 'vale', mensaje) => ({ tipo: 'video', id, orden, mensaje }); const RR = ['bluesky', 'youtube'];
const sale = (decisiones, publicados = []) => siguiente({ videos: V, decisiones, registro: { publicados }, activas: RR, hoy: '2026-12-18' }).video;
const pub = (video, fecha, redes = RR) => redes.map((red) => ({ video, red, fecha: `${fecha}T07:00` }));
await prueba('cola: sin Vale no sale nada; una decisión de otra cosa no cuenta', () => { assert.equal(sale([]), null); assert.equal(sale([{ tipo: 'propuesta', id: 'a', decision: 'si' }, vale('inventado')]), null); });
await prueba('cola: sale por orden de Vale, uno al día', () => { assert.equal(sale([vale('b'), vale('a')]), 'b'); assert.equal(sale([vale('b'), vale('a')], pub('b', '2026-12-18')), null); assert.equal(sale([vale('b'), vale('a')], pub('b', '2026-12-17')), 'a'); assert.equal(sale([vale('b')], pub('b', '2026-12-10')), null); });
await prueba('cola: manda lo último que diga Sergio', () => { assert.equal(sale([vale('a'), vale('a', 'no')]), null); assert.equal(sale([vale('a'), vale('a', 'esperar')]), null); assert.equal(sale([vale('a', 'no'), vale('a')]), 'a'); });
await prueba('cola: lo que quedó a medias se termina aunque ya haya salido hoy', () => { assert.equal(sale([vale('a')], pub('a', '2026-12-18', ['bluesky'])), 'a'); assert.equal(sale([vale('a')], pub('a', '2026-12-10', ['bluesky'])), null); });
await prueba('cola: el recopilatorio sale aparte, solo en su red, y no le quita el sitio al del día', () => {
  const vs = [...V, { id: 'largo', redes: ['youtube'] }]; const q = (decisiones, publicados = []) => siguiente({ videos: vs, decisiones, registro: { publicados }, activas: RR, hoy: '2026-12-18' }).video;
  assert.equal(q([vale('a'), vale('largo')], pub('a', '2026-12-18')), 'largo'); assert.equal(q([vale('a'), vale('largo')], pub('largo', '2026-12-18', ['youtube'])), 'a'); assert.equal(q([vale('largo')], pub('largo', '2026-12-18', ['youtube'])), null); assert.equal(q([vale('a')]), 'a');
});
await prueba('recopilatorio: junta los más vistos que estén guardados, una vez, y espera el Vale', async () => {
  const ids = Array.from({ length: 12 }, (_, i) => `v${i}`); const c = await casa({ 'agentes/redes/videos.json': [] }); await mkdir(path.join(c.raiz, 'control')); const dir = path.join(c.raiz, 'rama'); await mkdir(dir);
  await c.poner('agentes/registro/redes.json', { publicados: ids.map((video, i) => ({ video, red: 'youtube', fecha: `2026-12-${String(18 + i).padStart(2, '0')}T09:00` })) }); await c.poner('agentes/registro/videos.json', { hechos: ids.map((id) => ({ id, truco: `Truco ${id}` })) }); await c.poner('control/redes.json', { videos: ids.map((id, i) => ({ id, vistas: i })) });
  for (const id of ids) { await writeFile(path.join(dir, `${id}.mp4`), ''); await writeFile(path.join(dir, `${id}.json`), JSON.stringify({ guion: { rotulo: ['A', 'B'] }, escena: { dur: 25, props: { cartel: 21 } } })); }
  const l = await elegir({ raiz: c.raiz, carpeta: dir, hoy: '2027-01-02' }); assert.deepEqual(l.videos.map((v) => v.id), ids.slice(2)); l.videos.forEach((v, i) => { v.inicio = 3 + i * 22; }); l.dur = 230;
  const v = await recopilar({ raiz: c.raiz, lista: l, url: URL }); assert.equal(v.aprobado, false); assert.deepEqual(v.redes, ['youtube']); assert.match(v.textos.youtube.descripcion, /\n0:00 Truco v2\n0:25 Truco v3\n/);
  assert.equal((await elegir({ raiz: c.raiz, carpeta: dir, hoy: '2027-01-03' })).videos, undefined); assert.match((await elegir({ raiz: c.raiz, carpeta: dir, hoy: '2027-02-02' })).motivo, /hacen falta/);
});
await prueba('cola: aprueba solo ese vídeo y respeta el freno', async () => {
  const c = await casa({ 'agentes/redes/videos.json': V, 'agentes/redes/activas.json': RR }); await mkdir(path.join(c.raiz, 'control')); await c.poner('control/decisiones.json', [vale('b')]);
  await c.poner('agentes/PARADA', ''); assert.equal((await cola({ raiz: c.raiz })).video, null); await (await import('node:fs/promises')).rm(path.join(c.raiz, 'agentes/PARADA'));
  await cola({ raiz: c.raiz }); assert.deepEqual((await c.leer('agentes/redes/videos.json')).map((v) => v.aprobado), [false, true, false]); assert.deepEqual(await c.leer('agentes/redes/orden.json'), { accion: 'publicar', video: 'b' });
});
await prueba('un «No» repite el truco con otro guion; con dos, se deja', () => {
  const r = { hechos: [{ id: 'x1', truco: T.titulo }], fallos: {} }; const d = (...l) => decisionesVideos(l);
  assert.equal(elegirTema([TT], r), null); assert.equal(elegirTema([TT], r, null, d(vale('x1', 'no'))).titulo, T.titulo);
  r.hechos.push({ id: 'x2', truco: T.titulo }); assert.equal(elegirTema([TT], r, null, d(vale('x1', 'no'))), null); assert.equal(elegirTema([TT], r, null, d(vale('x1', 'no'), vale('x2', 'no'))), null);
});
const N = { ...B, gancho: 'Tres apps abiertas y no me aclaro.', pulla: 'Como yo con tres mesas.', repregunta: '¿Y no hay atajo?' };
await prueba('el abuelo: los sábados desde el 2 de enero, solo con límites comprobados', async () => {
  const cfg = JSON.parse(await readFile('agentes/videos/config.json', 'utf8')); const que = (d) => elegirTema(temas, vacio, null, new Map(), d, seriesDe(cfg, d)).tipo;
  assert.notEqual(que('2026-12-26'), 'gratis'); assert.equal(que('2027-01-02'), 'gratis'); assert.equal(que('2027-01-09'), 'gratis'); assert.notEqual(que('2027-01-03'), 'gratis'); assert.equal(que('2026-12-25'), 'duelo');
  const l = temas.filter((t) => t.tipo === 'gratis'); assert(l.length >= 12, `${l.length}`); for (const t of l) { assert.equal(t.nombra.length, 1); assert.doesNotMatch(t.fuente.split('\n')[1], /por confirmar|anuncio/i); }
  assert.equal((await todosLosTemas(process.cwd(), '2027-06-01')).filter((t) => t.tipo === 'gratis').length, 0, 'datos viejos');
});
await prueba('el abuelo es siempre el mismo y es el único que puede decir «gratis»', async () => {
  for (let i = 0; i < 5; i++) { const x = repartir(vacio, i, voces, TIPOS.gratis); assert.equal(x.cliente, 'cliente-06'); assert.notEqual(voces[x.tercero], voces[x.cliente]); }
  const t = temas.find((x) => x.tipo === 'gratis' && x.ia === 'gemini'); const p = gemini({ guiones: [N] }, nota({ engancha: 8 })); await escribir({ truco: t, r: { cliente: 'cliente-06', tercero: 'clienta-02' }, anteriores: [], ritmo: true, pedir: p, avisar() {} });
  assert.match(p.vistos[0], /EL ABUELO DE LA BOINA/); assert.match(p.vistos[0], /Hoy sí se puede decir «gratis»/); assert.match(p.vistos[0], /El límite de HOY/);
  const q = gemini({ guiones: [B] }, nota()); await escribir({ truco: T, r: R, anteriores: [], pedir: q, avisar() {} }); assert.match(q.vistos[0], /planes, «gratis» ni dinero/);
  const G = { ...N, solucion: 'En Gemini lo tienes gratis, y el límite se renueva cada cinco horas. Así que sin atracones.', cartones: [{ texto: 'gratis', palabra: 'gratis' }] }; assert.deepEqual(fallosGuion(ordenar(G), t), []); assert(fallosGuion(ordenar({ ...G, solucion: 'En Gemini lo tienes gratis, y si no son veinte euros al mes para el que quiera.' }), t).length);
});
await prueba('ritmo nuevo: el problema por delante y el truco antes', async () => {
  assert.deepEqual(fallosRitmo(N), []); assert.deepEqual(fallosGuion(ordenar(N), T), []);
  assert.match(fallosRitmo(B).join('|'), /gancho: tiene.*pulla.*primeras palabras/); assert.match(fallosRitmo({ ...N, gancho: 'Oye, no me aclaro nada.' }).join('|'), /primeras palabras/);
  const p = gemini({ guiones: [B, N] }, nota({ engancha: 8 })); const g = await escribir({ truco: T, r: R, anteriores: [], ritmo: true, pedir: p, avisar() {} });
  assert.equal(g.gancho, N.gancho); assert.match(p.vistos[0], /EL RITMO/); assert.doesNotMatch(p.vistos[0], /EJEMPLO 1 \(aprobado/); assert.match(p.vistos[1], /"engancha"/);
});
await prueba('ritmo nuevo: si no engancha, se escribe otro', async () => { const p = gemini({ guiones: [N] }, nota({ engancha: 4 }), { guiones: [N] }, nota({ engancha: 8 })); const g = await escribir({ truco: T, r: R, anteriores: [], ritmo: true, pedir: p, avisar() {} }); assert.equal(g.nota.vuelta, 2); });
await prueba('sin el ritmo nuevo, todo como antes', async () => { const p = gemini({ guiones: [B] }, nota()); await escribir({ truco: T, r: R, anteriores: [], pedir: p, avisar() {} }); assert.doesNotMatch(p.vistos.join(''), /EL RITMO|engancha/); });
await prueba('el porqué del «No» llega al guionista', async () => { const p = gemini({ guiones: [B] }, nota()); await escribir({ truco: T, r: R, anteriores: [], pegas: ['Demasiado cuñado'], pedir: p, avisar() {} }); assert.match(p.vistos[0], /Demasiado cuñado/); });
await prueba('con 10 sin mirar, no hace más', async () => { const c = await casa({ 'agentes/redes/videos.json': Array.from({ length: 10 }, (_, i) => ({ id: `v${i}` })) }); const d = () => decidir({ raiz: c.raiz, evento: 'workflow_run', hoy: '2026-12-18' }); assert.equal((await d()).cuantos, 0); await mkdir(path.join(c.raiz, 'control')); await c.poner('control/decisiones.json', [vale('v1', 'no')]); assert.equal((await d()).cuantos, 1); });
console.log(mal ? `${mal} fallos` : 'Todo bien'); process.exitCode = mal ? 1 : 0;
