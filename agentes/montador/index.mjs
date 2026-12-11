import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirJson, esFecha, hoyMadrid, leerJson } from '../comun/util.mjs';
import { elegirTruco, motivosDeTruco, planificarEscenas, duracionTotal } from './lib/plan.mjs';
import { fabricarVideo, resolverFfmpeg } from './lib/video.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ ? path.resolve(process.env.TOKENTAPAS_RAIZ) : path.resolve(AQUI, '..', '..');
const FICHERO_TRUCOS = path.join(RAIZ, 'data', 'trucos.json');
const DIR_SALIDA = path.join(AQUI, 'salida');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'montador.json');

function leerArgs(argv) {
  const args = { fecha: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--fecha') args.fecha = argv[i + 1] ?? null;
    else if (argv[i].startsWith('--fecha=')) args.fecha = argv[i].slice('--fecha='.length);
  }
  return args;
}

function registroBase(dia) {
  return {
    agente: 'montador',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: dia,
    modo: 'a mano',
    truco: null,
    escenas: 0,
    duracion_s: 0,
    tamano_bytes: 0,
    ruta: null,
    estado: 'ok',
    avisos: [],
    resumen: '',
  };
}

function resumir(registro) {
  if (registro.estado !== 'ok') return registro.resumen;
  return `Vídeo del truco del ${registro.fecha_dia}: ${registro.escenas} escenas, ${registro.duracion_s} s, ${Math.round(registro.tamano_bytes / 1024)} KB.`;
}

async function main() {
  const args = leerArgs(process.argv.slice(2));
  const hoy = hoyMadrid();
  const registro = registroBase(hoy);

  if (args.fecha && !esFecha(args.fecha)) {
    registro.estado = 'error';
    registro.resumen = `La fecha «${args.fecha}» no es válida (se espera AAAA-MM-DD).`;
    await escribirJson(FICHERO_REGISTRO, registro);
    console.error(registro.resumen);
    process.exitCode = 1;
    return;
  }

  const trucos = await leerJson(FICHERO_TRUCOS, []);
  const eleccion = elegirTruco(trucos, args.fecha);
  if (!eleccion) {
    registro.estado = 'sin_video';
    registro.resumen = 'No hay ningún truco con pasos en data/trucos.json.';
    registro.avisos.push({ tipo: 'datos', texto: registro.resumen });
    await escribirJson(FICHERO_REGISTRO, registro);
    console.error(registro.resumen);
    return;
  }

  const { truco, pedida, exacta } = eleccion;
  registro.fecha_dia = truco.fecha;
  registro.truco = { fecha: truco.fecha, titulo: truco.titulo };
  if (!exacta) {
    registro.avisos.push({
      tipo: 'fecha',
      texto: `No hay truco del ${pedida}; se usa el del ${truco.fecha}.`,
    });
  }

  const motivos = motivosDeTruco(truco);
  if (motivos.length) {
    registro.estado = 'sin_video';
    registro.resumen = `No se fabrica el vídeo del ${truco.fecha}: el texto habla de pago o nombra lugares.`;
    registro.avisos.push(...motivos);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.error(registro.resumen);
    for (const m of motivos) console.error(`- ${m.tipo}: ${m.texto}`);
    return;
  }

  const escenas = planificarEscenas(truco);
  if (!escenas.length) {
    registro.estado = 'sin_video';
    registro.resumen = 'El truco no tiene pasos que montar.';
    await escribirJson(FICHERO_REGISTRO, registro);
    console.error(registro.resumen);
    return;
  }

  registro.escenas = escenas.length;
  registro.duracion_s = Math.round(duracionTotal(escenas) * 100) / 100;

  try {
    const ffmpeg = await resolverFfmpeg();
    const { ruta, duracion } = await fabricarVideo({
      escenas,
      fecha: truco.fecha,
      dirSalida: DIR_SALIDA,
      ffmpeg,
    });
    const info = await stat(ruta);
    registro.ruta = path.relative(RAIZ, ruta).split(path.sep).join('/');
    registro.tamano_bytes = info.size;
    registro.duracion_s = Math.round(duracion * 100) / 100;
    registro.estado = 'ok';
    registro.resumen = resumir(registro);
  } catch (error) {
    registro.estado = 'error';
    registro.resumen = `No se pudo montar el vídeo: ${error.message}`;
    registro.avisos.push({ tipo: 'error', texto: error.message });
    console.error(registro.resumen);
    process.exitCode = 1;
  }

  await escribirJson(FICHERO_REGISTRO, registro);
  console.log(registro.resumen);
  if (registro.ruta) console.log(`Vídeo: ${path.join(RAIZ, registro.ruta)}`);
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
