// Pruebas del publicador de redes con un Bluesky y un YouTube de mentira: no sale nada a internet.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { facetas, contarLetras, comprobar } from '../redes/lib/bluesky.mjs';
import { CANAL, comprobar as comprobarYT } from '../redes/lib/youtube.mjs';
import { ejecutar } from '../redes/index.mjs';

const CLAVE = 'abcd-efgh-ijkl-mnop';
const YT = { YOUTUBE_CLIENT_ID: 'id', YOUTUBE_CLIENT_SECRET: 'secreto-yt', YOUTUBE_REFRESH_TOKEN: 'refresco-yt' };
let fallos = 0;
async function prueba(nombre, fn) {
  try { await fn(); console.log(`OK   ${nombre}`); } catch (e) { fallos++; console.log(`FALLO ${nombre}: ${e.message}`); }
}

const VIDEO = {
  id: 'b', aprobado: true, archivo: 'https://raw.githubusercontent.com/Shicodiez/tokentapas/videos/b.mp4',
  ancho: 1080, alto: 1920, alt: 'Un camarero', idioma: 'es', 
  textos: { bluesky: 'Más en tokentapas.com #IA', youtube: { titulo: 'El truco', descripcion: 'Más en tokentapas.com' } },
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
const lanzar = (raiz, pedir, clave = CLAVE) => ejecutar({ raiz, claves: { ...YT, BLUESKY_APP_PASSWORD: clave }, pedir, opciones: { espera: 0, intentos: 5 } });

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
if (fallos) process.exit(1);
