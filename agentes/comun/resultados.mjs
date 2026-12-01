import path from 'node:path';
import {
  diasEntre,
  escribirJson,
  leerJson,
  normalizar,
} from './util.mjs';
import { mejorEmpresaEnCategorias, orgsDe, restoEsVariante } from './empresa.mjs';

function indiceCategoria(bloque) {
  const mapa = new Map();
  for (const fila of bloque?.filas ?? []) {
    mapa.set(normalizar(fila.modelo), fila);
  }
  return mapa;
}

function buscarFila(categoria, entrada) {
  if (!categoria) return null;
  const clave = normalizar(entrada.id_lmarena ?? entrada.nombre ?? '');
  if (!clave) return null;
  const fila = categoria.get(clave);
  if (fila) return fila;
  for (const [k, f] of categoria) {
    if (!k.startsWith(clave)) continue;
    if (restoEsVariante(k.slice(clave.length))) return f;
  }
  return null;
}

function mejorDePlan({ entradas, categorias }) {
  let mejor = null;
  for (const entrada of entradas ?? []) {
    for (const [clave, bloque] of Object.entries(categorias ?? {})) {
      const cat = indiceCategoria(bloque);
      const fila = buscarFila(cat, entrada);
      if (!fila || !Number.isFinite(Number(fila.posicion))) continue;
      const candidato = {
        modelo: fila.modelo,
        posicion: Math.round(Number(fila.posicion)),
        nota: Number.isFinite(Number(fila.puntuacion)) ? Math.round(Number(fila.puntuacion) * 100) / 100 : null,
        votos: Number.isFinite(Number(fila.votos)) ? Math.round(Number(fila.votos)) : null,
        categoria: clave,
        fecha_datos: fila.fecha ?? bloque.fecha_datos ?? null,
        licencia: 'CC BY 4.0',
        fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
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
          fuente: 'https://epoch.ai/data',
        };
      }
    }
  }
  return mejor;
}

function fuentesDe({ lmarena, epoch, tarea }) {
  const fuentes = [];
  if (lmarena) {
    fuentes.push({
      nombre: 'LMArena',
      url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
      licencia: lmarena.licencia ?? 'CC BY 4.0',
      fecha_datos: lmarena.fecha_datos ?? null,
      atribucion: lmarena.atribucion ?? 'LMArena, CC BY 4.0',
    });
  }
  if (epoch && Array.isArray(tarea.epoch) && tarea.epoch.length > 0) {
    fuentes.push({
      nombre: 'Epoch AI',
      url: 'https://epoch.ai/data',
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
    const gratis = [];
    const pagando = [];
    const apoyo = [];
    const categoriasTarea = {};
    for (const clave of tarea.lmarena ?? []) {
      if (lmarena?.categorias?.[clave]) categoriasTarea[clave] = lmarena.categorias[clave];
      else avisos.push(`${tarea.slug}: falta la categoría ${clave} en LMArena.`);
    }

    for (const ia of ias) {
      const appCfg = equivalencias?.apps?.[ia.slug] ?? {};
      const entradasGratis = Array.isArray(ia.modelos?.gratis) ? ia.modelos.gratis : [];
      const entradasPago = Array.isArray(ia.modelos?.pago) ? ia.modelos.pago : [];

      const mejorGratis = mejorDePlan({ entradas: entradasGratis, categorias: categoriasTarea });
      if (mejorGratis) {
        gratis.push({ slug: ia.slug, nombre: ia.nombre, empresa: ia.empresa, ...mejorGratis });
      }

      let mejorPago = null;
      if (appCfg.pagando_auto === false) {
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
            fuente: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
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

    const ordenar = (lista) =>
      lista.sort(
        (a, b) =>
          (a.posicion ?? 9999) - (b.posicion ?? 9999) ||
          (b.nota ?? 0) - (a.nota ?? 0) ||
          String(a.nombre ?? '').localeCompare(String(b.nombre ?? '')),
      );

    ordenar(gratis);
    ordenar(pagando);

    const resultado = {
      tarea: tarea.slug,
      titulo: tarea.titulo,
      descripcion: tarea.descripcion ?? '',
      fecha: hoy,
      generado: new Date().toISOString(),
      fuentes: fuentesDe({ lmarena, epoch, tarea }),
      gratis,
      pagando,
      apoyo_epoch: apoyo,
      aviso: tarea.aviso ?? null,
    };

    if (gratis.length === 0 && pagando.length === 0) {
      resultado.aviso = resultado.aviso ?? 'Todavía no hay suficientes datos confirmados para esta tarea.';
      avisos.push(`${tarea.slug}: sin apps con modelo confirmado y nota en LMArena.`);
    }

    resultados.push(resultado);
    if (escribir) await escribirJson(path.join(raiz, 'data', 'resultados', `${tarea.slug}.json`), resultado);
    log(`  Resultado ${tarea.slug}: ${gratis.length} gratis, ${pagando.length} pagando`);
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






