import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { paisMencionado } from '../../comun/paises.mjs';
import { normalizarTexto } from '../../comun/util.mjs';
import { corto } from './comun.mjs';

const SISTEMA = `Eres el Analista de TokenTapas, una web en castellano que explica qué IA va mejor para cada cosa y cómo sacarle partido; NO habla de precios, planes ni nada de pago. Escribes para Sergio, que decide los cambios.

TU TRABAJO
- Propón entre 3 y 5 mejoras concretas para la web, en castellano sencillo y sin jerga.
- Cada propuesta lleva un tipo: "guia-nueva", "clase-nueva", "mejora" o "seo".
- Usa SOLO las cifras que aparecen en los DATOS. No inventes ni calcules cifras nuevas. Si algo no está en los datos, no lo menciones.
- Apóyate en los temas que suben y en las visitas y el SEO. Si un tema ya tiene guía o clase (campo "ya_en_web"), no propongas otra igual: propón una mejora de lo que ya hay.
- Cada propuesta lleva: un título corto, el porqué (qué problema hay y qué mejorarías) y la lista de cifras o datos en los que te apoyas.
- No cambies nada tú: solo propones. Sergio decide.
- Nada de pago: no menciones precios, planes, suscripciones, ofertas, descuentos, "gratis", "free" ni nada que suene a dinero.
- No nombres ningún país, región, continente ni ciudad.
- Si propones herramientas para una temática, solo pueden ser herramientas pensadas exclusivamente para esa temática. Nunca las 10 IAs generales de la carta ni suites que hacen de todo. Si no estás seguro, deja "herramientas" vacío.
- Nada de propuestas genéricas ("mejorar el SEO") sin apoyarte en los datos.
- No uses enlaces ni direcciones web.

FORMATO (solo JSON, sin markdown):
{"propuestas":[{"tipo":"guia-nueva|clase-nueva|mejora|seo","titulo":"...","porque":"...","datos_usados":["..."],"herramientas":["..."]}]}`;

const NUMERO = /\d+(?:[.,]\d+)*/g;
const TIPOS = new Set(['guia-nueva', 'clase-nueva', 'mejora', 'seo']);

const HERRAMIENTAS_GENERALES = new Set(
  [
    'chatgpt', 'claude', 'gemini', 'copilot', 'grok', 'deepseek', 'mistral', 'mistral vibe',
    'meta ai', 'qwen', 'kimi', 'openai', 'anthropic', 'google', 'microsoft', 'meta',
    'perplexity', 'notion', 'canva', 'figma', 'adobe', 'zapier', 'make', 'n8n', 'airtable',
    'slack', 'excel', 'word', 'powerpoint', 'gmail', 'outlook', 'drive', 'dropbox',
  ].map(normalizarTexto),
);

function normalizarNumero(bruto) {
  let s = String(bruto ?? '').trim();
  if (!s) return null;
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(4)));
}

function numerosDe(texto) {
  const set = new Set();
  let m;
  NUMERO.lastIndex = 0;
  while ((m = NUMERO.exec(String(texto ?? ''))) !== null) {
    const n = normalizarNumero(m[0]);
    if (n !== null) set.add(n);
  }
  return set;
}

function normalizarTipo(valor) {
  const normal = normalizarTexto(valor);
  if (normal === 'guia nueva') return 'guia-nueva';
  if (normal === 'clase nueva') return 'clase-nueva';
  if (normal === 'mejora') return 'mejora';
  if (normal === 'seo') return 'seo';
  return null;
}

function herramientasGenerales(lista) {
  const encontradas = [];
  for (const herramienta of lista) {
    const normal = normalizarTexto(herramienta);
    if (!normal) continue;
    const palabras = normal.split(' ');
    if (HERRAMIENTAS_GENERALES.has(normal) || palabras.some((palabra) => HERRAMIENTAS_GENERALES.has(palabra))) {
      encontradas.push(herramienta);
    }
  }
  return encontradas;
}

export async function escribirPropuestas({ datos, preguntar = preguntarDeepSeek } = {}) {
  const usaDeepSeekReal = preguntar === preguntarDeepSeek;
  if (usaDeepSeekReal && !process.env.DEEPSEEK_API_KEY) {
    return { ok: false, propuestas: [], motivo: 'falta la clave de DeepSeek' };
  }

  const datosParaIA = {
    ...datos,
    fuentes: Array.isArray(datos?.fuentes)
      ? datos.fuentes.map((fuente) => ({
          nombre: fuente?.nombre ?? null,
          cita: String(fuente?.cita ?? '')
            .replace(/https?:\/\/\S+/g, '')
            .replace(/\(\s*\)/g, '')
            .replace(/\s+/g, ' ')
            .trim(),
        }))
      : [],
  };

  const usuario = [
    'DATOS sacados por código (esta es la única información que puedes usar):',
    JSON.stringify(datosParaIA, null, 2),
    '',
    'Escribe ahora las propuestas.',
  ].join('\n');

  let salida;
  try {
    const respuesta = await preguntar({ sistema: SISTEMA, usuario, maxTokens: 1800 });
    salida = respuesta?.json;
  } catch (error) {
    return { ok: false, propuestas: [], motivo: `DeepSeek ha fallado: ${error.message}` };
  }

  if (!Array.isArray(salida?.propuestas)) {
    return { ok: false, propuestas: [], motivo: 'DeepSeek no ha devuelto una lista de propuestas' };
  }

  const permitidos = numerosDe(JSON.stringify(datos));
  const propuestas = [];
  const descartadas = [];

  for (const p of salida.propuestas.slice(0, 8)) {
    const titulo = corto(p?.titulo, 120);
    const porque = corto(p?.porque, 700);
    if (!titulo || titulo.length < 8 || !porque || porque.length < 30) {
      descartadas.push('una propuesta sin título o sin explicación suficiente');
      continue;
    }

    const tipo = normalizarTipo(p?.tipo) ?? 'mejora';
    const datosUsados = Array.isArray(p?.datos_usados)
      ? p.datos_usados.map((d) => corto(d, 200)).filter(Boolean).slice(0, 8)
      : [];
    const herramientas = Array.isArray(p?.herramientas)
      ? p.herramientas.map((h) => corto(h, 80)).filter(Boolean).slice(0, 8)
      : [];

    const texto = `${titulo} ${porque} ${datosUsados.join(' ')} ${herramientas.join(' ')}`;

    const pago = motivosDePago(texto);
    if (pago.length > 0) {
      descartadas.push(`«${titulo}»: habla de pago (${pago[0].tipo}: ${pago[0].texto})`);
      continue;
    }

    const pais = paisMencionado(texto);
    if (pais) {
      descartadas.push(`«${titulo}»: nombra un país, región o ciudad (${pais})`);
      continue;
    }

    if (/(?:https?:\/\/|www\.)/i.test(texto)) {
      descartadas.push(`«${titulo}»: lleva enlaces`);
      continue;
    }

    const generales = herramientasGenerales(herramientas);
    if (generales.length > 0) {
      descartadas.push(`«${titulo}»: propone herramientas generales para una temática (${generales.slice(0, 3).join(', ')})`);
      continue;
    }

    const usados = numerosDe(texto);
    const fuera = [...usados].filter((n) => !permitidos.has(n));
    if (fuera.length > 0) {
      descartadas.push(`«${titulo}»: usa cifras que no están en los datos (${fuera.slice(0, 4).join(', ')})`);
      continue;
    }

    const propuesta = {
      tipo: TIPOS.has(tipo) ? tipo : 'mejora',
      titulo,
      porque,
      datos_usados: datosUsados,
    };
    if (herramientas.length > 0) propuesta.herramientas = herramientas;
    propuestas.push(propuesta);
  }

  if (propuestas.length === 0) {
    return {
      ok: false,
      propuestas: [],
      motivo: descartadas[0] ?? 'DeepSeek no ha propuesto nada que se pueda usar',
      descartadas,
    };
  }

  return { ok: true, propuestas: propuestas.slice(0, 5), descartadas };
}
