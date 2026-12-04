import path from 'node:path';
import {
  escribirJson,
  hash,
  leerJson,
  listarJson,
  normalizar,
} from '../../comun/util.mjs';

const MAX_APPS = 5;

function listaApps(resultado, plan) {
  return (Array.isArray(resultado?.[plan]) ? resultado[plan] : []).slice(0, MAX_APPS).map((a) => ({
    slug: a.slug,
    nombre: a.nombre,
    modelo: a.modelo,
    posicion: a.posicion,
    nota: a.nota,
    categoria: a.categoria ?? null,
  }));
}

function palabrasAprox(tokens) {
  const bruto = tokens * 0.75;
  if (!(bruto > 0)) return 0;
  const paso = 10 ** Math.max(0, Math.floor(Math.log10(bruto)) - 1);
  return Math.round(bruto / paso) * paso;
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
    // memoria_contexto viene en tokens (models.dev). 1 token ≈ 0,75 palabras: se redondea a 2 cifras.
    // Por debajo de 3.000 palabras no es «memoria» de conversación (p. ej. modelos de vídeo): no se muestra.
    const palabras = palabrasAprox(Number(modelo.memoria_contexto));
    if (palabras >= 3000) frases.push(`Memoria de unas ${palabras.toLocaleString('es-ES')} palabras (aprox.)`);
  }
  return frases.slice(0, 5);
}

function capacidadesDeApps({ resultado, ias, modelsdev }) {
  const salida = {};
  const apps = [...(resultado?.gratis ?? []), ...(resultado?.pagando ?? [])];
  const vistos = new Set();
  for (const fila of apps) {
    if (vistos.has(fila.slug)) continue;
    vistos.add(fila.slug);
    const capacidades = [];
    const idMostrado = modelsdev?.indice?.[normalizar(fila.modelo)];
    const capMostrado = idMostrado ? modelsdev?.modelos?.[idMostrado] : null;
    for (const frase of frasesCapacidades(capMostrado)) capacidades.push(frase);

    const ia = ias.get(fila.slug);
    const entradas = [...(ia?.modelos?.gratis ?? []), ...(ia?.modelos?.pago ?? [])];
    for (const entrada of entradas) {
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

function tieneNumeros(gratis, pagando) {
  return [...gratis, ...pagando].some((a) => Number.isFinite(Number(a.posicion)));
}

function resumenDe({ tarea, gratis, pagando, fuenteRanking }) {
  const conNumeros = tieneNumeros(gratis, pagando);
  if (!conNumeros) {
    return 'Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.';
  }

  const esEpoch = fuenteRanking === 'epoch';
  const frases = [];
  if (gratis.length > 0) {
    const g = gratis[0];
    frases.push(
      `Para ${tarea.titulo.toLowerCase()}, la mejor opción gratis es ${g.nombre} con ${g.modelo}, en el puesto ${g.posicion}${esEpoch ? ' según los exámenes de Epoch AI' : ''}.`,
    );
  } else {
    frases.push(
      `Todavía no hay un plan gratis confirmado${esEpoch ? ' con nota en los exámenes de Epoch AI' : ''} para ${tarea.titulo.toLowerCase()}.`,
    );
  }
  if (pagando.length > 0) {
    const p = pagando[0];
    frases.push(
      `Si puedes pagar, ${p.nombre} con ${p.modelo} queda en el puesto ${p.posicion}${esEpoch ? ' según los exámenes de Epoch AI' : ''}.`,
    );
    frases.push('En los planes de pago normalmente tienes el mejor modelo de esa compañía.');
  } else {
    frases.push('Tampoco hay todavía un plan de pago confirmado con nota en los rankings.');
  }
  frases.push(
    esEpoch
      ? 'Los números vienen de los exámenes públicos de Epoch AI. No son una prueba nuestra.'
      : 'Los números vienen de los votos públicos de LMArena. No son una prueba nuestra.',
  );
  return frases.join(' ');
}

function porQue({ gratis, pagando, fechaDatos, fuenteRanking }) {
  const conNumeros = tieneNumeros(gratis, pagando);
  if (!conNumeros) {
    return [
      'Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.',
      'Mientras tanto no se inventan puestos ni notas: las columnas se quedan vacías.',
    ];
  }

  const frases = [];
  for (const a of gratis.slice(0, 3)) {
    frases.push(`${a.nombre} está en el puesto ${a.posicion} con ${a.modelo} en el plan gratis.`);
  }
  for (const a of pagando.slice(0, 3)) {
    frases.push(`${a.nombre} está en el puesto ${a.posicion} con ${a.modelo} en el plan de pago.`);
  }
  if (gratis.length === 0) frases.push('La columna Gratis se queda vacía hasta que un anuncio oficial confirme qué modelo usa el plan gratis.');
  if (pagando.length === 0) frases.push('La columna Pagando se queda vacía hasta que un anuncio oficial confirme qué modelo usa el plan de pago.');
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

    const firma = hash(JSON.stringify({
      f: resultado.fuentes?.map((f) => [f.nombre, f.fecha_datos]) ?? [],
      g: (resultado.gratis ?? []).map((a) => [a.slug, a.modelo, a.posicion, a.nota]),
      p: (resultado.pagando ?? []).map((a) => [a.slug, a.modelo, a.posicion, a.nota]),
    }));

    const existente = await leerJson(path.join(dirBorradores, `${tarea.slug}.json`), null);
    if (existente?.firma === firma) {
      omitidas.push({ tarea: tarea.slug, motivo: 'no han cambiado los resultados' });
      continue;
    }

    const gratis = listaApps(resultado, 'gratis');
    const pagando = listaApps(resultado, 'pagando');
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
      aviso: tarea.aviso ?? resultado.aviso ?? null,
      resumen: resumenDe({ tarea, gratis, pagando, fuenteRanking }),
      gratis,
      pagando,
      que_sabe_hacer: capacidadesDeApps({ resultado, ias, modelsdev }),
      por_que: porQue({ gratis, pagando, fechaDatos, fuenteRanking }),
      fuentes: Array.isArray(resultado.fuentes) ? resultado.fuentes : [],
    };

    await escribirJson(path.join(dirBorradores, `${tarea.slug}.json`), guia);
    generadas.push(tarea.slug);
    log(`  Guía preparada: ${tarea.slug}`);
  }

  return { generadas, omitidas };
}

