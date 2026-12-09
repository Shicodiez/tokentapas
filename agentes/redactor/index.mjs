import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  esFecha,
  escribirJson,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
} from './lib/comun.mjs';
import { cargarFuentes, configDe } from './lib/fuentes.mjs';
import {
  cargarAnterioresDesdeGit,
  citasDeBandeja,
  detectarCambios,
  leerSnapshot,
  snapshotDe,
} from './lib/cambios.mjs';
import { abrir as abrirPagina, recolectarGithub, recolectarRss } from './lib/noticias.mjs';
import { generarGuias } from './lib/guias.mjs';
import { candidatoUtil, ordenarCandidatos } from './lib/ranking.mjs';
import { cargarRecientes, priorizarCandidatos, recientesDeUsadas } from './lib/repetidas.mjs';
import { ejecutarTrucos } from './lib/trucos.mjs';
import { ejecutarTrucosGente } from './lib/trucos-gente.mjs';
import { ejecutarMontajes } from './lib/montajes.mjs';
import { ejecutarComplementos } from './lib/complementos.mjs';
import { escribirBorrador, redactarNovedad } from './lib/redactar.mjs';
import { construirContextoTokenTapas } from './lib/contexto.mjs';
import { ampliarConAyudaGoogle } from './lib/ayuda-google.mjs';
import { agregarActualizacion, buscarNovedadDelProducto, reevaluarNovedad } from './lib/actualizaciones.mjs';
import {
  anadirUsada,
  cargarUsadas,
  contarBorradoresHoy,
  estaUsada,
  guardarUsadas,
} from './lib/usadas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_DATOS = process.env.REDACTOR_DATOS
  ? path.resolve(process.env.REDACTOR_DATOS)
  : path.join(RAIZ, 'data', 'ias');
const DIR_BANDEJA = process.env.REDACTOR_BANDEJA
  ? path.resolve(process.env.REDACTOR_BANDEJA)
  : path.join(RAIZ, 'agentes', 'bandeja');
const DIR_ESTADO = process.env.REDACTOR_ESTADO
  ? path.resolve(process.env.REDACTOR_ESTADO)
  : path.join(AQUI, 'estado');
const DIR_BORRADORES = process.env.REDACTOR_BORRADORES
  ? path.resolve(process.env.REDACTOR_BORRADORES)
  : path.join(RAIZ, 'agentes', 'borradores', 'novedades');
const FICHERO_REGISTRO = process.env.REDACTOR_REGISTRO
  ? path.resolve(process.env.REDACTOR_REGISTRO)
  : path.join(RAIZ, 'agentes', 'registro', 'redactor.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_SNAPSHOT = path.join(DIR_ESTADO, 'ias-anterior.json');
const FICHERO_USADAS = path.join(DIR_ESTADO, 'usadas.json');
const FICHERO_TRUCOS = process.env.REDACTOR_TRUCOS
  ? path.resolve(process.env.REDACTOR_TRUCOS)
  : path.join(RAIZ, 'data', 'trucos.json');
const FICHERO_TRUCOS_USADAS = path.join(DIR_ESTADO, 'trucos-usados.json');
const FICHERO_FUENTES = path.join(AQUI, 'fuentes.json');

const args = process.argv.slice(2);
const valorArg = (nombre) => {
  const prefijo = `--${nombre}=`;
  const encontrado = args.find((a) => a.startsWith(prefijo));
  return encontrado ? encontrado.slice(prefijo.length).trim() : null;
};

const hoyArg = valorArg('hoy');
if (hoyArg && esFecha(hoyArg)) process.env.REDACTOR_HOY = hoyArg;

const solo = (valorArg('solo') ?? process.env.IA_SOLO ?? process.env.REDACTOR_SOLO ?? '').trim();
const maxBruto = Number.parseInt(valorArg('max') ?? process.env.REDACTOR_MAX ?? '3', 10);
const maxDiario = Number.isFinite(maxBruto) ? Math.max(0, Math.min(3, maxBruto)) : 3;
const sinTrucos = args.includes('--sin-trucos') || process.env.REDACTOR_SIN_TRUCOS === '1';
const sinTrucosGente = args.includes('--sin-trucos-gente') || process.env.REDACTOR_SIN_TRUCOS_GENTE === '1';
const sinMontajes = args.includes('--sin-montajes') || process.env.REDACTOR_SIN_MONTAJES === '1';
const sinComplementos = args.includes('--sin-complementos') || process.env.REDACTOR_SIN_COMPLEMENTOS === '1';
const trucosSolo = (valorArg('trucos-solo') ?? process.env.REDACTOR_TRUCOS_SOLO ?? solo ?? '').trim();
const trucoUrl = (valorArg('truco-url') ?? process.env.REDACTOR_TRUCO_URL ?? '').trim() || null;
const trucoIa = (valorArg('truco-ia') ?? process.env.REDACTOR_TRUCO_IA ?? '').trim() || null;
const trucosBuild = process.env.REDACTOR_TRUCOS_BUILD !== '0';
const sinRobots = args.includes('--sin-robots') || process.env.REDACTOR_SIN_ROBOTS === '1';
const sinRss = args.includes('--sin-rss') || args.includes('--sin-blog') || process.env.REDACTOR_SIN_RSS === '1' || process.env.REDACTOR_SIN_BLOG === '1';
const sinGithub = args.includes('--sin-github') || process.env.REDACTOR_SIN_GITHUB === '1';
const actualizarPanel = process.env.REDACTOR_CONTROL !== '0';
const presupuestoMin = Number.parseInt(process.env.REDACTOR_PRESUPUESTO_MIN ?? '45', 10);
const PRESUPUESTO_MS = (Number.isFinite(presupuestoMin) ? presupuestoMin : 45) * 60 * 1000;
const presupuestoTrucosMin = Number.parseInt(process.env.REDACTOR_TRUCOS_PRESUPUESTO_MIN ?? '12', 10);
const PRESUPUESTO_TRUCOS_MS =
  (Number.isFinite(presupuestoTrucosMin) ? presupuestoTrucosMin : 12) * 60 * 1000;
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.REDACTOR_BUILD_TIMEOUT_MS ?? '300000', 10);
const INTENTOS_MAX = 10;

async function leerIAsSimple() {
  const ficheros = (await readdir(DIR_DATOS)).filter((f) => f.endsWith('.json'));
  const ias = [];
  for (const fichero of ficheros) {
    const ia = await leerJson(path.join(DIR_DATOS, fichero), null);
    if (ia?.slug) ias.push(ia);
    else console.warn(`[redactor] Se ignora ${fichero}: no tiene slug.`);
  }
  return ias.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
}

async function cargarCitas(ias) {
  const mapa = new Map();
  for (const ia of ias) {
    const bandeja = await leerJson(path.join(DIR_BANDEJA, `${ia.slug}.json`), null);
    mapa.set(ia.slug, bandeja ? citasDeBandeja(bandeja) : {});
  }
  return mapa;
}

function registroBase(hoy) {
  return {
    agente: 'redactor',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: solo
      ? `manual (${solo})`
      : process.env.GITHUB_ACTIONS
        ? 'programado (tras el Verificador)'
        : 'local',
    fuentes_revisadas: [],
    cambios_detectados: [],
    candidatos: 0,
    borradores: [],
    actualizaciones: [],
    descartados: [],
    trucos: null,
    trucos_gente: null,
    montajes: null,
    complementos: null,
    guias: null,
    avisos: [],
    snapshot: { anterior: null, guardado: false, fecha: hoy },
    resumen: '',
    duracion_seg: 0,
    estado: 'ok',
  };
}

function mezclarAvisos(existentes, nuevos, max = 30) {
  const porClave = new Map();
  for (const aviso of [...(Array.isArray(existentes) ? existentes : []), ...(Array.isArray(nuevos) ? nuevos : [])]) {
    if (!aviso || typeof aviso.texto !== 'string') continue;
    const clave = `${aviso.slug ?? ''}|${aviso.tipo ?? ''}|${aviso.texto}`;
    const previo = porClave.get(clave);
    if (!previo || String(aviso.fecha ?? '') >= String(previo.fecha ?? '')) porClave.set(clave, aviso);
  }
  return [...porClave.values()]
    .sort((a, b) => String(a.fecha ?? '').localeCompare(String(b.fecha ?? '')))
    .slice(-max);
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
    id: 'redactor',
    nombre: 'Redactor',
    que: 'Escribe hasta 3 novedades al día sobre las 10 IAs y publica 1 truco práctico, siempre con sus fuentes oficiales.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: (() => {
      const ahora = new Date();
      const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T05:40:00Z`);
      if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
      return fechaHoraMadrid(objetivo);
    })(),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'redactor');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) {
      fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    }
    lista[indice] = { ...lista[indice], ...fila };
  }

  await escribirJson(FICHERO_CONTROL, lista);
}

async function correrTrucos({ hoy, ias, fuentes }) {
  if (sinTrucos) return null;
  return ejecutarTrucos({
    raiz: RAIZ,
    rutaTrucos: FICHERO_TRUCOS,
    rutaUsadas: FICHERO_TRUCOS_USADAS,
    ias,
    fuentes,
    hoy,
    solo: trucosSolo,
    urlForzada: trucoUrl,
    iaForzada: trucoIa,
    build: trucosBuild,
    deadline: Date.now() + PRESUPUESTO_TRUCOS_MS,
    timeoutBuildMs: Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 300000,
    abrir: abrirPagina,
  });
}

function aplicarTrucos(registro, resultado) {
  if (!resultado) return;
  registro.trucos = resultado.registro;
  for (const aviso of resultado.registro?.avisos ?? []) {
    if (typeof aviso === 'string') registro.avisos.push(aviso);
  }
  if (resultado.texto) registro.resumen = `${registro.resumen} ${resultado.texto}`.trim();
  if (resultado.estado === 'fallo') registro.estado = 'fallo';
}

async function correrTrucosGente({ hoy }) {
  if (sinTrucosGente) return null;
  return ejecutarTrucosGente({ raiz: RAIZ, hoy });
}

async function correrMontajes({ hoy }) {
  if (sinMontajes) return null;
  try {
    return await ejecutarMontajes({ raiz: RAIZ, hoy });
  } catch (error) {
    return {
      registro: { avisos: [`Lo que monta la gente no ha terminado: ${error.message}`], estado: 'fallo' },
      estado: 'fallo',
      texto: 'Lo que monta la gente no ha terminado.',
    };
  }
}

async function correrComplementos({ hoy }) {
  if (sinComplementos) return null;
  try {
    return await ejecutarComplementos({ raiz: RAIZ, hoy });
  } catch (error) {
    return {
      registro: { avisos: [`Complementos no ha terminado: ${error.message}`], estado: 'fallo' },
      estado: 'fallo',
      texto: 'Complementos no ha terminado.',
    };
  }
}

function avisosDeParte(resultado, defecto) {
  if (!resultado?.avisoControl) return [];
  return [{
    fecha: fechaHoraMadrid(),
    nivel: resultado.avisoControl.nivel ?? 'ojo',
    texto: resultado.avisoControl.texto,
    slug: null,
    tipo: resultado.avisoControl.tipo ?? defecto,
    confirmado: false,
    fuente: resultado.avisoControl.fuente ?? null,
    cita: null,
  }];
}

function aplicarParte(registro, campo, resultado, defecto) {
  if (!resultado) return [];
  registro[campo] = resultado.registro;
  for (const aviso of resultado.registro?.avisos ?? []) {
    if (typeof aviso === 'string') registro.avisos.push(aviso);
  }
  if (resultado.texto) registro.resumen = `${registro.resumen} ${resultado.texto}`.trim();
  return avisosDeParte(resultado, defecto);
}

function aplicarTrucosGente(registro, resultado) {
  if (!resultado) return [];
  registro.trucos_gente = resultado.registro;
  for (const aviso of resultado.registro?.avisos ?? []) {
    if (typeof aviso === 'string') registro.avisos.push(aviso);
  }
  if (resultado.texto) registro.resumen = `${registro.resumen} ${resultado.texto}`.trim();
  if (resultado.estado === 'fallo') registro.estado = 'fallo';
  if (resultado.avisoControl) {
    return [{
      fecha: fechaHoraMadrid(),
      nivel: resultado.avisoControl.nivel ?? 'ojo',
      texto: resultado.avisoControl.texto,
      slug: null,
      tipo: resultado.avisoControl.tipo ?? 'trucos-gente',
      confirmado: false,
      fuente: resultado.avisoControl.fuente ?? null,
      cita: null,
    }];
  }
  return [];
}

function resumenDe({ fuentesRevisadas, cambios, borradores, maxDiario }) {
  const partes = [];
  if (fuentesRevisadas.length > 0) {
    partes.push(
      `Ha revisado ${fuentesRevisadas.length} ${fuentesRevisadas.length === 1 ? 'fuente' : 'fuentes'} de novedades`,
    );
  }
  if (cambios > 0) {
    partes.push(`ha detectado ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'} en las fichas`);
  }
  const inicio = partes.length ? `${partes.join(' y ')}.` : '';

  if (borradores > 0) {
    return `${inicio} Ha dejado ${borradores} ${borradores === 1 ? 'borrador' : 'borradores'}.`.trim();
  }
  if (maxDiario === 0) return `${inicio} No se han escrito borradores (modo de prueba).`.trim();
  return `${inicio} No había nada que mereciera la pena hoy.`.trim();
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[redactor] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  if (maxDiario > 0 && !process.env.DEEPSEEK_API_KEY) {
    console.error('[redactor] Falta el secreto DEEPSEEK_API_KEY. No se puede escribir.');
    return 1;
  }

  const hoy = hoyMadrid();
  const fuentes = await cargarFuentes(FICHERO_FUENTES);
  const ias = await leerIAsSimple();
  if (ias.length === 0) {
    console.error(`[redactor] No hay fichas en ${DIR_DATOS}.`);
    return 1;
  }

  const configuradas = ias.filter((ia) => {
    if (configDe(fuentes, ia.slug)) return true;
    console.warn(`[redactor] ${ia.nombre} (${ia.slug}) no está en fuentes.json; se salta.`);
    return false;
  });
  const seleccion = solo ? configuradas.filter((ia) => ia.slug === solo) : configuradas;
  if (seleccion.length === 0) {
    console.error(`[redactor] No hay IAs que revisar${solo ? ` (buscabas "${solo}")` : ''}.`);
    return 1;
  }

  const actuales = new Map(ias.map((ia) => [ia.slug, ia]));
  const citasActuales = await cargarCitas(ias);
  const usadas = await cargarUsadas({ fichero: FICHERO_USADAS, dirBorradores: DIR_BORRADORES });
  let borradoresHoy = contarBorradoresHoy(usadas, hoy);

  const registro = registroBase(hoy);

  if (maxDiario > 0 && borradoresHoy >= maxDiario) {
    registro.resumen = `Ya hay ${borradoresHoy} ${borradoresHoy === 1 ? 'borrador' : 'borradores'} de hoy; no se escribe ninguno más.`;
    registro.borradores = [];
    registro.estado = 'ok';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    if (!sinRobots && !solo && !process.env.REDACTOR_DATOS) {
      await escribirJson(FICHERO_SNAPSHOT, snapshotDe(actuales, citasActuales, hoy));
      registro.snapshot = { anterior: 'no se ha mirado (ya había 3)', guardado: true, fecha: hoy };
    } else {
      registro.snapshot = {
        anterior: solo ? 'no se guarda en pruebas con una sola IA' : null,
        guardado: false,
        fecha: hoy,
      };
    }
    const trucos = await correrTrucos({ hoy, ias, fuentes });
    aplicarTrucos(registro, trucos);
    const trucosGente = await correrTrucosGente({ hoy });
    const avisosGente = aplicarTrucosGente(registro, trucosGente);
    const montajes = await correrMontajes({ hoy });
    const avisosMontajes = aplicarParte(registro, 'montajes', montajes, 'montajes');
    const complementos = await correrComplementos({ hoy });
    const avisosComplementos = aplicarParte(registro, 'complementos', complementos, 'complementos');
    try {
      registro.guias = await generarGuias({ raiz: RAIZ, hoy, log: console.log });
      registro.avisos.push(...(registro.guias.avisos ?? []));
    } catch (error) {
      registro.guias = { generadas: [], omitidas: [], motivo: `error: ${error.message}` };
    }
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    if (actualizarPanel) {
      await actualizarControl(registro.resumen, registro.estado, [
        ...(trucos?.avisosControl ?? []),
        ...avisosGente,
        ...avisosMontajes,
        ...avisosComplementos,
      ]);
    }
    console.log(`[redactor] ${registro.resumen}`);
    return registro.estado === 'ok' ? 0 : 1;
  }

  let anteriores = new Map();
  let citasAnteriores = new Map();
  let origenAnterior = null;

  const snapshotCrudo = await leerJson(FICHERO_SNAPSHOT, null);
  if (snapshotCrudo) {
    const leido = leerSnapshot(snapshotCrudo);
    anteriores = leido.anteriores;
    citasAnteriores = leido.citas;
    origenAnterior = 'snapshot';
  } else if (!sinRobots && !process.env.REDACTOR_DATOS && process.env.REDACTOR_SIN_GIT !== '1') {
    const desdeGit = cargarAnterioresDesdeGit({ raiz: RAIZ, hoy });
    if (desdeGit) {
      anteriores = desdeGit.anteriores;
      citasAnteriores = desdeGit.citas;
      origenAnterior = `git:${String(desdeGit.ref).slice(0, 7)}`;
    }
  }

  let candidatosRobot = [];
  let avisosRobot = [];
  if (!sinRobots) {
    const cambios = detectarCambios({
      actuales,
      anteriores,
      citasActuales,
      citasAnteriores,
      ias: seleccion,
      fuentes,
      hoy,
    });
    candidatosRobot = cambios.candidatos;
    avisosRobot = cambios.avisos;
  }

  const fuentesRevisadas = [];
  const itemsExternos = [];
  const deadline = arranque + PRESUPUESTO_MS;

  for (const ia of seleccion) {
    if (Date.now() > deadline) {
      registro.avisos.push(`${ia.nombre}: no ha dado tiempo a revisarlo en esta pasada.`);
      break;
    }
    const cfg = configDe(fuentes, ia.slug);
    if (!cfg) continue;

    if (!sinRss) {
      console.log(`[redactor] RSS oficial de ${ia.nombre}`);
      const rss = await recolectarRss({ ia, cfg, hoy, deadline });
      itemsExternos.push(...rss.items);
      for (const f of rss.fuentes) fuentesRevisadas.push({ ia: ia.slug, nombre: ia.nombre, ...f });
    }

    if (!sinGithub && Date.now() <= deadline) {
      console.log(`[redactor] GitHub oficial de ${ia.nombre}`);
      const github = await recolectarGithub({
        ia,
        cfg,
        hoy,
        deadline,
        token: process.env.GITHUB_TOKEN,
      });
      itemsExternos.push(...github.items);
      for (const f of github.fuentes) fuentesRevisadas.push({ ia: ia.slug, nombre: ia.nombre, ...f });
    }
  }

  const todos = [...candidatosRobot, ...itemsExternos].filter(candidatoUtil);
  const vistos = new Set();
  const candidatos = todos.filter((c) => {
    if (vistos.has(c.claveDedupe)) return false;
    vistos.add(c.claveDedupe);
    return true;
  });
  const recientes = [
    ...recientesDeUsadas(usadas),
    ...(await cargarRecientes({ dirs: [path.join(RAIZ, 'data', 'novedades')] })),
  ];
  const priorizados = priorizarCandidatos({
    candidatos: ordenarCandidatos(candidatos),
    recientes,
    hoy,
  });
  const ordenados = priorizados.ordenados;
  for (const d of priorizados.descartados) {
    registro.descartados.push({
      ia: d.candidato.slug,
      titulo: d.candidato.titulo,
      origen: d.candidato.origen,
      tipo: d.candidato.tipo,
      motivo: d.motivo,
    });
  }

  registro.fuentes_revisadas = fuentesRevisadas;
  registro.cambios_detectados = candidatosRobot.map((c) => ({
    ia: c.slug,
    nombre: c.nombre,
    tipo: c.tipo,
    titulo: c.titulo,
    clave: c.claveDedupe,
  }));
  registro.candidatos = ordenados.length;
  registro.avisos.push(...avisosRobot);

  let falloTransitorio = false;
  let intentos = 0;

  for (const candidato of ordenados) {
    if (borradoresHoy >= maxDiario) break;
    if (intentos >= INTENTOS_MAX) {
      registro.avisos.push('Se han probado bastantes candidatos; el resto queda para la próxima pasada.');
      break;
    }
    if (estaUsada(candidato, usadas)) {
      registro.descartados.push({
        ia: candidato.slug,
        titulo: candidato.titulo,
        origen: candidato.origen,
        tipo: candidato.tipo,
        motivo: 'ya se había usado antes',
      });
      continue;
    }

    // Si el producto ya tiene novedad en los últimos 14 días, no se escribe
    // otra: se añade una actualización a la existente. La línea usa el resumen
    // en castellano que escribe el Redactor (el título de la fuente suele venir
    // en inglés), así que primero se redacta y luego se decide.
    const yaTieneNovedad = await buscarNovedadDelProducto({
      raiz: RAIZ,
      titulo: candidato.titulo,
      texto: candidato.textoFuente,
      hoy,
      dias: 14,
    });

    intentos += 1;
    console.log(`  → ${candidato.origen} ${candidato.nombre} [${candidato.tipo}] ${candidato.titulo}`);

    // Novedades de Google: si su centro de ayuda ya permitido explica la
    // función, se lee como segunda fuente (siempre respetando robots.txt).
    let candidatoRedaccion = candidato;
    let ayudaGoogle = null;
    try {
      const google = await ampliarConAyudaGoogle({
        candidato,
        cfg: configDe(fuentes, candidato.slug),
        abrir: abrirPagina,
      });
      candidatoRedaccion = google.candidato;
      ayudaGoogle = google.ayuda ?? null;
      if (ayudaGoogle) {
        console.log(
          `  ayuda oficial de Google: ${ayudaGoogle.url} «${ayudaGoogle.titulo}» (${ayudaGoogle.motivo}; ${ayudaGoogle.palabras} palabras)`,
        );
      }
    } catch {
      candidatoRedaccion = candidato;
      ayudaGoogle = null;
    }

    let contextoTokenTapas = null;
    try {
      contextoTokenTapas = await construirContextoTokenTapas({
        raiz: RAIZ,
        candidato: candidatoRedaccion,
        hoy,
      });
    } catch {
      contextoTokenTapas = null;
    }

    let resultado;
    try {
      resultado = await redactarNovedad({ candidato: candidatoRedaccion, hoy, contextoTokenTapas });
    } catch (error) {
      resultado = { ok: false, transitorio: true, motivo: `Error inesperado: ${error.message}` };
    }

    if (!resultado.ok) {
      registro.descartados.push({
        ia: candidato.slug,
        titulo: candidato.titulo,
        origen: candidato.origen,
        tipo: candidato.tipo,
        motivo: resultado.motivo,
      });
      console.log(`  descartado: ${resultado.motivo}`);
      if (resultado.transitorio && candidato.origen === 'robot') falloTransitorio = true;
      continue;
    }

    if (yaTieneNovedad) {
      const cambio = await agregarActualizacion({
        ruta: yaTieneNovedad.ruta,
        fecha: hoy,
        texto: resultado.resumen,
        url: candidato.urls?.[0] ?? null,
      });
      const calidad = await reevaluarNovedad({
        raiz: RAIZ,
        ruta: yaTieneNovedad.ruta,
        archivo: path.basename(yaTieneNovedad.ruta),
        hoy,
      });
      registro.actualizaciones.push({
        archivo: path.basename(yaTieneNovedad.ruta),
        titulo: yaTieneNovedad.titulo,
        fuente: candidato.urls?.[0] ?? null,
        linea: cambio?.linea ?? null,
        indexar: calidad?.indexar ?? null,
      });
      anadirUsada(usadas, {
        candidato,
        resultado: { titulo: resultado.titulo ?? candidato.titulo, tipo: 'actualizacion' },
        escrito: { archivo: path.basename(yaTieneNovedad.ruta) },
        hoy,
      });
      await guardarUsadas(FICHERO_USADAS, usadas);
      console.log(`  actualización: ${path.basename(yaTieneNovedad.ruta)} (${calidad?.indexar === false ? 'no indexar' : 'indexar'})`);
      continue;
    }

    const escrito = await escribirBorrador({
      candidato: candidatoRedaccion,
      resultado,
      hoy,
      dir: DIR_BORRADORES,
      contextoTokenTapas,
    });

    borradoresHoy += 1;
    anadirUsada(usadas, { candidato: candidatoRedaccion, resultado, escrito, hoy });
    await guardarUsadas(FICHERO_USADAS, usadas);

    registro.borradores.push({
      archivo: escrito.archivo,
      archivo_citas: escrito.archivoCitas,
      titulo: resultado.titulo,
      ia: candidato.slug,
      nombre: candidato.nombre,
      tipo: resultado.tipo,
      fuentes: candidatoRedaccion.urls,
      citas: resultado.citas.length,
      cifras_en_citas: resultado.comprobacion.cifras_en_citas === true,
      ayuda_google: ayudaGoogle,
    });
    console.log(`  borrador: ${escrito.archivo}`);
  }

  const trucos = await correrTrucos({ hoy, ias, fuentes });
  const trucosGente = await correrTrucosGente({ hoy });
  const avisosGente = aplicarTrucosGente(registro, trucosGente);
  const montajes = await correrMontajes({ hoy });
  const avisosMontajes = aplicarParte(registro, 'montajes', montajes, 'montajes');
  const complementos = await correrComplementos({ hoy });
  const avisosComplementos = aplicarParte(registro, 'complementos', complementos, 'complementos');
  try {
    registro.guias = await generarGuias({ raiz: RAIZ, hoy, log: console.log });
    registro.avisos.push(...(registro.guias.avisos ?? []));
  } catch (error) {
    registro.guias = { generadas: [], omitidas: [], motivo: `error: ${error.message}` };
  }

  const fuentesOk = fuentesRevisadas.filter((f) => f.ok).length;
  const totalFuentes = fuentesRevisadas.length;
  let estado = 'ok';
  if (falloTransitorio && registro.borradores.length === 0) estado = 'fallo';
  else if (totalFuentes > 0 && fuentesOk === 0 && candidatosRobot.length === 0) estado = 'fallo';
  if (trucos?.estado === 'fallo') estado = 'fallo';

  let snapshotGuardado = false;
  if (!sinRobots && !falloTransitorio && !solo && !process.env.REDACTOR_DATOS) {
    await escribirJson(FICHERO_SNAPSHOT, snapshotDe(actuales, citasActuales, hoy));
    snapshotGuardado = true;
  }

  registro.snapshot = {
    anterior: origenAnterior,
    guardado: snapshotGuardado,
    fecha: hoy,
  };
  registro.estado = estado;
  registro.resumen = resumenDe({
    fuentesRevisadas,
    cambios: candidatosRobot.length,
    borradores: registro.borradores.length,
    maxDiario,
  });
  aplicarTrucos(registro, trucos);
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);

  await escribirJson(FICHERO_REGISTRO, registro);
  if (actualizarPanel) {
    await actualizarControl(registro.resumen, registro.estado, [
      ...(trucos?.avisosControl ?? []),
      ...avisosGente,
      ...avisosMontajes,
      ...avisosComplementos,
    ]);
  }

  console.log(`[redactor] ${registro.resumen} (${registro.duracion_seg} s)`);
  if (registro.descartados.length > 0) {
    console.log('[redactor] Descartados:');
    for (const d of registro.descartados.slice(0, 8)) {
      console.log(`  - ${d.nombre ?? d.ia ?? '?'} [${d.tipo ?? '?'}]: ${d.motivo}`);
    }
  }

  return registro.estado === 'ok' ? 0 : 1;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[redactor] Error grave:', error);
    process.exitCode = 1;
  });

