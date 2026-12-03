import path from 'node:path';
import { diasEntre, escribirJson, leerJson, normalizar } from './util.mjs';
import { mejorEmpresaEnCategorias, orgsDe, restoEsVariante } from './empresa.mjs';
import { entradaDeApp, leerModelosGratis } from './modelos-gratis.mjs';

const URL_LMARENA = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset';
const URL_EPOCH = 'https://epoch.ai/data';

const VARIANTES_EPOCH = new Set([
  'max',
  'high',
  'xhigh',
  'low',
  'minimal',
  'none',
  'thinking',
  'nonthinking',
  'nonreasoning',
  'preview',
  'latest',
  'beta',
  'alpha',
  'experimental',
  'free',
  'plus',
  'pro',
  'standard',
  'default',
  'reasoning',
]);

function claveEpoch(nombre) {
  const tokens = String(nombre ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  while (tokens.length > 1) {
    const ultimo = tokens[tokens.length - 1];
    if (!VARIANTES_EPOCH.has(ultimo) && !/^\d{4}$/.test(ultimo) && !/^\d{8}$/.test(ultimo)) break;
    tokens.pop();
  }
  return tokens.join('');
}

function indiceCategoria(bloque, claveFn = normalizar) {
  const mapa = new Map();
  for (const fila of bloque?.filas ?? []) {
    mapa.set(claveFn(fila.modelo), fila);
  }
  return mapa;
}

function buscarFila(categoria, entrada, claveFn = normalizar) {
  if (!categoria) return null;
  const clave = claveFn(entrada.id_lmarena ?? entrada.nombre ?? '');
  if (!clave) return null;
  const fila = categoria.get(clave);
  if (fila) return fila;
  for (const [k, f] of categoria) {
    if (!k.startsWith(clave)) continue;
    if (restoEsVariante(k.slice(clave.length))) return f;
  }
  return null;
}

function filaDeResultado(fila, { fuente, licencia, categoria, decimales = 2 } = {}) {
  const factor = 10 ** decimales;
  return {
    modelo: fila.modelo,
    posicion: Math.round(Number(fila.posicion)),
    nota: Number.isFinite(Number(fila.puntuacion)) ? Math.round(Number(fila.puntuacion) * factor) / factor : null,
    votos: Number.isFinite(Number(fila.votos)) ? Math.round(Number(fila.votos)) : null,
    categoria: categoria ?? fila.categoria ?? null,
    fecha_datos: fila.fecha_datos ?? fila.fecha ?? null,
    licencia: licencia ?? 'CC BY 4.0',
    fuente: fuente ?? URL_LMARENA,
    cita: null,
    nombre_plan: null,
    nota_plan: null,
    fuente_plan: null,
    fecha_plan: null,
  };
}

function mejorDePlan({ entradas, categorias, fuente = URL_LMARENA, licencia = 'CC BY 4.0', claveFn = normalizar, decimales = 2 }) {
  let mejor = null;
  for (const entrada of entradas ?? []) {
    for (const [clave, bloque] of Object.entries(categorias ?? {})) {
      const cat = indiceCategoria(bloque, claveFn);
      const fila = buscarFila(cat, entrada, claveFn);
      if (!fila || !Number.isFinite(Number(fila.posicion))) continue;
      const candidato = {
        ...filaDeResultado(fila, { fuente, licencia, categoria: clave, decimales }),
        cita: entrada.cita ?? null,
        nombre_plan: entrada.nombre ?? null,
        nota_plan: entrada.nota ?? null,
        fuente_plan: entrada.fuente ?? null,
        fecha_plan: entrada.fecha ?? null,
      };
      if (!mejor) {
        mejor = candidato;
        continue;
      }
      const mejorPos = mejor.posicion ?? 9999;
      const candPos = candidato.posicion ?? 9999;
      if (candPos < mejorPos || (candPos === mejorPos && (candidato.nota ?? 0) > (mejor.nota ?? 0))) {
        mejor = candidato;
      }
    }
  }
  return mejor;
}

function indiceEpoch(benchmarks) {
  const mapa = new Map();
  for (const [id, bloque] of Object.entries(benchmarks ?? {})) {
    for (const fila of bloque?.resultados ?? []) {
      const clave = normalizar(fila.modelo);
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave).push({ benchmark: id, ...fila });
    }
  }
  return mapa;
}

function apoyoEpoch({ entradas, epochIndex, benchmarksPermitidos, nombreApp, slug }) {
  if (!epochIndex || !Array.isArray(benchmarksPermitidos) || benchmarksPermitidos.length === 0) return null;
  const permitidos = new Set(benchmarksPermitidos);
  let mejor = null;
  for (const entrada of entradas ?? []) {
    const clave = normalizar(entrada.nombre ?? '');
    if (!clave) continue;
    const familias = [];
    for (const [k, filas] of epochIndex) {
      if (k === clave || (k.startsWith(clave) && restoEsVariante(k.slice(clave.length)))) {
        familias.push(...filas);
      }
    }
    for (const fila of familias) {
      if (!permitidos.has(fila.benchmark)) continue;
      if (!mejor || Number(fila.puntuacion) > Number(mejor.puntuacion)) {
        mejor = {
          slug,
          nombre: nombreApp,
          modelo: fila.modelo,
          benchmark: fila.benchmark,
          puntuacion: fila.puntuacion,
          fecha: fila.fecha ?? null,
          licencia: 'CC BY 4.0',
          fuente: URL_EPOCH,
        };
      }
    }
  }
  return mejor;
}

function categoriasDeEpoch({ epoch, tarea }) {
  if (!epoch?.benchmarks || !Array.isArray(tarea?.epoch) || tarea.epoch.length === 0) return null;
  const categorias = {};
  for (const id of tarea.epoch) {
    const bloque = epoch.benchmarks[id];
    if (!bloque) continue;
    const porModelo = new Map();
    for (const fila of bloque.resultados ?? []) {
      const clave = claveEpoch(fila.modelo);
      const puntuacion = Number(fila.puntuacion);
      if (!clave || !Number.isFinite(puntuacion)) continue;
      const previo = porModelo.get(clave);
      if (!previo || puntuacion > previo.puntuacion) {
        porModelo.set(clave, {
          modelo: fila.modelo,
          organizacion: fila.organizacion ?? null,
          puntuacion,
          votos: null,
          fecha: fila.fecha ?? null,
        });
      }
    }
    const filas = [...porModelo.values()].sort((a, b) => b.puntuacion - a.puntuacion);
    if (filas.length === 0) continue;
    filas.forEach((fila, indice) => {
      fila.posicion = indice + 1;
    });
    const fechas = filas.map((f) => f.fecha).filter(Boolean).sort();
    categorias[id] = {
      conjunto: 'epoch',
      categoria: id,
      fecha_datos: bloque.fecha_datos ?? epoch.fecha_datos ?? fechas.at(-1) ?? null,
      filas,
    };
  }
  return Object.keys(categorias).length > 0 ? categorias : null;
}

function orgsEpochDe(appCfg) {
  const lista = Array.isArray(appCfg?.epoch_orgs) ? appCfg.epoch_orgs : appCfg?.lmarena_orgs ?? [];
  return new Set(lista.map((o) => normalizar(o)));
}

function fuentesDe({ lmarena, epoch, tarea, ranking }) {
  const fuentes = [];
  if (ranking === 'lmarena') {
    fuentes.push({
      nombre: 'LMArena',
      url: URL_LMARENA,
      licencia: lmarena?.licencia ?? 'CC BY 4.0',
      fecha_datos: lmarena?.fecha_datos ?? null,
      atribucion: lmarena?.atribucion ?? 'LMArena, CC BY 4.0',
    });
  }
  if (epoch && (ranking === 'epoch' || (Array.isArray(tarea.epoch) && tarea.epoch.length > 0))) {
    fuentes.push({
      nombre: 'Epoch AI',
      url: URL_EPOCH,
      licencia: epoch.licencia ?? 'CC BY 4.0',
      fecha_datos: epoch.fecha_datos ?? null,
      atribucion: epoch.atribucion ?? 'Epoch AI, CC BY 4.0',
    });
  }
  return fuentes;
}

function top(lista, n = 3) {
  return (lista ?? []).slice(0, n).map((x) => ({
    slug: x.slug,
    nombre: x.nombre,
    modelo: x.modelo,
    posicion: x.posicion,
    nota: x.nota,
  }));
}

export async function calcularResultados({ raiz, hoy, log = console.log, escribir = true } = {}) {
  const tareasCrudo = await leerJson(path.join(raiz, 'data', 'tareas.json'), null);
  const tareas = Array.isArray(tareasCrudo) ? tareasCrudo : tareasCrudo?.tareas ?? [];
  if (tareas.length === 0) return { ok: false, motivo: 'no hay data/tareas.json', resultados: [] };

  const lmarena = await leerJson(path.join(raiz, 'data', 'lmarena.json'), null);
  const epoch = await leerJson(path.join(raiz, 'data', 'epoch.json'), null);
  const openrouter = await leerJson(path.join(raiz, 'data', 'openrouter.json'), null);
  const equivalencias = await leerJson(path.join(raiz, 'agentes', 'equivalencias.json'), {});
  const modelosGratis = await leerModelosGratis(raiz);

  const ias = [];
  const dirIas = path.join(raiz, 'data', 'ias');
  const { readdir } = await import('node:fs/promises');
  let ficheros = [];
  try {
    ficheros = (await readdir(dirIas)).filter((f) => f.endsWith('.json'));
  } catch {
    ficheros = [];
  }
  for (const fichero of ficheros) {
    const ia = await leerJson(path.join(dirIas, fichero), null);
    if (ia?.slug) ias.push(ia);
  }
  ias.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));

  const epochIndex = indiceEpoch(epoch?.benchmarks);
  const resultados = [];
  const avisos = [];

  for (const tarea of tareas) {
    const disponibles = {};
    for (const clave of tarea.lmarena ?? []) {
      const bloque = lmarena?.categorias?.[clave];
      if (bloque?.filas?.length > 0) disponibles[clave] = bloque;
      else avisos.push(`${tarea.slug}: falta la categoría ${clave} en LMArena.`);
    }

    const categoriasEpoch = categoriasDeEpoch({ epoch, tarea });
    const usarEpoch = Object.keys(disponibles).length === 0 && categoriasEpoch !== null;
    const ranking = usarEpoch ? 'epoch' : 'lmarena';
    const categoriasTarea = usarEpoch ? categoriasEpoch : disponibles;
    const fuenteRanking = ranking === 'epoch' ? URL_EPOCH : URL_LMARENA;
    const licenciaRanking = ranking === 'epoch' ? epoch?.licencia ?? 'CC BY 4.0' : 'CC BY 4.0';

    const gratis = [];
    const pagando = [];
    const apoyo = [];

    for (const ia of ias) {
      const appCfg = equivalencias?.apps?.[ia.slug] ?? {};
      const entradasGratis = Array.isArray(ia.modelos?.gratis) ? ia.modelos.gratis : [];
      const entradasPago = Array.isArray(ia.modelos?.pago) ? ia.modelos.pago : [];

      let mejorGratis = null;
      if (usarEpoch) {
        const entrada = entradaDeApp(modelosGratis, ia.slug);
        if (entrada) {
          mejorGratis = mejorDePlan({
            entradas: [entrada],
            categorias: categoriasTarea,
            fuente: fuenteRanking,
            licencia: licenciaRanking,
            claveFn: claveEpoch,
            decimales: 4,
          });
        }
      } else {
        mejorGratis = mejorDePlan({ entradas: entradasGratis, categorias: categoriasTarea });
      }
      if (mejorGratis) {
        gratis.push({ slug: ia.slug, nombre: ia.nombre, empresa: ia.empresa, ...mejorGratis });
      }

      let mejorPago = null;
      if (usarEpoch) {
        if (appCfg.pagando_auto !== false) {
          const fila = mejorEmpresaEnCategorias({
            categorias: categoriasTarea,
            orgs: orgsEpochDe(appCfg),
          });
          if (fila) {
            mejorPago = {
              ...filaDeResultado(fila, { fuente: fuenteRanking, licencia: licenciaRanking, decimales: 4 }),
              nota_plan: 'con el plan de pago normalmente tienes su mejor modelo',
            };
          }
        }
      } else if (appCfg.pagando_auto === false) {
        mejorPago = mejorDePlan({ entradas: entradasPago, categorias: categoriasTarea });
      } else {
        const fila = mejorEmpresaEnCategorias({
          categorias: categoriasTarea,
          orgs: orgsDe(appCfg),
        });
        if (fila) {
          mejorPago = {
            modelo: fila.modelo,
            posicion: Math.round(Number(fila.posicion)),
            nota: Number.isFinite(Number(fila.puntuacion)) ? Math.round(Number(fila.puntuacion) * 100) / 100 : null,
            votos: Number.isFinite(Number(fila.votos)) ? Math.round(Number(fila.votos)) : null,
            categoria: fila.categoria,
            fecha_datos: fila.fecha_datos ?? null,
            licencia: 'CC BY 4.0',
            fuente: URL_LMARENA,
            cita: null,
            nombre_plan: null,
            nota_plan: 'con el plan de pago normalmente tienes su mejor modelo',
            fuente_plan: null,
            fecha_plan: null,
          };
        }
      }
      if (mejorPago) {
        pagando.push({ slug: ia.slug, nombre: ia.nombre, empresa: ia.empresa, ...mejorPago });
      }

      if (ranking === 'lmarena') {
        const apoyoG = apoyoEpoch({
          entradas: entradasGratis,
          epochIndex,
          benchmarksPermitidos: tarea.epoch,
          nombreApp: ia.nombre,
          slug: ia.slug,
        });
        const apoyoP = mejorPago
          ? apoyoEpoch({
              entradas: [{ nombre: mejorPago.modelo }],
              epochIndex,
              benchmarksPermitidos: tarea.epoch,
              nombreApp: ia.nombre,
              slug: ia.slug,
            })
          : null;
        if (apoyoG) apoyo.push({ ...apoyoG, plan: 'gratis' });
        if (apoyoP) apoyo.push({ ...apoyoP, plan: 'pago' });
      }
    }

    const ordenar = (lista) =>
      lista.sort(
        (a, b) =>
          (a.posicion ?? 9999) - (b.posicion ?? 9999) ||
          (b.nota ?? 0) - (a.nota ?? 0) ||
          String(a.nombre ?? '').localeCompare(String(b.nombre ?? '')),
      );

    ordenar(gratis);
    ordenar(pagando);

    let resultado = {
      tarea: tarea.slug,
      titulo: tarea.titulo,
      descripcion: tarea.descripcion ?? '',
      fecha: hoy,
      fecha_datos: ranking === 'epoch' ? epoch?.fecha_datos ?? null : lmarena?.fecha_datos ?? null,
      fuente_ranking: ranking,
      generado: new Date().toISOString(),
      fuentes: fuentesDe({ lmarena, epoch, tarea, ranking }),
      gratis,
      pagando,
      apoyo_epoch: apoyo,
      aviso: tarea.aviso ?? null,
    };

    const rutaResultado = path.join(raiz, 'data', 'resultados', `${tarea.slug}.json`);
    const previo = await leerJson(rutaResultado, null);
    if (gratis.length === 0 && pagando.length === 0) {
      if ((previo?.gratis?.length ?? 0) > 0 || (previo?.pagando?.length ?? 0) > 0) {
        resultado = {
          ...previo,
          fecha_datos:
            previo.fecha_datos ??
            previo.fuentes?.find((f) => f.fecha_datos)?.fecha_datos ??
            null,
          fuente_ranking: previo.fuente_ranking ?? 'lmarena',
          preservado: true,
        };
        avisos.push(`${tarea.slug}: sin datos nuevos; se conservan los resultados anteriores (${previo.fecha ?? 'sin fecha'}).`);
      } else {
        resultado.aviso = resultado.aviso ?? 'Todavía no hay suficientes datos confirmados para esta tarea.';
        avisos.push(`${tarea.slug}: sin apps con modelo confirmado y nota en LMArena.`);
      }
    }

    resultados.push(resultado);
    if (escribir) await escribirJson(rutaResultado, resultado);
    log(`  Resultado ${tarea.slug}: ${resultado.gratis.length} gratis, ${resultado.pagando.length} pagando (${resultado.fuente_ranking})`);
  }

  const masUsadas = openrouter?.modelos
    ? {
        fuente: 'OpenRouter',
        url: openrouter.url,
        licencia: openrouter.licencia,
        cita: openrouter.cita,
        fecha: openrouter.fecha,
        modelos: openrouter.modelos.slice(0, 10),
      }
    : null;

  const conDatos = resultados.filter((r) => r.gratis.length > 0 || r.pagando.length > 0);
  const base = conDatos.length > 0 ? conDatos : resultados;
  const dias = diasEntre('2026-12-01', hoy);
  const indice = Number.isFinite(dias) && base.length > 0 ? ((dias % base.length) + base.length) % base.length : 0;
  const destacada = base[indice] ?? resultados[0] ?? null;

  const portada = {
    fecha: hoy,
    fecha_datos: destacada?.fecha_datos ?? null,
    fuente_ranking: destacada?.fuente_ranking ?? null,
    tarea: destacada?.tarea ?? null,
    titulo: destacada?.titulo ?? null,
    descripcion: destacada?.descripcion ?? null,
    gratis: top(destacada?.gratis),
    pagando: top(destacada?.pagando),
    mas_usadas: masUsadas,
    fuentes: destacada?.fuentes ?? [],
    actualizado: new Date().toISOString(),
  };
  const indiceArchivo = {
    fecha: hoy,
    tareas: resultados.map((r) => ({
      tarea: r.tarea,
      titulo: r.titulo,
      descripcion: r.descripcion,
      fecha_datos: r.fecha_datos ?? null,
      fuente_ranking: r.fuente_ranking ?? null,
      gratis: r.gratis.length,
      pagando: r.pagando.length,
      aviso: r.aviso ?? null,
    })),
  };

  if (escribir) {
    await escribirJson(path.join(raiz, 'data', 'resultados', 'portada.json'), portada);
    await escribirJson(path.join(raiz, 'data', 'resultados', 'indice.json'), indiceArchivo);
  }

  return { ok: true, resultados, portada, indice: indiceArchivo, avisos };
}
