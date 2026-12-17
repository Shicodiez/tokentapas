// Idiomas de TokenTapas (Sergio, 15 dic 2026: «todos los idiomas que podamos»).
// Para abrir un idioma basta con añadir su línea en src/idiomas/lista.json: el agente traductor hace el resto
// (textos en data/i18n/<código>.json y direcciones en src/idiomas/rutas/<código>.json). Sale solo en la web cuando su portada está entera.
import fs from 'node:fs';
import path from 'node:path';

export const ORIGEN = { codigo: 'es', nombre: 'Español' };

// Textos que la web necesita aunque no salgan en ninguna página española.
export const SUELTOS = ['Idiomas', '¿Qué IA uso?', 'La carta', 'La escuela', 'Trucos de la casa', 'Por temática', 'Novedades', 'Lo que se cuece', 'Lo legal', 'La IA, en raciones pequeñas.',
  // Botones de compartir (src/components/Compartir.astro): aquí para que el Revisor les ponga sello ANTES de salir en las páginas
  '¿A quién le vendría bien esto?', 'Compartir', 'Copiar enlace', '¡Enlace copiado!', 'No se ha podido copiar',
  // Textos de una página que aún no ha salido: se suben aquí primero para que, al publicarla, ya estén traducidos y con sello en todos los idiomas.
  // Cuando la página esté en la web, el archivo se deja en [].
  ...JSON.parse(fs.readFileSync(new URL('./adelantos.json', import.meta.url), 'utf8'))];

const ordinalEn = (n) => { const d = n % 100; return n + (d > 10 && d < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'); };
const ORDINAL = {
  en: ordinalEn, es: (n) => `${n}.º`, pt: (n) => `${n}.º`, it: (n) => `${n}º`, fr: (n) => (n === 1 ? '1er' : `${n}e`), nl: (n) => `${n}e`,
  de: (n) => `${n}.`, tr: (n) => `${n}.`, pl: (n) => `${n}.`, cs: (n) => `${n}.`, sv: (n) => `${n}:${[1, 2].includes(n % 10) && ![11, 12].includes(n % 100) ? 'a' : 'e'}`, ro: (n) => `${n}`, ja: (n) => `${n}位`, ko: (n) => `${n}위`, zh: (n) => `第${n}`,
};

function formato(html) {
  const base = html.split('-')[0];
  const local = `${html}-u-ca-gregory-nu-latn`; // siempre calendario normal y cifras 0-9
  const f = (d, m, a, opc) => new Date(Date.UTC(a, m, d)).toLocaleDateString(local, { ...opc, timeZone: 'UTC' });
  const coma = (1.5).toLocaleString(local).charAt(1);
  return {
    fecha: base === 'en' ? (d, m, a) => `${d} ${f(1, m, a, { month: 'long' })} ${a}` : (d, m, a) => f(d, m, a, { day: 'numeric', month: 'long', year: 'numeric' }),
    fechaCorta: base === 'en' ? (d, m) => `${d} ${f(1, m, 2026, { month: 'short' })}` : base === 'pt' ? (d, m) => `${d} ${f(1, m, 2026, { month: 'short' }).replace('.', '')}` : (d, m) => f(d, m, 2026, { day: 'numeric', month: 'short' }),
    ordinal: ORDINAL[base] ?? ((n) => `#${n}`),
    numero: (n) => (/^\d+,\d+$/.test(n) ? n.replace(',', coma) : n), // 1,05 → 1.05
  };
}

const leer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw new Error(`${f}: ${e.message}`); } };

export function cargarIdiomas(proyecto = process.cwd()) {
  const dir = path.join(proyecto, 'src/idiomas');
  return leer(path.join(dir, 'lista.json')).map((i) => ({
    latino: true, dir: 'ltr', ...i, formato: formato(i.html),
    ...(leer(path.join(dir, 'rutas', `${i.codigo}.json`)) ?? { secciones: null, paginas: {} }),
  }));
}
// Memoria de un idioma: lo fijo que escribe Claude manda sobre lo que escribe el agente.
export const cargarMemoria = (codigo, proyecto = process.cwd()) => ({ ...leer(path.join(proyecto, 'data/i18n', `${codigo}.json`)), ...leer(path.join(proyecto, 'src/idiomas', `${codigo}.json`)) });
// Versiones cortas de los títulos que, traducidos, no caben en Google: { título en español: versión corta }. Manda lo escrito a mano.
export const cargarTitulos = (codigo, proyecto = process.cwd()) => ({ ...leer(path.join(proyecto, 'data/i18n/titulos', `${codigo}.json`)), ...leer(path.join(proyecto, 'src/idiomas/titulos-cortos.json'))?.[codigo] });
