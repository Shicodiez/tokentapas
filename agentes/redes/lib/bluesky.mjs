// Conexión con Bluesky por su API oficial (AT Protocol), sin dependencias.
// Entra con una contraseña de aplicación (secreto BLUESKY_APP_PASSWORD). Nunca con la contraseña de la cuenta.
// Vídeo: https://docs.bsky.app/docs/tutorials/video («Recommended method»).

export const USUARIO = 'tokentapas.bsky.social';
const ENTRADA = 'https://bsky.social';
const VIDEO = 'https://video.bsky.app';
const MAX_LETRAS = 300;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export function contarLetras(texto) {
  return [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(String(texto))].length;
}

// Enlaces y etiquetas pulsables. Bluesky cuenta las posiciones en bytes UTF-8, no en letras.
export function facetas(texto) {
  const bytes = (s) => Buffer.byteLength(s, 'utf8');
  const salida = [];
  const apuntar = (inicio, trozo, feature) => {
    const byteStart = bytes(texto.slice(0, inicio));
    salida.push({ index: { byteStart, byteEnd: byteStart + bytes(trozo) }, features: [feature] });
  };
  for (const m of texto.matchAll(/(?<![\w@/.])(?:https:\/\/)?tokentapas\.com(?:\/[\w\-/#]*(?:\?[\w=&-]*)?)?/g)) {
    const uri = m[0].startsWith('https://') ? m[0] : `https://${m[0]}`;
    apuntar(m.index, m[0], { $type: 'app.bsky.richtext.facet#link', uri });
  }
  for (const m of texto.matchAll(/(?<=^|\s)#([\p{L}\p{N}_]+)/gu)) {
    apuntar(m.index, m[0], { $type: 'app.bsky.richtext.facet#tag', tag: m[1] });
  }
  return salida;
}

// Los fallos salen con la operación y el código, nunca con cabeceras ni con la clave.
async function llamar(pedir, base, metodo, { token, params, cuerpo, tipo, aceptar = [] } = {}) {
  const url = new URL(`/xrpc/${metodo}`, base);
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, String(v));
  const cabeceras = { Accept: 'application/json' };
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  const opciones = { method: cuerpo === undefined ? 'GET' : 'POST', headers: cabeceras, signal: AbortSignal.timeout(180000) };
  if (cuerpo !== undefined) {
    cabeceras['Content-Type'] = tipo ?? 'application/json';
    opciones.body = tipo ? cuerpo : JSON.stringify(cuerpo);
  }
  const r = await pedir(url, opciones);
  const datos = await r.json().catch(() => ({}));
  if (!r.ok && !aceptar.includes(r.status)) {
    const e = new Error(`Bluesky ${metodo}: ${r.status} ${datos.error ?? ''} ${datos.message ?? ''}`.trim());
    e.status = r.status;
    throw e;
  }
  return datos;
}

export async function entrar({ claves = {}, pedir = fetch }) {
  const clave = claves.BLUESKY_APP_PASSWORD;
  if (!clave) throw new Error('Falta el secreto BLUESKY_APP_PASSWORD en GitHub.');
  const limpia = clave.trim();
  if (!/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/i.test(limpia)) {
    throw new Error('BLUESKY_APP_PASSWORD no es una contraseña de aplicación (tiene que ser xxxx-xxxx-xxxx-xxxx).');
  }
  const s = await llamar(pedir, ENTRADA, 'com.atproto.server.createSession', {
    cuerpo: { identifier: USUARIO, password: limpia },
  });
  if (s.handle !== USUARIO) throw new Error(`La clave es de otra cuenta (${s.handle}), no de ${USUARIO}.`);
  const servicio = (s.didDoc?.service ?? []).find((x) => String(x.id).endsWith('#atproto_pds'));
  if (!servicio) throw new Error('Bluesky no dice en qué servidor está la cuenta.');
  return { pedir, did: s.did, token: s.accessJwt, servidor: servicio.serviceEndpoint };
}

async function permiso(sesion, aud, lxm, segundos) {
  const { token } = await llamar(sesion.pedir, sesion.servidor, 'com.atproto.server.getServiceAuth', {
    token: sesion.token,
    params: { aud, lxm, exp: Math.floor(Date.now() / 1000) + segundos },
  });
  return token;
}

// Pregunta si la cuenta puede subir vídeos hoy. No publica nada.
async function limitesVideo(sesion) {
  const metodo = 'app.bsky.video.getUploadLimits';
  const token = await permiso(sesion, 'did:web:video.bsky.app', metodo, 60);
  return llamar(sesion.pedir, VIDEO, metodo, { token });
}

export async function probar(sesion) {
  const l = await limitesVideo(sesion);
  if (!l.canUpload) throw new Error(`Bluesky no deja subir vídeos ahora: ${l.message ?? l.error ?? 'sin motivo'}`);
  return `Conectado a Bluesky como ${USUARIO}. Puede subir vídeos.`;
}

async function subirVideo(sesion, video, nombre, { espera = 2000, intentos = 300 } = {}) {
  const aud = `did:web:${new URL(sesion.servidor).host}`;
  const token = await permiso(sesion, aud, 'com.atproto.repo.uploadBlob', 1800);
  // 409 = ese vídeo ya se subió antes: la respuesta trae el mismo trabajo y se aprovecha.
  const r = await llamar(sesion.pedir, VIDEO, 'app.bsky.video.uploadVideo', {
    token,
    params: { did: sesion.did, name: nombre },
    cuerpo: video,
    tipo: 'video/mp4',
    aceptar: [409],
  });
  let trabajo = r.jobStatus ?? r;
  for (let i = 0; !trabajo.blob; i++) {
    if (trabajo.state === 'JOB_STATE_FAILED') {
      throw new Error(`Bluesky no pudo preparar el vídeo: ${trabajo.error ?? ''} ${trabajo.message ?? ''}`.trim());
    }
    if (!trabajo.jobId) throw new Error(`Bluesky no aceptó el vídeo: ${r.error ?? ''} ${r.message ?? ''}`.trim());
    if (i >= intentos) throw new Error('Bluesky tarda demasiado en preparar el vídeo.');
    await dormir(espera);
    const estado = await llamar(sesion.pedir, VIDEO, 'app.bsky.video.getJobStatus', { params: { jobId: trabajo.jobId } });
    trabajo = estado.jobStatus;
  }
  return trabajo.blob;
}

const enlacePublico = (uri) => `https://bsky.app/profile/${USUARIO}/post/${uri.split('/').pop()}`;

async function yaPublicado(sesion, texto) {
  const { records = [] } = await llamar(sesion.pedir, sesion.servidor, 'com.atproto.repo.listRecords', {
    token: sesion.token,
    params: { repo: sesion.did, collection: 'app.bsky.feed.post', limit: 100 },
  });
  return records.find((x) => x.value?.text === texto) ?? null;
}

export function comprobar({ textos, alt, ancho, alto, bytes }) {
  const texto = textos?.bluesky;
  const fallos = [];
  if (!texto?.trim()) fallos.push('falta el texto');
  else if (contarLetras(texto) > MAX_LETRAS) fallos.push(`el texto pasa de ${MAX_LETRAS} letras (${contarLetras(texto)})`);
  if (!alt?.trim()) fallos.push('falta la descripción del vídeo para quien no lo ve');
  if (!(Number.isInteger(ancho) && Number.isInteger(alto) && ancho > 0 && alto > 0)) fallos.push('faltan las medidas del vídeo');
  if (bytes !== undefined && !(bytes > 0 && bytes <= MAX_VIDEO_BYTES)) fallos.push('el vídeo está vacío o pesa más de 100 MB');
  return fallos;
}

export async function publicar(sesion, { video, id, textos, alt, ancho, alto, idioma = 'es' }, opciones) {
  const texto = textos.bluesky;
  // Si una pasada anterior publicó y se cortó antes de apuntarlo, no se repite.
  const previo = await yaPublicado(sesion, texto);
  if (previo) return { id: previo.uri, enlace: enlacePublico(previo.uri), repetido: true };

  const blob = await subirVideo(sesion, video, `${id}.mp4`, opciones);
  const r = await llamar(sesion.pedir, sesion.servidor, 'com.atproto.repo.createRecord', {
    token: sesion.token,
    cuerpo: {
      repo: sesion.did,
      collection: 'app.bsky.feed.post',
      record: {
        $type: 'app.bsky.feed.post',
        text: texto,
        langs: [idioma],
        facets: facetas(texto),
        createdAt: new Date().toISOString(),
        embed: { $type: 'app.bsky.embed.video', video: blob, alt, aspectRatio: { width: ancho, height: alto } },
      },
    },
  });
  return { id: r.uri, enlace: enlacePublico(r.uri), repetido: false };
}

// Contesta a un comentario. `hilo` es { root, parent }, cada uno con su uri y su cid.
export async function responder(sesion, hilo, texto) {
  if (contarLetras(texto) > MAX_LETRAS) throw new Error(`Bluesky: la respuesta pasa de ${MAX_LETRAS} letras.`);
  return llamar(sesion.pedir, sesion.servidor, 'com.atproto.repo.createRecord', {
    token: sesion.token,
    cuerpo: { repo: sesion.did, collection: 'app.bsky.feed.post', record: { $type: 'app.bsky.feed.post', text: texto, langs: ['es'], facets: facetas(texto), reply: hilo, createdAt: new Date().toISOString() } },
  });
}

// Cómo van los vídeos. Es información pública: no hace falta clave. Bluesky no cuenta las visitas.
export async function medir({ pedir = fetch }, ids) {
  const PUBLICO = 'https://public.api.bsky.app';
  const salida = { seguidores: null, videos: {}, fallos: [] };
  for (let i = 0; i < ids.length; i += 25) {
    const url = new URL('/xrpc/app.bsky.feed.getPosts', PUBLICO);
    for (const u of ids.slice(i, i + 25)) url.searchParams.append('uris', u);
    const r = await pedir(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`Bluesky, leer los vídeos: ${r.status}`);
    for (const p of (await r.json()).posts ?? []) {
      salida.videos[p.uri] = { vistas: null, gusta: p.likeCount ?? null, comentarios: p.replyCount ?? null, compartidos: (p.repostCount ?? 0) + (p.quoteCount ?? 0) };
    }
  }
  const perfil = await llamar(pedir, PUBLICO, 'app.bsky.actor.getProfile', { params: { actor: USUARIO } });
  salida.seguidores = perfil.followersCount ?? null;
  return salida;
}
