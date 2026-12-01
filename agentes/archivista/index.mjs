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
  hoyMadrid,
  leerJson,
  leerTexto,
  listarJson,
  mezclarAvisos,
} from '../comun/util.mjs';
import { entradaDeResultado, hayCambio, ultimaEntrada } from './lib/tareas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_RESULTADOS = path.join(RAIZ, 'data', 'resultados');
const DIR_HISTORICO = path.join(RAIZ, 'data', 'historico', 'tareas');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'archivista.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.ARCHIVISTA_BUILD_TIMEOUT_MS ?? '300000', 10);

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
  return {
    ok: resultado.status === 0,
    error: resultado.error?.message ?? null,
    salida: salida.slice(-2000),
  };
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
    id: 'archivista',
    nombre: 'Archivista',
    que: 'Guarda en data/historico/tareas el historial de posiciones y notas de cada tarea (Gratis y Pagando), solo cuando cambia algo.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(),
    resumen,
  };
  const indice = lista.findIndex((x) => x?.id === 'archivista');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }
  await escribirJson(FICHERO_CONTROL, lista);
}

function proximaEjecucion() {
  const ahora = new Date();
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T05:40:00Z`);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
  return fechaHoraMadrid(objetivo);
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[archivista] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const modo = process.env.GITHUB_ACTIONS ? 'programado (tras el Verificador)' : 'local';
  const registro = {
    agente: 'archivista',
    version: 2,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo,
    tareas_revisadas: 0,
    tareas_guardadas: 0,
    con_cambios: 0,
    cambios: [],
    build: { ok: null, error: null },
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
  };

  let ficheros = [];
  try {
    ficheros = (await readdir(DIR_RESULTADOS)).filter(
      (f) => f.endsWith('.json') && f !== 'portada.json' && f !== 'indice.json',
    );
  } catch {
    ficheros = [];
  }

  if (ficheros.length === 0) {
    registro.resumen = 'No hay resultados por tarea que archivar.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[archivista] ${registro.resumen}`);
    return 0;
  }

  const pendientes = [];
  for (const fichero of ficheros.sort()) {
    const resultado = await leerJson(path.join(DIR_RESULTADOS, fichero), null);
    if (!resultado?.tarea) continue;
    registro.tareas_revisadas += 1;

    const ruta = path.join(DIR_HISTORICO, `${resultado.tarea}.json`);
    const crudo = await leerJson(ruta, null);
    const historico = Array.isArray(crudo) ? crudo : null;
    const anterior = ultimaEntrada(historico);
    const nueva = entradaDeResultado(resultado, hoy);

    if (!anterior) {
      pendientes.push({
        tarea: resultado.tarea,
        ruta,
        anterior: historico,
        nuevo: [nueva],
        cambios: ['primera foto'],
      });
      continue;
    }
    if (!hayCambio(anterior, nueva)) continue;

    const lista = [...historico];
    if (lista[lista.length - 1]?.fecha === hoy) lista[lista.length - 1] = nueva;
    else lista.push(nueva);
    pendientes.push({
      tarea: resultado.tarea,
      ruta,
      anterior: historico,
      nuevo: lista,
      cambios: ['posiciones o notas nuevas'],
    });
  }

  if (pendientes.length === 0) {
    registro.resumen = 'No ha cambiado ningún resultado; no se ha escrito nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[archivista] ${registro.resumen}`);
    return 0;
  }

  for (const pendiente of pendientes) {
    await escribirJson(pendiente.ruta, pendiente.nuevo);
  }

  const build = correrBuild();
  registro.build = { ok: build.ok, error: build.ok ? null : build.salida || build.error };
  if (!build.ok) {
    for (const pendiente of pendientes) {
      if (pendiente.anterior === null) await borrar(pendiente.ruta);
      else await escribirJson(pendiente.ruta, pendiente.anterior);
    }
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con el historial nuevo: no se ha guardado nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'fallo', [
      {
        fecha: fechaHoraMadrid(),
        nivel: 'ojo',
        texto: 'Archivista: la web no compila con el historial nuevo; no se ha guardado nada.',
        slug: null,
        tipo: 'build',
        confirmado: true,
        fuente: null,
        cita: null,
      },
    ]);
    console.log(`[archivista] ${registro.resumen}`);
    return 1;
  }

  registro.tareas_guardadas = pendientes.length;
  registro.con_cambios = pendientes.filter((p) => !p.cambios.includes('primera foto')).length;
  registro.cambios = pendientes.map((p) => ({ tarea: p.tarea, cambio: p.cambios.join(', ') }));
  registro.resumen = `Ha guardado el historial de ${registro.tareas_guardadas} ${registro.tareas_guardadas === 1 ? 'tarea' : 'tareas'}${registro.con_cambios ? ` (${registro.con_cambios} con cambios)` : ''}.`;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);

  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, 'ok', []);
  console.log(`[archivista] ${registro.resumen} (${registro.duracion_seg} s)`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[archivista] Error grave:', error);
    process.exitCode = 1;
  });
