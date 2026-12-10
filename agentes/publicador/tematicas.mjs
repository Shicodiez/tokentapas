// Publica data/tematicas.json solo si el Revisor aprobó la propuesta y la web
// compila. Si el build falla, deja el archivo anterior tal cual.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { estable } from '../comun/util.mjs';
import {
  borrar,
  correrBuild,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hash,
  hoyMadrid,
  leerJson,
  leerTexto,
  mezclarAvisos,
} from './lib/comun.mjs';
import { aplicarAprobadas, aprobadasDe, comprobarAplicacion } from './lib/tematicas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const RUTA_PROPUESTA = path.join(RAIZ, 'agentes', 'borradores', 'tematicas.json');
const RUTA_DETALLE = path.join(RAIZ, 'agentes', 'borradores', 'tematicas-detalle.json');
const RUTA_REVISION = path.join(RAIZ, 'agentes', 'revisor', 'estado', 'tematicas.json');
const RUTA_DESTINO = path.join(RAIZ, 'data', 'tematicas.json');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'publicador-tematicas.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.PUBLICADOR_BUILD_TIMEOUT_MS ?? '300000', 10);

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
    que: 'Publica las novedades, las guías, «Por temática» y los trucos de la gente aprobados por el Revisor, y actualiza la tapa del día.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    resumen,
  };
  const indice = lista.findIndex((x) => x?.id === 'publicador');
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
    console.log('[publicador:tematicas] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const registro = {
    agente: 'publicador-tematicas',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    publicado: false,
    omitido: null,
    build: { ok: null, error: null },
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
  };

  const abortar = async (resumen, motivo) => {
    registro.omitido = motivo;
    registro.estado = 'fallo';
    registro.resumen = resumen;
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(resumen, 'fallo', [{
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: resumen,
      slug: null,
      tipo: 'datos',
      confirmado: true,
      fuente: null,
      cita: null,
    }]);
    console.log(`[publicador:tematicas] ${resumen}`);
    return 1;
  };

  const revision = await leerJson(RUTA_REVISION, null);
  const aprobadas = aprobadasDe(revision);
  const hayAprobadas = aprobadas === null
    ? revision?.estado === 'aprobado'
    : Object.values(aprobadas).some((lista) => lista.size > 0);
  if (!revision || !hayAprobadas) {
    registro.omitido = 'no hay herramientas aprobadas de Por temática';
    registro.resumen = 'No había ninguna herramienta aprobada de Por temática.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:tematicas] ${registro.resumen}`);
    return 0;
  }

  const propuesta = await leerJson(RUTA_PROPUESTA, null);
  const detalle = (await leerJson(RUTA_DETALLE, null)) ?? {};
  const cuantas = (tipo) => {
    if (aprobadas === null) {
      return revision.estado === 'aprobado' ? (detalle?.[tipo]?.length ?? 0) : 0;
    }
    return aprobadas[tipo]?.size ?? 0;
  };
  if (!Array.isArray(propuesta)) {
    registro.omitido = 'ya no está el borrador de Por temática';
    registro.resumen = 'La propuesta aprobada de Por temática ya no está.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:tematicas] ${registro.resumen}`);
    return 0;
  }

  const huella = hash(estable({ propuesta, detalle }));
  if (revision.hash && revision.hash !== huella) {
    registro.omitido = 'la propuesta ha cambiado después de revisarse';
    registro.resumen = 'La propuesta de Por temática ha cambiado después de revisarse: no se publica.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:tematicas] ${registro.resumen}`);
    return 0;
  }

  const anterior = await leerTexto(RUTA_DESTINO);
  let actual = [];
  if (anterior !== null) {
    try {
      actual = JSON.parse(anterior.replace(/^\uFEFF/, ''));
    } catch {
      return abortar(
        'data/tematicas.json no es JSON válido: no se ha publicado nada.',
        'no se puede leer data/tematicas.json',
      );
    }
    if (!Array.isArray(actual)) {
      return abortar(
        'data/tematicas.json no es una lista: no se ha publicado nada.',
        'data/tematicas.json no es una lista',
      );
    }
  }

  const aplicada = aplicarAprobadas({ actual, propuesta, revision });
  const erroresAplicacion = comprobarAplicacion({ actual, propuesta, revision, resultado: aplicada });
  if (erroresAplicacion.length > 0) {
    return abortar(
      `No se ha publicado «Por temática»: ${erroresAplicacion.slice(0, 3).join('; ')}`,
      'el resultado no aplica todo lo aprobado',
    );
  }

  const nuevo = `${JSON.stringify(aplicada, null, 2)}\n`;
  if (anterior === nuevo) {
    registro.omitido = 'ya estaba publicada igual';
    registro.resumen = 'Por temática ya estaba publicada igual.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:tematicas] ${registro.resumen}`);
    return 0;
  }

  await escribirTexto(RUTA_DESTINO, nuevo);
  const compilacion = correrBuild(RAIZ, Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 300000);
  registro.build = { ok: compilacion.ok, error: compilacion.ok ? null : (compilacion.salida || compilacion.error || 'la web no compila') };

  if (!compilacion.ok) {
    if (anterior === null) await borrar(RUTA_DESTINO);
    else await escribirTexto(RUTA_DESTINO, anterior);
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con «Por temática»: no se ha publicado nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'fallo', [{
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: 'Publicador: la web no compila con «Por temática»; no se ha publicado nada.',
      slug: null,
      tipo: 'build',
      confirmado: true,
      fuente: null,
      cita: null,
    }]);
    console.log(`[publicador:tematicas] ${registro.resumen}`);
    return 1;
  }

  // La propuesta ya está en data/: se borra para que no se vuelva a publicar
  // por error si alguien toca el archivo a mano más adelante.
  await borrar(RUTA_PROPUESTA);
  await borrar(RUTA_DETALLE);

  registro.publicado = true;
  const resumen = `${cuantas('altas')} altas, ${cuantas('cambios')} cambios, ${cuantas('bajas')} bajas y ${cuantas('actualizaciones')} fechas al día`;
  registro.resumen = `Ha publicado «Por temática» (${resumen}).`;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, 'ok', [{
    fecha: fechaHoraMadrid(),
    nivel: 'info',
    texto: `Publicador: publicada «Por temática» (${resumen}).`,
    slug: null,
    tipo: 'tematicas',
    confirmado: true,
    fuente: null,
    cita: null,
  }]);
  console.log(`[publicador:tematicas] ${registro.resumen} (${registro.duracion_seg} s)`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[publicador:tematicas] Error grave:', error);
    process.exitCode = 1;
  });
