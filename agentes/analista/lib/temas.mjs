// Junta lo que sube en Google Trends y en Wikipedia y mira si la web ya tiene
// una guía o una clase de ese tema. Todo es código: aquí no se llama a la IA.

import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { leerJson, leerTexto, normalizarTexto } from '../../comun/util.mjs';
import { normalizarTema } from './tendencias.mjs';

const ALIAS = new Map(
  [
    ['prompt engineering', 'prompt'],
    ['ingenieria de prompts', 'prompt'],
    ['ingenieria de instrucciones', 'prompt'],
    ['ai agent', 'agente de ia'],
    ['autonomous agent', 'agente de ia'],
    ['agente autonomo', 'agente de ia'],
    ['intelligent agent', 'agente de ia'],
    ['large language model', 'modelo de lenguaje'],
    ['language model', 'modelo de lenguaje'],
    ['generative artificial intelligence', 'ia generativa'],
    ['generative ai', 'ia generativa'],
    ['hallucination', 'alucinacion'],
    ['hallucinations', 'alucinacion'],
    ['machine learning', 'aprendizaje automatico'],
    ['deep learning', 'aprendizaje profundo'],
    ['neural network', 'red neuronal'],
    ['artificial intelligence', 'inteligencia artificial'],
  ].map(([a, b]) => [normalizarTexto(a), normalizarTexto(b)]),
);

const PALABRAS_VACIAS = new Set([
  'para', 'como', 'desde', 'sobre', 'este', 'esta', 'estos', 'estas', 'cada', 'todo',
  'todos', 'toda', 'todas', 'the', 'and', 'with', 'from', 'that', 'this', 'your',
  'con', 'por', 'los', 'las', 'del', 'una', 'uno', 'unos', 'unas', 'que', 'sus',
]);

export async function leerContenidoWeb({ raiz }) {
  const contenido = [];

  const tareas = await leerJson(path.join(raiz, 'agentes', 'tareas.json'), null);
  for (const tarea of tareas?.tareas ?? []) {
    if (!tarea?.slug || !tarea?.titulo) continue;
    contenido.push({
      tipo: 'guia',
      slug: tarea.slug,
      titulo: tarea.titulo,
      descripcion: tarea.descripcion ?? '',
    });
  }

  const escuela = await leerTexto(path.join(raiz, 'src', 'lib', 'escuela.ts'));
  if (escuela) {
    const re = /\{\s*slug:\s*'([^']+)'\s*,\s*titulo:\s*'([^']+)'[\s\S]*?descripcion:\s*'([^']*)'/g;
    for (const m of escuela.matchAll(re)) {
      contenido.push({
        tipo: 'clase',
        slug: m[1],
        titulo: m[2],
        descripcion: m[3] ?? '',
      });
    }
  }

  try {
    const dirGuias = path.join(raiz, 'data', 'guias-fondo');
    for (const f of (await readdir(dirGuias)).filter((x) => x.endsWith('.json'))) {
      const g = await leerJson(path.join(dirGuias, f), null);
      if (!g?.slug || !g?.titulo) continue;
      contenido.push({
        tipo: 'guia',
        slug: g.slug,
        titulo: g.titulo,
        descripcion: `${g.titulo_google ?? ''} ${g.descripcion ?? ''}`.trim(),
      });
    }
  } catch {
    /* sin guías a fondo */
  }

  try {
    const dirIas = path.join(raiz, 'data', 'ias');
    for (const f of (await readdir(dirIas)).filter((x) => x.endsWith('.json'))) {
      const ia = await leerJson(path.join(dirIas, f), null);
      if (!ia?.slug || !ia?.nombre) continue;
      contenido.push({
        tipo: 'ficha',
        slug: ia.slug,
        titulo: ia.nombre,
        descripcion: `${ia.nombre} ${ia.descripcion ?? ''}`.trim(),
      });
    }
  } catch {
    /* sin fichas */
  }

  return contenido;
}

function palabrasDe(tema) {
  const normal = normalizarTexto(tema);
  const traducido = ALIAS.get(normal) ?? normal;
  return traducido
    .split(' ')
    .filter((palabra) => palabra.length >= 4 && !PALABRAS_VACIAS.has(palabra));
}

export function buscarEnWeb(tema, contenido, max = 3) {
  const palabras = palabrasDe(tema);
  if (palabras.length === 0) return [];
  const encontrados = [];
  for (const item of contenido ?? []) {
    const texto = normalizarTexto(`${item?.titulo ?? ''} ${item?.descripcion ?? ''} ${item?.slug ?? ''}`);
    if (!palabras.every((palabra) => texto.includes(palabra))) continue;
    encontrados.push({ tipo: item.tipo, slug: item.slug, titulo: item.titulo });
    if (encontrados.length >= max) break;
  }
  return encontrados;
}

// Para añadir otra fuente más adelante (la API oficial de Google Trends o
// Search Console) basta con un lector nuevo que devuelva temas y pasarlo aquí;
// el resto del Analista no cambia.
export function combinarTemas({
  tendencias,
  wikipedia,
  contenidoWeb,
  minDias = 2,
  umbralWiki = 30,
  max = 12,
} = {}) {
  const mapa = new Map();

  for (const termino of tendencias ?? []) {
    if ((termino?.dias ?? 0) < minDias) continue;
    const clave = normalizarTema(termino.tema);
    if (!clave) continue;
    mapa.set(clave, {
      tema: termino.tema,
      dias: termino.dias,
      paises: termino.paises ?? null,
      fuente: 'Google Trends',
      trafico: termino.trafico ?? null,
    });
  }

  for (const tema of wikipedia?.temas ?? []) {
    if (tema?.porcentaje === null || tema?.porcentaje === undefined) continue;
    if (tema.porcentaje < umbralWiki) continue;
    const clave = normalizarTema(tema.tema);
    if (!clave) continue;
    const previo = mapa.get(clave);
    const wikipediaDato = {
      porcentaje: tema.porcentaje,
      actual: tema.actual,
      anterior: tema.anterior,
      proyectos: (tema.proyectos ?? []).length,
    };
    if (previo) {
      previo.fuente = 'Google Trends y Wikimedia';
      previo.wikipedia = wikipediaDato;
    } else {
      mapa.set(clave, {
        tema: tema.tema,
        dias: 7,
        paises: null,
        fuente: 'Wikimedia',
        wikipedia: wikipediaDato,
      });
    }
  }

  return [...mapa.values()]
    .map((tema) => ({
      ...tema,
      ya_en_web: buscarEnWeb(tema.tema, contenidoWeb),
    }))
    .sort(
      (a, b) =>
        (b.dias ?? 0) - (a.dias ?? 0) ||
        (b.wikipedia?.porcentaje ?? -Infinity) - (a.wikipedia?.porcentaje ?? -Infinity) ||
        String(a.tema).localeCompare(String(b.tema)),
    )
    .slice(0, max);
}
