import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarPagina, cerrarNavegador } from '../explorador/lib/paginas.mjs';
import {
  claveURL,
  escribirJson,
  existe,
  fechaHoraMadrid,
  hash,
  hoyMadrid,
  leerJson,
  mezclarAvisos,
  proximaEjecucion,
} from './lib/comun.mjs';
import { parsearBorrador, revisarBorrador } from './lib/revisar.mjs';
import { revisarGuia } from './lib/guias.mjs';
import { avisosDeTematicas, revisarTematicasArchivo } from './lib/tematicas.mjs';
import { avisosDeTrucosGente, revisarTrucosGenteArchivo } from './lib/trucos-gente.mjs';
import { avisosDeMontajes, revisarMontajesArchivo } from './lib/montajes.mjs';
import { avisosDeComplementos, revisarComplementosArchivo } from './lib/complementos.mjs';
import { cargarRecientes, motivoRepetida } from '../redactor/lib/repetidas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_BORRADORES = process.env.REVISOR_BORRADORES
  ? path.resolve(process.env.REVISOR_BORRADORES)
  : path.join(RAIZ, 'agentes', 'borradores', 'novedades');
const DIR_GUIAS = process.env.REVISOR_GUIAS
  ? path.resolve(process.env.REVISOR_GUIAS)
  : path.join(RAIZ, 'agentes', 'borradores', 'guias');
const DIR_ESTADO_GUIAS = path.join(AQUI, 'estado', 'guias');
const DIR_RESULTADOS = path.join(RAIZ, 'data', 'resultados');
const DIR_ESTADO = process.env.REVISOR_ESTADO
  ? path.resolve(process.env.REVISOR_ESTADO)
  : path.join(AQUI, 'estado');
const FICHERO_REGISTRO = process.env.REVISOR_REGISTRO
  ? path.resolve(process.env.REVISOR_REGISTRO)
  : path.join(RAIZ, 'agentes', 'registro', 'revisor.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_FUENTES_EXPLORADOR = path.join(RAIZ, 'agentes', 'explorador', 'fuentes.json');
const FICHERO_FUENTES_REDACTOR = path.join(RAIZ, 'agentes', 'redactor', 'fuentes.json');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function listarMd(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  } catch {
    return [];
  }
}

async function leerTexto(ruta) {
  try {
    return await readFile(ruta, 'utf8');
  } catch {
    return null;
  }
}

const cache = new Map();
let ultimoAcceso = 0;

async function abrir(url) {
  const clave = claveURL(url);
  if (cache.has(clave)) return cache.get(clave);
  const desde = Date.now() - ultimoAcceso;
  if (desde < 1500) await esperar(1500 - desde);
  console.log(`  → ${url}`);
  const resultado = await cargarPagina(url);
  ultimoAcceso = Date.now();
  cache.set(clave, resultado);
  return resultado;
}

function registroBase(hoy, solo) {
  return {
    agente: 'revisor',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: solo
      ? `manual (${solo})`
      : process.env.GITHUB_ACTIONS
        ? 'programado (tras el Redactor)'
        : 'local',
    revisados: [],
    aprobados: 0,
    rechazados: 0,
    guias_revisadas: 0,
    guias_aprobadas: 0,
    guias_rechazadas: 0,
    tematicas: null,
    trucos_gente: null,
    montajes: null,
    complementos: null,
    instrucciones: 0,
    segunda_opinion: { disponibles: 0, rechazos: 0, no_disponible: 0 },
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
    id: 'revisor',
    nombre: 'Revisor',
    que: 'Comprueba con código cada borrador del Redactor (citas, cifras, fuente oficial, copias y seguridad) y pide una segunda opinión a DeepSeek, que solo puede rechazar.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(6),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'revisor');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }

  await escribirJson(FICHERO_CONTROL, lista);
}

function avisosDeRevision(registro, fecha) {
  const avisos = [];
  for (const r of registro.revisados) {
    const titulo = r.titulo || r.archivo;
    if (r.estado === 'aprobado') {
      avisos.push({
        fecha,
        nivel: 'info',
        texto: `Revisor: aprobado «${titulo}».`,
        slug: r.ia ?? null,
        tipo: 'revision',
        confirmado: true,
        fuente: r.fuente ?? null,
        cita: null,
      });
    } else {
      avisos.push({
        fecha,
        nivel: 'ojo',
        texto: `Revisor: rechazado «${titulo}»: ${r.motivos.slice(0, 2).join('; ')}`,
        slug: r.ia ?? null,
        tipo: r.instrucciones ? 'instrucciones' : 'revision',
        confirmado: true,
        fuente: r.fuente ?? null,
        cita: r.instrucciones ?? null,
      });
    }
  }
  return avisos;
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[revisor] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const args = process.argv.slice(2);
  const sinMontajes = args.includes('--sin-montajes') || process.env.REVISOR_SIN_MONTAJES === '1';
  const sinComplementos = args.includes('--sin-complementos') || process.env.REVISOR_SIN_COMPLEMENTOS === '1';
  const solo = (process.env.REVISOR_SOLO ?? process.env.IA_SOLO ?? '').trim();
  const fuentesExplorador = (await leerJson(FICHERO_FUENTES_EXPLORADOR, {})) ?? {};
  const fuentesRedactor = (await leerJson(FICHERO_FUENTES_REDACTOR, {})) ?? {};

  const iasValidas = [];
  try {
    for (const fichero of await readdir(DIR_DATOS)) {
      if (!fichero.endsWith('.json')) continue;
      const ia = await leerJson(path.join(DIR_DATOS, fichero), null);
      if (ia?.slug) iasValidas.push(ia.slug);
    }
  } catch {
    /* sin fichas no se puede comprobar el slug */
  }

  let ficheros = await listarMd(DIR_BORRADORES);
  if (solo) {
    ficheros = ficheros.filter((f) => f.includes(solo));
  }

  // Novedades publicadas y borradores de los últimos días, para rechazar una
  // novedad repetida del mismo producto o modelo.
  const recientes = await cargarRecientes({
    dirs: [path.join(RAIZ, 'data', 'novedades'), DIR_BORRADORES],
  });

  const registro = registroBase(hoy, solo);
  const pendientes = [];

  for (const fichero of ficheros) {
    const base = path.basename(fichero, '.md');
    const rutaMd = path.join(DIR_BORRADORES, fichero);
    const rutaJson = path.join(DIR_BORRADORES, `${base}.json`);
    const crudo = await leerTexto(rutaMd);
    if (crudo === null) continue;
    const crudoJson = (await leerTexto(rutaJson)) ?? '';
    const huella = hash(`${crudo}\n${crudoJson}`);

    const anterior = await leerJson(path.join(DIR_ESTADO, `${base}.json`), null);
    if (anterior?.hash === huella && anterior?.estado) continue;
    pendientes.push({ base, rutaMd, rutaJson, crudo, crudoJson, huella });
  }

  console.log(`[revisor] ${pendientes.length} ${pendientes.length === 1 ? 'borrador nuevo' : 'borradores nuevos'} de ${ficheros.length}.`);

  for (const pendiente of pendientes) {
    const { base, crudo, crudoJson, huella } = pendiente;
    let citasJson = null;
    try {
      citasJson = crudoJson ? JSON.parse(crudoJson.replace(/^\uFEFF/, '')) : null;
    } catch {
      citasJson = null;
    }

    const parsed = parsearBorrador(crudo);
    const ia = parsed?.datos?.ia ? String(parsed.datos.ia) : null;
    const titulo = parsed?.datos?.titulo ? String(parsed.datos.titulo) : base;
    const fuente = Array.isArray(parsed?.datos?.fuentes) ? parsed.datos.fuentes[0] ?? null : null;

    console.log(`[revisor] ${base}`);
    const motivoDuplicada = motivoRepetida({
      titulo,
      texto: parsed?.datos?.resumen ?? '',
      hoy,
      recientes,
      exceptoArchivo: `${base}.md`,
      dias: 14,
    });
    let resultado;
    if (motivoDuplicada) {
      console.log(`  ${motivoDuplicada}`);
      resultado = {
        estado: 'rechazado',
        motivos: [motivoDuplicada],
        comprobacion: {},
        segunda_opinion: null,
        instrucciones: null,
        datos: parsed?.datos ?? {},
        citas: [],
      };
    } else {
      try {
        resultado = await revisarBorrador({
          crudo,
          citasJson,
          companionCrudo: crudoJson,
          hoy,
          abrir,
          fuentesExplorador,
          fuentesRedactor,
          iasValidas,
        });
      } catch (error) {
        resultado = {
          estado: 'rechazado',
          motivos: [`error inesperado al revisar: ${error.message}`],
          comprobacion: {},
          segunda_opinion: null,
          instrucciones: null,
          datos: parsed?.datos ?? {},
          citas: [],
        };
      }
    }

    const revision = {
      agente: 'revisor',
      version: 1,
      archivo: `${base}.md`,
      archivo_citas: `${base}.json`,
      hash: huella,
      revisado: fechaHoraMadrid(),
      estado: resultado.estado,
      motivos: resultado.motivos,
      comprobacion: resultado.comprobacion,
      segunda_opinion: resultado.segunda_opinion,
      instrucciones: resultado.instrucciones ?? null,
      titulo,
      ia,
    };
    await escribirJson(path.join(DIR_ESTADO, `${base}.json`), revision);

    registro.revisados.push({
      archivo: `${base}.md`,
      titulo,
      ia,
      fuente,
      estado: resultado.estado,
      motivos: resultado.motivos,
      instrucciones: revision.instrucciones,
      segunda_opinion: resultado.segunda_opinion?.disponible ? (resultado.segunda_opinion.rechaza ? 'rechaza' : 'acepta') : 'no disponible',
    });

    if (resultado.estado === 'aprobado') registro.aprobados += 1;
    else registro.rechazados += 1;

    if (revision.instrucciones) registro.instrucciones += 1;
    const opinion = resultado.segunda_opinion;
    if (opinion?.disponible) {
      registro.segunda_opinion.disponibles += 1;
      if (opinion.rechaza) registro.segunda_opinion.rechazos += 1;
    } else if (opinion) {
      registro.segunda_opinion.no_disponible += 1;
    }

    const detalle = resultado.motivos.length ? ` — ${resultado.motivos.slice(0, 2).join('; ')}` : '';
    console.log(`  ${resultado.estado}${detalle}`);
  }

  let guiasPendientes = [];
  try {
    guiasPendientes = (await readdir(DIR_GUIAS)).filter((f) => f.endsWith('.json')).sort();
  } catch {
    guiasPendientes = [];
  }
  if (solo) guiasPendientes = guiasPendientes.filter((f) => f.includes(solo));

  for (const fichero of guiasPendientes) {
    const ruta = path.join(DIR_GUIAS, fichero);
    const crudo = await readFile(ruta, 'utf8').catch(() => null);
    if (crudo === null) continue;
    const huella = hash(crudo);
    const anterior = await leerJson(path.join(DIR_ESTADO_GUIAS, fichero), null);
    if (anterior?.hash === huella && anterior?.estado) continue;

    const guia = await leerJson(ruta, null);
    const tarea = guia?.tarea ?? path.basename(fichero, '.json');
    const resultado = await leerJson(path.join(DIR_RESULTADOS, `${tarea}.json`), null);
    console.log(`[revisor] guía ${tarea}`);
    const revision = revisarGuia({ guia, resultado, hoy });
    const estado = {
      agente: 'revisor',
      version: 1,
      archivo: fichero,
      hash: huella,
      revisado: fechaHoraMadrid(),
      tarea,
      estado: revision.estado,
      motivos: revision.motivos,
      comprobacion: revision.comprobacion,
    };
    await escribirJson(path.join(DIR_ESTADO_GUIAS, fichero), estado);
    registro.guias_revisadas += 1;
    if (revision.estado === 'aprobado') registro.guias_aprobadas += 1;
    else registro.guias_rechazadas += 1;
    console.log(`  guía ${revision.estado}${revision.motivos.length ? ` — ${revision.motivos.slice(0, 2).join('; ')}` : ''}`);
  }

  const avisosExtra = [];

  let tematicasRev = null;
  try {
    tematicasRev = await revisarTematicasArchivo({ raiz: RAIZ, hoy });
  } catch (error) {
    tematicasRev = { estado: 'rechazado', motivos: [`error inesperado al revisar Por temática: ${error.message}`] };
  }
  registro.tematicas = tematicasRev
    ? {
        estado: tematicasRev.estado,
        saltado: tematicasRev.saltado === true,
        motivos: tematicasRev.motivos ?? [],
        comprobacion: tematicasRev.comprobacion ?? null,
        aprobadas: tematicasRev.aprobadas ?? null,
        dias_altas_rechazadas: tematicasRev.dias_altas_rechazadas ?? 0,
      }
    : null;
  avisosExtra.push(...avisosDeTematicas(tematicasRev, fechaHoraMadrid()));

  let trucosGenteRev = null;
  try {
    trucosGenteRev = await revisarTrucosGenteArchivo({ raiz: RAIZ, hoy });
  } catch (error) {
    trucosGenteRev = { estado: 'rechazado', motivos: [`error inesperado al revisar Trucos de la gente: ${error.message}`] };
  }
  registro.trucos_gente = trucosGenteRev
    ? {
        estado: trucosGenteRev.estado,
        saltado: trucosGenteRev.saltado === true,
        motivos: trucosGenteRev.motivos ?? [],
        comprobacion: trucosGenteRev.comprobacion ?? null,
      }
    : null;
  avisosExtra.push(...avisosDeTrucosGente(trucosGenteRev, fechaHoraMadrid()));

  let montajesRev = null;
  if (!sinMontajes) {
    try {
      montajesRev = await revisarMontajesArchivo({ raiz: RAIZ, hoy });
    } catch (error) {
      montajesRev = { estado: 'rechazado', motivos: [`error inesperado al revisar Lo que monta la gente: ${error.message}`] };
    }
  }
  registro.montajes = montajesRev
    ? {
        estado: montajesRev.estado,
        saltado: montajesRev.saltado === true,
        motivos: montajesRev.motivos ?? [],
        comprobacion: montajesRev.comprobacion ?? null,
      }
    : null;
  avisosExtra.push(...avisosDeMontajes(montajesRev, fechaHoraMadrid()));

  let complementosRev = null;
  if (!sinComplementos) {
    try {
      complementosRev = await revisarComplementosArchivo({ raiz: RAIZ, hoy });
    } catch (error) {
      complementosRev = { estado: 'rechazado', motivos: [`error inesperado al revisar Complementos: ${error.message}`] };
    }
  }
  registro.complementos = complementosRev
    ? {
        estado: complementosRev.estado,
        saltado: complementosRev.saltado === true,
        motivos: complementosRev.motivos ?? [],
        comprobacion: complementosRev.comprobacion ?? null,
      }
    : null;
  avisosExtra.push(...avisosDeComplementos(complementosRev, fechaHoraMadrid()));

  if (registro.revisados.length === 0) {
    registro.resumen = pendientes.length === 0
      ? (registro.guias_revisadas > 0
          ? `No había borradores nuevos. Guías: ${registro.guias_aprobadas} aprobadas y ${registro.guias_rechazadas} rechazadas.`
          : 'No había borradores nuevos que revisar.')
      : 'No se ha podido revisar ningún borrador.';
  } else {
    const seg = registro.segunda_opinion;
    const guias = registro.guias_revisadas > 0
      ? ` Guías: ${registro.guias_aprobadas} aprobadas y ${registro.guias_rechazadas} rechazadas.`
      : '';
    registro.resumen = `Ha revisado ${registro.revisados.length} ${registro.revisados.length === 1 ? 'borrador' : 'borradores'}: ${registro.aprobados} aprobados, ${registro.rechazados} rechazados. Segunda opinión: ${seg.rechazos} rechazos de ${seg.disponibles} consultas${seg.no_disponible ? `, ${seg.no_disponible} sin respuesta` : ''}.${guias}`;
  }

  const extras = [];
  if (tematicasRev && tematicasRev.estado !== 'sin-propuesta' && tematicasRev.saltado !== true) {
    extras.push(`Por temática: ${tematicasRev.estado}`);
  }
  if (trucosGenteRev && trucosGenteRev.estado !== 'sin-propuesta' && trucosGenteRev.saltado !== true) {
    extras.push(`Trucos de la gente: ${trucosGenteRev.estado}`);
  }
  if (montajesRev && montajesRev.estado !== 'sin-propuesta' && montajesRev.saltado !== true) {
    extras.push(`Lo que monta la gente: ${montajesRev.estado}`);
  }
  if (complementosRev && complementosRev.estado !== 'sin-propuesta' && complementosRev.saltado !== true) {
    extras.push(`Complementos: ${complementosRev.estado}`);
  }
  if (extras.length > 0) registro.resumen = `${registro.resumen} ${extras.join('. ')}.`.trim();

  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, registro.estado, [
    ...avisosDeRevision(registro, fechaHoraMadrid()),
    ...avisosExtra,
  ]);

  console.log(`[revisor] ${registro.resumen} (${registro.duracion_seg} s)`);
  return registro.estado === 'ok' ? 0 : 1;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[revisor] Error grave:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cerrarNavegador();
  });
