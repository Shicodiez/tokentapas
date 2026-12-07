import path from 'node:path';
import {
  escribirJson,
  hash,
  leerJson,
  listarJson,
  normalizar,
} from '../../comun/util.mjs';
import { appsDeRanking, esFormatoNuevo } from '../../comun/guias.mjs';

function listaApps(resultado) {
  return appsDeRanking(resultado).map((a) => ({
    slug: a.slug,
    nombre: a.nombre,
    modelo: a.modelo,
    posicion: a.posicion,
    nota: a.nota,
    categoria: a.categoria ?? null,
  }));
}

function modelosDe(ia) {
  return [
    ...(Array.isArray(ia?.modelos?.mejor) ? ia.modelos.mejor : []),
    ...(Array.isArray(ia?.modelos?.pago) ? ia.modelos.pago : []),
  ];
}

function frasesCapacidades(modelo) {
  if (!modelo) return [];
  const frases = [];
  if (modelo.lee_imagenes) frases.push('Entiende imágenes');
  if (modelo.lee_archivos) frases.push('Lee archivos y PDFs');
  if (modelo.lee_audio) frases.push('Entiende audio');
  if (modelo.lee_video) frases.push('Entiende vídeo');
  if (modelo.razona) frases.push('Razona paso a paso');
  if (modelo.herramientas) frases.push('Usa herramientas');
  if (Number.isFinite(Number(modelo.memoria_contexto))) {
    const miles = Math.round(Number(modelo.memoria_contexto) / 1000);
    if (miles >= 1) frases.push(`Memoria de unas ${miles} mil palabras`);
  }
  return frases.slice(0, 5);
}

function capacidadesDeApps({ resultado, ias, modelsdev }) {
  const salida = {};
  const vistos = new Set();
  for (const fila of listaApps(resultado)) {
    if (vistos.has(fila.slug)) continue;
    vistos.add(fila.slug);
    const capacidades = [];
    const idMostrado = modelsdev?.indice?.[normalizar(fila.modelo)];
    const capMostrado = idMostrado ? modelsdev?.modelos?.[idMostrado] : null;
    for (const frase of frasesCapacidades(capMostrado)) capacidades.push(frase);

    const ia = ias.get(fila.slug);
    for (const entrada of modelosDe(ia)) {
      const cap = modelsdev?.modelos?.[entrada.id_modelsdev];
      for (const frase of frasesCapacidades(cap)) {
        if (!capacidades.includes(frase)) capacidades.push(frase);
      }
      if (capacidades.length >= 5) break;
    }
    if (capacidades.length > 0) salida[fila.slug] = capacidades.slice(0, 5);
  }
  return salida;
}

function resumenDe({ tarea, ranking, fuenteRanking }) {
  const conNumeros = ranking.some((a) => Number.isFinite(Number(a.posicion)));
  if (!conNumeros) {
    return 'Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.';
  }

  const esEpoch = fuenteRanking === 'epoch';
  const top = ranking[0];
  const frases = [
    `Para ${tarea.titulo.toLowerCase()}, la que va mejor ahora es ${top.nombre} con ${top.modelo}, en el puesto ${top.posicion}${esEpoch ? ' según los exámenes de Epoch AI' : ''}.`,
  ];
  const siguientes = ranking.slice(1, 3).map((a) => `${a.nombre} con ${a.modelo}, en el puesto ${a.posicion}`);
  if (siguientes.length > 0) frases.push(`Le siguen ${siguientes.join(' y ')}.`);
  frases.push(
    esEpoch
      ? 'Los números vienen de los exámenes públicos de Epoch AI. No son una prueba nuestra.'
      : 'Los números vienen de los votos públicos de LMArena. No son una prueba nuestra.',
  );
  return frases.join(' ');
}

function porQue({ ranking, fechaDatos, fuenteRanking }) {
  const conNumeros = ranking.some((a) => Number.isFinite(Number(a.posicion)));
  if (!conNumeros) {
    return [
      'Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.',
      'Mientras tanto no se inventan puestos ni notas: el ranking se queda vacío.',
    ];
  }

  const frases = ranking
    .slice(0, 3)
    .map((a) => `${a.nombre} está en el puesto ${a.posicion} con ${a.modelo}.`);
  const nombreFuente = fuenteRanking === 'epoch' ? 'Epoch AI' : 'LMArena';
  frases.push(`Los datos de ${nombreFuente} son del ${fechaDatos ?? 'último día disponible'}.`);
  return frases.slice(0, 5);
}

function nombreGuia(titulo) {
  const t = String(titulo ?? 'tarea').trim();
  return `¿Qué IA uso para ${t.charAt(0).toLowerCase()}${t.slice(1)}?`;
}

export async function generarGuias({ raiz, hoy, log = console.log } = {}) {
  const tareasCrudo = await leerJson(path.join(raiz, 'data', 'tareas.json'), null);
  const tareas = Array.isArray(tareasCrudo) ? tareasCrudo : tareasCrudo?.tareas ?? [];
  if (tareas.length === 0) return { generadas: [], omitidas: [], motivo: 'no hay data/tareas.json' };

  const modelsdev = await leerJson(path.join(raiz, 'data', 'modelsdev.json'), null);
  const ias = new Map();
  for (const fichero of await listarJson(path.join(raiz, 'data', 'ias'))) {
    const ia = await leerJson(path.join(raiz, 'data', 'ias', fichero), null);
    if (ia?.slug) ias.set(ia.slug, ia);
  }

  const dirBorradores = path.join(raiz, 'agentes', 'borradores', 'guias');
  const generadas = [];
  const omitidas = [];

  for (const tarea of tareas) {
    const resultado = await leerJson(path.join(raiz, 'data', 'resultados', `${tarea.slug}.json`), null);
    if (!resultado) {
      omitidas.push({ tarea: tarea.slug, motivo: 'sin resultados' });
      continue;
    }

    const ranking = listaApps(resultado);
    const firma = hash(JSON.stringify({
      f: resultado.fuentes?.map((f) => [f.nombre, f.fecha_datos]) ?? [],
      r: ranking.map((a) => [a.slug, a.modelo, a.posicion, a.nota]),
    }));

    const existente = await leerJson(path.join(dirBorradores, `${tarea.slug}.json`), null);
    const revision = await leerJson(
      path.join(raiz, 'agentes', 'revisor', 'estado', 'guias', `${tarea.slug}.json`),
      null,
    );
    const rechazada = revision?.estado === 'rechazado';
    const publicada = await leerJson(path.join(raiz, 'data', 'guias', `${tarea.slug}.json`), null);
    const publicadaVieja = Boolean(publicada && !esFormatoNuevo(publicada));
    const motivoRehacer = rechazada
      ? 'la última revisión fue un rechazo'
      : publicadaVieja
        ? 'la guía publicada está en formato viejo'
        : null;

    if (existente?.firma === firma && !motivoRehacer) {
      omitidas.push({ tarea: tarea.slug, motivo: 'no han cambiado los resultados' });
      continue;
    }
    if (existente?.firma === firma && motivoRehacer && existente.actualizado === hoy) {
      omitidas.push({ tarea: tarea.slug, motivo: `ya se rehízo hoy (${motivoRehacer})` });
      continue;
    }

    const fuenteRanking = resultado.fuente_ranking ?? 'lmarena';
    const nombreFuente = fuenteRanking === 'epoch' ? 'Epoch AI' : 'LMArena';
    const fechaDatos =
      resultado.fuentes?.find((f) => f.nombre === nombreFuente)?.fecha_datos ?? resultado.fecha_datos ?? null;

    const guia = {
      tarea: tarea.slug,
      titulo: nombreGuia(tarea.titulo),
      fecha: hoy,
      actualizado: hoy,
      firma,
      fuente_ranking: fuenteRanking,
      aviso: tarea.aviso ?? resultado.aviso ?? null,
      resumen: resumenDe({ tarea, ranking, fuenteRanking }),
      ranking,
      // Transición: la web antigua lee «pagando» hasta que Claude la cambie.
      pagando: ranking,
      que_sabe_hacer: capacidadesDeApps({ resultado, ias, modelsdev }),
      por_que: porQue({ ranking, fechaDatos, fuenteRanking }),
      fuentes: Array.isArray(resultado.fuentes) ? resultado.fuentes : [],
    };

    await escribirJson(path.join(dirBorradores, `${tarea.slug}.json`), guia);
    generadas.push(tarea.slug);
    log(`  Guía preparada: ${tarea.slug}`);
  }

  return { generadas, omitidas };
}
