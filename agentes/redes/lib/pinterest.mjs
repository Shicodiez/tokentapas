// Conexión con Pinterest por su API oficial (v5), sin dependencias.
// Permisos: user_accounts:read, boards:read, boards:write, pins:read y pins:write.
// OJO: con el acceso «Trial» lo publicado solo lo ve la propia cuenta. No ponerla en activas.json hasta tener «Standard».
// https://developers.pinterest.com/docs/content/update/ y https://github.com/pinterest/api-description

import { leerClave } from './meta.mjs';

export const USUARIO = 'tokentapas';
export const TABLERO = 'Trucos de IA';
export const APP_ID = '1656675'; // app «TokenTapas Redes»; es público, no es una clave
export const VUELTA = 'https://tokentapas.com/'; // dirección de vuelta: idéntica a la puesta en la app
export const PERMISOS = ['user_accounts:read', 'boards:read', 'boards:write', 'pins:read', 'pins:write'];
const BASE = 'https://api.pinterest.com/v5';
const MAX_BYTES = 2 * 1024 * 1024 * 1024;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const igual = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Los fallos salen con la operación y el motivo de Pinterest, nunca con la clave.
async function llamar({ pedir, token }, camino, { params = {}, cuerpo } = {}) {
  const url = new URL(`${BASE}/${camino}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const opciones = { method: cuerpo ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(90000) };
  if (cuerpo) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  const r = await pedir(url, opciones);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Pinterest, ${camino.split('/')[0]}: ${r.status} ${String(d.message ?? '').replaceAll(token, '***')}`.trim());
  return d;
}

// Recorre una lista por páginas hasta encontrar lo que se busca.
async function buscar(sesion, camino, params, cumple) {
  let bookmark;
  for (let i = 0; i < 20; i++) {
    const d = await llamar(sesion, camino, { params: { page_size: 100, ...params, ...(bookmark ? { bookmark } : {}) } });
    const hallado = d.items?.find(cumple);
    if (hallado) return hallado;
    bookmark = d.bookmark;
    if (!bookmark) return null;
  }
  throw new Error(`Pinterest: la lista de ${camino} es demasiado larga para revisarla entera.`);
}

// Pide claves nuevas con un código recién autorizado o con la clave de renovar. Solo lo usa renovar.mjs.
export async function pedirClaves({ pedir = fetch, secreto, codigo, refresco }) {
  const datos = codigo
    ? { grant_type: 'authorization_code', code: codigo, redirect_uri: VUELTA }
    : { grant_type: 'refresh_token', refresh_token: refresco };
  const r = await pedir(`${BASE}/oauth/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${APP_ID}:${secreto}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(datos).toString(),
    signal: AbortSignal.timeout(60000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token || !(d.expires_in > 0)) {
    let motivo = `${r.status} ${d.message ?? ''}`.trim();
    for (const s of [secreto, codigo, refresco].filter(Boolean)) motivo = motivo.replaceAll(s, '***');
    return { motivo };
  }
  const dados = String(d.scope ?? '').split(/[\s,]+/).filter(Boolean);
  return {
    token: d.access_token,
    refresco: d.refresh_token,
    segundos: d.expires_in,
    faltan: dados.length ? PERMISOS.filter((p) => !dados.includes(p)) : [],
  };
}

export async function entrar({ claves = {}, pedir = fetch }) {
  const sesion = { pedir, token: leerClave(claves, 'PINTEREST_TOKEN') };
  const yo = await llamar(sesion, 'user_account');
  if (yo.username !== USUARIO) throw new Error(`Pinterest: la clave es de otra cuenta (${yo.username}), no de ${USUARIO}.`);
  return sesion;
}

async function buscarTablero(sesion) {
  const t = await buscar(sesion, 'boards', {}, (b) => igual(b.name) === TABLERO);
  if (!t) throw new Error(`Pinterest: no se encuentra el tablero «${TABLERO}».`);
  if (t.privacy && t.privacy !== 'PUBLIC') throw new Error(`Pinterest: el tablero «${TABLERO}» no es público.`);
  return t.id;
}

// Lee la cuenta y el tablero. No publica nada.
export async function probar(sesion) {
  await buscarTablero(sesion);
  return `Conectado a Pinterest como ${USUARIO}, con el tablero «${TABLERO}» a mano.`;
}

export function comprobar({ textos, alt, bytes, portada }) {
  const { titulo, descripcion, enlace } = textos?.pinterest ?? {};
  const fallos = [];
  if (!titulo?.trim() || [...titulo].length > 100) fallos.push('el título falta o pasa de 100 letras');
  if (!descripcion?.trim() || [...descripcion].length > 800) fallos.push('la descripción falta o pasa de 800 letras');
  if (!String(enlace ?? '').startsWith('https://tokentapas.com/')) fallos.push('el enlace no es de tokentapas.com');
  if (!alt?.trim() || [...alt].length > 500) fallos.push('la descripción para ciegos falta o pasa de 500 letras');
  if (portada !== undefined && !(Number.isInteger(portada) && portada >= 0)) fallos.push('la portada tiene que ser un segundo entero del vídeo');
  if (bytes !== undefined && !(bytes > 0 && bytes <= MAX_BYTES)) fallos.push('el vídeo está vacío o pesa más de 2 GB');
  return fallos;
}

// Sube el vídeo y espera a que Pinterest lo prepare. Hasta que se crea el Pin no lo ve nadie.
export async function preparar(sesion, { video, textos }, { espera = 10000, intentos = 60 } = {}) {
  const tablero = await buscarTablero(sesion);
  const titulo = igual(textos.pinterest.titulo);
  const p = await buscar(sesion, `boards/${tablero}/pins`, {}, (x) => igual(x.title) === titulo);
  if (p) return { ...sesion, previo: { id: p.id, enlace: enlaceDe(p.id), repetido: true } };

  const m = await llamar(sesion, 'media', { cuerpo: { media_type: 'video' } });
  const formulario = new FormData();
  for (const [k, v] of Object.entries(m.upload_parameters ?? {})) formulario.append(k, v);
  formulario.append('file', new Blob([video], { type: 'video/mp4' }), 'video.mp4'); // el archivo, siempre al final
  const r = await sesion.pedir(m.upload_url, { method: 'POST', body: formulario, signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`Pinterest, subir el vídeo: ${r.status}`);

  for (let i = 0; i < intentos; i++) {
    const { status } = await llamar(sesion, `media/${m.media_id}`);
    if (status === 'succeeded') return { ...sesion, tablero, medio: m.media_id };
    if (status === 'failed') throw new Error('Pinterest no ha podido preparar el vídeo.');
    await dormir(espera);
  }
  throw new Error('Pinterest tarda demasiado en preparar el vídeo.');
}

const enlaceDe = (id) => `https://www.pinterest.com/pin/${id}/`;

export async function publicar(sesion, { textos, alt, portada = 1 }) {
  if (sesion.previo) return sesion.previo;
  const { titulo, descripcion, enlace } = textos.pinterest;
  const { id } = await llamar(sesion, 'pins', {
    cuerpo: {
      board_id: sesion.tablero,
      title: titulo,
      description: descripcion,
      link: enlace,
      alt_text: alt,
      media_source: { source_type: 'video_id', media_id: sesion.medio, cover_image_key_frame_time: portada },
      ai_disclosures: { values: ['AI_MODIFIED'] },
    },
  });
  return { id, enlace: enlaceDe(id), repetido: false };
}
