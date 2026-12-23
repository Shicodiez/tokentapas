import path from 'node:path';
import {
  escribirJson,
  hash,
  leerJson,
  listarJson,
  normalizar,
} from '../../comun/util.mjs';
import { appsDeRanking, esFormatoNuevo } from '../../comun/guias.mjs';

// Cambiar este número cuando cambie el texto de las guías: así se rehacen
// todas una vez aunque los números del ranking sigan igual.
const VERSION_TEXTO_GUIA = 3;

// Categorías de LMArena (las de agentes/tareas.json) con su nombre sencillo.
// Sin palabras en inglés: la web es para cualquiera que hable castellano.
const NOMBRES_RANKING = {
  'text:overall': 'charlar de todo',
  'text:spanish': 'escribir en español',
  'text:english': 'escribir en inglés',
  'text:french': 'escribir en francés',
  'text:german': 'escribir en alemán',
  'text:chinese': 'escribir en chino',
  'text:japanese': 'escribir en japonés',
  'text:non_english': 'otros idiomas',
  'text:instruction_following': 'seguir instrucciones',
  'text:creative_writing': 'escribir historias',
  'text:math': 'matemáticas',
  'text:expert': 'preguntas de expertos',
  'text:coding': 'programar',
  'text:industry_software_and_it_services': 'programar para empresas',
  'text:industry_writing_and_literature_and_language': 'escribir textos',
  'text:industry_life_and_physical_and_social_science': 'ciencia y sociedad',
  'text:industry_business_and_management_and_financial_operations': 'negocios y números',
  'text:industry_legal_and_government': 'papeles y leyes',
  'text:industry_medicine_and_healthcare': 'salud',
  'text:industry_entertainment_and_sports_and_media': 'ocio y deportes',
  'webdev:overall': 'crear webs y apps',
  'document:overall': 'leer documentos',
  'vision:overall': 'entender imágenes',
  'search:overall': 'buscar en internet',
  'search_factuality:overall': 'comprobar datos',
  text_to_image: 'crear imágenes',
  'text_to_image:overall': 'crear imágenes',
  image_edit: 'retocar fotos',
  'image_edit:overall': 'retocar fotos',
  text_to_video: 'crear vídeo',
  'text_to_video:overall': 'crear vídeo',
  image_to_video: 'crear vídeo desde una foto',
  'image_to_video:overall': 'crear vídeo desde una foto',
  video_edit: 'retocar vídeo',
  'video_edit:overall': 'retocar vídeo',
};

export function nombreRanking(categoria) {
  if (!categoria) return null;
  return NOMBRES_RANKING[categoria] ?? NOMBRES_RANKING[String(categoria).split(':')[0]] ?? null;
}

function categoriasDistintas(ranking) {
  return new Set(ranking.map((a) => a?.categoria ?? null)).size > 1;
}

function puestoConRanking(app, variasCategorias, avisos, tarea) {
  const base = `en el puesto ${app?.posicion}`;
  if (!variasCategorias) return base;
  const nombre = nombreRanking(app?.categoria);
  if (nombre) return `${base} de ${nombre}`;
  if (app?.categoria && !avisos.some((a) => a.categoria === app.categoria)) {
    avisos.push({
      nivel: 'info',
      tipo: 'ranking',
      tarea: tarea?.slug ?? null,
      categoria: String(app.categoria),
      texto: `La guía ${tarea?.slug ?? ''} usa la categoría de ranking «${app.categoria}», que no tiene nombre sencillo en el diccionario; se deja sin nombre de ranking.`.replace(/\s+/g, ' ').trim(),
    });
  }
  return base;
}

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
  return Array.isArray(ia?.modelos?.mejor) ? ia.modelos.mejor : [];
}

// models.dev da la memoria en tokens, no en palabras. Misma regla que
// `puntoSaber` de la web: por debajo de 8.000 no se muestra; de 8.000 a
// 999.999 se dice en miles; desde un millón, en millones con dos decimales.
export function memoriaEnTokens(tokens) {
  const n = Number(tokens);
  if (!Number.isFinite(n) || n < 8000) return null;
  if (n >= 1000000) {
    const millones = Math.round(n / 10000) / 100;
    const numero = String(millones).replace('.', ',');
    return `Memoria de ${numero} ${millones === 1 ? 'millón' : 'millones'} de tokens`;
  }
  return `Memoria de ${Math.round(n / 1000)} mil tokens`;
}

export function frasesCapacidades(modelo) {
  if (!modelo) return [];
  const frases = [];
  if (modelo.lee_imagenes) frases.push('Entiende imágenes');
  if (modelo.lee_archivos) frases.push('Lee archivos y PDFs');
  if (modelo.lee_audio) frases.push('Entiende audio');
  if (modelo.lee_video) frases.push('Entiende vídeo');
  if (modelo.razona) frases.push('Razona paso a paso');
  if (modelo.herramientas) frases.push('Usa herramientas');
  const memoria = memoriaEnTokens(modelo.memoria_contexto);
  if (memoria) frases.push(memoria);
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

function resumenDe({ tarea, ranking, fuenteRanking, avisos }) {
  const conNumeros = ranking.some((a) => Number.isFinite(Number(a.posicion)));
  if (!conNumeros) {
    return 'Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.';
  }

  const esEpoch = fuenteRanking === 'epoch';
  const variasCategorias = categoriasDistintas(ranking);
  const top = ranking[0];
  const puesto = puestoConRanking(top, variasCategorias, avisos, tarea);
  const tareaTexto = tarea.titulo.toLowerCase();
  const fuente = esEpoch ? ' según los exámenes de Epoch AI' : '';
  const semilla = [...String(tarea.slug ?? tareaTexto)].reduce((n, c) => n + c.charCodeAt(0), 0);
  const variantes = [
    `Para ${tareaTexto}, hoy manda ${top.nombre} con ${top.modelo}, ${puesto}${fuente}.`,
    `Si lo que buscas es ${tareaTexto}, ${top.nombre} con ${top.modelo} va por delante: ${puesto}${fuente}.`,
    `En ${tareaTexto}, ${top.nombre} con ${top.modelo} se lleva el primer puesto: ${puesto}${fuente}.`,
    `Para ${tareaTexto}, lo que mejor funciona ahora es ${top.nombre} con ${top.modelo}, ${puesto}${fuente}.`,
  ];
  // «Se lleva el primer puesto: en el puesto 2» se contradice: esa frase, solo si de verdad es la 1.
  const elegida = semilla % variantes.length === 2 && Number(top.posicion) !== 1 ? 3 : semilla % variantes.length;
  const frases = [variantes[elegida]];
  const siguientes = ranking
    .slice(1, 3)
    .map((a) => `${a.nombre} con ${a.modelo}, ${puestoConRanking(a, variasCategorias, avisos, tarea)}`);
  if (siguientes.length > 0) frases.push(`Le siguen ${siguientes.join(' y ')}.`);
  frases.push(
    esEpoch
      ? 'Los números vienen de los exámenes públicos de Epoch AI. No son una prueba nuestra.'
      : 'Los números vienen de los votos públicos de LMArena. No son una prueba nuestra.',
  );
  return frases.join(' ');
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
  const avisos = [];

  for (const tarea of tareas) {
    const resultado = await leerJson(path.join(raiz, 'data', 'resultados', `${tarea.slug}.json`), null);
    if (!resultado) {
      omitidas.push({ tarea: tarea.slug, motivo: 'sin resultados' });
      continue;
    }

    const ranking = listaApps(resultado);
    const firma = hash(JSON.stringify({
      v: VERSION_TEXTO_GUIA,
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
    if (existente?.firma === firma && motivoRehacer && (existente.generado ?? existente.actualizado) === hoy) {
      omitidas.push({ tarea: tarea.slug, motivo: `ya se rehízo hoy (${motivoRehacer})` });
      continue;
    }

    const fuenteRanking = resultado.fuente_ranking ?? 'lmarena';

    const firmaRanking = (lista) =>
      JSON.stringify(
        (Array.isArray(lista) ? lista : []).map((a) => [a?.slug, a?.modelo, a?.posicion, a?.nota]),
      );
    const rankingPrevio = Array.isArray(existente?.ranking)
      ? existente.ranking
      : Array.isArray(publicada?.ranking)
        ? publicada.ranking
        : null;
    const mismoRanking = rankingPrevio !== null && firmaRanking(rankingPrevio) === firmaRanking(ranking);
    const fechaOriginal = existente?.fecha ?? publicada?.fecha ?? hoy;
    const actualizado = mismoRanking
      ? existente?.actualizado ?? publicada?.actualizado ?? fechaOriginal
      : hoy;

    const avisosGuia = [];
    const guia = {
      tarea: tarea.slug,
      titulo: nombreGuia(tarea.titulo),
      fecha: fechaOriginal,
      actualizado,
      generado: hoy,
      firma,
      fuente_ranking: fuenteRanking,
      aviso: tarea.aviso ?? resultado.aviso ?? null,
      resumen: resumenDe({ tarea, ranking, fuenteRanking, avisos: avisosGuia }),
      ranking,
      que_sabe_hacer: capacidadesDeApps({ resultado, ias, modelsdev }),
      fuentes: Array.isArray(resultado.fuentes) ? resultado.fuentes : [],
    };

    avisos.push(...avisosGuia);
    await escribirJson(path.join(dirBorradores, `${tarea.slug}.json`), guia);
    generadas.push(tarea.slug);
    log(`  Guía preparada: ${tarea.slug}`);
  }

  return { generadas, omitidas, avisos };
}
