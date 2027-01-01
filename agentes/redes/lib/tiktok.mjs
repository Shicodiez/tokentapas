// Conexión con TikTok a través de Buffer (API GraphQL oficial), sin dependencias.
// Por qué Buffer: TikTok no aprueba apps hechas solo para publicar en la cuenta propia, y sin aprobar todo queda privado.
// La clave (BUFFER_API_KEY) caduca al año y no se renueva sola: la fecha está en agentes/registro/redes-claves.json.
// https://developers.buffer.com/reference.html y https://developers.buffer.com/guides/hosting-media.html

import { leerClave } from './meta.mjs';

export const USUARIO = 'tokentapas';
const API = 'https://api.buffer.com';
const SUBIDA = 'https://uploads.buffer.com/uploads';
const PERFIL = `https://www.tiktok.com/@${USUARIO}`;
const MAX_LETRAS = 2200;
const MAX_ETIQUETAS = 5;
const MAX_BYTES = 100 * 1000 * 1000; // lo que admite Buffer en una sola subida

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const igual = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const b64 = (s) => Buffer.from(String(s)).toString('base64');

// Los fallos salen con la operación y el motivo de Buffer, nunca con la clave.
const fallo = ({ token }, que, motivo) => new Error(`TikTok (Buffer), ${que}: ${String(motivo ?? 'sin motivo').replaceAll(token, '***')}`);

async function consultar(sesion, que, query, variables = {}) {
  const r = await sesion.pedir(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sesion.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(90000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.errors?.length || !d.data) throw fallo(sesion, que, `${r.status} ${d.errors?.map((e) => e.message).join('; ') ?? d.message ?? ''}`.trim());
  return d.data;
}

export async function entrar({ claves = {}, pedir = fetch }) {
  const sesion = { pedir, token: leerClave(claves, 'BUFFER_API_KEY') };
  const { account } = await consultar(sesion, 'entrar', 'query { account { organizations { id } } }');
  const vistas = [];
  for (const { id } of account?.organizations ?? []) {
    const { channels } = await consultar(sesion, 'ver las redes', `query($i: ChannelsInput!) {
      channels(input: $i) { id name service isDisconnected isLocked isQueuePaused }
    }`, { i: { organizationId: id } });
    for (const c of channels ?? []) {
      if (c.service !== 'tiktok') continue;
      if (c.name === USUARIO) return { ...sesion, organizacion: id, canal: c };
      vistas.push(c.name);
    }
  }
  throw fallo(sesion, 'entrar', vistas.length ? `la cuenta conectada es otra (${vistas.join(', ')}), no ${USUARIO}.` : 'no hay ninguna cuenta de TikTok conectada.');
}

// Mira que Buffer siga teniendo permiso en TikTok. No publica nada.
export async function probar(sesion) {
  const { isDisconnected, isLocked, isQueuePaused } = sesion.canal;
  if (isDisconnected) throw fallo(sesion, 'probar', 'TikTok se ha desconectado; hay que volver a conectarlo en publish.buffer.com.');
  if (isLocked) throw fallo(sesion, 'probar', 'Buffer tiene bloqueada la cuenta de TikTok.');
  if (isQueuePaused) throw fallo(sesion, 'probar', 'la cola de TikTok está en pausa en Buffer.');
  await ultimos(sesion); // que la clave también pueda leer las publicaciones
  return `Conectado a TikTok como ${USUARIO}, a través de Buffer.`;
}

export function comprobar({ textos, bytes }) {
  const texto = textos?.tiktok;
  const fallos = [];
  if (!texto?.trim()) fallos.push('falta el texto');
  else {
    if (texto.length > MAX_LETRAS) fallos.push(`el texto pasa de ${MAX_LETRAS} letras`);
    if ((texto.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > MAX_ETIQUETAS) fallos.push(`lleva más de ${MAX_ETIQUETAS} etiquetas`);
  }
  if (bytes !== undefined && !(bytes > 0 && bytes <= MAX_BYTES)) fallos.push('el vídeo está vacío o pesa más de 100 MB');
  return fallos;
}

async function ultimos(sesion) {
  const { posts } = await consultar(sesion, 'ver lo publicado', `query($i: PostsInput!) {
    posts(input: $i, first: 50) { edges { node { id text status externalLink } } }
  }`, {
    i: {
      organizationId: sesion.organizacion,
      filter: { channelIds: [sesion.canal.id], status: ['scheduled', 'sending', 'sent'] },
      sort: [{ field: 'createdAt', direction: 'desc' }],
    },
  });
  return (posts?.edges ?? []).map((e) => e.node);
}

// Sube el vídeo a Buffer y espera a que lo tenga listo. Todavía no lo ve nadie; si no se usa, Buffer lo borra a los 7 días.
export async function preparar(sesion, { id, video, textos }, { espera = 5000, intentos = 12 } = {}) {
  const previo = (await ultimos(sesion)).find((p) => igual(p.text) === igual(textos.tiktok));
  if (previo) return { ...sesion, previo };
  // Buffer falla a ratos (520, el 1 ene 2027, y no salió en ninguna red): se intenta tres veces. Subir no publica, así que no se repite nada.
  const subir = () => sesion.pedir(SUBIDA, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sesion.token}`,
      'Tus-Resumable': '1.0.0',
      'Content-Type': 'application/offset+octet-stream',
      'Upload-Length': String(video.length),
      'Upload-Metadata': `filename ${b64(`${id}.mp4`)},organizationId ${b64(sesion.organizacion)}`,
    },
    body: video,
    signal: AbortSignal.timeout(300000),
  });
  let r = await subir();
  for (let i = 1; r.status >= 500 && i < 3; i++) { await dormir(espera * 2 ** i); r = await subir(); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.id) throw fallo(sesion, 'subir el vídeo', `${r.status} ${d.message ?? d.error ?? ''}`.trim());
  let estado = d.status;
  for (let i = 0; estado !== 'ready' && i < intentos; i++) {
    if (estado === 'failed') break;
    await dormir(Math.min(espera * 2 ** i, 60000));
    const { assets } = await consultar(sesion, 'preparar el vídeo', `query($i: AssetsInput!) {
      assets(input: $i) { edges { node { id status } } }
    }`, { i: { organizationId: sesion.organizacion, ids: [d.id] } });
    estado = assets?.edges?.[0]?.node.status;
  }
  if (estado !== 'ready') throw fallo(sesion, 'preparar el vídeo', estado === 'failed' ? 'Buffer no lo admite.' : 'tarda demasiado.');
  return { ...sesion, medio: d.id };
}

export async function publicar(sesion, { textos, portada }, { espera = 5000, intentos = 12 } = {}) {
  let p = sesion.previo;
  if (!p) {
    const { createPost } = await consultar(sesion, 'publicar', `mutation($i: CreatePostInput!) {
      createPost(input: $i) {
        ... on PostActionSuccess { post { id status externalLink } }
        ... on MutationError { message }
      }
    }`, {
      i: {
        channelId: sesion.canal.id,
        text: textos.tiktok,
        schedulingType: 'automatic',
        mode: 'shareNow',
        needsApproval: false,
        assets: [{ video: { id: sesion.medio, ...(portada === undefined ? {} : { metadata: { thumbnailOffset: portada * 1000 } }) } }],
        metadata: { tiktok: { isAiGenerated: true } },
      },
    });
    p = createPost?.post;
    if (!p?.id) throw fallo(sesion, 'publicar', createPost?.message);
  }
  // Buffer lo acepta y lo manda después: se espera a que TikTok conteste.
  for (let i = 0; p.status !== 'sent' && i < intentos; i++) {
    await dormir(Math.min(espera * 2 ** i, 60000));
    p = (await consultar(sesion, 'ver si ha salido', 'query($i: PostInput!) { post(input: $i) { id status externalLink error { message } } }', { i: { id: p.id } })).post;
    if (p.status === 'error') throw fallo(sesion, 'publicar', p.error?.message);
  }
  return {
    id: p.id,
    enlace: p.externalLink ?? PERFIL,
    repetido: Boolean(sesion.previo),
    aviso: p.status === 'sent' ? null : 'Buffer aún no confirma que haya salido; mirar el perfil',
  };
}

// Cómo van los vídeos, según lo que TikTok le cuenta a Buffer. Buffer lo mira una vez al día y lo deja fijo a los 30 días.
// Lo que TikTok no dice llega como 0; por eso, sin visitas apuntadas no se da nada por sabido.
// https://developers.buffer.com/guides/post-metrics.html
export async function medir(contexto, ids) {
  const sesion = await entrar(contexto);
  const salida = { seguidores: null, videos: {}, fallos: [] };
  let posts;
  try {
    ({ posts } = await consultar(sesion, 'leer las estadísticas', `query($i: PostsInput!) {
      posts(input: $i, first: 50) { edges { node { id metricsUpdatedAt metrics { type value } } } }
    }`, { i: { organizationId: sesion.organizacion, filter: { channelIds: [sesion.canal.id], status: ['sent'] }, sort: [{ field: 'createdAt', direction: 'desc' }] } }));
  } catch (e) {
    if (/insightsRead|scope|permission|forbidden|not authorized/i.test(e.message)) return { ...salida, falta_permiso: 'insightsRead' };
    throw e;
  }
  for (const { node } of posts?.edges ?? []) {
    if (!ids.includes(node.id) || !node.metricsUpdatedAt || !node.metrics?.length) continue;
    const de = (t) => node.metrics.find((m) => m.type === t)?.value ?? null;
    if (!de('views')) continue;
    salida.videos[node.id] = { vistas: de('views'), gusta: de('reactions') ?? de('likes'), comentarios: de('comments'), compartidos: de('shares'), segundos: de('averageTimeWatched') || null, leido: node.metricsUpdatedAt };
  }
  return salida;
}
