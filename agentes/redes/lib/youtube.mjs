// Conexión con YouTube por su API oficial (YouTube Data API v3), sin dependencias.
// Permisos: youtube.upload (subir) y youtube.readonly (comprobar que es nuestro canal y no repetir).
// Subida: https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol

export const CANAL = 'UCMvhhsQ9zibP9XSe0gFdarw'; // @Tokentapas
const API = 'https://www.googleapis.com/youtube/v3/';
const SUBIDA = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
const PERMISO_SUBIR = 'https://www.googleapis.com/auth/youtube.upload';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const limite = (ms) => AbortSignal.timeout(ms);

// Los fallos salen con la operación y el motivo de Google, nunca con claves ni direcciones de subida.
async function fallo(que, r) {
  const d = await r.json().catch(() => ({}));
  const motivo = typeof d.error === 'string' ? `${d.error} ${d.error_description ?? ''}` : d.error?.message ?? '';
  const e = new Error(`YouTube, ${que}: ${r.status} ${motivo}`.trim());
  e.status = r.status;
  return e;
}

async function leer(sesion, metodo, params) {
  const url = new URL(metodo, API);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await sesion.pedir(url, { headers: { Authorization: `Bearer ${sesion.token}` }, signal: limite(60000) });
  if (!r.ok) throw await fallo(metodo, r);
  return r.json();
}

export async function entrar({ claves = {}, pedir = fetch }) {
  const faltan = ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN'].filter((k) => !claves[k]?.trim());
  if (faltan.length) throw new Error(`Faltan secretos en GitHub: ${faltan.join(', ')}.`);
  const r = await pedir('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: claves.YOUTUBE_CLIENT_ID.trim(),
      client_secret: claves.YOUTUBE_CLIENT_SECRET.trim(),
      refresh_token: claves.YOUTUBE_REFRESH_TOKEN.trim(),
      grant_type: 'refresh_token',
    }).toString(),
    signal: limite(60000),
  });
  if (!r.ok) throw await fallo('entrar', r);
  const d = await r.json();
  if (!String(d.scope ?? '').split(' ').includes(PERMISO_SUBIR)) throw new Error('YouTube: falta el permiso para subir vídeos.');
  const sesion = { pedir, token: d.access_token };
  const { items = [] } = await leer(sesion, 'channels', { part: 'snippet', mine: true });
  const canal = items.find((c) => c.id === CANAL);
  if (!canal) throw new Error(`YouTube: el permiso es de otro canal (${items.map((c) => c.snippet?.title).join(', ') || 'ninguno'}), no de TokenTapas.`);
  return { ...sesion, nombre: canal.snippet?.title };
}

export async function probar(sesion) {
  return `Conectado a YouTube, canal «${sesion.nombre}», con permiso para subir vídeos.`;
}

export function comprobar({ textos, bytes }) {
  const t = textos?.youtube ?? {};
  const fallos = [];
  if (!t.titulo?.trim()) fallos.push('falta el título');
  else if ([...t.titulo].length > 100) fallos.push('el título pasa de 100 letras');
  if (!t.descripcion?.trim()) fallos.push('falta la descripción');
  else if (Buffer.byteLength(t.descripcion) > 5000) fallos.push('la descripción es demasiado larga');
  if (/[<>]/.test(`${t.titulo}${t.descripcion}`)) fallos.push('YouTube no admite los signos < y >');
  if (bytes === 0) fallos.push('el vídeo está vacío');
  return fallos;
}

const enlacePublico = (id, largo) => (largo ? `https://www.youtube.com/watch?v=${id}` : `https://www.youtube.com/shorts/${id}`);

async function yaPublicado(sesion, titulo) {
  try {
    // La lista de subidas de un canal UC… es UU…
    const d = await leer(sesion, 'playlistItems', { part: 'snippet', playlistId: CANAL.replace(/^UC/, 'UU'), maxResults: 50 });
    return d.items?.find((i) => i.snippet?.title === titulo)?.snippet.resourceId.videoId ?? null;
  } catch (e) {
    if (e.status === 404) return null; // canal sin vídeos todavía
    throw e;
  }
}

async function subir(sesion, destino, video, { espera = 2000, intentos = 6 } = {}) {
  let desde = 0;
  for (let i = 0; i < intentos; i++) {
    if (i > 0) {
      await dormir(espera * 2 ** (i - 1));
      // Se corta la subida: se pregunta cuánto llegó y se sigue desde ahí, sin crear otro vídeo.
      const e = await sesion.pedir(destino, {
        method: 'PUT', headers: { 'Content-Range': `bytes */${video.length}` }, signal: limite(60000),
      }).catch(() => null);
      if (!e || e.status >= 500) continue;
      if (e.ok) return e.json();
      if (e.status !== 308) throw await fallo('seguir la subida', e);
      const m = /-(\d+)$/.exec(e.headers.get('range') ?? '');
      desde = m ? Number(m[1]) + 1 : 0;
    }
    const cabeceras = { 'Content-Type': 'video/mp4' };
    if (desde > 0) cabeceras['Content-Range'] = `bytes ${desde}-${video.length - 1}/${video.length}`;
    const r = await sesion.pedir(destino, {
      method: 'PUT', headers: cabeceras, body: video.subarray(desde), signal: limite(300000),
    }).catch(() => null);
    if (r?.ok) return r.json();
    if (r && r.status < 500 && r.status !== 308) throw await fallo('subir el vídeo', r);
  }
  throw new Error('YouTube: la subida se ha cortado demasiadas veces.');
}

export async function publicar(sesion, { video, textos, idioma = 'es', largo = false }, opciones) {
  const { titulo, descripcion, etiquetas = [] } = textos.youtube;
  const previo = await yaPublicado(sesion, titulo);
  if (previo) return { id: previo, enlace: enlacePublico(previo, largo), repetido: true };

  const inicio = await sesion.pedir(SUBIDA, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sesion.token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(video.length),
      'X-Upload-Content-Type': 'video/mp4',
    },
    body: JSON.stringify({
      snippet: { title: titulo, description: descripcion, tags: etiquetas, categoryId: '28', defaultLanguage: idioma, defaultAudioLanguage: idioma },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: true },
    }),
    signal: limite(60000),
  });
  if (!inicio.ok) throw await fallo('empezar la subida', inicio);
  const destino = inicio.headers.get('location');
  if (!destino) throw new Error('YouTube no dice dónde subir el vídeo.');
  const v = await subir(sesion, destino, video, opciones);
  const aviso = v.status?.privacyStatus === 'public' ? null : `YouTube lo ha dejado como «${v.status?.privacyStatus}», no público`;
  return { id: v.id, enlace: enlacePublico(v.id, largo), repetido: false, aviso };
}

// Los comentarios. Contestar pide un permiso más que subir vídeos: youtube.force-ssl.
const sinPermisoYT = (e) => { if (e.status === 403 && /scope|permission/i.test(e.message)) e.permiso = 'youtube.force-ssl'; return e; };
export async function comentarios(sesion, videoId) {
  let d;
  try { d = await leer(sesion, 'commentThreads', { part: 'snippet,replies', videoId, maxResults: 50, textFormat: 'plainText' }); } catch (e) {
    if (e.status === 403 && /disabled/i.test(e.message)) return []; // comentarios cerrados en ese vídeo
    throw sinPermisoYT(e);
  }
  return (d.items ?? []).map(({ id, snippet: s, replies }) => ({ id, texto: s.topLevelComment.snippet.textOriginal ?? s.topLevelComment.snippet.textDisplay ?? '', fecha: s.topLevelComment.snippet.publishedAt,
    mio: s.topLevelComment.snippet.authorChannelId?.value === CANAL, contestado: (replies?.comments ?? []).some((r) => r.snippet.authorChannelId?.value === CANAL) }));
}
export async function responder(sesion, id, texto) {
  const url = new URL('comments', API); url.searchParams.set('part', 'snippet');
  const r = await sesion.pedir(url, { method: 'POST', headers: { Authorization: `Bearer ${sesion.token}`, 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify({ snippet: { parentId: id, textOriginal: texto } }), signal: limite(60000) });
  if (!r.ok) throw sinPermisoYT(await fallo('contestar', r));
  return r.json();
}

// Cómo van los vídeos: visitas, «me gusta» y comentarios (permiso youtube.readonly, el que ya hay).
export async function medir(contexto, ids) {
  const sesion = await entrar(contexto);
  const numero = (s) => (s === undefined ? null : Number(s));
  const salida = { seguidores: null, videos: {}, fallos: [] };
  for (let i = 0; i < ids.length; i += 50) {
    const { items = [] } = await leer(sesion, 'videos', { part: 'statistics', id: ids.slice(i, i + 50).join(',') });
    for (const { id, statistics: s = {} } of items) salida.videos[id] = { vistas: numero(s.viewCount), gusta: numero(s.likeCount), comentarios: numero(s.commentCount) };
  }
  const { items = [] } = await leer(sesion, 'channels', { part: 'statistics', id: CANAL });
  salida.seguidores = numero(items[0]?.statistics?.subscriberCount);
  return salida;
}
