// Publica cada vídeo en todas las redes conectadas de TokenTapas, a la vez y con una sola orden.
// Redes conectadas: agentes/redes/activas.json. Qué hacer lo dice agentes/redes/orden.json:
//   { "accion": "ninguna" }                      no hace nada
//   { "accion": "probar", "red": "youtube" }     entra y comprueba el permiso; NO publica (sin "red", todas las activas)
//   { "accion": "ensayar", "video": "<id>" }     lo comprueba todo y lo deja a punto en las activas (o en "red"); NO publica
//   { "accion": "publicar", "video": "<id>" }    publica ese vídeo de videos.json en todas las activas
// Un vídeo solo sale con "aprobado": true. Antes de publicar en ninguna se comprueba que todas están listas.
// Si una falla a mitad, se repite la misma orden: las que ya lo tienen se saltan.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existe, leerJson, escribirJson, fechaHoraMadrid } from '../comun/util.mjs';
import * as bluesky from './lib/bluesky.mjs';
import * as instagram from './lib/instagram.mjs';
import * as pinterest from './lib/pinterest.mjs';
import * as threads from './lib/threads.mjs';
import * as tiktok from './lib/tiktok.mjs';
import * as youtube from './lib/youtube.mjs';

const REDES = { bluesky, youtube, instagram, threads, pinterest, tiktok };
const ORIGEN_VIDEOS = 'https://raw.githubusercontent.com/Shicodiez/tokentapas/';

async function bajarVideo(url, pedir) {
  if (!String(url ?? '').startsWith(ORIGEN_VIDEOS)) throw new Error('El vídeo no está en nuestro repositorio.');
  const r = await pedir(url, { signal: AbortSignal.timeout(180000) });
  if (!r.ok) throw new Error(`No se pudo bajar el vídeo (${r.status}).`);
  return Buffer.from(await r.arrayBuffer());
}

// Hace lo mismo en varias redes y junta todos los fallos, para verlos de una vez.
async function enTodas(nombres, hacer) {
  const bien = {};
  const mal = [];
  for (const n of nombres) {
    try {
      bien[n] = await hacer(n);
    } catch (e) {
      mal.push(`${n}: ${e.message}`);
    }
  }
  return { bien, mal };
}

async function probarRedes(nombres, contexto) {
  const { bien, mal } = await enTodas(nombres, async (n) => REDES[n].probar(await REDES[n].entrar(contexto)));
  return {
    estado: mal.length ? 'error' : 'ok',
    resumen: [...Object.values(bien), ...mal.map((m) => `FALLO ${m}`), 'No se ha publicado nada.'].join(' '),
  };
}

// Instagram puede llevar su propio final («Comenta GILDA»), pero solo si el envío por privado está encendido: no se promete lo que no se manda.
export const archivoDe = (v, red, gilda) => (red === 'instagram' && !gilda ? v.archivo : v.archivos?.[red] ?? v.archivo);

async function publicarVideo(v, activas, registro, contexto, opciones, ensayo) {
  if (!ensayo && v.aprobado !== true) throw new Error(`El vídeo «${v.id}» no está aprobado.`);
  const hechas = registro.publicados.filter((p) => p.video === v.id).map((p) => p.red);
  const faltan = activas.filter((n) => (v.redes ?? activas).includes(n) && !hechas.includes(n));
  if (!faltan.length) return { estado: 'ok', resumen: `«${v.id}» ya está en todas las redes.` };

  const video = await bajarVideo(v.archivo, contexto.pedir);
  const previa = await enTodas(faltan, async (n) => {
    const fallos = REDES[n].comprobar({ ...v, bytes: video.length });
    if (fallos.length) throw new Error(fallos.join('; '));
    const sesion = await REDES[n].entrar(contexto);
    await REDES[n].probar(sesion);
    // Instagram, Threads, Pinterest y TikTok preparan el vídeo antes: si lo rechazan, no sale en ninguna.
    return REDES[n].preparar ? REDES[n].preparar(sesion, { ...v, archivo: archivoDe(v, n, contexto.gilda), video }, opciones) : sesion;
  });
  if (previa.mal.length) throw new Error(`No se publica en ninguna red. ${previa.mal.join(' | ')}`);

  if (ensayo) return { estado: 'ok', resumen: `«${v.id}» está a punto en: ${faltan.join(', ')}. No se ha publicado nada.` };

  const { bien, mal } = await enTodas(faltan, async (n) => {
    const p = await REDES[n].publicar(previa.bien[n], { ...v, video }, opciones);
    registro.publicados.push({ video: v.id, red: n, fecha: fechaHoraMadrid(), id: p.id, enlace: p.enlace });
    return `${n}: ${p.enlace}${p.repetido ? ' (ya estaba)' : ''}${p.aviso ? ` (OJO: ${p.aviso})` : ''}`;
  });
  return {
    estado: mal.length ? 'error' : 'ok',
    resumen: [`«${v.id}»`, ...Object.values(bien), ...mal.map((m) => `FALLO ${m}`)].join(' | '),
  };
}

export async function ejecutar({ raiz, claves = {}, pedir = fetch, opciones } = {}) {
  const ruta = (r) => path.join(raiz, r);
  if (await existe(ruta('agentes/PARADA'))) return { estado: 'parado', resumen: 'Freno echado: no se hace nada.' };

  const orden = await leerJson(ruta('agentes/redes/orden.json'), {});
  if (!orden.accion || orden.accion === 'ninguna') return { estado: 'ok', resumen: 'Sin nada que hacer.' };

  const registro = await leerJson(ruta('agentes/registro/redes.json'), { agente: 'redes', publicados: [] });
  const com = await leerJson(ruta('agentes/redes/comentarios.json'), {});
  const contexto = { claves, pedir, gilda: com.activo === true && com.gilda === true };
  let resultado;
  try {
    const nombres = orden.red ? [orden.red] : await leerJson(ruta('agentes/redes/activas.json'), []);
    const raras = nombres.filter((n) => !Object.hasOwn(REDES, n));
    if (raras.length || !nombres.length) throw new Error(`Red desconocida: ${raras.join(', ') || 'ninguna activa'}.`);
    if (orden.accion === 'probar') {
      resultado = await probarRedes(nombres, contexto);
    } else if (orden.accion === 'publicar' || orden.accion === 'ensayar') {
      const v = (await leerJson(ruta('agentes/redes/videos.json'), [])).find((x) => x.id === orden.video);
      if (!v) throw new Error(`No existe el vídeo «${orden.video}» en videos.json.`);
      resultado = await publicarVideo(v, nombres, registro, contexto, opciones, orden.accion === 'ensayar');
    } else {
      throw new Error(`Orden desconocida: «${orden.accion}».`);
    }
  } catch (error) {
    resultado = { estado: 'error', resumen: error.message };
  }
  Object.assign(registro, { fecha: fechaHoraMadrid(), orden, ...resultado });
  await escribirJson(ruta('agentes/registro/redes.json'), registro);
  return resultado;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await ejecutar({ raiz: process.cwd(), claves: process.env });
  console.log(r.resumen);
  if (r.estado === 'error') process.exitCode = 1;
}
