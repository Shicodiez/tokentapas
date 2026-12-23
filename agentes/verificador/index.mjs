import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  diasEntre,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  leerTexto,
  mezclarAvisos,
  borrar,
  normalizar,
} from '../comun/util.mjs';
import { mejorGlobal, orgsDe } from '../comun/empresa.mjs';
import { sanearFicha, quitarCamposDePago } from '../comun/fichas.mjs';
import { escribirMarca, leerMarca } from '../comun/marcas.mjs';
import {
  verificarEpoch,
  verificarLmarena,
  verificarModelsdev,
  verificarOpenrouter,
} from './lib/fuentes.mjs';
import { desdeParaPedir, juntarSerie, RUTA_SERIE } from '../comun/serie-openrouter.mjs';
import { calcularResultados } from '../comun/resultados.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');
const DIR_BANDEJA = path.join(RAIZ, 'agentes', 'bandeja');
const DIR_REGISTRO = path.join(RAIZ, 'agentes', 'registro');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_FUENTES = path.join(RAIZ, 'agentes', 'explorador', 'fuentes.json');
const FICHERO_EQUIV = path.join(RAIZ, 'agentes', 'equivalencias.json');
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.VERIFICADOR_BUILD_TIMEOUT_MS ?? '600000', 10);

const MUESTRA = process.env.VERIFICADOR_MUESTRA === '1';

function correrBuild() {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const conCli = existsSync(npmCli);
  const comando = conCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const argumentos = conCli ? [npmCli, 'run', 'build'] : ['run', 'build'];
  const resultado = spawnSync(comando, argumentos, {
    cwd: RAIZ,
    encoding: 'utf8',
    timeout: Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 600000,
    windowsHide: true,
    shell: !conCli && process.platform === 'win32',
    env: process.env,
  });
  const salida = `${resultado.stdout ?? ''}\n${resultado.stderr ?? ''}`.trim();
  return {
    ok: resultado.status === 0,
    error: resultado.error?.message ?? null,
    salida: salida.slice(-2500),
    status: resultado.status,
  };
}

class Escritura {
  constructor() {
    this.previos = new Map();
  }

  async prepararJson(ruta, valor) {
    if (!this.previos.has(ruta)) this.previos.set(ruta, await leerTexto(ruta));
    await escribirJson(ruta, valor);
  }

  async revertir() {
    for (const [ruta, anterior] of this.previos) {
      if (anterior === null || anterior === undefined) await borrar(ruta);
      else await escribirTexto(ruta, anterior);
    }
  }
}

function resumen(partes) {
  return `${partes.join(', ')}.`;
}

async function leerAppsBandeja() {
  const ficheros = (await readdir(DIR_BANDEJA)).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
  const apps = [];
  for (const fichero of ficheros) {
    const datos = await leerJson(path.join(DIR_BANDEJA, fichero), null);
    if (datos?.slug) apps.push(datos);
  }
  return apps;
}

async function leerIAs() {
  const ficheros = (await readdir(DIR_DATOS)).filter((f) => f.endsWith('.json'));
  const mapa = new Map();
  for (const fichero of ficheros) {
    const ia = await leerJson(path.join(DIR_DATOS, fichero), null);
    if (ia?.slug) mapa.set(ia.slug, ia);
  }
  return mapa;
}

async function actualizarControl(resumenTexto, estado, avisosNuevos = []) {
  let lista = [];
  try {
    const crudo = await leerJson(FICHERO_CONTROL, []);
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }
  const fila = {
    id: 'verificador',
    nombre: 'Verificador',
    que: 'Vuelve a descargar cada fuente, comprueba licencias y cifras, y solo guarda en data/ lo que coincide y tiene cita.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(),
    resumen: resumenTexto,
  };
  const indice = lista.findIndex((x) => x?.id === 'verificador');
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
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T05:25:00Z`);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
  return fechaHoraMadrid(objetivo);
}

function aviso({ nivel = 'ojo', texto, slug = null, tipo = 'verificacion', fuente = null, cita = null }) {
  return { fecha: fechaHoraMadrid(), nivel, texto, slug, tipo, confirmado: false, fuente, cita };
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[verificador] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const solo = String(process.env.IA_SOLO ?? '').trim();

  const marcaExplorador =
    process.env.GITHUB_EVENT_NAME === 'workflow_run' ? await leerMarca(RAIZ, 'explorador-ok') : null;

  if (process.env.GITHUB_EVENT_NAME === 'workflow_run') {
    const marca = marcaExplorador;
    if (!marca || marca.fecha !== hoy || marca.ejecutado !== true) {
      const registro = {
        agente: 'verificador',
        version: 2,
        fecha: new Date().toISOString(),
        fecha_dia: hoy,
        modo: 'programado',
        estado: 'saltado',
        resumen: 'No hay pasada real del Explorador hoy. El Verificador no hace nada y la Cadena tampoco debe arrancar.',
        secciones: {},
        apps: [],
        avisos: [],
        build: { ok: null, error: null },
        duracion_seg: 0,
      };
      await escribirJson(path.join(DIR_REGISTRO, 'verificador.json'), registro);
      console.log(`[verificador] ${registro.resumen}`);
      return 0;
    }
  }

  const modoVerificador =
    process.env.GITHUB_EVENT_NAME === 'workflow_run'
      ? marcaExplorador?.modo === 'manual'
        ? 'manual'
        : 'programado'
      : 'manual';

  const fuentes = await leerJson(FICHERO_FUENTES, {});
  const equivalencias = await leerJson(FICHERO_EQUIV, {});
  const bandejaTareas = await leerJson(path.join(DIR_BANDEJA, '_tareas.json'), null);
  const tareasCrudo = bandejaTareas ?? (await leerJson(path.join(RAIZ, 'agentes', 'tareas.json'), null));
  const tareas = Array.isArray(tareasCrudo) ? tareasCrudo : tareasCrudo?.tareas ?? [];
  const lmarenaPropuesta = await leerJson(path.join(DIR_BANDEJA, '_lmarena.json'), null);
  const epochPropuesta = await leerJson(path.join(DIR_BANDEJA, '_epoch.json'), null);
  const openrouterPropuesta = await leerJson(path.join(DIR_BANDEJA, '_openrouter.json'), null);
  const modelsdevPropuesta = await leerJson(path.join(DIR_BANDEJA, '_modelsdev.json'), null);
  const appsBandeja = (await leerAppsBandeja()).filter((a) => !solo || a.slug === solo);
  const ias = await leerIAs();

  const avisos = [];
  const secciones = {};
  const datosParaGuardar = { lmarena: null, epoch: null, openrouter: null, modelsdev: null };

  if (!lmarenaPropuesta) {
    avisos.push(aviso({ texto: 'No hay propuesta de LMArena en la bandeja; se mantiene lo anterior.', tipo: 'fuente' }));
    secciones.lmarena = { estado: 'sin-datos', publicado: false };
  } else {
    console.log('[verificador] LMArena');
    const r = await verificarLmarena({ propuesta: lmarenaPropuesta, tareas, muestra: MUESTRA });
    if (r.ok) {
      datosParaGuardar.lmarena = r.datos;
      secciones.lmarena = { estado: 'ok', publicado: true, categorias: Object.keys(r.datos.categorias).length, fecha_datos: r.datos.fecha_datos };
      if (r.avisos?.length) avisos.push(aviso({ nivel: 'info', texto: r.avisos.join(' '), tipo: 'fuente', fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset' }));
      console.log(`  coincide (${r.comparadas} filas${r.avisos?.length ? `; ${r.avisos[0]}` : ''})`);
    } else {
      secciones.lmarena = { estado: 'fallo', publicado: false, motivo: r.motivo };
      avisos.push(
        aviso({
          nivel: 'ojo',
          texto: `LMArena no se publica: ${r.motivo}${r.motivos?.length ? ` (${r.motivos.join('; ')})` : ''}`,
          tipo: r.licencia_cambiada ? 'licencia' : 'fuente',
          fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
        }),
      );
      console.log(`  NO se publica: ${r.motivo}`);
    }
  }

  if (!epochPropuesta) {
    avisos.push(aviso({ texto: 'No hay propuesta de Epoch AI; se mantiene lo anterior.', tipo: 'fuente' }));
    secciones.epoch = { estado: 'sin-datos', publicado: false };
  } else {
    console.log('[verificador] Epoch AI');
    const r = await verificarEpoch({ propuesta: epochPropuesta, muestra: MUESTRA });
    if (r.ok) {
      datosParaGuardar.epoch = r.datos;
      secciones.epoch = { estado: 'ok', publicado: true, benchmarks: Object.keys(r.datos.benchmarks).length, fecha_datos: r.datos.fecha_datos };
      console.log(`  coincide (${r.comparadas} filas)`);
    } else {
      secciones.epoch = { estado: 'fallo', publicado: false, motivo: r.motivo };
      avisos.push(
        aviso({
          texto: `Epoch AI no se publica: ${r.motivo}${r.motivos?.length ? ` (${r.motivos.join('; ')})` : ''}`,
          tipo: r.licencia_cambiada ? 'licencia' : 'fuente',
          fuente: 'https://epoch.ai/data',
        }),
      );
      console.log(`  NO se publica: ${r.motivo}`);
    }
  }

  const serieOpenrouter = await leerJson(path.join(RAIZ, RUTA_SERIE), null);
  let serieNueva = null;
  if (!openrouterPropuesta) {
    secciones.openrouter = { estado: 'saltada', publicado: false };
  } else {
    console.log('[verificador] OpenRouter');
    const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const r = await verificarOpenrouter({ propuesta: openrouterPropuesta, desde: desdeParaPedir(serieOpenrouter, ayer) });
    if (r.serie?.dias?.length) serieNueva = juntarSerie(serieOpenrouter, r.serie.datos, r.serie.dias);
    if (r.ok) {
      datosParaGuardar.openrouter = r.datos;
      secciones.openrouter = { estado: 'ok', publicado: true, modelos: r.datos.modelos.length, fecha: r.datos.fecha };
    } else {
      secciones.openrouter = { estado: r.saltada ? 'saltada' : 'fallo', publicado: false, motivo: r.motivo };
      if (!r.saltada) avisos.push(aviso({ texto: `OpenRouter no se publica: ${r.motivo}`, tipo: 'fuente', fuente: 'https://openrouter.ai/rankings' }));
    }
  }

  if (!modelsdevPropuesta) {
    secciones.modelsdev = { estado: 'sin-datos', publicado: false };
  } else {
    console.log('[verificador] models.dev');
    const proveedores = new Set();
    for (const cfg of Object.values(equivalencias.apps ?? {})) {
      for (const p of cfg?.modelsdev_providers ?? []) proveedores.add(p);
    }
    const r = await verificarModelsdev({
      propuesta: modelsdevPropuesta,
      proveedores: [...proveedores],
      muestra: MUESTRA,
    });
    if (r.ok) {
      datosParaGuardar.modelsdev = r.datos;
      secciones.modelsdev = { estado: 'ok', publicado: true, modelos: Object.keys(r.datos.modelos).length };
      if (r.avisos?.length) avisos.push(aviso({ nivel: 'info', texto: `models.dev: ${r.avisos.join('; ')}`, tipo: 'fuente' }));
    } else {
      secciones.modelsdev = { estado: 'fallo', publicado: false, motivo: r.motivo };
      avisos.push(aviso({ texto: `models.dev no se publica: ${r.motivo}`, tipo: 'fuente', fuente: 'https://models.dev/api.json' }));
    }
  }

  const escritura = new Escritura();
  const lmarenaFinal = datosParaGuardar.lmarena ?? (await leerJson(path.join(RAIZ, 'data', 'lmarena.json'), null));
  const diasLmarena = lmarenaFinal?.fecha_datos ? diasEntre(lmarenaFinal.fecha_datos, hoy) : null;
  if (Number.isFinite(diasLmarena) && diasLmarena > 14) {
    avisos.push(
      aviso({
        nivel: 'ojo',
        texto: `LMArena: los últimos datos publicados son del ${lmarenaFinal.fecha_datos} (${diasLmarena} días). Se usan esos datos de respaldo hasta que vuelva la descarga.`,
        tipo: 'datos',
        fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
      }),
    );
  }
  const automaticoPorApp = new Map();
  for (const app of appsBandeja) {
    const cfgApp = fuentes.apps?.[app.slug] ?? {};
    automaticoPorApp.set(app.slug, app.automatico !== false && cfgApp.automatico !== false);
  }

  const nuevasIAs = new Map();
  const resumenApps = [];

  for (const app of appsBandeja) {
    const actual = ias.get(app.slug) ?? null;
    if (!actual) continue;
    const appCfg = equivalencias.apps?.[app.slug] ?? {};
    const automatico = automaticoPorApp.get(app.slug) ?? true;
    const nueva = quitarCamposDePago(sanearFicha({ ...actual }));

    // La web no muestra precios, planes ni ofertas: se dejan de escribir.
    delete nueva.modelos_meta;

    const manual = !automatico || appCfg.pagando_auto === false;
    let mejor = [];
    if (manual) {
      const guardado = Array.isArray(actual.modelos?.mejor) ? actual.modelos.mejor : [];
      mejor = guardado.map((entrada) => {
        const limpia = { ...entrada };
        delete limpia.nota_plan;
        delete limpia.nombre_plan;
        delete limpia.fuente_plan;
        delete limpia.fecha_plan;
        delete limpia.nota;
        return limpia;
      });
    } else {
      const fila = mejorGlobal({ lmarena: lmarenaFinal, orgs: orgsDe(appCfg) });
      if (fila) {
        const idModelsdevMejor = modelsdevPropuesta?.indice?.[normalizar(fila.modelo)] ?? null;
        if (!idModelsdevMejor) {
          avisos.push(
            aviso({
              nivel: 'info',
              texto: `${app.nombre}: el modelo «${fila.modelo}» no tiene equivalencia en models.dev; se queda sin capacidades.`,
              slug: app.slug,
              tipo: 'modelo',
              fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
            }),
          );
        }
        mejor = [
          {
            nombre: fila.modelo,
            id_lmarena: fila.modelo,
            id_modelsdev: idModelsdevMejor,
            fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
            licencia: 'CC BY 4.0',
            fecha: lmarenaFinal?.fecha_datos ?? null,
          },
        ];
      } else {
        avisos.push(
          aviso({
            nivel: 'info',
            texto: `${app.nombre}: no hay un modelo de su compañía en LMArena; queda por confirmar.`,
            slug: app.slug,
            tipo: 'modelo',
          }),
        );
      }
    }

    nueva.modelos = {
      mejor,
    };
    resumenApps.push(`${app.slug}: ${mejor.length}`);
    nuevasIAs.set(app.slug, nueva);
  }

  console.log('[verificador] Se guardan los datos');
  if (tareas.length > 0) {
    await escritura.prepararJson(path.join(RAIZ, 'data', 'tareas.json'), {
      version: tareasCrudo?.version ?? 1,
      actualizado: hoy,
      tareas,
    });
  }
  if (secciones.lmarena.publicado) await escritura.prepararJson(path.join(RAIZ, 'data', 'lmarena.json'), datosParaGuardar.lmarena);
  if (secciones.epoch.publicado) await escritura.prepararJson(path.join(RAIZ, 'data', 'epoch.json'), datosParaGuardar.epoch);
  if (secciones.openrouter.publicado) await escritura.prepararJson(path.join(RAIZ, 'data', 'openrouter.json'), datosParaGuardar.openrouter);
  if (serieNueva) await escritura.prepararJson(path.join(RAIZ, RUTA_SERIE), serieNueva);
  if (secciones.modelsdev.publicado) await escritura.prepararJson(path.join(RAIZ, 'data', 'modelsdev.json'), datosParaGuardar.modelsdev);

  for (const [slug, ia] of nuevasIAs) {
    await escritura.prepararJson(path.join(DIR_DATOS, `${slug}.json`), ia);
  }

  const resultados = await calcularResultados({
    raiz: RAIZ,
    hoy,
    log: (t) => console.log(t),
    escribir: false,
  });
  if (resultados.ok) {
    const dirResultados = path.join(RAIZ, 'data', 'resultados');
    for (const r of resultados.resultados) {
      await escritura.prepararJson(path.join(dirResultados, `${r.tarea}.json`), r);
    }
    await escritura.prepararJson(path.join(dirResultados, 'portada.json'), resultados.portada);
    await escritura.prepararJson(path.join(dirResultados, 'indice.json'), resultados.indice);
  } else {
    avisos.push(aviso({ texto: `No se han podido calcular los resultados: ${resultados.motivo}`, tipo: 'resultados' }));
  }

  const build = correrBuild();
  if (!build.ok) {
    await escritura.revertir();
    const texto = `La web no compila con los datos nuevos: no se ha guardado nada. ${build.salida.slice(-800)}`;
    avisos.push(aviso({ texto, tipo: 'build', nivel: 'ojo' }));
    const registro = {
      agente: 'verificador',
      version: 2,
      fecha: new Date().toISOString(),
      fecha_dia: hoy,
      estado: 'fallo',
      resumen: texto,
      secciones,
      apps: resumenApps,
      build: { ok: false, error: build.salida || build.error },
      avisos,
      duracion_seg: Math.round((Date.now() - arranque) / 1000),
    };
    await escribirJson(path.join(DIR_REGISTRO, 'verificador.json'), registro);
    await escribirMarca(RAIZ, 'verificador-ok', {
      fecha: hoy,
      ok: false,
      motivo: 'la web no compila; no se guardó nada',
      modo: modoVerificador,
    });
    await actualizarControl(registro.resumen, 'fallo', avisos);
    console.log(`[verificador] ${registro.resumen}`);
    return 0;
  }

  const partes = [];
  partes.push(`LMArena ${secciones.lmarena.publicado ? 'publicada' : 'no publicada'}`);
  partes.push(`Epoch ${secciones.epoch.publicado ? 'publicado' : 'no publicado'}`);
  partes.push(`OpenRouter ${secciones.openrouter.publicado ? 'publicado' : secciones.openrouter.estado}`);
  partes.push(`models.dev ${secciones.modelsdev.publicado ? 'publicado' : 'no publicado'}`);
  if (resultados.ok) partes.push(`${resultados.resultados.filter((r) => (r.ranking ?? []).length > 0).length} tareas con resultados`);
  const resumenTexto = resumen(partes);

  const registro = {
    agente: 'verificador',
    version: 2,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: modoVerificador === 'programado' ? 'programado (tras el Explorador)' : 'manual',
    estado: 'ok',
    resumen: resumenTexto,
    secciones,
    apps: resumenApps,
    resultados: resultados.ok
      ? resultados.resultados.map((r) => ({ tarea: r.tarea, ranking: (r.ranking ?? []).length }))
      : [],
    build: { ok: true, error: null },
    avisos,
    duracion_seg: Math.round((Date.now() - arranque) / 1000),
  };
  await escribirJson(path.join(DIR_REGISTRO, 'verificador.json'), registro);
  await escribirMarca(RAIZ, 'verificador-ok', {
    fecha: hoy,
    ok: true,
    resumen: resumenTexto,
    modo: modoVerificador,
  });
  await actualizarControl(resumenTexto, 'ok', avisos);
  console.log(`[verificador] ${resumenTexto} (${registro.duracion_seg} s)`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[verificador] Error grave:', error);
    process.exitCode = 1;
  });








