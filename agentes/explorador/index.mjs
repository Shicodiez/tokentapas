import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pedir, consumirAvisos } from '../comun/red.mjs';
import { parsearFeed } from '../comun/rss.mjs';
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
import { leerModelosGratis } from '../comun/modelos-gratis.mjs';
import { escribirMarca } from '../comun/marcas.mjs';
import { mejorGlobal, modelosEmpresaPorTarea, orgsDe } from '../comun/empresa.mjs';
import { descargarLmarena, modelosLmarena } from './lib/lmarena.mjs';
import { descargarEpoch } from './lib/epoch.mjs';
import { descargarOpenrouter } from './lib/openrouter.mjs';
import { descargarModelsdev } from './lib/modelsdev.mjs';
import { emparejarLmarena, emparejarModelsdev, extraerAnuncios, normalizarModelo } from './lib/planes.mjs';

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

const PRESUPUESTO_MS = 45 * 60 * 1000;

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
  const conModelos = apps.filter((a) => a.gratis.length > 0 || a.pago.length > 0).length;
  partes.push(`${conModelos} apps con modelo confirmado`);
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
    precios_url: salida.precios_url,
    modelos: {
      gratis: salida.gratis,
      pago: salida.pago,
    },
    modelos_meta: {
      actualizado: salida.actualizado,
      automatico: salida.automatico,
      avisos: salida.avisos,
    },
    _meta: {
      agente: 'explorador',
      version: 2,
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
  const horaMadrid = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (!solo && process.env.GITHUB_EVENT_NAME === 'schedule' && horaMadrid < 6) {
    console.log(`[explorador] Son las ${horaMadrid}:xx en Madrid; todavía no toca (06:10). La pasada de las 04:10 UTC es solo para el horario de verano.`);
    return 0;
  }
  const registroPrevio = await leerJson(path.join(DIR_REGISTRO, 'explorador.json'), null);
  if (!solo && process.env.GITHUB_EVENT_NAME === 'schedule' && registroPrevio?.fecha_dia === hoy && registroPrevio?.modo === 'programado') {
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
    modo: process.env.GITHUB_EVENT_NAME === 'schedule' ? 'programado' : process.env.GITHUB_ACTIONS ? 'manual' : 'local',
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
  for (const a of lmarena.avisos ?? []) registro.avisos.push(`LMArena: ${a}`);
  if (!lmarena.ok) {
    const motivo = lmarena.motivo ?? 'Hugging Face no ha devuelto datos de LMArena.';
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
    const modificado = ia.modelos && typeof ia.modelos === 'object' ? ia.modelos : null;
    const salida = {
      slug: ia.slug,
      nombre: ia.nombre,
      empresa: ia.empresa,
      web: ia.web,
      orden: ia.orden,
      precios_url: cfg.precios_url ?? ia.precios_url ?? null,
      actualizado: hoy,
      automatico: cfg.automatico !== false,
      gratis: [],
      pago: [],
      avisos: [],
    };

    if (salida.automatico === false) {
      salida.gratis = Array.isArray(modificado?.gratis) ? modificado.gratis : [];
      salida.pago = Array.isArray(modificado?.pago) ? modificado.pago : [];
      salida.avisos.push('Se rellena a mano: los robots no tocan esta app.');
      await guardarBandeja(salida, ia);
      registro.apps.push({ slug: ia.slug, nombre: ia.nombre, gratis: 0, pago: 0, avisos: salida.avisos.length });
      appsSalida.push(salida);
      continue;
    }

    const feeds = Array.isArray(cfg.feeds) ? cfg.feeds : [];
    if (feeds.length === 0) {
      salida.avisos.push(cfg.por_confirmar ?? 'No hay RSS/Atom oficial; queda por confirmar.');
      await guardarBandeja(salida, ia);
      registro.apps.push({ slug: ia.slug, nombre: ia.nombre, gratis: 0, pago: 0, avisos: salida.avisos.length });
      appsSalida.push(salida);
      continue;
    }

    const anuncios = { gratis: [], pago: [] };
    for (const feedCfg of feeds) {
      if (Date.now() - arranque > PRESUPUESTO_MS) {
        salida.avisos.push('No ha dado tiempo a leer todos los feeds.');
        break;
      }
      console.log(`[explorador] RSS ${ia.nombre}: ${feedCfg.url}`);
      const r = await pedir(feedCfg.url, { timeoutMs: 45000 });
      if (!r.ok || !r.texto) {
        salida.avisos.push(`No se ha podido leer el feed ${feedCfg.url}: ${r.motivo}`);
        continue;
      }
      let feed;
      try {
        feed = parsearFeed(r.texto);
      } catch (error) {
        salida.avisos.push(`El feed ${feedCfg.url} no se puede leer: ${error.message}`);
        continue;
      }
      const extraido = extraerAnuncios({
        app: ia.slug,
        feed,
        feedUrl: feedCfg.url,
        equivalencias,
        hoy,
      });
      anuncios.gratis.push(...extraido.gratis);
      anuncios.pago.push(...extraido.pago);
      salida.avisos.push(...extraido.avisos);
      console.log(`  ${feed.items.length} anuncios, ${extraido.gratis.length} de gratis, ${extraido.pago.length} de pago`);
    }

    const unicos = (lista) => {
      const mapa = new Map();
      for (const e of lista) {
        const clave = normalizarModelo(e.nombre, equivalencias);
        const previo = mapa.get(clave);
        if (!previo || String(e.fecha ?? '') >= String(previo.fecha ?? '')) mapa.set(clave, e);
      }
      return [...mapa.values()];
    };

    for (const plan of ['gratis', 'pago']) {
      const lista = unicos(anuncios[plan]).slice(0, 5);
      for (const entrada of lista) {
        const lm = emparejarLmarena({
          nombre: entrada.nombre,
          app: ia.slug,
          equivalencias,
          modelos,
        });
        if (lm.ok) {
          entrada.id_lmarena = lm.modelo;
        } else {
          entrada.id_lmarena = null;
          salida.avisos.push(`Modelo de ${plan}: ${lm.motivo}. No se inventa la equivalencia.`);
        }
        const md = emparejarModelsdev({
          nombre: entrada.nombre,
          app: ia.slug,
          equivalencias,
          datos: modelsdevCompleto.ok ? modelsdevCompleto : null,
        });
        if (md.ok) {
          entrada.id_modelsdev = md.id;
          idsModelsdev.add(md.id);
        } else {
          entrada.id_modelsdev = null;
          if (modelsdevCompleto.ok) salida.avisos.push(`Modelo de ${plan}: ${md.motivo}.`);
        }
        salida[plan].push(entrada);
      }
    }

    if (salida.gratis.length === 0 && salida.pago.length === 0) {
      salida.avisos.push(cfg.por_confirmar ?? 'Ningún anuncio oficial dice qué modelo usa cada plan; queda por confirmar.');
    }

    appsSalida.push(salida);
    await guardarBandeja(salida, ia);

    registro.apps.push({
      slug: ia.slug,
      nombre: ia.nombre,
      gratis: salida.gratis.length,
      pago: salida.pago.length,
      avisos: salida.avisos.length,
    });
  }

  const modelosGratis = await leerModelosGratis(RAIZ);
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
  for (const entrada of Object.values(modelosGratis.apps ?? {})) {
    if (entrada?.nombre) nombresCandidatos.add(entrada.nombre);
    if (entrada?.id_lmarena) nombresCandidatos.add(entrada.id_lmarena);
  }
  for (const ia of ias) {
    for (const plan of ['gratis', 'pago']) {
      for (const entrada of ia.modelos?.[plan] ?? []) {
        if (entrada?.nombre) nombresCandidatos.add(entrada.nombre);
      }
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
    que: 'Recoge los rankings públicos (LMArena, Epoch AI, OpenRouter y models.dev) y los anuncios de los RSS oficiales sobre qué modelo usa cada plan.',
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






