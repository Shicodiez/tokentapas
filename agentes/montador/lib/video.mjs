import { mkdir, rm, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { dibujarPng, ANCHO, ALTO, FPS } from './pintar.mjs';
import { duracionTotal } from './plan.mjs';

const BARRA_X = 80;
const BARRA_ANCHO = 920;
const BARRA_Y = 1780;
const BARRA_ALTO = 8;

export async function resolverFfmpeg() {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  try {
    const modulo = await import('ffmpeg-static');
    const ruta = modulo.default;
    if (ruta && existsSync(ruta)) return ruta;
  } catch {
    // Sin ffmpeg-static se usa el ffmpeg del sistema (GitHub Actions lo trae).
  }
  return 'ffmpeg';
}

function ejecutar(ffmpeg, args) {
  const resultado = spawnSync(ffmpeg, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (resultado.error) throw new Error(`No se pudo lanzar ffmpeg: ${resultado.error.message}`);
  if (resultado.status !== 0) {
    const cola = String(resultado.stderr ?? '').trim().split('\n').slice(-8).join('\n');
    throw new Error(`ffmpeg terminó con código ${resultado.status}:\n${cola}`);
  }
  return resultado;
}

// La barra de progreso se dibuja con overlay porque drawbox solo calcula su
// ancho una vez (con t sin definir salía entera y se salía de la pizarra).
// La barra amarilla se mueve dentro de un recorte del tamaño de la pista, así
// nunca pinta fuera de su sitio. Los fundidos van al final para que también
// afecten a la barra.
function cadenaFiltros(duracion, inicio, total) {
  const fin = Math.max(0.1, duracion - 0.3);
  const avance = `(${inicio.toFixed(3)}+t)/${total.toFixed(3)}`;
  return [
    `[0:v]pad=${ANCHO}:${ALTO + 100}:0:60:color=0x8A5A33,`
      + `crop=${ANCHO}:${ALTO}:0:'60-20*min(t/0.4,1)',`
      + `drawbox=x=${BARRA_X}:y=${BARRA_Y}:w=${BARRA_ANCHO}:h=${BARRA_ALTO}:color=0xFFFFFF@0.14:t=fill,`
      + 'split[fondo][copia]',
    `[copia]crop=${BARRA_ANCHO}:${BARRA_ALTO}:${BARRA_X}:${BARRA_Y}[pista]`,
    `color=c=0xE8B23A:s=${BARRA_ANCHO}x${BARRA_ALTO}:r=${FPS}[amarilla]`,
    `[pista][amarilla]overlay=x='-${BARRA_ANCHO}+${BARRA_ANCHO}*${avance}':y=0:shortest=1[barra]`,
    `[fondo][barra]overlay=x=${BARRA_X}:y=${BARRA_Y},`
      + 'fade=t=in:st=0:d=0.3,'
      + `fade=t=out:st=${fin.toFixed(3)}:d=0.3,`
      + `fps=${FPS},format=yuv420p[v]`,
  ].join(';');
}

function argumentosClip(png, salida, escena, inicio, total) {
  return [
    '-y',
    '-loop', '1',
    '-framerate', String(FPS),
    '-t', escena.duracion.toFixed(3),
    '-i', png,
    '-filter_complex', cadenaFiltros(escena.duracion, inicio, total),
    '-map', '[v]',
    '-t', escena.duracion.toFixed(3),
    '-an',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-movflags', '+faststart',
    salida,
  ];
}

export async function fabricarVideo({ escenas, fecha, dirSalida, ffmpeg }) {
  if (!escenas?.length) throw new Error('No hay escenas que montar.');
  const total = duracionTotal(escenas);
  const trabajo = path.join(dirSalida, `.trabajo-${fecha}-${process.pid}`);
  const finalTmp = path.join(dirSalida, `${fecha}.tmp.mp4`);
  const final = path.join(dirSalida, `${fecha}.mp4`);
  await mkdir(trabajo, { recursive: true });

  try {
    const trozos = [];
    let inicio = 0;
    for (let i = 0; i < escenas.length; i += 1) {
      const nombre = String(i).padStart(2, '0');
      const png = path.join(trabajo, `escena-${nombre}.png`);
      const temporal = path.join(trabajo, `trozo-${nombre}.tmp.mp4`);
      const trozo = path.join(trabajo, `trozo-${nombre}.mp4`);
      await writeFile(png, await dibujarPng(escenas[i]));
      ejecutar(ffmpeg, argumentosClip(png, temporal, escenas[i], inicio, total));
      await rename(temporal, trozo);
      trozos.push(path.basename(trozo));
      inicio += escenas[i].duracion;
    }

    const lista = path.join(trabajo, 'lista.txt');
    const contenido = trozos.map((t) => `file '${t}'`).join('\n') + '\n';
    await writeFile(lista, contenido, 'utf8');
    ejecutar(ffmpeg, [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', lista,
      '-c', 'copy',
      '-movflags', '+faststart',
      finalTmp,
    ]);
    await rm(final, { force: true });
    await rename(finalTmp, final);
    return { ruta: final, duracion: total };
  } finally {
    await rm(finalTmp, { force: true });
    await rm(trabajo, { recursive: true, force: true });
  }
}
