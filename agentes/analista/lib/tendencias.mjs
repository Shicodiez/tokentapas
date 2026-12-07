// Google Trends: solo el feed RSS oficial de «Tendencias del momento».
// Nada de /explore, /trends/api ni servicios de pago. El feed trae búsquedas
// generales; aquí se queda solo lo que tiene que ver con IA.
//
// Data source: Google Trends (https://www.google.com/trends)

import path from 'node:path';
import { leerJson } from '../../comun/util.mjs';
import { htmlATexto } from '../../comun/rss.mjs';

export const URL_GOOGLE_TRENDS = 'https://trends.google.com/trending/rss';
export const CITA_GOOGLE_TRENDS = 'Data source: Google Trends (https://www.google.com/trends)';

const GENERICOS = new Set(['google', 'microsoft', 'meta', 'apple', 'amazon', 'x']);

// Palabras que indican IA en varios idiomas. Se comparan como palabras
// completas (y sin acentos), así que «ia» no salta dentro de otra palabra.
const PALABRAS_IA = [
  // Las 10 IAs de la carta y sus compañías
  'ChatGPT', 'Claude', 'Gemini', 'Copilot', 'Grok', 'DeepSeek', 'Mistral', 'Mistral Vibe',
  'Meta AI', 'Qwen', 'Kimi', 'OpenAI', 'Anthropic', 'xAI', 'DeepMind',
  // Conceptos (castellano)
  'inteligencia artificial', 'IA', 'IA generativa', 'aprendizaje automático', 'aprendizaje profundo',
  'red neuronal', 'redes neuronales', 'modelo de lenguaje', 'modelo grande de lenguaje',
  'gran modelo de lenguaje', 'chatbot', 'chatbots', 'prompt', 'prompts', 'ingeniería de prompts',
  'ingeniería de instrucciones', 'agente de IA', 'agente inteligente', 'agente autónomo',
  'alucinación', 'alucinaciones', 'modelo de difusión', 'difusión estable', 'texto a imagen',
  'texto a vídeo', 'visión artificial', 'procesamiento de lenguaje natural', 'traducción automática',
  'reconocimiento de voz', 'síntesis de voz', 'ajuste fino', 'cadena de pensamiento', 'multimodal',
  'aprendizaje automático antagónico', 'model context protocol',
  // Conceptos (inglés)
  'artificial intelligence', 'AI', 'generative AI', 'generative artificial intelligence',
  'machine learning', 'deep learning', 'neural network', 'neural networks', 'language model',
  'large language model', 'LLM', 'LLMs', 'chatbot', 'chatbots', 'prompt', 'prompts',
  'prompt engineering', 'AI agent', 'intelligent agent', 'autonomous agent', 'hallucination',
  'hallucinations', 'diffusion model', 'stable diffusion', 'text-to-image', 'text-to-video',
  'computer vision', 'natural language processing', 'NLP', 'machine translation',
  'speech recognition', 'text to speech', 'fine-tuning', 'chain of thought', 'multimodal',
  'model context protocol', 'vibe coding',
  // Conceptos (portugués, francés, alemán, italiano)
  'inteligência artificial', 'aprendizado de máquina', 'aprendizagem automática', 'rede neural',
  'modelo de linguagem', 'IA generativa', 'intelligence artificielle', 'apprentissage automatique',
  'réseau neuronal', 'modèle de langage', 'IA générative', 'prompt engineering',
  'künstliche intelligenz', 'maschinelles lernen', 'neuronales netz', 'sprachmodell',
  'generative ki', 'intelligenza artificiale', 'apprendimento automatico', 'rete neurale',
  'modello linguistico', 'IA generativa',
  // Herramientas y modelos (solo nombres que no se confunden con palabras corrientes)
  'GPT', 'GPT-4', 'GPT-5', 'Llama', 'Gemma', 'DALL-E', 'DALL·E', 'Midjourney', 'Sora',
  'Stable Diffusion', 'Perplexity', 'NotebookLM', 'Hugging Face', 'HuggingFace', 'Ollama',
  'LM Studio', 'HuggingChat', 'Character.AI', 'Poe.com', 'ElevenLabs', 'Suno', 'Udio',
  'Runway ML', 'RunwayML', 'Luma Dream Machine', 'LumaLabs', 'Pika Labs', 'Pika.art',
  'Ideogram', 'Leonardo AI', 'Gamma.app', 'Napkin AI', 'Elicit.com', 'Otter.ai', 'DeepL',
  'Remove.bg', 'Lovable.dev', 'Bolt.new', 'v0.dev', 'Windsurf', 'Replit', 'Cursor AI',
  'Devin AI', 'ComfyUI', 'Automatic1111', 'OpenRouter', 'Groq', 'Together AI', 'Fireworks AI',
  'Replicate', 'Fal.ai', 'Claude Code', 'Gemini CLI', 'GitHub Copilot', 'Microsoft Copilot',
  'Qwen Chat', 'Kimi Chat', 'Mistral Le Chat',
];

// Términos sin espacios (japonés y coreano) que se buscan como subcadena.
const SUBCADENAS_IA = [
  '人工知能', '生成ai', 'チャットgpt', 'チャットボット', '機械学習', 'ディープラーニング',
  '인공지능', '챗gpt', '챗봇', '머신러닝',
];

const ESCAPE = /[.*+?^${}()|[\]\\]/g;

export function normalizarTema(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapar(texto) {
  return String(texto).replace(ESCAPE, '\\$&');
}

function contieneFrase(textoNormalizado, fraseNormalizada) {
  if (!textoNormalizado || !fraseNormalizada) return false;
  const re = new RegExp(`(^|\\s)${escapar(fraseNormalizada)}(?=\\s|$)`, 'u');
  return re.test(textoNormalizado);
}

// Nombres que también son personas, cosas o palabras corrientes (Kimi Antonelli,
// el horóscopo Géminis, Claude de nombre, «llama», el viento mistral…). Solo cuentan
// si el título trae además una pista clara de IA (revisión de Claude, 7 dic 2026).
const AMBIGUOS = new Set(
  [
    'claude', 'gemini', 'kimi', 'llama', 'sora', 'mistral', 'copilot', 'grok', 'qwen',
    'windsurf', 'replit', 'replicate', 'groq', 'suno', 'udio', 'gemma', 'poe', 'cursor',
    'ideogram', 'perplexity', 'meta', 'gpt',
  ].map(normalizarTema),
);
const PISTAS_IA = [
  'ai', 'ia', 'ki', 'chatbot', 'chat', 'app', 'prompt', 'modelo', 'model', 'modele', 'modell',
  'llm', 'openai', 'anthropic', 'google ai', 'deepmind', 'agent', 'agente', 'code', 'codigo',
].map(normalizarTema);
const SOLOS_VALEN = new Set(['claude', 'gemini', 'copilot', 'grok', 'qwen', 'perplexity'].map(normalizarTema));
// Siglas que solo cuentan en MAYÚSCULAS en el título original («aí» en portugués,
// «ai» como interjección, etc. no son IA).
const SIGLAS_MAYUSCULAS = new Set(['ai', 'ia', 'ki', 'llm', 'llms', 'nlp', 'gpt']);

export function crearFiltroIA({ palabrasExtra = [] } = {}) {
  const palabras = [...new Set([...PALABRAS_IA, ...palabrasExtra].map(normalizarTema).filter(Boolean))];
  const subcadenas = [...new Set(SUBCADENAS_IA.map(normalizarTema).filter(Boolean))];
  const fuertes = palabras.filter((p) => !AMBIGUOS.has(p) && !SIGLAS_MAYUSCULAS.has(p));
  const ambiguos = palabras.filter((p) => AMBIGUOS.has(p));
  const siglaEnMayusculas = (original) =>
    /(^|[^\p{L}\p{N}])(AI|IA|KI|LLMs?|NLP|GPT(?:-?\d[\w.]*)?)(?=$|[^\p{L}])/u.test(String(original ?? ''));
  return (titulo) => {
    const limpio = normalizarTema(titulo);
    if (!limpio) return false;
    const sigla = siglaEnMayusculas(titulo);
    const pista = sigla || PISTAS_IA.some((p) => !SIGLAS_MAYUSCULAS.has(p) && contieneFrase(limpio, p));
    for (const palabra of fuertes) {
      if (contieneFrase(limpio, palabra)) return true;
    }
    if (sigla) return true;
    // Un número de versión también es pista («Gemini 4», «Llama 4», «Claude 5»).
    const version = /(^|\s)\d+(\s|$)/.test(limpio);
    for (const palabra of ambiguos) {
      if (!contieneFrase(limpio, palabra)) continue;
      if (pista || version) return true;
      // Solo, sin nada más: vale para los que hoy casi siempre son la IA.
      if (limpio === palabra && SOLOS_VALEN.has(palabra)) return true;
    }
    for (const subcadena of subcadenas) {
      if (limpio.includes(subcadena)) return true;
    }
    return false;
  };
}

export function esTemaIA(titulo, opciones = {}) {
  return crearFiltroIA(opciones)(titulo);
}

export async function palabrasDeEquivalencias(raiz) {
  const equivalencias = await leerJson(path.join(raiz, 'agentes', 'equivalencias.json'), null);
  const extra = [];
  for (const [slug, app] of Object.entries(equivalencias?.apps ?? {})) {
    if (slug) extra.push(slug);
    for (const alias of Array.isArray(app?.alias) ? app.alias : []) extra.push(alias);
  }
  return extra.filter((palabra) => {
    const limpio = normalizarTema(palabra);
    return limpio && !GENERICOS.has(limpio);
  });
}

function etiqueta(xml, nombre) {
  const re = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, 'i');
  const m = re.exec(String(xml ?? ''));
  return m ? m[1] : '';
}

export function parsearFeedTendencias(xml) {
  const contenido = String(xml ?? '').replace(/^\uFEFF/, '').trim();
  if (!contenido) return { titulo: null, items: [] };

  const items = [];
  for (const bloque of contenido.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const trozo = bloque[0];
    const titulo = htmlATexto(etiqueta(trozo, 'title'));
    if (!titulo) continue;
    const trafico = htmlATexto(etiqueta(trozo, 'ht:approx_traffic')) || null;
    items.push({ titulo, trafico });
  }

  const titulo = htmlATexto(etiqueta(contenido.match(/<channel\b[\s\S]*?<\/channel>/i)?.[0] ?? '', 'title')) || null;
  return { titulo, items };
}

export function filtrarItemsIA(items, filtro = esTemaIA) {
  return (items ?? []).filter((item) => item?.titulo && filtro(item.titulo));
}

function numeroDeTrafico(valor) {
  const texto = String(valor ?? '').replace(/[^\d]/g, '');
  if (!texto) return null;
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

function traficoMayor(a, b) {
  const na = numeroDeTrafico(a);
  const nb = numeroDeTrafico(b);
  if (na === null) return b ?? a ?? null;
  if (nb === null) return a ?? b ?? null;
  return nb > na ? b : a;
}

function mejorTitulo(previo, nuevo) {
  const p = String(previo ?? '').trim();
  const n = String(nuevo ?? '').trim();
  if (!p) return n;
  if (!n) return p;
  if (/[A-ZÁÉÍÓÚÜÑ]/.test(p)) return p;
  return n;
}

export function estadoTendenciasVacio(maxDias = 60) {
  return {
    version: 1,
    actualizado: null,
    fuente: 'Google Trends',
    cita: CITA_GOOGLE_TRENDS,
    max_dias: maxDias,
    dias: [],
    terminos: {},
  };
}

export function actualizarTendencias({ existente, porPais, hoy, maxDias = 60 }) {
  const limite = Math.max(1, Math.min(365, Number(maxDias) || 60));
  const base = existente && typeof existente === 'object' ? existente : estadoTendenciasVacio(limite);
  const terminos = new Map(Object.entries(base.terminos ?? {}));
  const dias = new Set(Array.isArray(base.dias) ? base.dias : []);

  const paisesLeidos = Object.entries(porPais ?? {});
  if (paisesLeidos.length > 0) dias.add(hoy);

  for (const [codigo, items] of paisesLeidos) {
    const pais = String(codigo ?? '').trim().toUpperCase();
    if (!pais) continue;
    for (const item of items ?? []) {
      const titulo = String(item?.titulo ?? '').trim();
      if (!titulo) continue;
      const clave = normalizarTema(titulo);
      if (!clave) continue;
      const previo = terminos.get(clave) ?? { titulo, visto: {} };
      const visto = { ...(previo.visto ?? {}) };
      const dia = visto[hoy] ?? { trafico: null, paises: [] };
      const paises = new Set(Array.isArray(dia.paises) ? dia.paises : []);
      paises.add(pais);
      visto[hoy] = {
        trafico: traficoMayor(dia.trafico, item?.trafico ?? null),
        paises: [...paises].sort(),
      };
      terminos.set(clave, {
        titulo: mejorTitulo(previo.titulo, titulo),
        visto,
      });
    }
  }

  const listaDias = [...dias].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const recorte = listaDias.slice(-limite);
  const permitidos = new Set(recorte);

  for (const [clave, termino] of [...terminos.entries()]) {
    const visto = Object.fromEntries(
      Object.entries(termino?.visto ?? {}).filter(([fecha]) => permitidos.has(fecha)),
    );
    const fechas = Object.keys(visto).sort();
    if (fechas.length === 0) {
      terminos.delete(clave);
      continue;
    }
    const paises = new Set();
    for (const dato of Object.values(visto)) {
      for (const pais of dato?.paises ?? []) paises.add(pais);
    }
    terminos.set(clave, {
      titulo: termino.titulo,
      visto,
      primera: fechas[0],
      ultima: fechas[fechas.length - 1],
      dias: fechas.length,
      paises: paises.size,
      paises_vistos: [...paises].sort(),
      trafico: visto[fechas[fechas.length - 1]]?.trafico ?? null,
    });
  }

  return {
    ...estadoTendenciasVacio(limite),
    ...base,
    version: 1,
    fuente: 'Google Trends',
    cita: CITA_GOOGLE_TRENDS,
    max_dias: limite,
    dias: recorte,
    terminos: Object.fromEntries(
      [...terminos.entries()].sort(([a], [b]) => a.localeCompare(b)),
    ),
  };
}

export function resumenTendencias({ estado, hoy, dias = 7 }) {
  if (!estado || typeof estado !== 'object') {
    return {
      ok: false,
      motivo: 'todavía no hay tendencias guardadas',
      fuente: 'Google Trends',
      cita: CITA_GOOGLE_TRENDS,
      desde: null,
      hasta: hoy ?? null,
      terminos: [],
    };
  }

  const ventana = Math.max(1, Number(dias) || 7);
  const hasta = hoy ?? new Date().toISOString().slice(0, 10);
  const desde = new Date(`${hasta}T00:00:00Z`);
  desde.setUTCDate(desde.getUTCDate() - (ventana - 1));
  const desdeTexto = desde.toISOString().slice(0, 10);

  const terminos = [];
  for (const [clave, termino] of Object.entries(estado.terminos ?? {})) {
    const visto = Object.entries(termino?.visto ?? {})
      .filter(([fecha]) => fecha >= desdeTexto && fecha <= hasta)
      .sort(([a], [b]) => a.localeCompare(b));
    if (visto.length === 0) continue;
    const paises = new Set();
    for (const [, dato] of visto) {
      for (const pais of dato?.paises ?? []) paises.add(pais);
    }
    const ultimo = visto[visto.length - 1];
    terminos.push({
      tema: termino?.titulo || clave,
      clave,
      dias: visto.length,
      paises: paises.size,
      paises_vistos: [...paises].sort(),
      primera: visto[0][0],
      ultima: ultimo[0],
      trafico: ultimo[1]?.trafico ?? null,
    });
  }

  terminos.sort(
    (a, b) =>
      b.dias - a.dias ||
      b.paises - a.paises ||
      String(a.tema).localeCompare(String(b.tema)),
  );

  return {
    ok: true,
    fuente: 'Google Trends',
    cita: CITA_GOOGLE_TRENDS,
    desde: desdeTexto,
    hasta,
    terminos,
  };
}

export async function leerEstadoTendencias({ raiz }) {
  return leerJson(path.join(raiz, 'agentes', 'analista', 'estado', 'tendencias.json'), null);
}

export async function leerResumenTendencias({ raiz, hoy, dias = 7 }) {
  const estado = await leerEstadoTendencias({ raiz });
  return resumenTendencias({ estado, hoy, dias });
}
