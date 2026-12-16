// Pruebas del publicador de redes con unas redes de mentira: no sale nada a internet.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { facetas, contarLetras, comprobar } from '../redes/lib/bluesky.mjs';
import { CANAL, comprobar as comprobarYT } from '../redes/lib/youtube.mjs';
import { comprobar as comprobarIG } from '../redes/lib/instagram.mjs';
import { contarLetras as contarTH, comprobar as comprobarTH } from '../redes/lib/threads.mjs';
import { comprobar as comprobarPI } from '../redes/lib/pinterest.mjs';
import { comprobar as comprobarTT } from '../redes/lib/tiktok.mjs';
import { renovar } from '../redes/renovar.mjs';
import { ejecutar } from '../redes/index.mjs';

const CLAVE = 'abcd-efgh-ijkl-mnop';
const YT = { YOUTUBE_CLIENT_ID: 'id', YOUTUBE_CLIENT_SECRET: 'secreto-yt', YOUTUBE_REFRESH_TOKEN: 'refresco-yt' };
const META = { INSTAGRAM_TOKEN: 'clave-ig', THREADS_TOKEN: 'clave-th' };
let fallos = 0;
async function prueba(nombre, fn) {
  try { await fn(); console.log(`OK   ${nombre}`); } catch (e) { fallos++; console.log(`FALLO ${nombre}: ${e.message}`); }
}

const VIDEO = {
  id: 'b', aprobado: true, archivo: 'https://raw.githubusercontent.com/Shicodiez/tokentapas/videos/b.mp4',
  ancho: 1080, alto: 1920, alt: 'Un camarero', idioma: 'es', 
  textos: { bluesky: 'Más en tokentapas.com #IA', youtube: { titulo: 'El truco', descripcion: 'Más en tokentapas.com' }, instagram: 'Texto IG #IA', threads: { texto: 'Texto TH', tema: 'IA' }, pinterest: { titulo: 'El Pin', descripcion: 'Más tapas', enlace: 'https://tokentapas.com/trucos/' }, tiktok: 'Texto TT #IA' },
};

async function montar(orden, { videos = [VIDEO], parada = false, activas = ['bluesky'] } = {}) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'redes-'));
  await mkdir(path.join(raiz, 'agentes/redes'), { recursive: true });
  await writeFile(path.join(raiz, 'agentes/redes/orden.json'), JSON.stringify(orden));
  await writeFile(path.join(raiz, 'agentes/redes/videos.json'), JSON.stringify(videos));
  await writeFile(path.join(raiz, 'agentes/redes/activas.json'), JSON.stringify(activas));
  if (parada) await writeFile(path.join(raiz, 'agentes/PARADA'), '');
  return raiz;
}

function blueskyFalso({ canUpload = true, posts = [], handle = 'tokentapas.bsky.social', repetido = false, falla = false } = {}) {
  const visto = { llamadas: [], records: [] };
  let vueltas = 0;
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
  const pedir = async (u, o = {}) => {
    const url = new URL(u);
    const m = url.pathname.split('/').pop();
    visto.llamadas.push(m);
    if (url.host === 'raw.githubusercontent.com') return new Response(Buffer.from('video'));
    if (m === 'com.atproto.server.createSession') {
      const c = JSON.parse(o.body);
      if (c.password !== CLAVE) return json({ error: 'AuthenticationRequired', message: 'Invalid identifier or password' }, 401);
      return json({ did: 'did:plc:x', handle, accessJwt: 'T', didDoc: { service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.ejemplo' }] } });
    }
    if (m === 'com.atproto.server.getServiceAuth') {
      visto[url.searchParams.get('lxm')] = url.searchParams.get('aud');
      return json({ token: 'S' });
    }
    if (m === 'app.bsky.video.getUploadLimits') return json({ canUpload, message: canUpload ? undefined : 'correo sin confirmar' });
    if (m === 'app.bsky.video.uploadVideo') {
      return repetido ? json({ error: 'already_exists', jobId: 'j' }, 409) : json({ jobId: 'j', state: 'JOB_STATE_CREATED' });
    }
    if (m === 'app.bsky.video.getJobStatus') {
      if (falla) return json({ jobStatus: { jobId: 'j', state: 'JOB_STATE_FAILED', error: 'x' } });
      return json({ jobStatus: ++vueltas < 2 ? { jobId: 'j', state: 'JOB_STATE_ENCODING' } : { jobId: 'j', blob: { $type: 'blob', size: 5 } } });
    }
    if (m === 'com.atproto.repo.listRecords') return json({ records: posts });
    if (m === 'com.atproto.repo.createRecord') {
      visto.records.push(JSON.parse(o.body).record);
      return json({ uri: 'at://did:plc:x/app.bsky.feed.post/abc' });
    }
    return json({ error: 'nada' }, 404);
  };
  return { pedir, visto };
}
const lanzar = (raiz, pedir, clave = CLAVE) => ejecutar({ raiz, claves: { ...YT, ...META, BLUESKY_APP_PASSWORD: clave }, pedir, opciones: { espera: 0, intentos: 5 } });

await prueba('Los enlaces cuentan bytes, también con tildes y emojis', () => {
  const t = '¿Más tapas? 🍢 tokentapas.com #IA';
  const f = facetas(t);
  const trozo = (x) => Buffer.from(t).subarray(x.index.byteStart, x.index.byteEnd).toString();
  assert.deepEqual(f.map(trozo), ['tokentapas.com', '#IA']);
  assert.equal(f[0].features[0].uri, 'https://tokentapas.com');
  assert.equal(facetas('tokentapas.com.')[0].index.byteEnd, 14);
  assert.equal(contarLetras('👩‍🍳ñ'), 2);
});
await prueba('Más de 300 letras o sin descripción no pasa', () => {
  assert.equal(comprobar({ textos: { bluesky: 'a'.repeat(301) }, alt: '', ancho: 1, alto: 1 }).length, 2);
});
await prueba('Probar entra y no publica ni sube nada', async () => {
  const { pedir, visto } = blueskyFalso();
  const r = await lanzar(await montar({ accion: 'probar' }), pedir);
  assert.equal(r.estado, 'ok');
  assert.ok(!visto.llamadas.some((m) => /createRecord|uploadVideo/.test(m)));
});
await prueba('Publicar sube el vídeo, espera y apunta el enlace', async () => {
  const { pedir, visto } = blueskyFalso();
  const raiz = await montar({ accion: 'publicar', video: 'b' });
  const r = await lanzar(raiz, pedir);
  assert.equal(r.estado, 'ok', r.resumen);
  assert.equal(visto['com.atproto.repo.uploadBlob'], 'did:web:pds.ejemplo');
  assert.deepEqual(visto.records[0].embed.aspectRatio, { width: 1080, height: 1920 });
  const reg = JSON.parse(await readFile(path.join(raiz, 'agentes/registro/redes.json'), 'utf8'));
  assert.equal(reg.publicados[0].enlace, 'https://bsky.app/profile/tokentapas.bsky.social/post/abc');
  await lanzar(raiz, pedir);
  assert.equal(visto.records.length, 1, 'se publicó dos veces');
});
await prueba('Si ya está en Bluesky pero no se apuntó, no se repite', async () => {
  const { pedir, visto } = blueskyFalso({ posts: [{ uri: 'at://x/y/zzz', value: { text: VIDEO.textos.bluesky } }] });
  assert.equal((await lanzar(await montar({ accion: 'publicar', video: 'b' }), pedir)).estado, 'ok');
  assert.equal(visto.records.length, 0);
});
await prueba('Un vídeo ya subido (409) se aprovecha', async () => {
  const { pedir, visto } = blueskyFalso({ repetido: true });
  assert.equal((await lanzar(await montar({ accion: 'publicar', video: 'b' }), pedir)).estado, 'ok');
  assert.equal(visto.records.length, 1);
});
await prueba('No publica: sin aprobar, sin permiso, vídeo fallido o de fuera', async () => {
  const casos = [
    [{ videos: [{ ...VIDEO, aprobado: false }] }, {}],
    [{ videos: [{ ...VIDEO, archivo: 'https://otra.web/b.mp4' }] }, {}],
    [{}, { canUpload: false }],
    [{}, { falla: true }],
    [{}, { handle: 'otra.bsky.social' }],
  ];
  for (const [m, b] of casos) {
    const { pedir, visto } = blueskyFalso(b);
    assert.equal((await lanzar(await montar({ accion: 'publicar', video: 'b' }, m), pedir)).estado, 'error');
    assert.equal(visto.records.length, 0);
  }
});
await prueba('Con el freno echado ni siquiera entra', async () => {
  const { pedir, visto } = blueskyFalso();
  assert.equal((await lanzar(await montar({ accion: 'probar' }, { parada: true }), pedir)).estado, 'parado');
  assert.equal(visto.llamadas.length, 0);
});
await prueba('Clave vacía, mal escrita o caducada: aviso claro y la clave no sale en el registro', async () => {
  for (const clave of ['', 'MiContraseñaDeSiempre', 'zzzz-zzzz-zzzz-zzzz']) {
    const { pedir } = blueskyFalso();
    const raiz = await montar({ accion: 'probar' });
    assert.equal((await lanzar(raiz, pedir, clave)).estado, 'error');
    const reg = await readFile(path.join(raiz, 'agentes/registro/redes.json'), 'utf8');
    if (clave) assert.ok(!reg.includes(clave));
  }
});

// --- YouTube ---
function youtubeFalso({ canal = CANAL, caduca = false, scope = 'https://www.googleapis.com/auth/youtube.upload x', titulos = null, cortes = 0, rechazo = false, privado = false } = {}) {
  const visto = { creados: [], bytes: 0, inicios: 0 };
  const json = (d, status = 200, headers) => new Response(JSON.stringify(d), { status, headers });
  const pedir = async (u, o = {}) => {
    const url = new URL(u);
    if (url.host === 'oauth2.googleapis.com') return caduca ? json({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, 400) : json({ access_token: 'T', scope });
    if (url.pathname.endsWith('/channels')) return json({ items: [{ id: canal, snippet: { title: 'TokenTapas' } }] });
    if (url.pathname.endsWith('/playlistItems')) {
      if (!titulos) return json({ error: { message: 'not found' } }, 404);
      return json({ items: titulos.map((title) => ({ snippet: { title, resourceId: { videoId: 'viejo' } } })) });
    }
    if (o.method === 'POST') { visto.inicios++; visto.ficha = JSON.parse(o.body); return new Response('', { status: 200, headers: { location: 'https://www.googleapis.com/subida/1' } }); }
    if (o.method === 'PUT') {
      if (!o.body) return new Response(null, { status: 308, headers: visto.bytes ? { range: `bytes=0-${visto.bytes - 1}` } : {} });
      if (rechazo) return json({ error: { message: 'uploadLimitExceeded' } }, 400);
      if (cortes-- > 0) { visto.bytes += 2; return json({}, 503); }
      visto.bytes += o.body.length;
      visto.creados.push(1);
      return json({ id: 'nuevo', status: { privacyStatus: privado ? 'private' : 'public' } }, 201);
    }
    return json({}, 404);
  };
  return { pedir, visto };
}
const juntar = (b, y) => (u, o) => (/googleapis\.com$/.test(new URL(u).host) ? y.pedir(u, o) : b.pedir(u, o));
const AMBAS = { activas: ['bluesky', 'youtube'] };
const PUBLICAR = { accion: 'publicar', video: 'b' };
const registroDe = async (raiz) => JSON.parse(await readFile(path.join(raiz, 'agentes/registro/redes.json'), 'utf8'));

await prueba('YouTube: probar solo esa red no toca Bluesky ni sube nada', async () => {
  const b = blueskyFalso(); const y = youtubeFalso();
  const r = await lanzar(await montar({ accion: 'probar', red: 'youtube' }), juntar(b, y));
  assert.equal(r.estado, 'ok', r.resumen);
  assert.equal(b.visto.llamadas.length + y.visto.inicios, 0);
});
await prueba('Una sola orden publica en las dos redes, y repetirla no duplica', async () => {
  const b = blueskyFalso(); const y = youtubeFalso();
  const raiz = await montar(PUBLICAR, AMBAS);
  const r = await lanzar(raiz, juntar(b, y));
  assert.equal(r.estado, 'ok', r.resumen);
  assert.deepEqual((await registroDe(raiz)).publicados.map((p) => p.red), ['bluesky', 'youtube']);
  assert.equal(y.visto.ficha.status.privacyStatus, 'public');
  assert.equal(y.visto.ficha.status.selfDeclaredMadeForKids, false);
  await lanzar(raiz, juntar(b, y));
  assert.equal(b.visto.records.length, 1); assert.equal(y.visto.creados.length, 1);
});
await prueba('Si una red no está lista, no se publica en ninguna', async () => {
  for (const c of [{ caduca: true }, { canal: 'UCotro' }, { scope: 'x' }]) {
    const b = blueskyFalso(); const y = youtubeFalso(c);
    const r = await lanzar(await montar(PUBLICAR, AMBAS), juntar(b, y));
    assert.equal(r.estado, 'error');
    assert.equal(b.visto.records.length + y.visto.inicios, 0);
  }
});
await prueba('Si una falla a mitad, se apunta la otra y el reintento completa solo la que falta', async () => {
  const b = blueskyFalso(); const raiz = await montar(PUBLICAR, AMBAS);
  assert.equal((await lanzar(raiz, juntar(b, youtubeFalso({ rechazo: true })))).estado, 'error');
  assert.deepEqual((await registroDe(raiz)).publicados.map((p) => p.red), ['bluesky']);
  const y = youtubeFalso();
  assert.equal((await lanzar(raiz, juntar(b, y))).estado, 'ok');
  assert.equal(b.visto.records.length, 1); assert.equal(y.visto.creados.length, 1);
});
await prueba('YouTube: una subida cortada sigue donde se quedó, sin crear otro vídeo', async () => {
  const y = youtubeFalso({ cortes: 1 });
  const r = await lanzar(await montar(PUBLICAR, { activas: ['youtube'] }), juntar(blueskyFalso(), y));
  assert.equal(r.estado, 'ok', r.resumen);
  assert.equal(y.visto.bytes, 5); assert.equal(y.visto.inicios, 1);
});
await prueba('YouTube: si el título ya está en el canal no se repite, y avisa si queda privado', async () => {
  const y = youtubeFalso({ titulos: ['El truco'] });
  assert.match((await lanzar(await montar(PUBLICAR, { activas: ['youtube'] }), juntar(blueskyFalso(), y))).resumen, /ya estaba/);
  assert.equal(y.visto.inicios, 0);
  assert.match((await lanzar(await montar(PUBLICAR, { activas: ['youtube'] }), juntar(blueskyFalso(), youtubeFalso({ privado: true })))).resumen, /OJO/);
  assert.equal(comprobarYT({ textos: { youtube: { titulo: 'a'.repeat(101), descripcion: '<b>' } } }).length, 2);
});
await prueba('YouTube: con el permiso caducado el registro no enseña claves', async () => {
  const raiz = await montar({ accion: 'probar', red: 'youtube' });
  const r = await lanzar(raiz, juntar(blueskyFalso(), youtubeFalso({ caduca: true })));
  assert.match(r.resumen, /invalid_grant/);
  assert.ok(!/secreto-yt|refresco-yt/.test(JSON.stringify(await registroDe(raiz))));
});

// --- Instagram y Threads ---
function metaFalso({ usuario = 'tokentapas', sinPermiso = false, estado = 'FINISHED', posts = [], renueva = true, cambia = true } = {}) {
  const visto = { contenedores: [], publicados: [], url: [], guardadas: {} };
  let vueltas = 0;
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
  const pedir = async (u, o = {}) => {
    const url = new URL(u); const ig = url.host === 'graph.facebook.com'; const c = url.pathname.split('/').pop();
    visto.url.push(url.href);
    const clave = ig ? 'clave-ig' : 'clave-th';
    if (c === 'refresh_access_token') return renueva ? json({ access_token: `nueva-${ig ? 'ig' : 'th'}`, expires_in: 5184000 }) : json({ error: { message: `no vale ${clave}` } }, 400);
    if (c === 'access_token') return cambia ? json({ access_token: 'larga-th', expires_in: 5184000 }) : json({ error: { message: 'no vale secreto-app' } }, 400);
    assert.equal(o.headers.Authorization, `Bearer ${clave}`);
    if (c === 'assigned_instagram_accounts') return json({ data: [{ id: '10', username: 'otra' }, { id: '11', username: usuario }] });
    if (c === 'me') return json({ id: '22', username: usuario });
    if (/publishing_limit$/.test(c)) return sinPermiso ? json({ error: { message: `sin permiso ${clave}` } }, 403) : json({ data: [{ quota_usage: 0 }] });
    if (o.method === 'POST') {
      const b = Object.fromEntries(o.body);
      if (/publish$/.test(c)) { visto.publicados.push(b.creation_id); return json({ id: '99' }); }
      visto.contenedores.push(b); return json({ id: ig ? '71' : '72' });
    }
    if (c === 'media' || c === 'threads') return json({ data: posts });
    if (c === '99') return json({ permalink: `https://${ig ? 'instagram' : 'threads'}/p/99` });
    const e = ++vueltas % 2 ? 'IN_PROGRESS' : estado;
    return json({ status_code: e, status: e, error_message: 'x' });
  };
  return { pedir, visto, llavero: { sirve: (k) => k === 'llavero', guardar: (_, n, v) => { visto.guardadas[n] = v; return true; } } };
}
const conMeta = (b, m) => (u, o) => (/graph\./.test(new URL(u).host) ? m.pedir(u, o) : b.pedir(u, o));
const TRES = { activas: ['bluesky', 'instagram', 'threads'] };

await prueba('Instagram y Threads: probar no crea ni publica nada, y la clave no va en la dirección', async () => {
  for (const red of ['instagram', 'threads']) {
    const m = metaFalso();
    const r = await lanzar(await montar({ accion: 'probar', red }), m.pedir);
    assert.equal(r.estado, 'ok', r.resumen);
    assert.equal(m.visto.contenedores.length + m.visto.publicados.length, 0);
    assert.ok(!m.visto.url.some((u) => u.includes('clave-')));
  }
});
await prueba('Instagram y Threads: publican con su texto y la marca de IA, y repetir no duplica', async () => {
  const b = blueskyFalso(); const m = metaFalso(); const raiz = await montar(PUBLICAR, TRES);
  const r = await lanzar(raiz, conMeta(b, m));
  assert.equal(r.estado, 'ok', r.resumen);
  const [ig, th] = m.visto.contenedores;
  assert.equal(ig.media_type, 'REELS'); assert.equal(ig.is_ai_generated, 'true'); assert.equal(ig.video_url, VIDEO.archivo);
  assert.equal(th.media_type, 'VIDEO'); assert.equal(th.is_made_with_ai, 'true'); assert.equal(th.topic_tag, 'IA'); assert.equal(th.alt_text, VIDEO.alt);
  assert.deepEqual(m.visto.publicados, ['71', '72']);
  await lanzar(raiz, conMeta(b, m));
  assert.equal(m.visto.publicados.length, 2);
});
await prueba('Ensayar prepara el vídeo (aunque no esté aprobado) y no publica en ninguna', async () => {
  const b = blueskyFalso(); const m = metaFalso();
  const raiz = await montar({ accion: 'ensayar', video: 'b' }, { ...TRES, videos: [{ ...VIDEO, aprobado: false }] });
  const r = await lanzar(raiz, conMeta(b, m));
  assert.equal(r.estado, 'ok', r.resumen);
  assert.equal(m.visto.contenedores.length, 2);
  assert.equal(m.visto.publicados.length + b.visto.records.length + (await registroDe(raiz)).publicados.length, 0);
});
await prueba('Si Meta rechaza el vídeo, falta permiso o es otra cuenta, no sale en ninguna y no se ve la clave', async () => {
  for (const c of [{ estado: 'ERROR' }, { estado: 'EXPIRED' }, { sinPermiso: true }, { usuario: 'otra' }]) {
    const b = blueskyFalso(); const m = metaFalso(c); const raiz = await montar(PUBLICAR, TRES);
    assert.equal((await lanzar(raiz, conMeta(b, m))).estado, 'error');
    assert.equal(b.visto.records.length + m.visto.publicados.length, 0);
    assert.ok(!JSON.stringify(await registroDe(raiz)).includes('clave-'));
  }
});
await prueba('Instagram y Threads: si ya está publicado, no se repite', async () => {
  const m = metaFalso({ posts: [{ id: '5', permalink: 'https://x/5', caption: 'Texto IG  #IA', text: 'Texto TH' }] });
  assert.match((await lanzar(await montar(PUBLICAR, { activas: ['instagram', 'threads'] }), conMeta(blueskyFalso(), m))).resumen, /ya estaba.*ya estaba/);
  assert.equal(m.visto.contenedores.length, 0);
});
await prueba('Límites de texto, y los del vídeo B preparado', async () => {
  assert.equal(comprobarIG({ textos: { instagram: '#a #b #c #d #e #f' } }).length, 1);
  assert.equal(contarTH('ñ🍢'), 5);
  assert.equal(comprobarTH({ textos: { threads: { texto: 'a'.repeat(501), tema: 'a.b' } }, alt: 'x' }).length, 2);
  for (const v of JSON.parse(await readFile(new URL('../redes/videos.json', import.meta.url), 'utf8'))) {
    assert.deepEqual([...comprobar(v), ...comprobarYT(v), ...comprobarIG(v), ...comprobarTH(v), ...comprobarPI(v), ...comprobarTT(v)], []);
  }
});
const claves = { ...META, REDES_LLAVERO: 'llavero' };
const clavesDe = async (raiz) => readFile(path.join(raiz, 'agentes/registro/redes-claves.json'), 'utf8');
await prueba('Renovar guarda la clave nueva de Threads y apunta solo fechas', async () => {
  const m = metaFalso(); const raiz = await montar({});
  const r = await renovar({ raiz, claves, ...m });
  assert.equal(r.estado, 'ok', r.resumen);
  assert.deepEqual(m.visto.guardadas, { THREADS_TOKEN: 'nueva-th' });
  assert.ok(!/nueva-|clave-/.test(await clavesDe(raiz)));
});
await prueba('Renovar: una clave de 1 hora se cambia por una larga; si no se puede, queda pendiente sin enseñarla', async () => {
  const m = metaFalso({ renueva: false }); const raiz = await montar({});
  await renovar({ raiz, claves: { ...claves, THREADS_APP_SECRET: 'secreto-app' }, ...m });
  assert.deepEqual(m.visto.guardadas, { THREADS_TOKEN: 'larga-th' });
  const n = metaFalso({ renueva: false, cambia: false });
  await renovar({ raiz, claves: { ...claves, THREADS_APP_SECRET: 'secreto-app' }, ...n });
  assert.deepEqual(n.visto.guardadas, {});
  const t = await clavesDe(raiz);
  assert.equal(JSON.parse(t).claves.threads.estado, 'pendiente');
  assert.ok(JSON.parse(t).claves.threads.caduca);
  assert.ok(!/clave-|secreto-app|larga-/.test(t));
});
await prueba('Renovar: sin permiso para guardar no pide ninguna clave nueva', async () => {
  const m = metaFalso();
  assert.equal((await renovar({ raiz: await montar({}), claves: META, ...m })).estado, 'error');
  assert.equal(m.visto.url.length, 0);
  assert.equal((await renovar({ raiz: await montar({}), claves: {}, ...m })).estado, 'ok');
});

// --- Pinterest ---
function pinterestFalso({ usuario = 'tokentapas', tablero = 'Trucos de IA', estado = 'succeeded', pines = [], vale = true, codigoVale = true, scope } = {}) {
  const visto = { pines: [], subidas: [], llamadas: [], guardadas: {}, orden: [] };
  let vueltas = 0;
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
  const pedir = async (u, o = {}) => {
    const url = new URL(u); const c = url.pathname.replace('/v5/', '');
    visto.llamadas.push(`${o.method ?? 'GET'} ${c}`);
    if (url.host === 'raw.githubusercontent.com') return new Response(Buffer.from('video'));
    if (url.host === 'subida.ejemplo') { assert.ok(!o.headers); visto.subidas.push([...o.body.keys()]); return new Response(null, { status: 204 }); }
    if (c === 'oauth/token') {
      assert.equal(Buffer.from(o.headers.Authorization.slice(6), 'base64').toString(), '1656675:secreto-pi');
      const b = Object.fromEntries(new URLSearchParams(o.body));
      if (b.grant_type === 'refresh_token' ? !vale : !codigoVale) return json({ code: 283, message: `no vale ${b.refresh_token ?? b.code} secreto-pi` }, 400);
      return json({ access_token: 'clave-pi', refresh_token: 'nueva-refresco', expires_in: 2592000, scope: scope ?? 'user_accounts:read boards:read boards:write pins:read pins:write' });
    }
    assert.equal(o.headers.Authorization, 'Bearer clave-pi');
    if (c === 'user_account') return json({ username: usuario });
    if (c === 'boards') return url.searchParams.get('bookmark') ? json({ items: [{ id: '7', name: tablero, privacy: 'PUBLIC' }], bookmark: null }) : json({ items: [{ id: '6', name: 'Otro' }], bookmark: 'b2' });
    if (c === 'boards/7/pins') return json({ items: pines, bookmark: null });
    if (c === 'media') return json({ media_id: '55', upload_url: 'https://subida.ejemplo/', upload_parameters: { key: 'k', policy: 'p' } }, 201);
    if (c === 'media/55') return json({ status: ++vueltas < 2 ? 'processing' : estado });
    if (c === 'pins') { visto.pines.push(JSON.parse(o.body)); return json({ id: '88' }, 201); }
    return json({ message: 'nada' }, 404);
  };
  return { pedir, visto, llavero: { sirve: () => true, guardar: (_, n, v) => { visto.guardadas[n] = v; visto.orden.push(n); return true; } } };
}
const lanzarPI = (raiz, p) => ejecutar({ raiz, claves: { PINTEREST_TOKEN: 'clave-pi' }, pedir: p.pedir, opciones: { espera: 0, intentos: 5 } });
const SOLO_PI = { activas: ['pinterest'] };

await prueba('Pinterest: probar y ensayar no crean ningún Pin', async () => {
  const p = pinterestFalso();
  const r = await lanzarPI(await montar({ accion: 'probar', red: 'pinterest' }), p);
  assert.equal(r.estado, 'ok', r.resumen);
  assert.ok(!p.visto.llamadas.some((l) => l.startsWith('POST')));
  const e = await lanzarPI(await montar({ accion: 'ensayar', video: 'b' }, SOLO_PI), p);
  assert.equal(e.estado, 'ok', e.resumen);
  assert.deepEqual(p.visto.subidas, [['key', 'policy', 'file']]);
  assert.equal(p.visto.pines.length, 0);
});
await prueba('Pinterest: publica en el tablero, con enlace, portada y marca de IA, y no repite', async () => {
  const p = pinterestFalso(); const raiz = await montar(PUBLICAR, SOLO_PI);
  const r = await lanzarPI(raiz, p);
  assert.equal(r.estado, 'ok', r.resumen);
  const [pin] = p.visto.pines;
  assert.equal(pin.board_id, '7'); assert.equal(pin.link, 'https://tokentapas.com/trucos/'); assert.equal(pin.alt_text, VIDEO.alt);
  assert.deepEqual(pin.media_source, { source_type: 'video_id', media_id: '55', cover_image_key_frame_time: 1 });
  assert.deepEqual(pin.ai_disclosures, { values: ['AI_MODIFIED'] });
  assert.equal((await registroDe(raiz)).publicados[0].enlace, 'https://www.pinterest.com/pin/88/');
  const q = pinterestFalso({ pines: [{ id: '3', title: 'El Pin' }] });
  assert.match((await lanzarPI(await montar(PUBLICAR, SOLO_PI), q)).resumen, /ya estaba/);
  assert.equal(q.visto.pines.length + q.visto.subidas.length, 0);
});
await prueba('Pinterest: otra cuenta, sin tablero o vídeo fallido, no publica y no enseña la clave', async () => {
  for (const c of [{ usuario: 'otra' }, { tablero: 'X' }, { estado: 'failed' }]) {
    const p = pinterestFalso(c); const raiz = await montar(PUBLICAR, SOLO_PI);
    assert.equal((await lanzarPI(raiz, p)).estado, 'error');
    assert.equal(p.visto.pines.length, 0);
    assert.ok(!JSON.stringify(await registroDe(raiz)).includes('clave-'));
  }
});
const clavesPI = { REDES_LLAVERO: 'llavero', PINTEREST_APP_SECRET: 'secreto-pi' };
await prueba('Renovar Pinterest: con el código la primera vez y con la clave de renovar después', async () => {
  for (const extra of [{ PINTEREST_CODE: 'codigo-pi' }, { PINTEREST_REFRESH_TOKEN: 'vieja-refresco', PINTEREST_CODE: 'codigo-pi' }]) {
    const p = pinterestFalso(); const raiz = await montar({});
    const r = await renovar({ raiz, claves: { ...clavesPI, ...extra }, ...p });
    assert.equal(r.estado, 'ok', r.resumen);
    assert.deepEqual(p.visto.guardadas, { PINTEREST_REFRESH_TOKEN: 'nueva-refresco', PINTEREST_TOKEN: 'clave-pi' });
    assert.equal(p.visto.orden[0], 'PINTEREST_REFRESH_TOKEN');
    assert.ok(!/clave-|refresco|codigo-|secreto-/.test(await clavesDe(raiz)));
  }
});
await prueba('Renovar Pinterest: si falla, es otra cuenta o faltan permisos, avisa sin enseñar claves', async () => {
  const casos = [[{ vale: false, codigoVale: false }, 0], [{ usuario: 'otra' }, 0], [{ scope: 'pins:read' }, 2]];
  for (const [c, n] of casos) {
    const p = pinterestFalso(c); const raiz = await montar({});
    const r = await renovar({ raiz, claves: { ...clavesPI, PINTEREST_CODE: 'codigo-pi' }, ...p });
    assert.equal(r.estado, 'error');
    assert.equal(p.visto.orden.length, n);
    assert.ok(!/clave-|refresco|codigo-|secreto-/.test(await clavesDe(raiz)));
  }
});
// --- TikTok, a través de Buffer ---
function bufferFalso({ nombre = 'tokentapas', canal = {}, posts = [], medio = 'ready', final = 'sent', rechazo = null } = {}) {
  const visto = { subidas: [], creados: [] };
  let vueltas = 0;
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
  const pedir = async (u, o = {}) => {
    const url = new URL(u);
    if (url.host === 'raw.githubusercontent.com') return new Response(Buffer.from('video'));
    if (o.headers.Authorization !== 'Bearer clave-tt') return json({ errors: [{ message: `no vale ${o.headers.Authorization}` }] }, 401);
    if (url.host === 'uploads.buffer.com') {
      visto.subidas.push(o.headers);
      return json({ id: 'm1', type: 'video', status: 'processing' }, 201);
    }
    assert.equal(url.href, 'https://api.buffer.com/');
    const { query, variables: { i } = {} } = JSON.parse(o.body);
    if (/account \{/.test(query)) return json({ data: { account: { organizations: [{ id: 'o1' }] } } });
    if (/channels\(/.test(query)) return json({ data: { channels: [{ id: 'x', service: 'youtube', name: 'tokentapas' }, { id: 'c1', service: 'tiktok', name: nombre, ...canal }] } });
    if (/posts\(/.test(query)) { assert.deepEqual(i.filter.channelIds, ['c1']); return json({ data: { posts: { edges: posts.map((node) => ({ node })) } } }); }
    if (/assets\(/.test(query)) return json({ data: { assets: { edges: [{ node: { id: 'm1', status: ++vueltas < 2 ? 'processing' : medio } }] } } });
    if (/createPost\(/.test(query)) {
      if (rechazo) return json({ data: { createPost: { message: rechazo } } });
      visto.creados.push(i);
      return json({ data: { createPost: { post: { id: 'p1', status: 'sending', externalLink: null } } } });
    }
    if (/post\(/.test(query)) return json({ data: { post: { id: 'p1', status: final, externalLink: final === 'sent' ? 'https://www.tiktok.com/@tokentapas/video/9' : null, error: final === 'error' ? { message: 'no vale clave-tt' } : null } } });
    return json({}, 404);
  };
  return { pedir, visto };
}
const lanzarTT = (raiz, b, clave = 'clave-tt') => ejecutar({ raiz, claves: { BUFFER_API_KEY: clave }, pedir: b.pedir, opciones: { espera: 0, intentos: 3 } });
const SOLO_TT = { activas: ['tiktok'] };

await prueba('TikTok: probar no sube ni publica; ensayar sube a Buffer y no publica', async () => {
  const b = bufferFalso();
  const r = await lanzarTT(await montar({ accion: 'probar', red: 'tiktok' }), b);
  assert.equal(r.estado, 'ok', r.resumen);
  assert.equal(b.visto.subidas.length + b.visto.creados.length, 0);
  const e = await lanzarTT(await montar({ accion: 'ensayar', video: 'b' }, SOLO_TT), b);
  assert.equal(e.estado, 'ok', e.resumen);
  assert.equal(b.visto.subidas[0]['Upload-Length'], '5');
  assert.equal(b.visto.subidas[0]['Upload-Metadata'], `filename ${Buffer.from('b.mp4').toString('base64')},organizationId ${Buffer.from('o1').toString('base64')}`);
  assert.equal(b.visto.creados.length, 0);
});
await prueba('TikTok: publica al momento, con la marca de IA, apunta el enlace y no repite', async () => {
  const b = bufferFalso(); const raiz = await montar(PUBLICAR, SOLO_TT);
  const r = await lanzarTT(raiz, b);
  assert.equal(r.estado, 'ok', r.resumen);
  const [p] = b.visto.creados;
  assert.equal(p.mode, 'shareNow'); assert.equal(p.schedulingType, 'automatic'); assert.equal(p.text, 'Texto TT #IA');
  assert.deepEqual(p.assets, [{ video: { id: 'm1' } }]); assert.deepEqual(p.metadata, { tiktok: { isAiGenerated: true } });
  assert.equal((await registroDe(raiz)).publicados[0].enlace, 'https://www.tiktok.com/@tokentapas/video/9');
  const q = bufferFalso({ posts: [{ id: 'p0', text: 'Texto TT  #IA', status: 'sent', externalLink: 'https://t/1' }] });
  assert.match((await lanzarTT(await montar(PUBLICAR, SOLO_TT), q)).resumen, /ya estaba/);
  assert.equal(q.visto.creados.length + q.visto.subidas.length, 0);
});
await prueba('TikTok: otra cuenta, desconectada, vídeo rechazado o fallo al salir: no lo da por publicado ni enseña la clave', async () => {
  for (const c of [{ nombre: 'otra' }, { canal: { isDisconnected: true } }, { canal: { isQueuePaused: true } }, { medio: 'failed' }, { rechazo: 'límite' }, { final: 'error' }]) {
    const b = bufferFalso(c); const raiz = await montar(PUBLICAR, SOLO_TT);
    assert.equal((await lanzarTT(raiz, b)).estado, 'error', JSON.stringify(c));
    const reg = await registroDe(raiz);
    assert.equal(reg.publicados.length, 0); assert.ok(!JSON.stringify(reg).includes('clave-tt'));
  }
  const raiz = await montar({ accion: 'probar', red: 'tiktok' });
  assert.equal((await lanzarTT(raiz, bufferFalso(), 'clave-mala')).estado, 'error');
  assert.ok(!JSON.stringify(await registroDe(raiz)).includes('clave-mala'));
});
await prueba('TikTok: si Buffer no confirma a tiempo, se avisa; y los límites de texto', async () => {
  assert.match((await lanzarTT(await montar(PUBLICAR, SOLO_TT), bufferFalso({ final: 'sending' }))).resumen, /OJO/);
  assert.equal(comprobarTT({ textos: { tiktok: `${'a'.repeat(2201)} #a #b #c #d #e #f` } }).length, 2);
});
await prueba('Renovar no borra la fecha de la clave de TikTok, que se cambia a mano', async () => {
  const m = metaFalso(); const raiz = await montar({});
  await mkdir(path.join(raiz, 'agentes/registro'), { recursive: true });
  const ficha = { estado: 'ok', a_mano: true, caduca: '2027-12-16' };
  await writeFile(path.join(raiz, 'agentes/registro/redes-claves.json'), JSON.stringify({ claves: { tiktok: ficha } }));
  await renovar({ raiz, claves, ...m });
  assert.deepEqual(JSON.parse(await clavesDe(raiz)).claves.tiktok, ficha);
});
if (fallos) process.exit(1);
