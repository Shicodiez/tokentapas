import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import { corto } from './comun.mjs';

const SISTEMA = `Eres el Analista de TokenTapas, una web en castellano que cuenta lo que cuestan las inteligencias artificiales y sus novedades. Escribes para Sergio, que decide los cambios.

TU TRABAJO
- Propón entre 3 y 5 mejoras concretas para la web, en castellano sencillo y sin jerga.
- Usa SOLO las cifras que aparecen en los DATOS. No inventes ni calcules cifras nuevas. Si algo no está en los datos, no lo menciones.
- Cada propuesta lleva: un título corto, el porqué (qué problema hay y qué mejorarías) y la lista de cifras o datos en los que te apoyas.
- No cambies nada tú: solo propones. Sergio decide.
- No uses la palabra "España".
- Nada de propuestas genéricas ("mejorar el SEO") sin apoyarte en los datos.

FORMATO (solo JSON, sin markdown):
{"propuestas":[{"titulo":"...","porque":"...","datos_usados":["..."]}]}`;

const NUMERO = /\d+(?:[.,]\d+)*/g;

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

export async function escribirPropuestas({ datos }) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return { ok: false, propuestas: [], motivo: 'falta la clave de DeepSeek' };
  }

  const usuario = [
    'DATOS sacados por código (esta es la única información que puedes usar):',
    JSON.stringify(datos, null, 2),
    '',
    'Escribe ahora las propuestas.',
  ].join('\n');

  let salida;
  try {
    const respuesta = await preguntarDeepSeek({ sistema: SISTEMA, usuario, maxTokens: 1400 });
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
    if (/\bEspaña\b/i.test(`${titulo} ${porque}`)) {
      descartadas.push(`«${titulo}»: usa la palabra España`);
      continue;
    }
    if (/(?:https?:\/\/|www\.)/i.test(`${titulo} ${porque}`)) {
      descartadas.push(`«${titulo}»: lleva enlaces`);
      continue;
    }
    const usados = numerosDe(`${titulo} ${porque}`);
    const fuera = [...usados].filter((n) => !permitidos.has(n));
    if (fuera.length > 0) {
      descartadas.push(`«${titulo}»: usa cifras que no están en los datos (${fuera.slice(0, 4).join(', ')})`);
      continue;
    }
    propuestas.push({
      titulo,
      porque,
      datos_usados: Array.isArray(p?.datos_usados)
        ? p.datos_usados.map((d) => corto(d, 200)).filter(Boolean).slice(0, 8)
        : [],
    });
  }

  if (propuestas.length === 0) {
    return {
      ok: false,
      propuestas: [],
      motivo: descartadas[0] ?? 'DeepSeek no ha propuesto nada que se pueda usar',
    };
  }

  return { ok: true, propuestas: propuestas.slice(0, 5), descartadas };
}
