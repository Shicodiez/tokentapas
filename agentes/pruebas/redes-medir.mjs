// Pruebas del medidor y del análisis de las redes, con unas redes de mentira: no sale nada a internet.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { medir, msMadrid, resumir } from '../redes/medir.mjs';
import { aguante, analizar, comparar, franja, indices, valorA } from '../redes/analisis.mjs';
import { cola, horaDe } from '../redes/cola.mjs';

let mal = 0;
const prueba = async (n, f) => { try { await f(); console.log(`OK   ${n}`); } catch (e) { mal++; console.log(`FALLO ${n}: ${e.message}`); } };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
const CLAVES = { YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b', YOUTUBE_REFRESH_TOKEN: 'c', INSTAGRAM_TOKEN: 'clave-ig', THREADS_TOKEN: 'clave-th', BUFFER_API_KEY: 'clave-bu' };
const RR = ['bluesky', 'youtube', 'instagram', 'threads', 'tiktok'];
const PUB = RR.map((red) => ({ video: 'v1', red, fecha: '2026-12-17T12:59', id: `${red}-1`, enlace: `https://${red}/1` }));
const AHORA = new Date('2026-12-18T11:59:00Z'); // 24 horas justas después

async function casa({ publicados = PUB, activas = RR, extra = {} } = {}) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'medir-'));
  const poner = async (f, v) => { await mkdir(path.dirname(path.join(raiz, f)), { recursive: true }); await writeFile(path.join(raiz, f), typeof v === 'string' ? v : JSON.stringify(v)); };
  await poner('agentes/registro/redes.json', { publicados }); await poner('agentes/redes/activas.json', activas);
  await poner('agentes/registro/videos.json', { hechos: [{ id: 'v1', truco: 'El truco', ia: 'gemini', cliente: 'clienta-02', dur: 24.8 }] });
  for (const [f, v] of Object.entries(extra)) await poner(f, v);
  return { raiz, poner, leer: async (f) => JSON.parse(await readFile(path.join(raiz, f), 'utf8')) };
}
function redesFalsas({ permiso = true, youtubeRoto = false, buffer = 'bien' } = {}) {
  const metodos = new Set();
  const pedir = async (u, o = {}) => {
    const url = new URL(u); const p = url.pathname; const campos = url.searchParams.get('fields') ?? '';
    metodos.add(`${o.method ?? 'GET'} ${url.host}`);
    if (url.host === 'public.api.bsky.app') return p.endsWith('getPosts') ? json({ posts: url.searchParams.getAll('uris').map((uri) => ({ uri, likeCount: 3, replyCount: 1, repostCount: 2, quoteCount: 1 })) }) : json({ followersCount: 5 });
    if (url.host === 'oauth2.googleapis.com') return json({ access_token: 'T', scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly' });
    if (url.host === 'www.googleapis.com') {
      if (p.endsWith('/videos')) return youtubeRoto ? json({ error: { message: 'cupo agotado' } }, 403) : json({ items: [{ id: 'youtube-1', statistics: { viewCount: '120', likeCount: '0' } }] });
      return json({ items: [{ id: 'UCMvhhsQ9zibP9XSe0gFdarw', snippet: { title: 'TokenTapas' }, statistics: { subscriberCount: '2' } }] });
    }
    if (url.host.startsWith('graph.')) {
      if (/insights$/.test(p)) {
        if (!permiso) return json({ error: { code: 10, message: '(#10) Application does not have permission for this action' } }, 403);
        if (p.endsWith('threads_insights')) return json({ data: [{ name: 'followers_count', total_value: { value: 7 } }] });
        return json({ data: url.searchParams.get('metric').split(',').filter((n) => n !== 'reach').map((name) => ({ name, values: [{ value: name === 'views' ? 200 : name === 'ig_reels_avg_watch_time' ? 8400 : 4 }] })) });
      }
      if (p.endsWith('assigned_instagram_accounts')) return json({ data: [{ id: 'ig', username: 'tokentapas' }] });
      if (p.endsWith('/me')) return json({ id: 'th', username: 'tokentapas' });
      if (campos === 'followers_count') return json({ followers_count: 9 });
      return json({ like_count: 6, comments_count: 0 });
    }
    if (url.host === 'api.buffer.com') {
      const { query } = JSON.parse(o.body);
      assert.ok(!/mutation/.test(query), 'el medidor no puede cambiar nada en Buffer');
      if (query.includes('organizations')) return json({ data: { account: { organizations: [{ id: 'o' }] } } });
      if (query.includes('channels(')) return json({ data: { channels: [{ id: 'c', name: 'tokentapas', service: 'tiktok' }] } });
      if (buffer === 'sin permiso') return json({ errors: [{ message: 'Missing required scope: insightsRead' }] });
      const metrics = buffer === 'sin datos' ? null : [{ type: 'views', value: 300 }, { type: 'reactions', value: 8 }, { type: 'comments', value: 2 }, { type: 'shares', value: 1 }];
      return json({ data: { posts: { edges: [{ node: { id: 'tiktok-1', metrics, metricsUpdatedAt: metrics && '2026-12-18T05:59:00Z' } }] } } });
    }
    throw new Error(`petición rara: ${url}`);
  };
  return { pedir, metodos };
}

await prueba('cuánto aguantan: separa los guiones de antes de los nuevos y espera un día', () => {
  const v = (ritmo, h, segundos, abandono) => ({ ritmo, redes: { instagram: { h, segundos, abandono, vistas: 100 } } });
  const a = aguante([v(null, 72, 6, 60), v(null, 48, 8, undefined), v(2, 30, 10, 40), v(2, 5, 30, 1), { ritmo: 2, redes: {} }]);
  assert.deepEqual(a, { antes: { videos: 2, segundos: 7, abandono: 60, vistas: 100 }, nuevo: { videos: 1, segundos: 10, abandono: 40, vistas: 100 } });
});
await prueba('la hora de Madrid, en invierno y en verano', () => {
  assert.equal(new Date(msMadrid('2026-12-17T12:59')).toISOString(), '2026-12-17T11:59:00.000Z');
  assert.equal(new Date(msMadrid('2027-07-01T09:00')).toISOString(), '2027-07-01T07:00:00.000Z');
});
await prueba('apunta las cinco redes, y lo que una red no dice no es un cero', async () => {
  const c = await casa(); const r = await medir({ raiz: c.raiz, claves: CLAVES, pedir: redesFalsas().pedir, ahora: AHORA });
  assert.equal(r.estado, 'ok'); const { medidas: m, seguidores } = await c.leer('agentes/registro/redes-medidas.json');
  assert.deepEqual(m['v1|bluesky'], [{ h: 24, gusta: 3, comentarios: 1, compartidos: 3 }]);
  assert.deepEqual(m['v1|youtube'], [{ h: 24, vistas: 120, gusta: 0 }]);
  assert.deepEqual(m['v1|instagram'], [{ h: 24, gusta: 6, comentarios: 0, vistas: 200, guardados: 4, compartidos: 4, segundos: 8.4, abandono: 4 }]);
  assert.deepEqual(m['v1|threads'], [{ h: 24, vistas: 200, gusta: 4, comentarios: 4, compartidos: 12 }]);
  assert.deepEqual(m['v1|tiktok'], [{ h: 18, vistas: 300, gusta: 8, comentarios: 2, compartidos: 1 }], 'la hora es la de Buffer');
  assert.deepEqual(seguidores.instagram, [['2026-12-18', 9]]);
  const a = await c.leer('control/redes.json'); assert.equal(a.videos[0].vistas, 820); assert.equal(a.videos[0].titulo, 'El truco');
  assert.equal(a.redes.find((x) => x.red === 'bluesky').vistas, null);
});
await prueba('sin permiso en Meta o Buffer: se dice cuál falta, se guarda lo que sí se ve y no es un fallo', async () => {
  const c = await casa(); const r = await medir({ raiz: c.raiz, claves: CLAVES, pedir: redesFalsas({ permiso: false, buffer: 'sin permiso' }).pedir, ahora: AHORA });
  assert.equal(r.estado, 'ok'); assert.match(r.resumen, /instagram_manage_insights.*threads_manage_insights.*insightsRead/);
  const { medidas: m } = await c.leer('agentes/registro/redes-medidas.json');
  assert.deepEqual(m['v1|instagram'], [{ h: 24, gusta: 6, comentarios: 0 }]); assert.equal(m['v1|threads'], undefined); assert.equal(m['v1|tiktok'], undefined);
});
await prueba('si Buffer aún no tiene datos, no apunta ceros', async () => {
  const c = await casa(); await medir({ raiz: c.raiz, claves: CLAVES, pedir: redesFalsas({ buffer: 'sin datos' }).pedir, ahora: AHORA });
  assert.equal((await c.leer('agentes/registro/redes-medidas.json')).medidas['v1|tiktok'], undefined);
});
await prueba('si una red falla, las demás se apuntan, se avisa y no sale ninguna clave', async () => {
  const c = await casa(); const r = await medir({ raiz: c.raiz, claves: CLAVES, pedir: redesFalsas({ youtubeRoto: true }).pedir, ahora: AHORA });
  assert.equal(r.estado, 'error'); assert.match(r.resumen, /youtube.*cupo agotado/); assert.doesNotMatch(r.resumen, /clave-/);
  const m = await c.leer('agentes/registro/redes-medidas.json'); assert.ok(m.medidas['v1|instagram']); assert.ok(m.redes.youtube.fallo);
});
await prueba('mide otra vez y suma; la misma lectura de Buffer no se repite; el freno lo para; a los 30 días se cierra', async () => {
  const c = await casa(); const otra = (ahora) => medir({ raiz: c.raiz, claves: CLAVES, pedir: redesFalsas().pedir, ahora });
  await otra(AHORA); await otra(new Date(+AHORA + 6 * 3600e3));
  let { medidas: m } = await c.leer('agentes/registro/redes-medidas.json');
  assert.deepEqual(m['v1|youtube'].map((x) => x.h), [24, 30]); assert.equal(m['v1|tiktok'].length, 1);
  for (let d = 2; d < 12; d++) await otra(new Date(+AHORA + d * 24 * 3600e3));
  await otra(new Date(+AHORA + 40 * 24 * 3600e3)); ({ medidas: m } = await c.leer('agentes/registro/redes-medidas.json'));
  assert.deepEqual(m['v1|youtube'].map((x) => x.h), [24, 72, 168, 288]);
  await c.poner('agentes/PARADA', ''); assert.equal((await otra(AHORA)).estado, 'parado');
});
await prueba('un archivo de medidas roto no se pisa', async () => {
  const c = await casa({ extra: { 'agentes/registro/redes-medidas.json': '{roto' } });
  await assert.rejects(medir({ raiz: c.raiz, claves: CLAVES, pedir: redesFalsas().pedir, ahora: AHORA }));
  assert.equal(await readFile(path.join(c.raiz, 'agentes/registro/redes-medidas.json'), 'utf8'), '{roto');
});
await prueba('a las 72 horas: entre dos medidas se calcula; si no ha llegado o hay un hueco grande, no se inventa', () => {
  assert.equal(valorA([{ h: 70, vistas: 100 }, { h: 76, vistas: 160 }], 72, 'vistas'), 120);
  assert.equal(valorA([{ h: 70, vistas: 100 }], 72, 'vistas'), null);
  assert.equal(valorA([{ h: 10, vistas: 100 }, { h: 200, vistas: 160 }], 72, 'vistas'), null);
  assert.equal(valorA(undefined, 72, 'vistas'), null);
  assert.equal(resumir([{ h: 24, vistas: 1 }, { h: 72, vistas: 2 }, { h: 168, vistas: 3 }, { h: 700, vistas: 9 }]).length, 4);
});

// Vídeos de mentira: uno al día, con las horas rotando y las visitas que diga `cuantas`
const inventar = (n, cuantas) => {
  const H = ['09:05', '15:05', '21:05']; const publicados = []; const medidas = {}; const hechos = [];
  for (let i = 0; i < n; i++) {
    const id = `x${i}`; const d = new Date(Date.UTC(2026, 11, 18 + i)).toISOString().slice(0, 10);
    hechos.push({ id, ia: ['gemini', 'chatgpt'][i % 2], cliente: 'c', dur: 27 });
    for (const red of ['youtube', 'tiktok']) { publicados.push({ video: id, red, fecha: `${d}T${H[i % 3]}`, enlace: 'https://x' }); medidas[`${id}|${red}`] = [{ h: 72, vistas: cuantas(i, red) }]; }
  }
  return analizar({ publicados, hechos, activas: ['youtube', 'tiktok'], medido: { medidas, fecha: 'x' } });
};
const de = (a, que) => a.comparaciones.find((c) => c.que === que);
const ruido = (i) => ((i * 7919) % 101) / 101;
await prueba('con pocos vídeos no dice nada', () => { for (const c of inventar(4, () => 100).comparaciones) assert.equal(c.veredicto, 'faltan'); });
await prueba('si la noche funciona el triple, lo encuentra, aunque una red tenga diez veces más visitas', () => {
  const a = inventar(30, (i, red) => (red === 'tiktok' ? 1000 : 100) * (i % 3 === 2 ? 3 : 1) * (0.6 + ruido(i)));
  assert.equal(de(a, 'Hora').veredicto, 'claro'); assert.match(de(a, 'Hora').texto, /noche/); assert.equal(de(a, 'Hora').grupos[0].nombre, franja('21:05')); assert.notEqual(de(a, 'Tema').veredicto, 'claro');
});
await prueba('si todo es suerte, casi nunca canta ganador', () => {
  let claros = 0;
  for (let s = 0; s < 200; s++) { let t = s * 12345 + 7; const r = () => { t = (t * 1103515245 + 12345) % 2147483648; return t / 2147483648; }; r();
    const filas = Array.from({ length: 24 }, (_, i) => ({ grupo: 'abc'[i % 3], nota: r() + r() + r() })); if (comparar('Hora', filas).veredicto === 'claro') claros++; }
  assert.ok(claros <= 8, `${claros} de 200`);
});
await prueba('lo normal va con la época: crecer no favorece a los últimos', () => {
  const v = Array.from({ length: 40 }, (_, i) => ({ id: `${i}` })); const m = Object.fromEntries(v.map((x, i) => [`${i}|y`, [{ h: 72, vistas: 10 * 1.1 ** i }]]));
  assert.ok(Math.abs(indices(v, m, ['y']).get('20')) < 0.2);
});
await prueba('las horas rotan, y en 21 días cada una pasa por los siete días de la semana', () => {
  const h = { horas: ['09:00', '15:00', '21:00'], desde: '2026-12-18' }; const vistos = new Set();
  for (let i = 0; i < 21; i++) { const d = new Date(Date.UTC(2026, 11, 18 + i)); vistos.add(`${horaDe(h, d.toISOString().slice(0, 10))} ${d.getUTCDay()}`); }
  assert.equal(vistos.size, 21); assert.equal(horaDe(h, '2026-12-18'), '09:00'); assert.equal(horaDe(h, '2026-12-19'), '15:00'); assert.equal(horaDe(null, '2026-12-19'), '00:00');
});
await prueba('la cola espera a su hora y, si se ha pasado, sale', async () => {
  const c = await casa({ publicados: [], extra: { 'agentes/redes/videos.json': [{ id: 'a' }], 'agentes/redes/horario.json': { horas: ['09:00', '15:00'], desde: '2026-12-18' }, 'control/decisiones.json': [{ tipo: 'video', id: 'a', orden: 'vale' }] } });
  assert.equal((await cola({ raiz: c.raiz, ahora: '2026-12-19T06:35' })).video, null); assert.match((await cola({ raiz: c.raiz, ahora: '2026-12-19T14:59' })).motivo, /15:00/);
  assert.equal((await cola({ raiz: c.raiz, ahora: '2026-12-19T15:04' })).video, 'a'); assert.equal((await cola({ raiz: c.raiz, ahora: '2026-12-18T22:10' })).video, 'a');
});
console.log(mal ? `${mal} pruebas mal` : 'Todo bien'); if (mal) process.exitCode = 1;
