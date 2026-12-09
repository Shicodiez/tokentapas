import path from 'node:path';
import { MAX_PUBLICADOS, claveTrucoGente, limpiarTrucoPublicado, normalizarPrompt } from '../../comun/prompts-chat.mjs';
import { normalizarTexto, estable, hash } from '../../comun/util.mjs';
import { evaluarCalidad, motivoEnCastellano } from '../../comun/calidad.mjs';
import {
  borrar,
  correrBuild,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  leerTexto,
  mezclarAvisos,
} from './comun.mjs';

async function actualizarControl(raiz, resumen, estado, avisosNuevos = []) {
  const ficheroControl = path.join(raiz, 'control', 'agentes.json');
  let lista = [];
  try {
    const crudo = await leerJson(ficheroControl, []);
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }
  const fila = {
    id: 'publicador',
    nombre: 'Publicador',
    que: 'Publica las novedades, las guías, «Por temática», los trucos de la gente, «Lo que monta la gente» y «Complementos» aprobados por el Revisor, y actualiza la tapa del día.',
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
  await escribirJson(ficheroControl, lista);
}

async function marcarUsado(rutaUsados, propuesta, { estado, motivo, hoy }) {
  const datos = await leerJson(rutaUsados, null);
  if (!datos || !Array.isArray(datos.usados)) return;
  const actN = normalizarTexto(propuesta?.original?.act);
  const promptN = normalizarPrompt(propuesta?.original?.prompt);
  let tocado = false;
  for (const u of datos.usados) {
    if (normalizarTexto(u?.act) === actN && normalizarPrompt(u?.prompt) === promptN) {
      u.estado = estado;
      u.publicado = hoy;
      if (motivo) u.motivo = String(motivo).slice(0, 300);
      tocado = true;
    }
  }
  if (tocado) {
    datos.actualizado = new Date().toISOString();
    await escribirJson(rutaUsados, datos);
  }
}

export async function publicarTrucosGente({
  raiz,
  hoy = hoyMadrid(),
  buildImpl = correrBuild,
  timeoutBuildMs = Number.parseInt(process.env.PUBLICADOR_BUILD_TIMEOUT_MS ?? '300000', 10),
  actualizarPanel = true,
} = {}) {
  const raizBase = raiz ?? path.resolve(process.env.TOKENTAPAS_RAIZ ?? process.cwd());
  const arranque = Date.now();
  const rutaPropuesta = path.join(raizBase, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json');
  const rutaRevision = path.join(raizBase, 'agentes', 'revisor', 'estado', 'trucos-gente.json');
  const rutaDestino = path.join(raizBase, 'data', 'trucos-gente.json');
  const rutaUsados = path.join(raizBase, 'agentes', 'redactor', 'estado', 'trucos-gente-usados.json');
  const ficheroRegistro = path.join(raizBase, 'agentes', 'registro', 'publicador-trucos-gente.json');
  const ficheroParada = path.join(raizBase, 'agentes', 'PARADA');

  if (await existe(ficheroParada)) {
    return { codigo: 0, registro: { omitido: 'freno echado', resumen: 'Existe agentes/PARADA. No se hace nada.' } };
  }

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

  const terminar = async (codigo, avisos = []) => {
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(ficheroRegistro, registro);
    if (actualizarPanel) await actualizarControl(raizBase, registro.resumen, registro.estado, avisos);
    return { codigo, registro };
  };

  const revision = await leerJson(rutaRevision, null);
  if (!revision || revision.estado !== 'aprobado') {
    registro.omitido = 'no hay truco de la gente aprobado';
    registro.resumen = 'No había ningún truco de la gente aprobado.';
    return terminar(0);
  }

  const propuesta = await leerJson(rutaPropuesta, null);
  if (!propuesta || typeof propuesta !== 'object') {
    registro.omitido = 'ya no está la propuesta del truco de la gente';
    registro.resumen = 'La propuesta del truco de la gente ya no está.';
    return terminar(0);
  }

  const huella = hash(estable(propuesta), 64);
  if (revision.hash && revision.hash !== huella) {
    registro.omitido = 'la propuesta ha cambiado después de revisarse';
    registro.resumen = 'El truco de la gente ha cambiado después de revisarse: no se publica.';
    return terminar(0);
  }

  const anteriorTexto = await leerTexto(rutaDestino);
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
    await marcarUsado(rutaUsados, propuesta, { estado: 'rechazado', motivo: 'ya estaba publicado', hoy });
    await borrar(rutaPropuesta);
    return terminar(0);
  }

  const limpio = limpiarTrucoPublicado(propuesta);
  const calidad = evaluarCalidad('truco-gente', limpio, {
    hoy,
    fuenteComprobada: true,
    textosPublicados: anterior.map((p) =>
      [p?.titulo, p?.para_que, p?.prompt, p?.como_usarlo].filter(Boolean).join('\n'),
    ),
    recientes: [],
    aporta: revision?.comprobacion?.aporta,
  });
  const trucoPublicado = {
    ...limpio,
    indexar: calidad.indexar,
    ...(calidad.indexar ? {} : { motivo_no_indexar: motivoEnCastellano(calidad.motivos) }),
  };
  const nuevaLista = [trucoPublicado, ...anterior].slice(0, MAX_PUBLICADOS);
  const nuevoTexto = `${JSON.stringify(nuevaLista, null, 2)}\n`;
  const antes = anteriorTexto;
  await escribirTexto(rutaDestino, nuevoTexto);

  const compilacion = buildImpl(raizBase, Number.isFinite(timeoutBuildMs) ? timeoutBuildMs : 300000);
  registro.build = {
    ok: compilacion.ok,
    error: compilacion.ok ? null : compilacion.salida || compilacion.error || 'la web no compila',
  };
  if (!compilacion.ok) {
    if (antes === null) await borrar(rutaDestino);
    else await escribirTexto(rutaDestino, antes);
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con el truco de la gente: no se ha publicado nada.';
    return terminar(1, [{
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: 'Publicador: la web no compila con el truco de la gente; no se ha publicado nada.',
      slug: null,
      tipo: 'build',
      confirmado: true,
      fuente: null,
      cita: null,
    }]);
  }

  await marcarUsado(rutaUsados, propuesta, { estado: 'publicado', hoy });
  await borrar(rutaPropuesta);
  registro.publicado = true;
  registro.resumen = `Ha publicado el truco de la gente «${propuesta.titulo}».`;
  return terminar(0, [{
    fecha: fechaHoraMadrid(),
    nivel: 'info',
    texto: `Publicador: publicado el truco de la gente «${propuesta.titulo}».`,
    slug: null,
    tipo: 'trucos-gente',
    confirmado: true,
    fuente: propuesta.url_original ?? null,
    cita: null,
  }]);
}
