// Pruebas de los comentarios, sin internet: borradores, Vale, GILDA, permisos, cifrado y que no se escape nada de nadie.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { decisiones, idDe, mensajeGilda, pasada } from '../redes/comentarios.mjs';
import { REDES } from '../redes/lib/comentarios.mjs';
import { FRASES, borradorDe, pideGilda } from '../redes/lib/respuestas.mjs';
import { conGilda, LINEA_GILDA } from '../redes/cola.mjs';
import { todosLosTemas } from '../videos/lib/temas.mjs';
import { paisMencionado } from '../comun/paises.mjs';
import { muletillasEn } from '../comun/estilo.mjs';

let mal = 0; const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const temas = await todosLosTemas(process.cwd(), '2026-12-18'); const claves = JSON.parse(await readFile('src/lib/barra/claves/es.json', 'utf8')); const de = (texto, o = {}) => borradorDe({ id: texto, texto }, { temas, claves, ...o });
const { subtle } = globalThis.crypto;
const par = await subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
const LLAVE = { id: 'movil', clave: await subtle.exportKey('jwk', par.publicKey) };
const abrir = async (s, kid = 'movil') => { const b = (x) => Buffer.from(x, 'base64'); const k = await subtle.importKey('raw', await subtle.decrypt({ name: 'RSA-OAEP' }, par.privateKey, b(s.para[kid])), 'AES-GCM', false, ['decrypt']); return JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: b(s.iv) }, k, b(s.datos)))); };
const AHORA = '2026-12-18T12:00';
async function bar(comentarios, { conf = {}, decisiones: ds = [], llaves = [LLAVE], red = 'instagram', falla = {} } = {}) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'com-')); for (const d of ['agentes/redes', 'agentes/registro', 'control', 'data', 'src/lib/barra/claves']) await mkdir(path.join(raiz, d), { recursive: true });
  const poner = (f, v) => writeFile(path.join(raiz, f), JSON.stringify(v)); await cp('src/lib/barra/claves/es.json', path.join(raiz, 'src/lib/barra/claves/es.json')); await cp('data/trucos.json', path.join(raiz, 'data/trucos.json'));
  await poner('agentes/redes/comentarios.json', { activo: true, gilda: false, redes: [red], dias: 14, ...conf }); await poner('control/decisiones.json', ds); await poner('control/llaves-cocina.json', llaves);
  await poner('agentes/registro/redes.json', { publicados: [{ video: 'v1', red, fecha: '2026-12-17T12:00', id: '99', enlace: 'https://x' }] }); await poner('agentes/registro/videos.json', { hechos: [{ id: 'v1', truco: 'El truco', pagina: '/trucos/uno/' }] });
  const hecho = []; const tropieza = (q) => { if (falla[q]) throw Object.assign(new Error(q), falla[q]); };
  const redes = { [red]: { entrar: async () => ({}), leer: async () => { tropieza('leer'); return comentarios.map((c, i) => ({ id: `c${i}`, fecha: '2026-12-18T09:00:00+0000', mio: false, contestado: false, ...c })); }, contestar: async (_, c, t) => { tropieza('contestar'); hecho.push(['publico', c.id, t]); }, privado: async (_, c, t) => { tropieza('privado'); hecho.push(['privado', c.id, t]); } } };
  const corre = () => pasada({ raiz, redes, ahora: AHORA }); return { raiz, poner, corre, hecho, leer: async (f) => readFile(path.join(raiz, f), 'utf8') };
}
await prueba('apagado no hace nada, y así está en el repositorio', async () => { const b = await bar([{ texto: 'hola' }], { conf: { activo: false } }); assert.equal((await b.corre()).estado, 'apagado'); const c = JSON.parse(await readFile('agentes/redes/comentarios.json', 'utf8')); console.log(`     (activo: ${c.activo}, gilda: ${c.gilda})`); });
await prueba('las frases de la casa cumplen las reglas', () => { for (const [k, l] of Object.entries(FRASES)) for (const f of l) { assert(f.length <= 190, f); assert.equal(paisMencionado(f), null, f); assert.equal(muletillasEn(f).length, 0, f); if (k !== 'urgente') assert(!/gratis|pagar|€/.test(f)); } });
await prueba('cada comentario, su respuesta', () => {
  assert.equal(de('¿Gemini me deja subir una foto?').pagina, '/guias/gemini-no-me-deja-subir-una-foto/'); assert.match(de('¿Gemini me deja subir una foto?').borrador, /tokentapas\.com\/guias\//); assert.equal(de('¿Y esto zzz qqq?').clase, 'sinpagina');
  assert.equal(de('Claude, sin duda', { duelo: true }).clase, 'voto'); assert.match(de('Claude', { duelo: true }).borrador, /Claude/); assert.notEqual(de('Claude').clase, 'voto');
  assert.equal(de('Muchas gracias, me ha venido genial').clase, 'gracias'); assert.equal(de('jajajaja').clase, 'risa'); assert.equal(de('😂😂').clase, 'risa'); assert.equal(de('Esto es mentira').clase, 'queja'); assert.equal(de('El del periódico soy yo').clase, 'otro');
  assert.equal(de('sois unos gilipollas').borrador, null); assert.equal(de('gana dinero en https://x.y').borrador, null); assert.match(de('quiero morirme').borrador, /emergencias/);
});
await prueba('GILDA: la palabra suelta, en mayúsculas o no', () => { for (const t of ['GILDA', 'gilda!', 'Gilda porfa 🙏']) assert(pideGilda(t)); for (const t of ['gildas no', 'megagilda']) assert(!pideGilda(t)); });
await prueba('el borrador va cifrado y en el repositorio no queda ni el texto ni nada de nadie', async () => {
  const b = await bar([{ texto: 'Soy Pepa y esto me encanta' }]); const r = await b.corre(); assert(!JSON.stringify(r.sobre).includes('Pepa')); const [p] = await abrir(r.sobre); assert.equal(p.texto, 'Soy Pepa y esto me encanta'); assert.equal(p.clase, 'gracias');
  const reg = await b.leer('agentes/registro/comentarios.json'); assert(!/Pepa|encanta|"c0"/.test(reg)); assert.equal((await b.corre()).sobre, null, 'sin cambios no se vuelve a subir');
});
await prueba('sin llave de La cocina no se guarda nada, y se avisa', async () => { const r = await (await bar([{ texto: 'hola' }], { llaves: [] })).corre(); assert.equal(r.sobre, null); assert.match(r.resumen, /llave/); });
await prueba('solo contesta con el Vale, con el texto de Sergio y una vez', async () => {
  const id = idDe('instagram', 'c0'); const b = await bar([{ texto: '¿hola?' }]); await b.corre(); assert.equal(b.hecho.length, 0);
  await b.poner('control/decisiones.json', [{ tipo: 'comentario', id, orden: 'vale', texto_respuesta: 'Aquí estamos.' }]); await b.corre(); await b.corre(); assert.deepEqual(b.hecho, [['publico', 'c0', 'Aquí estamos.']]);
});
await prueba('con No, con respuesta nuestra o si es nuestro, se calla', async () => { const b = await bar([{ texto: 'a' }, { texto: 'b', contestado: true }, { texto: 'c', mio: true }], { decisiones: [{ tipo: 'comentario', id: idDe('instagram', 'c0'), orden: 'no' }] }); const r = await b.corre(); assert.equal((await abrir(r.sobre)).length, 0); assert.equal(b.hecho.length, 0); });
await prueba('un Vale vacío o larguísimo no sale', async () => { for (const t of ['', 'a'.repeat(400), 'x <b>']) { const b = await bar([{ texto: 'a' }], { decisiones: [{ tipo: 'comentario', id: idDe('instagram', 'c0'), orden: 'vale', texto_respuesta: t }] }); const r = await b.corre(); assert.equal(b.hecho.length, 0); assert.equal(r.estado, 'error'); } });
await prueba('GILDA manda el enlace de ese vídeo, una sola vez, y apagado no manda nada', async () => {
  const b = await bar([{ texto: 'GILDA' }], { conf: { gilda: true } }); await b.corre(); await b.corre(); assert.deepEqual(b.hecho, [['privado', 'c0', mensajeGilda('/trucos/uno/')]]); assert.match(b.hecho[0][2], /automático/);
  const a = await bar([{ texto: 'GILDA' }]); await a.corre(); assert.equal(a.hecho.length, 0); const v = await bar([{ texto: 'GILDA', fecha: '2026-12-09T09:00' }], { conf: { gilda: true } }); await v.corre(); assert.equal(v.hecho.length, 0, 'a los 7 días ya no se puede');
});
await prueba('si falta un permiso, se dice cuál y no cuenta como fallo; con GILDA se reintenta', async () => {
  const r = await (await bar([], { falla: { leer: { permiso: 'instagram_manage_comments' } } })).corre(); assert.equal(r.estado, 'ok'); assert.match(r.resumen, /instagram_manage_comments/);
  const f = { privado: { permiso: 'instagram_manage_messages' } }; const b = await bar([{ texto: 'gilda' }], { conf: { gilda: true }, falla: f }); await b.corre(); delete f.privado; await b.corre(); assert.equal(b.hecho.length, 1);
});
await prueba('el freno para también esto', async () => { const b = await bar([{ texto: 'a' }]); await b.poner('agentes/PARADA', ''); assert.equal((await b.corre()).estado, 'parado'); });
await prueba('manda lo último que diga Sergio', () => { const d = (orden) => ({ tipo: 'comentario', id: 'x', orden }); assert.equal(decisiones([d('vale'), d('no')]).get('x').orden, 'no'); });
await prueba('la línea de GILDA solo va en Instagram y solo encendida', () => { const v = { textos: { instagram: 'Hola.\n\nVídeo hecho con ayuda de IA.\n\n#IA', tiktok: 'x' } }; assert.equal(conGilda(v, false), v); const c = conGilda(v, true); assert(c.textos.instagram.includes(LINEA_GILDA)); assert.equal(c.textos.tiktok, 'x'); assert.deepEqual(conGilda(c, true), c); });
// Las redes de verdad, con un internet de mentira
const red = (...rs) => { const vistos = []; const f = async (url, o = {}) => { vistos.push([o.method ?? 'GET', String(url), String(o.body ?? '')]); const r = rs.shift(); return new Response(JSON.stringify(r.d ?? r), { status: r.s ?? 200 }); }; f.vistos = vistos; return f; };
await prueba('Instagram: lee sin guardar el usuario, contesta y escribe por privado donde toca', async () => {
  const pedir = red({ data: [{ id: '1', text: 'hola', timestamp: 't', username: 'pepa', replies: { data: [{ username: 'tokentapas' }] } }] }, { id: '2' }, { message_id: 'm' }); const s = { pedir, red: 'Instagram', base: 'https://g/v', token: 'T', id: '7' };
  const l = await REDES.instagram.leer(s, '99'); assert.deepEqual(l, [{ id: '1', texto: 'hola', fecha: 't', mio: false, contestado: true }]); await REDES.instagram.contestar(s, l[0], 'ey'); await REDES.instagram.privado(s, l[0], 'toma');
  assert.match(pedir.vistos[1][1], /\/1\/replies$/); assert.match(pedir.vistos[2][1], /\/7\/messages$/); assert.match(decodeURIComponent(pedir.vistos[2][2]), /"comment_id":"1"/);
  await assert.rejects(REDES.instagram.leer({ ...s, pedir: red({ s: 403, d: { error: { code: 10, message: 'x' } } }) }, '9'), (e) => e.permiso === 'instagram_manage_comments');
});
await prueba('Bluesky, Threads y YouTube: leen y contestan', async () => {
  const b = red({ thread: { post: { uri: 'r', cid: 'cr' }, replies: [{ post: { uri: 'u', cid: 'c', author: { did: 'otro' }, record: { text: 'hola', createdAt: 't' } }, replies: [] }] } }, { uri: 'n' }); const sb = { pedir: b, did: 'yo', token: 'T', servidor: 'https://s' }; const [cb] = await REDES.bluesky.leer(sb, 'at://x'); await REDES.bluesky.contestar(sb, cb, 'mira tokentapas.com/videos/'); const rec = JSON.parse(b.vistos[1][2]).record; assert.deepEqual(rec.reply, { root: { uri: 'r', cid: 'cr' }, parent: { uri: 'u', cid: 'c' } }); assert.equal(rec.facets.length, 1);
  const t = red({ data: [{ id: '5', text: 'a', timestamp: 't', username: 'x' }] }, { id: '6' }, { id: '7' }); const st = { pedir: t, red: 'Threads', base: 'https://t/v1', token: 'T', id: '3' }; const [ct] = await REDES.threads.leer(st, '9'); await REDES.threads.contestar(st, ct, 'ey'); assert.match(t.vistos[1][2], /reply_to_id=5/); assert.match(t.vistos[2][1], /threads_publish/);
  const y = red({ items: [{ id: 'h', snippet: { topLevelComment: { snippet: { textOriginal: 'a', publishedAt: 't', authorChannelId: { value: 'z' } } } } }] }, { id: 'ok' }); const sy = { pedir: y, token: 'T' }; const [cy] = await REDES.youtube.leer(sy, 'v'); await REDES.youtube.contestar(sy, cy, 'ey'); assert.equal(JSON.parse(y.vistos[1][2]).snippet.parentId, 'h');
  await assert.rejects(REDES.youtube.contestar({ token: 'T', pedir: red({ s: 403, d: { error: { message: 'Request had insufficient authentication scopes.' } } }) }, cy, 'x'), (e) => e.permiso === 'youtube.force-ssl');
});
console.log(mal ? `${mal} fallos` : 'Todo bien'); process.exitCode = mal ? 1 : 0;
