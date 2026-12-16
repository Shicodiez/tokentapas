// Publica en las redes de TokenTapas. De momento, solo Bluesky.
// Qué hacer lo dice agentes/redes/orden.json:
//   { "accion": "ninguna" }                      no hace nada
//   { "accion": "probar" }                       entra y pregunta si puede subir vídeos; NO publica
//   { "accion": "publicar", "video": "<id>" }    publica ese vídeo de agentes/redes/videos.json
// Un vídeo solo sale si en videos.json tiene "aprobado": true, y nunca dos veces.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existe, leerJson, escribirJson, fechaHoraMadrid } from '../comun/util.mjs';
import { USUARIO, entrar, limitesVideo, publicarVideo } from './lib/bluesky.mjs';

const ORIGEN_VIDEOS = 'https://raw.githubusercontent.com/Shicodiez/tokentapas/';

async function bajarVideo(url, pedir) {
  if (!String(url ?? '').startsWith(ORIGEN_VIDEOS)) throw new Error('El vídeo no está en nuestro repositorio.');
  const r = await pedir(url, { signal: AbortSignal.timeout(180000) });
  if (!r.ok) throw new Error(`No se pudo bajar el vídeo (${r.status}).`);
  return Buffer.from(await r.arrayBuffer());
}

export async function ejecutar({ raiz, clave, pedir = fetch, opciones } = {}) {
  const rutas = {
    orden: path.join(raiz, 'agentes/redes/orden.json'),
    videos: path.join(raiz, 'agentes/redes/videos.json'),
    registro: path.join(raiz, 'agentes/registro/redes.json'),
    parada: path.join(raiz, 'agentes/PARADA'),
  };
  if (await existe(rutas.parada)) return { estado: 'parado', resumen: 'Freno echado: no se hace nada.' };

  const orden = await leerJson(rutas.orden, {});
  if (!orden.accion || orden.accion === 'ninguna') return { estado: 'ok', resumen: 'Sin nada que hacer.' };

  const registro = await leerJson(rutas.registro, { agente: 'redes', publicados: [] });
  let resultado;
  try {
    if (orden.accion === 'probar') {
      const sesion = await entrar({ clave, pedir });
      const l = await limitesVideo(sesion);
      resultado = l.canUpload
        ? { estado: 'ok', resumen: `Conectado a Bluesky como ${USUARIO}. Puede subir vídeos. No se ha publicado nada.` }
        : { estado: 'error', resumen: `Entra en Bluesky, pero no deja subir vídeos: ${l.message ?? l.error ?? 'sin motivo'}` };
    } else if (orden.accion === 'publicar') {
      const v = (await leerJson(rutas.videos, [])).find((x) => x.id === orden.video);
      if (!v) throw new Error(`No existe el vídeo «${orden.video}» en videos.json.`);
      if (v.aprobado !== true) throw new Error(`El vídeo «${v.id}» no está aprobado.`);
      const previo = registro.publicados.find((p) => p.video === v.id && p.red === 'bluesky');
      if (previo) {
        resultado = { estado: 'ok', resumen: `«${v.id}» ya estaba en Bluesky: ${previo.enlace}` };
      } else {
        const video = await bajarVideo(v.archivo, pedir);
        const sesion = await entrar({ clave, pedir });
        const p = await publicarVideo(sesion, { ...v, video, nombre: `${v.id}.mp4`, texto: v.textos?.bluesky }, opciones);
        registro.publicados.push({ video: v.id, red: 'bluesky', fecha: fechaHoraMadrid(), uri: p.uri, enlace: p.enlace });
        resultado = { estado: 'ok', resumen: `${p.repetido ? 'Ya estaba publicado' : 'Publicado'} en Bluesky: ${p.enlace}` };
      }
    } else {
      throw new Error(`Orden desconocida: «${orden.accion}».`);
    }
  } catch (error) {
    resultado = { estado: 'error', resumen: error.message };
  }
  Object.assign(registro, { fecha: fechaHoraMadrid(), orden, ...resultado });
  await escribirJson(rutas.registro, registro);
  return resultado;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await ejecutar({ raiz: process.cwd(), clave: process.env.BLUESKY_APP_PASSWORD });
  console.log(r.resumen);
  if (r.estado === 'error') process.exitCode = 1;
}
