import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  borrar,
  correrBuild,
  escribirJson,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  listarJson,
  mezclarAvisos,
  proximaEjecucion,
} from './lib/comun.mjs';
import { compararPlanes, entradaDe, fechaDeEntrada, hayCambio, ultimaEntrada } from './lib/historico.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');
const DIR_HISTORICO = path.join(RAIZ, 'data', 'historico');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'archivista.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.ARCHIVISTA_BUILD_TIMEOUT_MS ?? '300000', 10);

function registroBase(hoy, modo) {
  return {
    agente: 'archivista',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo,
    ias_revisadas: 0,
    ias_guardadas: 0,
    con_cambios: 0,
    cambios: [],
    build: { ok: null, error: null },
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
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
    que: 'Guarda en data/historico el historial de precios de cada IA y avisa cuando un precio sube, baja, aparece un plan o desaparece.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(6),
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

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[archivista] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const modo = process.env.GITHUB_ACTIONS ? 'programado (tras el Verificador)' : 'local';
  const solo = (process.env.ARCHIVISTA_SOLO ?? process.env.IA_SOLO ?? '').trim();
  const registro = registroBase(hoy, modo);

  const pendientes = [];
  let revisadas = 0;

  for (const fichero of await listarJson(DIR_DATOS)) {
    const ia = await leerJson(path.join(DIR_DATOS, fichero), null);
    if (!ia?.slug) continue;
    if (solo && ia.slug !== solo) continue;
    if (ia.verificado !== true) continue;
    revisadas += 1;

    const ruta = path.join(DIR_HISTORICO, `${ia.slug}.json`);
    const crudo = await leerJson(ruta, null);
    const historico = Array.isArray(crudo) ? crudo : null;
    const anterior = ultimaEntrada(historico);

    if (!anterior) {
      const fecha = fechaDeEntrada({ ia, ultimaFecha: null, hoy });
      pendientes.push({
        slug: ia.slug,
        nombre: ia.nombre,
        ruta,
        anterior: historico,
        nuevo: [entradaDe(ia, fecha)],
        cambios: [],
        primera: true,
      });
      continue;
    }

    const fecha = fechaDeEntrada({ ia, ultimaFecha: anterior.fecha, hoy });
    const nueva = entradaDe(ia, fecha);
    if (!hayCambio(anterior, nueva)) continue;

    const cambios = compararPlanes({
      ia,
      antes: anterior.planes ?? [],
      despues: nueva.planes ?? [],
    });

    const lista = [...historico];
    if (lista[lista.length - 1]?.fecha === fecha) lista[lista.length - 1] = nueva;
    else lista.push(nueva);

    pendientes.push({
      slug: ia.slug,
      nombre: ia.nombre,
      ruta,
      anterior: historico,
      nuevo: lista,
      cambios,
      primera: false,
    });
  }

  registro.ias_revisadas = revisadas;

  if (pendientes.length === 0) {
    registro.resumen = revisadas === 0
      ? 'No hay fichas verificadas que archivar.'
      : 'No ha cambiado ningún precio; no se ha escrito nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[archivista] ${registro.resumen}`);
    return 0;
  }

  for (const pendiente of pendientes) {
    await escribirJson(pendiente.ruta, pendiente.nuevo);
  }

  const timeout = Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 300000;
  const compilacion = correrBuild(RAIZ, timeout);
  registro.build = { ok: compilacion.ok, error: compilacion.ok ? null : (compilacion.salida || compilacion.error || 'la web no compila') };

  if (!compilacion.ok) {
    for (const pendiente of pendientes) {
      if (pendiente.anterior === null) await borrar(pendiente.ruta);
      else await escribirJson(pendiente.ruta, pendiente.anterior);
    }
    registro.ias_guardadas = 0;
    registro.con_cambios = 0;
    registro.cambios = [];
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

  const avisos = [];
  for (const pendiente of pendientes) {
    registro.ias_guardadas += 1;
    if (pendiente.primera) continue;
    for (const cambio of pendiente.cambios) {
      registro.con_cambios += 1;
      registro.cambios.push({ slug: pendiente.slug, nombre: pendiente.nombre, tipo: cambio.tipo, texto: cambio.texto });
      avisos.push({
        fecha: fechaHoraMadrid(),
        nivel: 'info',
        texto: cambio.texto,
        slug: pendiente.slug,
        tipo: cambio.tipo,
        confirmado: true,
        fuente: pendiente.nuevo[pendiente.nuevo.length - 1]?.fuente ?? null,
        cita: null,
      });
    }
  }

  const primeras = pendientes.filter((p) => p.primera).length;
  const partes = [`Ha guardado el historial de ${registro.ias_guardadas} ${registro.ias_guardadas === 1 ? 'IA' : 'IAs'}`];
  if (primeras) partes.push(`${primeras} ${primeras === 1 ? 'primera foto' : 'primeras fotos'}`);
  if (registro.con_cambios) partes.push(`${registro.con_cambios} ${registro.con_cambios === 1 ? 'cambio' : 'cambios'} de precio o de planes`);
  registro.resumen = `${partes.join(', ')}.`;

  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, 'ok', avisos);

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
