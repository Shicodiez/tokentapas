// Conexión con Instagram por su API oficial (Instagram API with Unified Login), sin dependencias.
// La clave es de un «usuario del sistema» del porfolio TokenTapas y no caduca.
// Permisos: instagram_basic e instagram_content_publish. Cuenta propia: no hace falta la revisión de Meta.
// https://developers.facebook.com/documentation/instagram-platform/content-publishing

import { llamar, leerClave, esperarContenedor, yaPublicado, publicarContenedor, estadisticas, sinPermiso } from './meta.mjs';

export const USUARIO = 'tokentapas';
const BASE = 'https://graph.facebook.com/v27.0';
const MAX_BYTES = 300 * 1024 * 1024;

export async function entrar({ claves = {}, pedir = fetch }) {
  const sesion = { pedir, red: 'Instagram', base: BASE, token: leerClave(claves, 'INSTAGRAM_TOKEN') };
  const { data = [] } = await llamar(sesion, 'me/assigned_instagram_accounts', { params: { fields: 'id,username' } });
  const yo = data.find((c) => c.username === USUARIO);
  if (!yo) throw new Error(`Instagram: la clave no es de ${USUARIO} (da acceso a: ${data.map((c) => c.username).join(', ') || 'ninguna cuenta'}).`);
  return { ...sesion, id: yo.id };
}

// Pide el cupo de publicaciones: solo contesta si hay permiso para publicar.
export async function probar(sesion) {
  const { data = [] } = await llamar(sesion, `${sesion.id}/content_publishing_limit`, { params: { fields: 'quota_usage' } });
  if (data[0]?.quota_usage === undefined) throw new Error('Instagram no dice cuánto se puede publicar.');
  return `Conectado a Instagram como ${USUARIO}, con acceso al cupo de publicaciones.`;
}

export function comprobar({ textos, bytes }) {
  const texto = textos?.instagram;
  const fallos = [];
  if (!texto?.trim()) fallos.push('falta el texto');
  else {
    if ([...texto].length > 2200) fallos.push('el texto pasa de 2200 letras');
    if ((texto.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 5) fallos.push('lleva más de 5 etiquetas');
  }
  if (bytes !== undefined && !(bytes > 0 && bytes <= MAX_BYTES)) fallos.push('el vídeo está vacío o pesa más de 300 MB');
  return fallos;
}

export async function preparar(sesion, { archivo, textos }, opciones) {
  const previo = await yaPublicado(sesion, `${sesion.id}/media`, 'caption', textos.instagram);
  if (previo) return { ...sesion, previo };
  const { id } = await llamar(sesion, `${sesion.id}/media`, {
    cuerpo: { media_type: 'REELS', video_url: archivo, caption: textos.instagram, share_to_feed: 'true', is_ai_generated: 'true' },
  });
  await esperarContenedor(sesion, id, { campo: 'status_code', detalle: 'status' }, opciones);
  return { ...sesion, contenedor: id };
}

export async function publicar(sesion) {
  return sesion.previo ?? publicarContenedor(sesion, `${sesion.id}/media_publish`);
}

// Cómo van los vídeos. Los «me gusta» y comentarios salen con instagram_basic; las visitas piden instagram_manage_insights.
// https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights
export async function medir(contexto, ids) {
  const sesion = await entrar(contexto);
  const { followers_count: seguidores = null } = await llamar(sesion, sesion.id, { params: { fields: 'followers_count' } });
  const salida = { seguidores, videos: {}, fallos: [] };
  for (const id of ids) {
    try {
      const d = await llamar(sesion, id, { params: { fields: 'like_count,comments_count' } });
      const v = { gusta: d.like_count ?? null, comentarios: d.comments_count ?? null };
      salida.videos[id] = v;
      if (salida.falta_permiso) continue;
      const e = await estadisticas(sesion, id, ['views', 'reach', 'saved', 'shares', 'ig_reels_avg_watch_time']);
      Object.assign(v, { vistas: e.views, personas: e.reach, guardados: e.saved, compartidos: e.shares, segundos: e.ig_reels_avg_watch_time === null ? null : e.ig_reels_avg_watch_time / 1000 });
      // Cuántos se van en los 3 primeros segundos. Instagram avisa de que está «en desarrollo»: va aparte para que, si falla, no se pierda lo demás.
      try { v.abandono = (await estadisticas(sesion, id, ['reels_skip_rate'])).reels_skip_rate; } catch { v.abandono = null; }
    } catch (e) {
      if (sinPermiso(e)) salida.falta_permiso = 'instagram_manage_insights';
      else salida.fallos.push(e.message);
    }
  }
  return salida;
}
