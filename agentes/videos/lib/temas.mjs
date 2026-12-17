// De dónde salen los vídeos: TODO el material de la web, lo de siempre y lo que va saliendo (Sergio, 17 dic 2026).
// Cada pieza se convierte en un «tema» con la misma forma que un truco: { tipo, titulo, ia, nombra, permite, fuente, pagina, fecha }.
//   nombra: IAs que la solución tiene que decir. Vacío: el consejo vale para cualquiera y no se nombra ninguna.
//   permite: otras marcas que pueden salir. fuente: lo único que el guion puede dar por cierto.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { leerJson } from '../../comun/util.mjs';
import { fuenteTruco, nombreIA, slugDe } from './reglas.mjs';

// peso: cuánto prisa tiene ese material por volver a salir. rotulo: primera línea de la pizarra (16 letras como mucho).
export const TIPOS = {
  truco: { peso: 2.5, rotulo: 'Truco de la casa', que: 'un truco de IA' },
  comparativa: { peso: 2, rotulo: 'Cara a cara', que: 'una diferencia entre dos IAs', regla: 'Cuenta UNA sola diferencia de la fuente, la más útil para ese cliente, y di para qué le conviene cada una. No digas cuál es mejor, quién gana ni quién va primera: eso cambia cada día.' },
  guia: { peso: 1.5, rotulo: 'De la guía', que: 'una IA o un tema de IA explicado fácil', regla: 'La fuente es larga: elige UNA sola idea, la más útil o la que menos gente sabe, y olvida el resto.' },
  novedad: { peso: 1.5, rotulo: 'Recién salido', que: 'una novedad de IA', regla: 'Cuenta qué se puede hacer ahora y para qué le sirve al cliente. Nada de «hoy», «ayer» ni fechas: el vídeo puede salir días después.' },
  tarea: { peso: 1, rotulo: 'Pídeselo así', que: 'una manera de pedirle las cosas a la IA', regla: 'Elige UN solo consejo de la fuente.' },
  privacidad: { peso: 1, rotulo: 'Ojo a tus datos', que: 'qué hace una IA con lo que le escribes y cómo controlarlo', regla: 'Elige UN solo punto, mejor uno que el cliente pueda cambiar. Sin meter miedo. Si nombras un ajuste, dilo de forma que se encuentre.' },
  escuela: { peso: 1, rotulo: 'De la escuela', que: 'un consejo para usar mejor la IA' },
  tematica: { peso: .6, rotulo: 'Herramientas', que: 'una herramienta de IA hecha solo para una cosa', regla: 'Nombra UNA sola herramienta, la que tenga el nombre más fácil de decir en voz alta, y qué hace según la fuente.' },
  cuece: { peso: .6, rotulo: 'Lo que se cuece', que: 'una idea de lo que hace la gente con la IA', regla: 'No digas nombres de proyectos ni de personas: cuenta la idea y cómo pedírsela a la inteligencia artificial.' },
};
const DIAS_NOVEDAD = 21, FRESCA = 4;
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f«»¿¡]/g, '').trim();
const limpio = (t) => String(t ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const sinHtml = (t) => limpio(String(t).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;|&gt;/g, '')).replace(/\s+([.,;:»)])/g, '$1');
const lineas = (...l) => l.flat().filter(Boolean).join('\n');
const nombresDe = (...ias) => ias.filter(Boolean).map(nombreIA).filter(Boolean);

async function carpeta(raiz, dir) {
  const ficheros = await readdir(path.join(raiz, dir)).catch(() => []);
  return (await Promise.all(ficheros.filter((f) => f.endsWith('.json')).map((f) => leerJson(path.join(raiz, dir, f), null)))).filter(Boolean);
}
const lista = async (raiz, f) => { const d = await leerJson(path.join(raiz, f), []); return Array.isArray(d) ? d : []; };

const deTruco = (t) => ({ tipo: 'truco', titulo: t.titulo, ia: t.ia, nombra: nombresDe(t.ia), fuente: fuenteTruco(t), pagina: `/trucos/${slugDe(t.titulo)}/`, fecha: t.fecha });

function deGuia(g) {
  const textos = (g.bloques ?? []).filter((b) => !b.especial && !b.prompts).flatMap((b) => [
    ...(b.parrafos ?? []), ...(b.tarjetas ?? []).map((x) => `${x.t}: ${x.d}`), ...(b.puntos ?? []), ...(b.preguntas ?? []).map((x) => `${x.p} ${x.r}`)]).map(limpio);
  const nombra = nombresDe(...(g.comparar ?? [g.ia]));
  return { tipo: g.comparar ? 'comparativa' : 'guia', titulo: g.titulo, ia: g.ia ?? null, nombra, permite: g.ia === 'meta-ai' ? ['WhatsApp', 'Instagram', 'Facebook'] : [],
    fuente: lineas(`Título: ${g.titulo}`, `En corto: ${limpio(g.respuesta)}`, textos.map((t) => `- ${t}`)), pagina: `/guias/${g.slug}/`, fecha: g.publicado };
}

function dePrivacidad(f) {
  if (!f.privacidad?.puntos?.length || !nombreIA(f.slug)) return null;
  return { tipo: 'privacidad', titulo: `Qué hace ${f.nombre} con lo que le escribes`, ia: f.slug, nombra: nombresDe(f.slug), permite: f.slug === 'meta-ai' ? ['WhatsApp', 'Instagram', 'Facebook'] : [],
    fuente: lineas(`IA: ${f.nombre}`, f.privacidad.resumen, f.privacidad.puntos.map((p) => `- ${limpio(p)}`)), pagina: `/ia/${f.slug}/`, fecha: f.privacidad.actualizado };
}

async function deNovedades(raiz, hoy) {
  const dir = path.join(raiz, 'data/novedades'); const ficheros = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.md'));
  const todas = await Promise.all(ficheros.map(async (f) => {
    const [, cabeza = '', cuerpo = ''] = (await readFile(path.join(dir, f), 'utf8')).replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
    const campo = (k) => cabeza.match(new RegExp(`^${k}:\\s*"?(.*?)"?\\s*$`, 'm'))?.[1] ?? null;
    const [titulo, fecha, ia] = [campo('titulo'), campo('fecha'), campo('ia')];
    if (!titulo || !fecha || !nombreIA(ia) || campo('indexar') === 'false' || dias(fecha, hoy) > DIAS_NOVEDAD) return null;
    const texto = limpio(cuerpo.split(/^## C[oó]mo encaja/m)[0].replace(/^#+\s*/gm, '')).slice(0, 2600);
    return { tipo: 'novedad', titulo, ia, nombra: nombresDe(ia), fuente: lineas(`Novedad de ${nombreIA(ia)}: ${titulo}`, limpio(campo('resumen')), texto), pagina: `/novedades/${f.replace(/\.md$/, '')}/`, fecha };
  }));
  return todas.filter(Boolean);
}

async function deTareas(raiz) {
  const { tareas = [] } = await leerJson(path.join(raiz, 'agentes/tareas.json'), {});
  const { consejos } = await import(pathToFileURL(path.join(raiz, 'src/data/consejos.ts')).href).catch(() => ({ consejos: {} }));
  return tareas.filter((t) => consejos[t.slug]).map((t) => { const c = consejos[t.slug];
    return { tipo: 'tarea', titulo: `Cómo pedirle a la IA: ${t.titulo.charAt(0).toLowerCase()}${t.titulo.slice(1)}`, ia: null, nombra: [], fuente: lineas(`Para: ${t.titulo}. ${t.descripcion}`, c.entrada, `Ejemplo de petición: ${c.pideloAsi}`, c.trucos.map((x) => `- ${limpio(x)}`), `Ojo: ${c.cuidado}`), pagina: `/que-ia-uso/${t.slug}/`, fecha: null }; });
}

// De cada clase salen varios temas: los consejos que empiezan con una frase en negrita. Así las clases nuevas entran solas.
async function deEscuela(raiz) {
  const indice = await readFile(path.join(raiz, 'src/lib/escuela.ts'), 'utf8').catch(() => '');
  const temas = [];
  for (const [, slug, clase, de] of indice.matchAll(/slug:\s*'([^']+)',\s*titulo:\s*'([^']+)',\s*lista:\s*true,\s*descripcion:\s*'([^']+)'/g)) {
    const astro = await readFile(path.join(raiz, 'src/pages/escuela', `${slug}.astro`), 'utf8').catch(() => '');
    const [, datos = '', pagina = ''] = astro.split(/^---$/m);
    const consejos = [...datos.matchAll(/const (?:trucos|errores)\b[^=]*= \[([\s\S]*?)\n\];/g)].flatMap(([, l]) => [...l.matchAll(/\{ t: '([^']+)', d: '([^']+)' \}/g)].map(([, t, d]) => [t, d]));
    for (const [, li] of pagina.matchAll(/<li>([\s\S]*?)<\/li>/g)) { const m = li.match(/^\s*<strong>([\s\S]*?)<\/strong>([\s\S]*)$/); if (m && !li.includes('{')) consejos.push([sinHtml(m[1]), sinHtml(m[2])]); }
    for (const [t, d] of consejos) {
      const idea = t.replace(/[.:,]+$/, '');
      if (idea.length < 11 || idea.length > 70 || /^(desde|y|con|sin|en|para la|documentos|instrucciones|ejemplos|a veces|chat|las extensiones|antes de decidirte|no encontrado)\b/i.test(llano(idea)) || d.length < 45 || /\babajo\b|\barriba\b|\bclase\b|\(\s*\)/.test(`${t} ${d}`)) continue;
      temas.push({ tipo: 'escuela', titulo: `${idea} (La escuela: ${clase})`, ia: null, nombra: [], fuente: lineas(`Clase: ${clase}. ${de}`, `Consejo: ${t} ${d}`), pagina: `/escuela/${slug}/`, fecha: null });
    }
  }
  // Mezcladas, para que no salgan seguidos todos los de la misma clase
  const turno = new Map(); const orden = temas.map((t) => { const n = turno.get(t.pagina) ?? 0; turno.set(t.pagina, n + 1); return { t, n }; });
  return orden.sort((a, b) => a.n - b.n).map((x) => x.t);
}

const deTematica = (t) => (t.herramientas?.length ? { tipo: 'tematica', titulo: `Herramientas de IA por temática: ${t.nombre}`, ia: null, nombra: [], permite: t.herramientas.map((h) => h.nombre), fuente: lineas(`Tema: ${t.nombre}`, t.herramientas.map((h) => `- ${h.nombre}: ${limpio(h.frase)}`)), pagina: '/tematicas/', fecha: null } : null);
const cuece = (titulo, fecha, ...f) => ({ tipo: 'cuece', titulo, ia: null, nombra: [], fuente: lineas(f), pagina: '/lo-que-se-cuece/', fecha });

export async function todosLosTemas(raiz, hoy) {
  const [trucos, guias, fichas, novedades, tareas, escuela, tematicas, gente, montajes, complementos] = await Promise.all([
    lista(raiz, 'data/trucos.json'), carpeta(raiz, 'data/guias-fondo'), carpeta(raiz, 'data/ias'), deNovedades(raiz, hoy), deTareas(raiz), deEscuela(raiz),
    lista(raiz, 'data/tematicas.json'), lista(raiz, 'data/trucos-gente.json'), lista(raiz, 'data/montajes.json'), lista(raiz, 'data/complementos.json')]);
  const vale = (x) => x?.indexar !== false;   // lo que no se le enseña a Google tampoco va a las redes
  const temas = [
    ...trucos.filter((t) => t?.titulo && t.fuentes?.length && vale(t) && nombreIA(t.ia)).map(deTruco),
    ...guias.map(deGuia), ...novedades, ...tareas, ...fichas.map(dePrivacidad), ...escuela, ...tematicas.map(deTematica),
    ...gente.filter((x) => vale(x) && x.titulo && x.prompt).map((x) => cuece(x.titulo, x.fecha, `Idea: ${x.titulo}. ${x.para_que}`, `Cómo se usa: ${limpio(x.como_usarlo)}`)),
    ...montajes.filter((x) => vale(x) && x.titulo && x.idea_para_ti).map((x) => cuece(x.titulo, x.fecha, `Lo que ha montado alguien: ${limpio(x.que_es)}`, limpio(x.por_que_mola), `Idea para ti: ${limpio(x.idea_para_ti)}`)),
    ...complementos.filter((x) => vale(x) && x.nombre && x.que_hace).map((x) => cuece(`Complemento: ${x.nombre}`, x.fecha, `Un complemento para ${x.donde}. ${limpio(x.que_hace)}`, limpio(x.para_quien), x.ojo && `Aviso: ${limpio(x.ojo)}`)),
  ].filter(Boolean);
  const vistos = new Set();
  return temas.filter((t) => !vistos.has(t.titulo) && vistos.add(t.titulo));
}

// Qué toca hoy. Nunca dos seguidos del mismo material si hay otro; una novedad reciente se cuela, porque caduca.
export function elegirTema(temas, registro, pedido = null, dichas = new Map(), hoy = null) {
  if (pedido) { const t = temas.find((x) => slugDe(x.titulo) === slugDe(pedido)); if (!t) throw new Error(`No existe el tema «${pedido}».`); return t; }
  // Un tema con un «No» de Sergio se vuelve a intentar con otro guion; con dos, se deja.
  const noes = (t) => registro.hechos.filter((h) => h.truco === t && dichas.get(h.id)?.orden === 'no').length;
  const hechos = new Set(registro.hechos.filter((h) => dichas.get(h.id)?.orden !== 'no' || noes(h.truco) > 1).map((h) => h.truco));
  const fallos = (t) => registro.fallos?.[t.titulo] ?? 0;
  const libres = temas.filter((t) => !hechos.has(t.titulo) && fallos(t) < 3);
  const serie = registro.hechos.map((h) => h.tipo ?? 'truco');
  const ultimo = serie.at(-1);
  const turno = (t) => { const i = serie.lastIndexOf(t.tipo); const espera = i < 0 ? Math.max(8, serie.length) : serie.length - 1 - i; return espera * (TIPOS[t.tipo]?.peso ?? 1); };
  const fresca = (t) => t.tipo === 'novedad' && hoy && t.fecha && dias(t.fecha, hoy) <= FRESCA && !serie.slice(-3).includes('novedad');
  const repiteIA = (t) => (registro.hechos.slice(-2).some((h) => (t.ia && h.ia === t.ia) || t.nombra?.some((n) => h.nombra?.includes(n))) ? 1 : 0);
  const nota = (t) => [t.tipo === ultimo ? 1 : 0, fallos(t), fresca(t) ? 0 : 1, -turno(t), repiteIA(t)];
  return libres.map((t, i) => ({ t, i, n: nota(t) })).sort((a, b) => {
    for (let k = 0; k < a.n.length; k++) if (a.n[k] !== b.n[k]) return a.n[k] - b.n[k];
    return a.t.fecha !== b.t.fecha ? ((a.t.fecha ?? '') < (b.t.fecha ?? '') ? 1 : -1) : a.i - b.i;
  })[0]?.t ?? null;
}
