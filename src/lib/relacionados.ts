// Enlaces a lo relacionado entre guías, trucos, escuela y fichas (16 dic 2026).
// Las guías y las clases se emparejan a mano; los trucos, por las palabras de su título y su texto (así valen también para los nuevos).
import { tareas, trucos, type Tarea, type Truco } from './data';
import { leccionesListas, type LeccionEscuela } from './escuela';

const CLASES_DE_TAREA: Record<string, string[]> = {
  'dudas-del-dia-a-dia': ['el-prompt-perfecto', 'instrucciones-y-memoria'],
  'escribir-correos-cartas-cv': ['el-prompt-perfecto', 'conectores'],
  'escritura-creativa': ['el-prompt-perfecto', 'asistentes-a-medida'],
  'mates-y-deberes': ['el-prompt-perfecto', 'proyectos'],
  'ciencia-e-historia': ['el-prompt-perfecto', 'agentes-y-tareas'],
  programar: ['en-tu-ordenador', 'agentes-y-tareas'],
  'crear-web-o-app': ['en-tu-ordenador', 'el-prompt-perfecto'],
  'crear-imagenes': ['imagenes-voz-y-video', 'el-prompt-perfecto'],
  'retocar-fotos': ['imagenes-voz-y-video'],
  'crear-videos': ['imagenes-voz-y-video'],
  'leer-pdfs-y-documentos': ['proyectos', 'conectores'],
  'entender-fotos-y-capturas': ['imagenes-voz-y-video'],
  'buscar-en-internet': ['agentes-y-tareas', 'en-tu-ordenador'],
  'traducir-e-idiomas': ['el-prompt-perfecto', 'imagenes-voz-y-video'],
  'trabajo-y-negocio': ['conectores', 'proyectos'],
  'papeles-y-tramites': ['el-prompt-perfecto', 'proyectos'],
  'temas-de-salud': ['el-prompt-perfecto'],
  'ocio-deportes-cine-musica': ['instrucciones-y-memoria', 'agentes-y-tareas'],
};

const PISTAS: [RegExp, { tareas?: string[]; clases?: string[] }][] = [
  [/\b(edita|editar|retoca|retocar|borra)\b.*\b(foto|imagen)/, { tareas: ['retocar-fotos', 'crear-imagenes'], clases: ['imagenes-voz-y-video'] }],
  [/\b(crea|crear|genera|generar|dibuja)\b.{0,30}\b(imagen|imagenes|ilustracion|logo)\b/, { tareas: ['crear-imagenes'], clases: ['imagenes-voz-y-video'] }],
  [/\bvideos?\b/, { tareas: ['crear-videos'], clases: ['imagenes-voz-y-video'] }],
  [/\b(audios?|podcast|en voz alta|transcrib\w+)\b/, { clases: ['imagenes-voz-y-video'] }],
  [/\bpdfs?\b|\bdocumentos?\b/, { tareas: ['leer-pdfs-y-documentos'] }],
  [/\bhojas? de calculo\b|\bgraficos?\b|\bexcel\b/, { tareas: ['trabajo-y-negocio'] }],
  [/\btraduc\w+|\bidiomas\b/, { tareas: ['traducir-e-idiomas'] }],
  [/\bcodigo\b|\bapi\b|\bprogramar\b/, { tareas: ['programar'] }],
  [/\bagentes?\b|\btareas programadas\b/, { clases: ['agentes-y-tareas'] }],
  [/\basistentes?\b|\bgpts?\b|\bgems?\b|\bskills?\b/, { clases: ['asistentes-a-medida'] }],
  [/\bproyectos?\b|\bcuadernos?\b/, { clases: ['proyectos'] }],
  [/\bapp (concreta|conectada)\b|\bapps conectadas\b|\bconector\w*\b/, { clases: ['conectores'] }],
  [/\bmemoria\b|\binstrucciones personalizadas\b/, { clases: ['instrucciones-y-memoria'] }],
  [/\bbusca(r)? en internet\b|\bbusqueda\b/, { tareas: ['buscar-en-internet'] }],
  [/\bcorreos?\b|\bcv\b|\bcurriculum\b/, { tareas: ['escribir-correos-cartas-cv'] }],
  [/\bexamen\b|\bdeberes\b|\bestudiar\b/, { tareas: ['mates-y-deberes'] }],
];
const llano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function pistasDe(t: Truco) {
  const texto = llano(`${t.titulo} ${t.texto}`);
  const dan = PISTAS.filter(([r]) => r.test(texto)).map(([, x]) => x);
  return { tareas: new Set(dan.flatMap((x) => x.tareas ?? [])), clases: new Set(dan.flatMap((x) => x.clases ?? [])) };
}
const conPistas = trucos.map((t) => ({ t, ...pistasDe(t) }));
const buenos = conPistas.filter((x) => x.t.indexar !== false); // no se enlaza lo que no se le enseña a Google

const tareasDe = (slugs: Iterable<string>): Tarea[] => { const s = new Set(slugs); return tareas.filter((t) => s.has(t.slug)); };
const clasesDe = (slugs: Iterable<string>): LeccionEscuela[] => { const s = new Set(slugs); return leccionesListas.filter((l) => s.has(l.slug)); };
export interface Relacionado { tareas?: Tarea[]; clases?: LeccionEscuela[]; trucos?: Truco[] }

export const deTarea = (slug: string): Relacionado => ({
  clases: clasesDe(CLASES_DE_TAREA[slug] ?? ['el-prompt-perfecto']),
  trucos: buenos.filter((x) => x.tareas.has(slug)).map((x) => x.t).slice(0, 4),
});
export const deClase = (slug: string): Relacionado => ({
  tareas: tareasDe(Object.keys(CLASES_DE_TAREA).filter((t) => CLASES_DE_TAREA[t].includes(slug))).slice(0, 5),
  trucos: buenos.filter((x) => x.clases.has(slug)).map((x) => x.t).slice(0, 5),
});
export function deTruco(t: Truco): Relacionado {
  const p = conPistas.find((x) => x.t.slug === t.slug)!;
  return { tareas: tareasDe(p.tareas).slice(0, 3), clases: clasesDe(p.clases.size ? p.clases : ['el-prompt-perfecto']).slice(0, 3) };
}
export const deFicha = (slug: string): Relacionado => ({
  clases: clasesDe(['quien-tiene-que', 'el-prompt-perfecto', 'instrucciones-y-memoria']),
  trucos: buenos.filter((x) => x.t.ia === slug).map((x) => x.t).slice(0, 5),
});
// «Otros trucos»: primero los de la misma IA y los que comparten tema; luego, los más nuevos.
export function otrosTrucos(t: Truco, max = 4): Truco[] {
  const yo = conPistas.find((x) => x.t.slug === t.slug)!;
  const comunes = (x: (typeof conPistas)[number]) => [...x.tareas].filter((s) => yo.tareas.has(s)).length + [...x.clases].filter((s) => yo.clases.has(s)).length;
  return buenos.filter((x) => x.t.slug !== t.slug)
    .map((x) => ({ t: x.t, n: (t.ia && x.t.ia === t.ia ? 1 : 0) + comunes(x) }))
    .sort((a, b) => b.n - a.n || (a.t.fecha < b.t.fecha ? 1 : -1)).slice(0, max).map((x) => x.t);
}
