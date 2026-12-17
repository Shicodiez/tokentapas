// Conexión con Threads por su API oficial, sin dependencias.
// Permisos: threads_basic y threads_content_publish. Cuenta propia como «Threads Tester»: no hace falta la revisión de Meta.
// https://developers.facebook.com/documentation/threads/posts

import { llamar, leerClave, esperarContenedor, yaPublicado, publicarContenedor, estadisticas, sinPermiso } from './meta.mjs';

export const USUARIO = 'tokentapas';
const BASE = 'https://graph.threads.com/v1.0';
const MAX_LETRAS = 500;
const MAX_BYTES = 1024 * 1024 * 1024;

// Threads cuenta cada emoji por lo que ocupa en bytes.
export function contarLetras(texto) {
  return [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(String(texto))]
    .reduce((n, { segment: s }) => n + (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s) ? Buffer.byteLength(s) : [...s].length), 0);
}

export async function entrar({ claves = {}, pedir = fetch }) {
  const sesion = { pedir, red: 'Threads', base: BASE, token: leerClave(claves, 'THREADS_TOKEN') };
  const yo = await llamar(sesion, 'me', { params: { fields: 'id,username' } });
  if (yo.username !== USUARIO) throw new Error(`Threads: la clave es de otra cuenta (${yo.username}), no de ${USUARIO}.`);
  return { ...sesion, id: yo.id };
}

// Pide el cupo de publicaciones de la cuenta. No publica nada.
export async function probar(sesion) {
  const { data = [] } = await llamar(sesion, `${sesion.id}/threads_publishing_limit`, { params: { fields: 'quota_usage' } });
  if (data[0]?.quota_usage === undefined) throw new Error('Threads no dice cuánto se puede publicar.');
  return `Conectado a Threads como ${USUARIO}, con acceso al cupo de publicaciones.`;
}

export function comprobar({ textos, alt, bytes }) {
  const { texto, tema } = textos?.threads ?? {};
  const fallos = [];
  if (!texto?.trim()) fallos.push('falta el texto');
  else if (contarLetras(texto) > MAX_LETRAS) fallos.push(`el texto pasa de ${MAX_LETRAS} letras (${contarLetras(texto)})`);
  if (tema !== undefined && !/^[^.&]{1,50}$/.test(tema)) fallos.push('el tema es demasiado largo o lleva punto o &');
  if (!alt?.trim() || [...alt].length > 1000) fallos.push('la descripción del vídeo falta o pasa de 1000 letras');
  if (bytes !== undefined && !(bytes > 0 && bytes <= MAX_BYTES)) fallos.push('el vídeo está vacío o pesa más de 1 GB');
  return fallos;
}

export async function preparar(sesion, { archivo, alt, textos }, opciones) {
  const { texto, tema } = textos.threads;
  const previo = await yaPublicado(sesion, `${sesion.id}/threads`, 'text', texto);
  if (previo) return { ...sesion, previo };
  const { id } = await llamar(sesion, `${sesion.id}/threads`, {
    cuerpo: { media_type: 'VIDEO', video_url: archivo, text: texto, alt_text: alt, is_made_with_ai: 'true', ...(tema ? { topic_tag: tema } : {}) },
  });
  await esperarContenedor(sesion, id, { campo: 'status', detalle: 'error_message' }, opciones);
  return { ...sesion, contenedor: id };
}

export async function publicar(sesion) {
  return sesion.previo ?? publicarContenedor(sesion, `${sesion.id}/threads_publish`);
}

// Cómo van los vídeos. En Threads todo pide el permiso threads_manage_insights, hasta los «me gusta».
// https://developers.facebook.com/documentation/threads/insights
export async function medir(contexto, ids) {
  const sesion = await entrar(contexto);
  const salida = { seguidores: null, videos: {}, fallos: [] };
  for (const id of ids) {
    try {
      const e = await estadisticas(sesion, id, ['views', 'likes', 'replies', 'reposts', 'quotes', 'shares']);
      const pasados = [e.reposts, e.quotes, e.shares].filter((n) => n !== null);
      salida.videos[id] = { vistas: e.views, gusta: e.likes, comentarios: e.replies, compartidos: pasados.length ? pasados.reduce((a, b) => a + b, 0) : null };
    } catch (e) {
      if (sinPermiso(e)) return { ...salida, falta_permiso: 'threads_manage_insights' };
      salida.fallos.push(e.message);
    }
  }
  try {
    const { data = [] } = await llamar(sesion, `${sesion.id}/threads_insights`, { params: { metric: 'followers_count' } });
    salida.seguidores = data[0]?.total_value?.value ?? null;
  } catch { /* los seguidores son un extra */ }
  return salida;
}
