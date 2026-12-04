// Publica data/trucos-gente.json solo si el Revisor aprobó la propuesta y la
// web compila. Deja como mucho 30 trucos publicados a la vez.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_PUBLICADOS, claveTrucoGente, limpiarTrucoPublicado, normalizarPrompt } from '../comun/prompts-chat.mjs';
import { normalizarTexto } from '../comun/util.mjs';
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

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const RUTA_PROPUESTA = path.join(RAIZ, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json');
const RUTA_REVISION = path.join(RAIZ, 'agentes', 'revisor', 'estado', 'trucos-gente.json');
const RUTA_DESTINO = path.join(RAIZ, 'data', 'trucos-gente.json');
const RUTA_USADOS = path.join(RAIZ, 'agentes', 'redactor', 'estado', 'trucos-gente-usados.json');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'publicador-trucos-gente.json');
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

async function marcarPublicado(propuesta, hoy) {
  const estado = await leerJson(RUTA_USADOS, null);
  if (!estado || !Array.isArray(estado.usados)) return;
  const actN = normalizarTexto(propuesta?.original?.act);
  const promptN = normalizarPrompt(propuesta?.original?.prompt);
  for (const u of estado.usados) {
    if (normalizarTexto(u?.act) === actN && normalizarPrompt(u?.prompt) === promptN) {
      u.estado = 'publicado';
      u.publicado = hoy;
    }
  }
  estado.actualizado = new Date().toISOString();
  await escribirJson(RUTA_USADOS, estado);
}

async function main() {
  const arranque = Date.now();
  if (await existe(FICHERO_PARADA)) {
    console.log('[publicador:trucos-gente] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const registro = {
    agente: 'publicador-trucos-gente',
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

  const revision = await leerJson(RUTA_REVISION, null);
  if (!revision || revision.estado !== 'aprobado') {
    registro.omitido = 'no hay truco de la gente aprobado';
    registro.resumen = 'No había ningún truco de la gente aprobado.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:trucos-gente] ${registro.resumen}`);
    return 0;
  }

  const propuesta = await leerJson(RUTA_PROPUESTA, null);
  if (!propuesta || typeof propuesta !== 'object') {
    registro.omitido = 'ya no está la propuesta del truco de la gente';
    registro.resumen = 'La propuesta del truco de la gente ya no está.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:trucos-gente] ${registro.resumen}`);
    return 0;
  }

  const huella = hash(estable(propuesta));
  if (revision.hash && revision.hash !== huella) {
    registro.omitido = 'la propuesta ha cambiado después de revisarse';
    registro.resumen = 'El truco de la gente ha cambiado después de revisarse: no se publica.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:trucos-gente] ${registro.resumen}`);
    return 0;
  }

  const anteriorTexto = await leerTexto(RUTA_DESTINO);
  const anterior = (() => {
    try {
      const datos = JSON.parse(String(anteriorTexto ?? '[]').replace(/^\uFEFF/, ''));
      return Array.isArray(datos) ? datos : [];
    } catch {
      return [];
    }
  })();

  const claveNueva = claveTrucoGente(propuesta);
  const repetido =
    anterior.some((p) => claveTrucoGente(p) === claveNueva) ||
    anterior.some((p) => normalizarTexto(p?.titulo) === normalizarTexto(propuesta.titulo));
  if (repetido) {
    registro.omitido = 'ese truco ya estaba publicado';
    registro.resumen = 'El truco de la gente ya estaba publicado.';
    await borrar(RUTA_PROPUESTA);
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    console.log(`[publicador:trucos-gente] ${registro.resumen}`);
    return 0;
  }

  const limpio = limpiarTrucoPublicado(propuesta);
  const nuevaLista = [limpio, ...anterior].slice(0, MAX_PUBLICADOS);
  const nuevoTexto = `${JSON.stringify(nuevaLista, null, 2)}\n`;
  const antes = anteriorTexto;
  await escribirTexto(RUTA_DESTINO, nuevoTexto);

  const compilacion = correrBuild(RAIZ, Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 300000);
  registro.build = { ok: compilacion.ok, error: compilacion.ok ? null : (compilacion.salida || compilacion.error || 'la web no compila') };
  if (!compilacion.ok) {
    if (antes === null) await borrar(RUTA_DESTINO);
    else await escribirTexto(RUTA_DESTINO, antes);
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con el truco de la gente: no se ha publicado nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'fallo', [{
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: 'Publicador: la web no compila con el truco de la gente; no se ha publicado nada.',
      slug: null,
      tipo: 'build',
      confirmado: true,
      fuente: null,
      cita: null,
    }]);
    console.log(`[publicador:trucos-gente] ${registro.resumen}`);
    return 1;
  }

  await marcarPublicado(propuesta, hoy);
  await borrar(RUTA_PROPUESTA);
  registro.publicado = true;
  registro.resumen = `Ha publicado el truco de la gente «${propuesta.titulo}».`;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, 'ok', [{
    fecha: fechaHoraMadrid(),
    nivel: 'info',
    texto: `Publicador: publicado el truco de la gente «${propuesta.titulo}».`,
    slug: null,
    tipo: 'trucos-gente',
    confirmado: true,
    fuente: propuesta.url_original ?? null,
    cita: null,
  }]);
  console.log(`[publicador:trucos-gente] ${registro.resumen} (${registro.duracion_seg} s)`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[publicador:trucos-gente] Error grave:', error);
    process.exitCode = 1;
  });
