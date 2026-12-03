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
import {
  actualizarConRss,
  entradaDeApp,
  existeEnLmarena,
  idsLmarenaDe,
  leerModelosGratis,
} from '../comun/modelos-gratis.mjs';
import { mejorGlobal, orgsDe } from '../comun/empresa.mjs';
import { escribirMarca, leerMarca } from '../comun/marcas.mjs';
import {
  planesDeConfig,
  verificarEntradaModelo,
  verificarEpoch,
  verificarLmarena,
  verificarModelsdev,
  verificarOpenrouter,
} from './lib/fuentes.mjs';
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
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.VERIFICADOR_BUILD_TIMEOUT_MS ?? '300000', 10);

const MUESTRA = process.env.VERIFICADOR_MUESTRA === '1';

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

  if (!openrouterPropuesta) {
    secciones.openrouter = { estado: 'saltada', publicado: false };
  } else {
    console.log('[verificador] OpenRouter');
    const r = await verificarOpenrouter({ propuesta: openrouterPropuesta });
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
  const idsLmarena = idsLmarenaDe(lmarenaFinal);
  const modelosGratisActual = await leerModelosGratis(RAIZ);

  for (const [slug, entrada] of Object.entries(modelosGratisActual.apps ?? {})) {
    if (!existeEnLmarena(entrada?.id_lmarena ?? '', idsLmarena)) {
      avisos.push(
        aviso({
          nivel: 'info',
          texto: `models-gratis: «${entrada?.nombre ?? slug}» no existe en LMArena; no se usará en las notas.`,
          slug,
          tipo: 'modelo',
          fuente: entrada?.fuente ?? null,
        }),
      );
    }
  }

  const propuestasGratis = [];
  const automaticoPorApp = new Map();
  const cfgPorApp = new Map();

  for (const app of appsBandeja) {
    const actual = ias.get(app.slug) ?? null;
    if (!actual) continue;
    const cfgFeeds = planesDeConfig(fuentes, app.slug);
    const automatico = app.modelos_meta?.automatico !== false;
    const appCfg = equivalencias.apps?.[app.slug] ?? {};
    automaticoPorApp.set(app.slug, automatico);
    cfgPorApp.set(app.slug, { appCfg });

    if (!automatico) continue;
    for (const entrada of app.modelos?.gratis ?? []) {
      const r = await verificarEntradaModelo({
        app: app.slug,
        entrada: { ...entrada, plan: 'gratis' },
        feeds: cfgFeeds,
        hoy,
      });
      if (!r.ok) {
        if (r.motivo) {
          avisos.push(
            aviso({
              nivel: 'info',
              texto: `${app.nombre}: se descarta el anuncio de gratis «${entrada.nombre ?? '?'}»: ${r.motivo}.`,
              slug: app.slug,
              tipo: 'modelo',
              fuente: entrada.fuente ?? null,
              cita: entrada.cita ?? null,
            }),
          );
        }
        continue;
      }
      if (!r.entrada.id_lmarena || !existeEnLmarena(r.entrada.id_lmarena, idsLmarena)) {
        avisos.push(
          aviso({
            nivel: 'info',
            texto: `${app.nombre}: el anuncio de gratis «${r.entrada.nombre}» no tiene un modelo equivalente en LMArena; no se usa.`,
            slug: app.slug,
            tipo: 'modelo',
            fuente: r.entrada.fuente ?? null,
            cita: r.entrada.cita ?? null,
          }),
        );
        continue;
      }
      propuestasGratis.push({ slug: app.slug, ...r.entrada, nota: r.entrada.cita });
    }
  }

  const actualizacion = actualizarConRss({ datos: modelosGratisActual, propuestas: propuestasGratis, hoy });
  for (const ignorado of actualizacion.ignorados) {
    avisos.push(
      aviso({
        nivel: 'info',
        texto: `models-gratis ${ignorado.slug}: ${ignorado.motivo}.`,
        slug: ignorado.slug,
        tipo: 'modelo',
      }),
    );
  }
  for (const cambio of actualizacion.cambios) {
    avisos.push(
      aviso({
        nivel: 'info',
        texto: `models-gratis ${cambio.slug}: se actualiza a «${cambio.nombre}» (${cambio.fecha}).`,
        slug: cambio.slug,
        tipo: 'modelo',
        fuente: cambio.fuente,
        cita: cambio.nota,
      }),
    );
  }

  const nuevasIAs = new Map();
  const resumenApps = [];

  for (const app of appsBandeja) {
    const actual = ias.get(app.slug) ?? null;
    if (!actual) continue;
    const { appCfg } = cfgPorApp.get(app.slug) ?? { appCfg: {} };
    const automatico = automaticoPorApp.get(app.slug) ?? true;
    const nueva = { ...actual };

    if (app.precios_url) nueva.precios_url = app.precios_url;
    if (!('modelos' in nueva)) nueva.modelos = { gratis: [], pago: [] };

    const gratis = entradaDeApp(actualizacion.datos, app.slug);
    const idModelsdevGratis = gratis
      ? modelsdevPropuesta?.indice?.[normalizar(gratis.id_lmarena)] ?? null
      : null;
    if (gratis && !idModelsdevGratis) {
      avisos.push(
        aviso({
          nivel: 'info',
          texto: `${app.nombre}: el modelo gratis «${gratis.nombre}» no tiene equivalencia en models.dev; se queda sin capacidades.`,
          slug: app.slug,
          tipo: 'modelo',
          fuente: gratis.fuente ?? null,
        }),
      );
    }
    const entradaGratis = gratis
      ? [
          {
            nombre: gratis.nombre,
            id_lmarena: gratis.id_lmarena,
            id_modelsdev: idModelsdevGratis,
            fuente: gratis.fuente,
            nota: gratis.nota,
            fecha: gratis.fecha,
          },
        ]
      : [];

    let pago = [];
    if (!automatico || appCfg.pagando_auto === false) {
      pago = Array.isArray(actual.modelos?.pago) ? actual.modelos.pago : [];
    } else {
      const mejor = mejorGlobal({ lmarena: lmarenaFinal, orgs: orgsDe(appCfg) });
      if (mejor) {
        const idModelsdevPago = modelsdevPropuesta?.indice?.[normalizar(mejor.modelo)] ?? null;
        if (!idModelsdevPago) {
          avisos.push(
            aviso({
              nivel: 'info',
              texto: `${app.nombre}: el modelo de pago «${mejor.modelo}» no tiene equivalencia en models.dev; se queda sin capacidades.`,
              slug: app.slug,
              tipo: 'modelo',
              fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
            }),
          );
        }
        pago = [
          {
            nombre: mejor.modelo,
            id_lmarena: mejor.modelo,
            id_modelsdev: idModelsdevPago,
            fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
            nota: 'con el plan de pago normalmente tienes su mejor modelo',
            fecha: lmarenaFinal?.fecha_datos ?? null,
          },
        ];
      } else {
        avisos.push(
          aviso({
            nivel: 'info',
            texto: `${app.nombre}: no hay un modelo de su compañía en LMArena para el plan de pago; queda por confirmar.`,
            slug: app.slug,
            tipo: 'modelo',
          }),
        );
      }
    }

    const gratisFinal =
      entradaGratis.length > 0
        ? entradaGratis
        : !automatico && Array.isArray(actual.modelos?.gratis)
          ? actual.modelos.gratis
          : [];

    nueva.modelos = { gratis: gratisFinal, pago };
    nueva.modelos_meta = {
      actualizado: hoy,
      automatico,
      gratis_confirmados: gratisFinal.length,
      pago_confirmados: pago.length,
      fuente_gratis: 'data/modelos-gratis.json',
    };
    resumenApps.push(`${app.slug}: ${gratisFinal.length}/${pago.length}`);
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
  if (secciones.modelsdev.publicado) await escritura.prepararJson(path.join(RAIZ, 'data', 'modelsdev.json'), datosParaGuardar.modelsdev);
  if (actualizacion.cambios.length > 0) {
    await escritura.prepararJson(path.join(RAIZ, 'data', 'modelos-gratis.json'), actualizacion.datos);
  }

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
  if (resultados.ok) partes.push(`${resultados.resultados.filter((r) => r.gratis.length || r.pagando.length).length} tareas con resultados`);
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
      ? resultados.resultados.map((r) => ({ tarea: r.tarea, gratis: r.gratis.length, pagando: r.pagando.length }))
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








