import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  borrar,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hash,
  hoyMadrid,
  leerJson,
  leerTexto,
  mezclarAvisos,
} from '../comun/util.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_BORRADORES = path.join(RAIZ, 'agentes', 'borradores', 'guias');
const DIR_REVISOR = path.join(RAIZ, 'agentes', 'revisor', 'estado', 'guias');
const DIR_DESTINO = path.join(RAIZ, 'data', 'guias');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'publicador-guias.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.PUBLICADOR_BUILD_TIMEOUT_MS ?? '300000', 10);

function correrBuild() {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const conCli = existsSync(npmCli);
  const comando = conCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const argumentos = conCli ? [npmCli, 'run', 'build'] : ['run', 'build'];
  const resultado = spawnSync(comando, argumentos, {
    cwd: RAIZ,
    encoding: 'utf8',
    timeout: Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 300000,
    windowsHide: true,
    shell: !conCli && process.platform === 'win32',
    env: process.env,
  });
  const salida = `${resultado.stdout ?? ''}\n${resultado.stderr ?? ''}`.trim();
  return { ok: resultado.status === 0, salida: salida.slice(-2000) };
}

async function actualizarControl(resumen, estado, avisosNuevos = []) {
  let lista = [];
  try {
    const crudo = await leerJson(FICHERO_CONTROL, []);
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }
  const fila = {
    id: 'publicador',
    nombre: 'Publicador',
    que: 'Publica las novedades y las guías aprobadas por el Revisor, y actualiza la tapa del día.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    resumen,
  };
  const indice = lista.findIndex((x) => x?.id === 'publicador');
  if (indice === -1) lista.push(fila);
  else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }
  await escribirJson(FICHERO_CONTROL, lista);
}

async function main() {
  const arranque = Date.now();
  if (await existe(FICHERO_PARADA)) {
    console.log('[publicador:guias] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const registro = {
    agente: 'publicador-guias',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    revisadas: 0,
    publicadas: [],
    omitidas: [],
    build: { ok: null, error: null },
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
  };

  let estados = [];
  try {
    estados = (await readdir(DIR_REVISOR)).filter((f) => f.endsWith('.json'));
  } catch {
    estados = [];
  }

  for (const fichero of estados) {
    const revision = await leerJson(path.join(DIR_REVISOR, fichero), null);
    if (revision?.estado !== 'aprobado') continue;
    registro.revisadas += 1;
    const rutaBorrador = path.join(DIR_BORRADORES, fichero);
    const crudo = await leerTexto(rutaBorrador);
    if (crudo === null) {
      registro.omitidas.push({ archivo: fichero, motivo: 'ya no está el borrador' });
      continue;
    }
    if (revision.hash && hash(crudo, 64) !== revision.hash) {
      registro.omitidas.push({ archivo: fichero, motivo: 'la guía ha cambiado después de revisarse' });
      continue;
    }
    const guia = await leerJson(rutaBorrador, null);
    if (!guia?.tarea) {
      registro.omitidas.push({ archivo: fichero, motivo: 'la guía no tiene tarea' });
      continue;
    }
    const destino = path.join(DIR_DESTINO, `${guia.tarea}.json`);
    const anterior = await leerTexto(destino);
    const nuevo = `${JSON.stringify(guia, null, 2)}\n`;
    if (anterior === nuevo) {
      registro.omitidas.push({ archivo: fichero, motivo: 'ya estaba publicada igual' });
      continue;
    }
    await escribirTexto(destino, nuevo);
    registro.publicadas.push({ tarea: guia.tarea, archivo: `data/guias/${guia.tarea}.json`, anterior });
  }

  if (registro.publicadas.length === 0) {
    registro.resumen = 'No había guías nuevas aprobadas que publicar.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[publicador:guias] ${registro.resumen}`);
    return 0;
  }

  const build = correrBuild();
  registro.build = { ok: build.ok, error: build.ok ? null : build.salida };
  if (!build.ok) {
    for (const pub of registro.publicadas) {
      if (pub.anterior === null) await borrar(path.join(RAIZ, pub.archivo));
      else await escribirTexto(path.join(RAIZ, pub.archivo), pub.anterior);
    }
    registro.publicadas = [];
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con las guías nuevas: no se ha publicado nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'fallo', [
      {
        fecha: fechaHoraMadrid(),
        nivel: 'ojo',
        texto: 'Publicador: la web no compila con las guías nuevas; no se ha publicado nada.',
        slug: null,
        tipo: 'build',
        confirmado: true,
        fuente: null,
        cita: null,
      },
    ]);
    console.log(`[publicador:guias] ${registro.resumen}`);
    return 1;
  }

  registro.resumen = `Ha publicado ${registro.publicadas.length} ${registro.publicadas.length === 1 ? 'guía' : 'guías'}.`;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, 'ok', []);
  console.log(`[publicador:guias] ${registro.resumen}`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[publicador:guias] Error grave:', error);
    process.exitCode = 1;
  });
