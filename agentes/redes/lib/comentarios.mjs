// Leer y contestar comentarios en cada red, por sus API oficiales. Cada red devuelve la misma forma:
//   leer(sesion, idDelVideo)        -> [{ id, texto, fecha, mio, contestado, extra }]   (sin nombres de usuario: no hacen falta)
//   contestar(sesion, comentario, texto)
// Si falta un permiso, el error lleva `permiso` con su nombre.
import { llamar, sinPermiso } from './meta.mjs';
import * as bluesky from './bluesky.mjs';
import * as instagram from './instagram.mjs';
import * as threads from './threads.mjs';
import * as youtube from './youtube.mjs';

const conPermiso = async (nombre, hacer) => { try { return await hacer(); } catch (e) { if (sinPermiso(e)) e.permiso = nombre; throw e; } };

export const REDES = {
  bluesky: {
    entrar: bluesky.entrar,
    async leer(sesion, uri) {
      const url = new URL('/xrpc/app.bsky.feed.getPostThread', 'https://public.api.bsky.app');
      url.searchParams.set('uri', uri); url.searchParams.set('depth', '2');
      const r = await sesion.pedir(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`Bluesky, leer las respuestas: ${r.status}`);
      const { thread } = await r.json(); const raiz = { uri: thread.post.uri, cid: thread.post.cid };
      return (thread.replies ?? []).filter((x) => x.post).map(({ post, replies = [] }) => ({ id: post.uri, texto: post.record?.text ?? '', fecha: post.record?.createdAt ?? post.indexedAt, mio: post.author.did === sesion.did,
        contestado: replies.some((y) => y.post?.author.did === sesion.did), extra: { root: raiz, parent: { uri: post.uri, cid: post.cid } } }));
    },
    contestar: (sesion, c, texto) => bluesky.responder(sesion, c.extra, texto),
  },
  instagram: {
    entrar: instagram.entrar,
    leer: (sesion, id) => conPermiso('instagram_manage_comments', async () => {
      const { data = [] } = await llamar(sesion, `${id}/comments`, { params: { fields: 'id,text,timestamp,username,replies{username}', limit: 50 } });
      return data.map((c) => ({ id: c.id, texto: c.text ?? '', fecha: c.timestamp, mio: c.username === instagram.USUARIO, contestado: (c.replies?.data ?? []).some((r) => r.username === instagram.USUARIO) }));
    }),
    contestar: (sesion, c, texto) => conPermiso('instagram_manage_comments', () => llamar(sesion, `${c.id}/replies`, { cuerpo: { message: texto } })),
    // Un solo mensaje por comentario, y en los 7 días siguientes: lo manda Meta.
    privado: (sesion, c, texto) => conPermiso('instagram_manage_messages', () => llamar(sesion, `${sesion.id}/messages`, { cuerpo: { recipient: JSON.stringify({ comment_id: c.id }), message: JSON.stringify({ text: texto }) } })),
  },
  threads: {
    entrar: threads.entrar,
    leer: (sesion, id) => conPermiso('threads_read_replies', async () => {
      const { data = [] } = await llamar(sesion, `${id}/replies`, { params: { fields: 'id,text,timestamp,username', limit: 50 } });
      return data.map((c) => ({ id: c.id, texto: c.text ?? '', fecha: c.timestamp, mio: c.username === threads.USUARIO, contestado: false }));
    }),
    contestar: (sesion, c, texto) => conPermiso('threads_manage_replies', async () => {
      const { id } = await llamar(sesion, `${sesion.id}/threads`, { cuerpo: { media_type: 'TEXT', text: texto, reply_to_id: c.id } });
      return llamar(sesion, `${sesion.id}/threads_publish`, { cuerpo: { creation_id: id } });
    }),
  },
  youtube: { entrar: youtube.entrar, leer: youtube.comentarios, contestar: (sesion, c, texto) => youtube.responder(sesion, c.id, texto) },
};
