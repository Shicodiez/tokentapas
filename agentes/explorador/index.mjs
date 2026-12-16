import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { consumirAvisos } from '../comun/red.mjs';
import {
  avisoDeRed,
  escribirJson,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  mezclarAvisos,
  normalizar,
} from '../comun/util.mjs';
import { esDespertador, escribirMarca } from '../comun/marcas.mjs';
import { mejorGlobal, modelosEmpresaPorTarea, orgsDe } from '../comun/empresa.mjs';
import { descargarLmarena, modelosLmarena } from './lib/lmarena.mjs';
import { descargarEpoch } from './lib/epoch.mjs';
import { descargarOpenrouter } from './lib/openrouter.mjs';
import { descargarModelsdev } from './lib/modelsdev.mjs';
import { emparejarModelsdev, normalizarModelo } from './lib/planes.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');
const DIR_BANDEJA = path.join(RAIZ, 'agentes', 'bandeja');
const DIR_REGISTRO = path.join(RAIZ, 'agentes', 'registro');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_FUENTES = path.join(AQUI, 'fuentes.json');
const FICHERO_TAREAS = path.join(RAIZ, 'agentes', 'tareas.json');
const FICHERO_EQUIV = path.join(RAIZ, 'agentes', 'equivalencias.json');



async function cargarIAs() {
  const ficheros = (await readdir(DIR_DATOS)).filter((f) => f.endsWith('.json'));
  const ias = [];
  for (const fichero of ficheros) {
    const ia = await leerJson(path.join(DIR_DATOS, fichero), null);
    if (ia?.slug) ias.push(ia);
  }
  return ias.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
}

async function leerTareas() {
  const datos = await leerJson(FICHERO_TAREAS, null);
  if (!datos || !Array.isArray(datos.tareas)) throw new Error('falta agentes/tareas.json o no tiene la lista de tareas');
  return datos;
}

function resumenFuentes({ lmarena, epoch, openrouter, modelsdev, apps }) {
  const partes = [];
  if (lmarena?.ok) partes.push(`LMArena ${Object.keys(lmarena.categorias).length} categorías`);
  else partes.push('LMArena sin datos');
  if (epoch?.ok) partes.push(`Epoch ${Object.keys(epoch.benchmarks).length} pruebas`);
  else partes.push('Epoch sin datos');
  if (openrouter?.ok) partes.push(`OpenRouter ${openrouter.modelos.length} modelos`);
  else partes.push(openrouter?.saltada ? 'OpenRouter saltada' : 'OpenRouter sin datos');
  if (modelsdev?.ok) partes.push(`models.dev ${Object.keys(modelsdev.modelos).length} modelos`);
  partes.push(`${apps.length} IAs revisadas`);
  return `${partes.join(', ')}.`;
}

async function guardarBandeja(salida, ia) {
  await escribirJson(path.join(DIR_BANDEJA, `${ia.slug}.json`), {
    slug: ia.slug,
    nombre: ia.nombre,
    empresa: ia.empresa,
    web: ia.web,
    orden: ia.orden,
    verificado: false,
    automatico: salida.automatico,
    _meta: {
      agente: 'explorador',
      version: 3,
      revisado: new Date().toISOString(),
      fecha: salida.actualizado,
      avisos: salida.avisos,
    },
  });
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[explorador] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const solo = String(process.env.IA_SOLO ?? '').trim();
  const programado = process.env.GITHUB_EVENT_NAME === 'schedule' || esDespertador(process.env.TOKENTAPAS_ORIGEN);
  const horaMadrid = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (!solo && programado && horaMadrid < 6) {
    console.log(`[explorador] Son las ${horaMadrid}:xx en Madrid; todavía no toca (06:10). La pasada de las 04:10 UTC es solo para el horario de verano.`);
    return 0;
  }
  const registroPrevio = await leerJson(path.join(DIR_REGISTRO, 'explorador.json'), null);
  if (!solo && programado && registroPrevio?.fecha_dia === hoy && registroPrevio?.modo === 'programado') {
    console.log(`[explorador] Ya se hizo la pasada programada de hoy (${hoy}). La segunda hora de respaldo no hace nada.`);
    return 0;
  }

  const fuentes = await leerJson(FICHERO_FUENTES, null);
  if (!fuentes?.apps) throw new Error('agentes/explorador/fuentes.json no tiene la sección apps');
  const equivalencias = await leerJson(FICHERO_EQUIV, {});
  const { tareas } = await leerTareas();
  const todas = await cargarIAs();
  const ias = solo ? todas.filter((ia) => ia.slug === solo) : todas;
  if (ias.length === 0) throw new Error(solo ? `no existe la ficha ${solo}` : 'no hay fichas en data/ias');

  await escribirJson(path.join(DIR_BANDEJA, '_tareas.json'), {
    generado: new Date().toISOString(),
    version: tareas.version ?? 1,
    tareas: tareas.tareas ?? tareas,
  });

  const avisos = [];
  const registro = {
    agente: 'explorador',
    version: 2,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: programado ? 'programado' : process.env.GITHUB_ACTIONS ? 'manual' : 'local',
    fuentes: {},
    apps: [],
    fallos: [],
    avisos: [],
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
  };

  console.log('[explorador] LMArena');
  const lmarena = await descargarLmarena({ tareas: tareas.tareas ?? tareas });
  for (const a of lmarena.avisos ?? []) {
    const texto = typeof a === 'string' ? a.trim() : '';
    if (!texto) continue;
    registro.avisos.push(/^LMArena\b/i.test(texto) ? texto : `LMArena: ${texto}`);
  }
  if (!lmarena.ok) {
    const motivo =
      String(lmarena.motivo ?? '').trim() ||
      (lmarena.licencia_cambiada
        ? `la licencia de LMArena ya no es CC BY 4.0 (ahora: ${lmarena.licencia ?? 'desconocida'})`
        : 'Hugging Face no ha devuelto datos de LMArena.');
    registro.fallos.push({ fuente: 'lmarena', motivo });
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: `LMArena: ${motivo}`,
      slug: null,
      tipo: lmarena.licencia_cambiada ? 'licencia' : 'fuente',
      confirmado: false,
      fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
      cita: null,
    });
  } else {
    await escribirJson(path.join(DIR_BANDEJA, '_lmarena.json'), lmarena);
  }
  const modelos = lmarena.ok ? modelosLmarena(lmarena.categorias) : [];

  console.log('[explorador] Epoch AI');
  const epoch = await descargarEpoch();
  if (!epoch.ok) {
    registro.fallos.push({ fuente: 'epoch', motivo: epoch.motivo });
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: `Epoch AI: ${epoch.motivo}`,
      slug: null,
      tipo: 'licencia',
      confirmado: false,
      fuente: 'https://epoch.ai/data',
      cita: null,
    });
  } else {
    await escribirJson(path.join(DIR_BANDEJA, '_epoch.json'), epoch);
  }

  console.log('[explorador] OpenRouter');
  const openrouter = await descargarOpenrouter({ limite: fuentes.openrouter?.limite ?? 50 });
  if (openrouter.ok) {
    await escribirJson(path.join(DIR_BANDEJA, '_openrouter.json'), openrouter);
  } else {
    registro.avisos.push(`OpenRouter: ${openrouter.motivo}`);
    if (!openrouter.saltada) {
      registro.fallos.push({ fuente: 'openrouter', motivo: openrouter.motivo });
    }
  }

  const proveedores = new Set();
  for (const cfg of Object.values(equivalencias.apps ?? {})) {
    for (const p of cfg?.modelsdev_providers ?? []) proveedores.add(p);
  }
  console.log('[explorador] models.dev');
  const modelsdevCompleto = await descargarModelsdev({ proveedores: [...proveedores] });
  if (!modelsdevCompleto.ok) {
    registro.fallos.push({ fuente: 'modelsdev', motivo: modelsdevCompleto.motivo });
  }

  const idsModelsdev = new Set();
  const appsSalida = [];

  for (const ia of ias) {
    const cfg = fuentes.apps?.[ia.slug] ?? {};
    const salida = {
      slug: ia.slug,
      nombre: ia.nombre,
      empresa: ia.empresa,
      web: ia.web,
      orden: ia.orden,
      actualizado: hoy,
      automatico: cfg.automatico !== false,
      mejor: [],
      avisos: [],
    };

    if (salida.automatico === false) {
      salida.avisos.push('Se rellena a mano: los robots no tocan esta app.');
    } else if (!cfg.feeds?.length) {
      salida.avisos.push(cfg.por_confirmar ?? 'No hay RSS/Atom oficial; el modelo se saca del ranking de su compañía.');
    }

    appsSalida.push(salida);
    await guardarBandeja(salida, ia);

    registro.apps.push({
      slug: ia.slug,
      nombre: ia.nombre,
      mejor: 0,
      avisos: salida.avisos.length,
    });
  }

  const orgPorModelo = new Map(modelos.map((m) => [normalizar(m.modelo), m.organizacion]));
  const appDeModelo = (nombre) => {
    const org = orgPorModelo.get(normalizar(nombre));
    if (!org) return null;
    const orgN = normalizar(org);
    for (const [slug, cfg] of Object.entries(equivalencias.apps ?? {})) {
      if (orgsDe(cfg).has(orgN)) return slug;
    }
    return null;
  };

  const nombresCandidatos = new Set();
  for (const ia of ias) {
    const entradas = Array.isArray(ia.modelos?.mejor) ? ia.modelos.mejor : [];
    for (const entrada of entradas) {
      if (entrada?.nombre) nombresCandidatos.add(entrada.nombre);
    }
  }
  for (const nombre of modelosEmpresaPorTarea({
    lmarena,
    tareas: tareas.tareas ?? tareas,
    equivalencias,
  })) {
    nombresCandidatos.add(nombre);
  }
  for (const cfg of Object.values(equivalencias.apps ?? {})) {
    if (cfg?.pagando_auto === false) continue;
    const mejor = mejorGlobal({ lmarena, orgs: orgsDe(cfg) });
    if (mejor) nombresCandidatos.add(mejor.modelo);
  }

  const indiceModelsdev = {};
  if (modelsdevCompleto.ok) {
    for (const nombre of nombresCandidatos) {
      const md = emparejarModelsdev({
        nombre,
        app: appDeModelo(nombre),
        equivalencias,
        datos: modelsdevCompleto,
      });
      if (md.ok) {
        idsModelsdev.add(md.id);
        indiceModelsdev[normalizar(nombre)] = md.id;
      } else {
        registro.avisos.push(`models.dev: ${md.motivo}`);
      }
    }
  }

  const modelsdev = {
    ...modelsdevCompleto,
    indice: indiceModelsdev,
    modelos: Object.fromEntries(
      Object.entries(modelsdevCompleto.modelos ?? {}).filter(([id]) => idsModelsdev.has(id)),
    ),
  };
  if (modelsdev.ok) {
    await escribirJson(path.join(DIR_BANDEJA, '_modelsdev.json'), modelsdev);
  }

  for (const aviso of consumirAvisos()) {
    avisos.push(avisoDeRed(aviso));
    registro.avisos.push(aviso.motivo);
  }

  const algoOk = Boolean(lmarena.ok || epoch.ok || openrouter.ok || modelsdev.ok);
  registro.estado = algoOk ? 'ok' : 'fallo';
  registro.resumen = resumenFuentes({
    lmarena,
    epoch,
    openrouter,
    modelsdev,
    apps: appsSalida,
  });
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);

  await escribirJson(path.join(DIR_REGISTRO, 'explorador.json'), registro);
  await actualizarControl(registro.resumen, registro.estado, avisos);
  if (!solo && registro.estado === 'ok') {
    await escribirMarca(RAIZ, 'explorador-ok', {
      fecha: hoy,
      ejecutado: true,
      modo: registro.modo,
      resumen: registro.resumen,
    });
  }

  console.log(`[explorador] ${registro.resumen} (${registro.duracion_seg} s)`);
  for (const aviso of avisos.slice(-10)) console.log(`  aviso: ${aviso.texto}`);
  return registro.estado === 'ok' ? 0 : 1;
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
    id: 'explorador',
    nombre: 'Explorador',
    que: 'Recoge los rankings públicos (LMArena, Epoch AI, OpenRouter y models.dev) para saber qué modelo va mejor. Solo utilidades.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'explorador');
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
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T05:10:00Z`);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
  return fechaHoraMadrid(objetivo);
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[explorador] Error grave:', error);
    process.exitCode = 1;
  });






