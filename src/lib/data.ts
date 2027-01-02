// Lee los datos que genera el robot (carpeta /data). Formato: docs/FORMATO-DATOS.md
export interface IA {
  slug: string; nombre: string; empresa: string; web: string; orden: number; descripcion: string;
  antes_se_llamaba?: string | null; // nombre anterior si la IA cambió de nombre (ej.: Mistral Vibe, antes Le Chat)
  verificado: boolean;
  privacidad: { actualizado: string | null; fuente: string | null; resumen: string | null; puntos: string[] };
  especialidades?: { actualizado: string | null; fuente: string | null; puntos: string[] };
  // Su mejor modelo actual (`modelos.mejor`). Apartado 10 de docs/FORMATO-DATOS.md.
  modelos?: { mejor?: ModeloPlan[] } | null;
}
export interface ModeloPlan { nombre: string; id_lmarena?: string | null; id_modelsdev?: string | null; fuente?: string | null; nota?: string | null; fecha?: string | null }
export interface Herramienta { nombre: string; url: string; frase: string; fuente?: string; cita?: string; wikidata?: string; alta?: string; comprobado?: string; revisado_a_mano?: string }
export interface Tematica { slug: string; nombre: string; emoji: string; herramientas: Herramienta[] }
// indexar (9 dic 2026, filtro de calidad para Google): lo pone el agente. false = se ve en la web pero lleva noindex y no va al sitemap. Si falta, cuenta como true.
export interface Novedad { slug: string; titulo: string; titulo_google?: string | null; fecha: string; resumen: string; ia?: string; tipo: Tipo; fuentes: string[]; Content: any; indexar: boolean; juntadaCon?: string | null }

const iaFiles = import.meta.glob<IA>('../../data/ias/*.json', { eager: true, import: 'default' });
export const ias: IA[] = Object.values(iaFiles).sort((a, b) => a.orden - b.orden);
export const iaPorSlug = (s: string) => ias.find((i) => i.slug === s);

export interface Tapa { fecha: string; titulo: string; texto: string; enlace?: string | null; fuentes: string[] }
const tapaFiles = import.meta.glob<Tapa>('../../data/tapa-del-dia.json', { eager: true, import: 'default' });
const tapaBruta: Tapa | null = Object.values(tapaFiles)[0] ?? null;

// Trucos de la casa (portada). Formato: docs/FORMATO-DATOS.md, apartado 5.
// «Otro» no dice nada a quien lee: la categoría sale entonces del título (src/lib/otra-ia.ts) y, si no, queda vacía.
// Cada truco tiene su página interna /trucos/<slug>/ con el «cómo se hace» (pasos y lo que necesitas).
// Título para el buscador que escriben los agentes (`titulo_google`): solo vale si cabe en Google.
const tituloCorto = (t: unknown) => (typeof t === 'string' && t.trim().length >= 15 && t.trim().length <= 65 ? t.trim() : null);
import { categoriaDe, otrasIasDe } from './otra-ia';
export interface Truco { slug: string; fecha: string; titulo: string; titulo_google?: string | null; texto: string; categoria: string; dificultad: string; ia?: string | null; enlace?: string | null; fuentes: string[]; pasos: string[]; necesitas: string[]; indexar?: boolean; para_que_te_sirve?: string | null; ojo_con: string[]; con_otra_ia: { ia: string; texto: string; enlace: string }[] }
export const slugDe = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const textos = (x: unknown) => (Array.isArray(x) ? x.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim()) : []);
const trucoFiles = import.meta.glob<any[]>('../../data/trucos.json', { eager: true, import: 'default' });
export const trucos: Truco[] = [...(Object.values(trucoFiles)[0] ?? [])]
  .filter((t) => t && t.titulo && t.fuentes?.length)
  .map((t) => ({ ...t, slug: slugDe(t.titulo), pasos: textos(t.pasos), necesitas: textos(t.necesitas), categoria: t.categoria === 'Otro' || !t.categoria ? categoriaDe(t.titulo) : t.categoria, titulo_google: tituloCorto(t.titulo_google), ojo_con: textos(t.ojo_con).slice(0, 3), para_que_te_sirve: typeof t.para_que_te_sirve === 'string' && t.para_que_te_sirve.trim() ? t.para_que_te_sirve.trim() : null, con_otra_ia: (Array.isArray(t.con_otra_ia) ? t.con_otra_ia : []).filter((o: any) => o?.texto?.trim?.() && iaPorSlug(o.ia) && /^https:\/\//.test(o.enlace ?? '')).slice(0, 2) }))
  .map((t) => (t.con_otra_ia.length ? t : { ...t, con_otra_ia: otrasIasDe(t.titulo, t.ia) }))
  .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

import tematicasData from '../../data/tematicas.json';
export const tematicas = tematicasData as Tematica[];

import { TIPOS, type Tipo } from './imagen-novedad';
import { paisMencionado } from '../../agentes/comun/paises.mjs';
// tipo: uno de los 4 de docs/FORMATO-DATOS.md. Si falta, «otra». Si no es válido, la web no se publica.
// Los tipos antiguos de precios y planes (ya no existen) no rompen la web: esa novedad no se publica.
const TIPOS_DE_PAGO = ['sube-precio', 'baja-precio', 'cambio-planes', 'oferta', 'gratis'];
function tipoDe(t: unknown, archivo: string): Tipo | null {
  if (t === undefined || t === null || t === '') return 'otra';
  if ((TIPOS as readonly string[]).includes(t as string)) return t as Tipo;
  if (TIPOS_DE_PAGO.includes(t as string)) return null;
  throw new Error(`Novedad ${archivo}: tipo «${t}» no válido. Tiene que ser uno de: ${TIPOS.join(', ')}`);
}
// Web sin nada de pago: una novedad que hable de dinero o planes (título, resumen o texto) no se publica.
function novedadConPago(...textos: (string | null | undefined)[]) {
  return textos.some((t) => !!t && /gratis|de pago|\bpagar\b|\bpagando\b|precio|suscrip|plan (gratis|plus|pro)|\bplanes\b|€|\$|d[oó]lar|\beuros?\b|\bUSD\b/i.test(t));
}

const mdFiles = import.meta.glob<any>('../../data/novedades/*.md', { eager: true });
export const novedades: Novedad[] = Object.entries(mdFiles)
  .map(([path, m]) => ({
    slug: path.split('/').pop()!.replace(/\.md$/, ''),
    titulo: m.frontmatter.titulo, titulo_google: tituloCorto(m.frontmatter.titulo_google), fecha: m.frontmatter.fecha, resumen: m.frontmatter.resumen,
    ia: m.frontmatter.ia, tipo: tipoDe(m.frontmatter.tipo, path), fuentes: m.frontmatter.fuentes ?? [], Content: m.Content,
    indexar: m.frontmatter.indexar !== false,
    // «repetida: se ha juntado con <slug>»: su noticia ya sale como «Actualización» en la principal.
    juntadaCon: (String(m.frontmatter.motivo_no_indexar ?? '').match(/se ha juntado con ([a-z0-9-]+)/) ?? [])[1] ?? null,
    conVideo: typeof m.frontmatter.con_video === 'string',
    texto: typeof m.rawContent === 'function' ? m.rawContent() : '',
  }))
  // Los artículos que acompañan a un vídeo de novedad (`con_video`) pueden decir «gratis», «sin pagar» o «suscripción», igual que las guías: el ahorro es parte
  // de la noticia (Sergio, 1 y 2 ene 2027). Precios, monedas y nombres de planes siguen sin pasar.
  .filter((n) => n.tipo !== null && !novedadConPago(...[n.titulo, n.resumen, n.texto].map((t) => (n.conVideo ? String(t ?? '').replace(/gratis|de pago|suscripci[oó]n(es)?|sin pagar/gi, ' ') : t))))
  .map(({ texto, conVideo, ...n }) => n as Novedad)
  .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

// Para las listas (portada, /novedades/, fichas): sin las juntadas, que ya salen dentro de la principal.
// Sus páginas siguen existiendo (con noindex) para no romper enlaces.
// Tapa del día: si apunta a una novedad juntada, se sirve la principal.
const normalTapa = (t: unknown) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const tapaDelDia: Tapa | null = (() => {
  if (!tapaBruta) return null;
  const juntada = novedades.find((n) => n.juntadaCon && normalTapa(n.titulo) === normalTapa((tapaBruta as any).titulo));
  const principal = juntada ? novedades.find((n) => n.slug === juntada.juntadaCon) : undefined;
  if (!principal) return tapaBruta;
  return { ...tapaBruta, titulo: principal.titulo, texto: principal.resumen, enlace: principal.fuentes[0] ?? (tapaBruta as any).enlace, fuentes: principal.fuentes.slice(0, 4) } as Tapa;
})();

export const novedadesEnLista: Novedad[] = novedades.filter((n) => !n.juntadaCon);

// Día de hoy al construir la web (hora peninsular, la de los agentes). Sirve para no llamar «del día» a algo de ayer.
export const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
export const esDeHoy = (f?: string | null) => !!f && f.slice(0, 10) >= hoy;

export const fecha = (s: string) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

export const fechaCorta = (s: string) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

// ── Resultados con UN SOLO ranking (4 dic 2026, web sin nada de pago). Formato: docs/FORMATO-DATOS.md, apartados 11 y 12.
// Los escriben los agentes. Solo `ranking` (7 dic 2026: quitada la transición `pagando`).
// Si los archivos aún no existen, la web compila igual y estas variables quedan vacías.
export interface Fuente { nombre: string; url: string; licencia?: string | null; fecha_datos?: string | null; atribucion?: string | null; cita?: string | null }
export interface FilaResultado {
  slug: string; nombre: string; modelo: string; posicion: number; nota: number;
  empresa?: string | null; votos?: number | null; categoria?: string | null; fecha_datos?: string | null;
}
export interface Portada {
  fecha: string; fecha_datos?: string | null; fuente_ranking?: string | null; tarea: string; titulo: string; descripcion?: string | null;
  ranking: FilaResultado[];
  mas_usadas?: { fuente: string; cita?: string | null; modelos: any[] } | null;
  fuentes: Fuente[];
}
// La lista única: `ranking`.
export const rankingDe = (x: any): FilaResultado[] => (Array.isArray(x?.ranking) ? x.ranking : []);
const portadaFiles = import.meta.glob<any>('../../data/resultados/portada.json', { eager: true, import: 'default' });
const portadaBruta = Object.values(portadaFiles)[0] ?? null;
// Solo vale si trae tarea y alguna app en el ranking.
export const portada: Portada | null =
  portadaBruta && portadaBruta.tarea && rankingDe(portadaBruta).length > 0
    ? { ...portadaBruta, ranking: rankingDe(portadaBruta), fuentes: portadaBruta.fuentes ?? [] }
    : null;
// Ordena por puesto y, si empatan, por nota (de mayor a menor).
export const ordenarFilas = (f: FilaResultado[]) =>
  [...f].sort((a, b) => a.posicion - b.posicion || b.nota - a.nota);

// Aviso fijo: LMArena casi siempre puntúa la versión que más piensa de cada modelo.
export const AVISO_LMARENA = 'Ojo: LMArena suele puntuar la versión de cada modelo que más «piensa». En el día a día, la respuesta que te dé la app puede quedarse algo por debajo.';

// ── Las 18 tareas de «¿Qué IA uso para…?» (apartados 5, 11 y 13 de docs/FORMATO-DATOS.md).
// La lista fija sale de agentes/tareas.json (siempre está en el repo), así las 18 páginas existen aunque aún no haya resultados.
import tareasCanon from '../../agentes/tareas.json';
export interface Tarea { slug: string; titulo: string; descripcion: string; lmarena?: string[]; epoch?: string[]; aviso?: string | null }
// Avisos fijos obligatorios (por si el archivo de tareas no los trae).
const AVISOS_FIJOS: Record<string, string> = {
  'temas-de-salud': 'No sustituye al médico y no sirve para diagnósticos. Ante un problema de salud, acude a un profesional.',
  'papeles-y-tramites': 'No sustituye a un abogado ni a un gestor. Para algo importante, consúltalo con un profesional o con el organismo oficial.',
};
export const tareas: Tarea[] = ((tareasCanon as any).tareas as Tarea[]).map((t) => ({ ...t, aviso: t.aviso || AVISOS_FIJOS[t.slug] || null }));
export const tareaPorSlug = (s: string) => tareas.find((t) => t.slug === s);
// «Programar» → «¿Qué IA uso para programar?»
export const preguntaTarea = (t: Tarea) => `¿Qué IA uso para ${t.titulo.charAt(0).toLowerCase()}${t.titulo.slice(1)}?`;

export interface Resultado { tarea: string; titulo: string; descripcion?: string | null; fecha: string; fecha_datos?: string | null; fuente_ranking?: string | null; fuentes: Fuente[]; ranking: FilaResultado[]; aviso?: string | null }
export interface Guia {
  tarea: string; titulo: string; fecha: string; actualizado?: string | null; aviso?: string | null; resumen?: string | null;
  fuente_ranking?: string | null; ranking?: FilaResultado[]; que_sabe_hacer?: Record<string, string[]>; por_que?: string[]; fuentes?: Fuente[];
}
const porNombre = <T,>(files: Record<string, T>) =>
  Object.fromEntries(Object.entries(files).map(([p, v]) => [p.split('/').pop()!.replace(/\.json$/, ''), v])) as Record<string, T>;
const resultadoFiles = porNombre(import.meta.glob<any>('../../data/resultados/*.json', { eager: true, import: 'default' }));
const guiaFiles = porNombre(import.meta.glob<Guia>('../../data/guias/*.json', { eager: true, import: 'default' }));
// Resultado de una tarea; null si aún no hay o viene sin ninguna app.
export function resultadoDe(slug: string): Resultado | null {
  const r = resultadoFiles[slug];
  const ranking = rankingDe(r);
  return r && ranking.length ? { ...r, ranking, fuentes: r.fuentes ?? [] } : null;
}
// «Lo que trae su modelo»: el Redactor escribe «Memoria de unas N mil palabras» con el límite de models.dev, que va en tokens.
// Salía «1000 mil palabras» y, en generadores de vídeo o imagen, «1 mil» (ahí es el largo máximo de la petición, no memoria).
// Arreglo de Claude, 9 dic 2026: por debajo de 8 mil no se muestra; si no, se dice en tokens y con millones bien escritos.
export function puntoSaber(p: string): string | null {
  const m = /^Memoria de unas (\d+) mil palabras$/.exec(p.trim());
  if (!m) return p;
  const miles = Number(m[1]);
  if (miles < 8) return null;
  if (miles >= 1000) {
    const millones = Math.round(miles / 10) / 100;
    return `Memoria de ${String(millones).replace('.', ',')} ${millones === 1 ? 'millón' : 'millones'} de tokens`;
  }
  return `Memoria de ${miles} mil tokens`;
}
// Palabras de pago: si un texto escrito por los AGENTES aún las trae (guía antigua), no se publica.
// Desde el 18 dic 2026 la web sí dice qué IAs tienen plan gratis y sus límites, y que tienen plan de pago,
// pero solo desde data/plan-gratis.json (comprobado a mano por Claude): ver planGratisDe(). Lo de los agentes sigue igual de estricto.
export const hablaDePago = (t?: string | null) => !!t && /gratis|de pago|\bpagar\b|\bpagando\b|precio|suscrip|plan (gratis|plus|pro)|\bplanes\b|€|\$|d[oó]lar|\beuros?\b|\bbarat[oa]s?\b/i.test(t);
// Web genérica para todo el planeta (Sergio, 4 dic 2026): ningún país, región, continente, ciudad ni gentilicio fuera de las páginas legales.
// Red de seguridad para los textos que escriben los agentes (su filtro solo mira nombres de países). Arreglo de Claude, 7 dic 2026.
const GENTILICIO = /\b(chin[oa]s?|europe[oa]s?|UE|franc[eé]s|francesa?s?|franceses|estadounidenses?|norteamerican[oa]s?|británic[oa]s?|alemana?s?|alemanes|japonesa?s?|japonés|irlandesa?s?|irlandés|suiz[oa]s?|EE\.?\s?UU\.?|EEUU)\b/i;
export const hablaDeLugar = (t?: string | null) => !!t && (GENTILICIO.test(t) || paisMencionado(t) !== null);
// Quita las frases (o el trozo de frase entre comas) que nombran un lugar; si no queda nada útil, null.
export function sinLugares(t?: string | null): string | null {
  if (!t) return null;
  // «EE.UU.» y «EE. UU.» llevan puntos: se juntan antes de partir en frases para no cortar la frase por la mitad.
  t = t.replace(/EE\.\s?UU\.?/g, 'EEUU');
  // Solo se corta tras «.», «!» o «?» seguidos de espacio o del final: así no se rompen correos ni webs (privacy@qwen.com).
  const frases = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  const quedan = frases.map((f) => {
    if (!hablaDeLugar(f)) return f.trim();
    const fin = (f.match(/[.!?]+\s*$/) ?? ['.'])[0].trim() || '.';
    const trozos = f.replace(/[.!?]+\s*$/, '').split(/\s*[,;]\s*/).filter((c) => c && !hablaDeLugar(c));
    const resto = trozos.join(', ').replace(/^(pero|y|aunque|mientras)\s+/i, '').trim();
    const inicio = f.trim().startsWith(resto.split(/\s+/)[0]) ? resto : resto.charAt(0).toUpperCase() + resto.slice(1);
    return resto.split(/\s+/).length >= 4 ? inicio + fin : '';
  }).filter(Boolean);
  const r = quedan.join(' ').trim();
  return r || null;
}
export const guiaDe = (slug: string): Guia | null => guiaFiles[slug] ?? null;

// ── Fichas: su mejor modelo de ahora. Sale de `modelos.mejor` (lo escribe código desde LMArena). Sin dato: «por confirmar».
export function mejorModelo(ia: IA): ModeloPlan | null {
  const m = ia.modelos?.mejor?.[0] ?? null;
  return m?.nombre ? m : null;
}
// En qué tareas sale esta IA y en qué puesto (para la ficha).
export function puestosDe(slug: string) {
  return tareas
    .map((t) => ({ t, f: resultadoDe(t.slug)?.ranking.find((x) => x.slug === slug) ?? null }))
    .filter((x) => x.f) as { t: Tarea; f: FilaResultado }[];
}
// Dominio corto para citar una fuente: «openai.com».
export const dominio = (u?: string | null) => { try { return u ? new URL(u).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };

// «Lo que se cuece». Formato: docs/FORMATO-DATOS.md, apartados 15, 16 y 17.
// Solo se enseñan enlaces de los sitios esperados (prompts.chat en GitHub, hilos de Hacker News y repos de GitHub).
const esDe = (u: unknown, prefijo: string) => typeof u === 'string' && u.startsWith(prefijo);
const porFecha = <T extends { fecha: string }>(l: T[]) => [...l].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
const listaDe = (f: Record<string, any>) => { const v = Object.values(f)[0]; return Array.isArray(v) ? v : []; };

// Nivel de cada cosa (regla «Público» del 8 dic 2026: la web es para todos los niveles).
export type Nivel = 'facil' | 'medio' | 'avanzado';
export const NIVEL_TEXTO: Record<Nivel, string> = { facil: 'Para empezar', medio: 'Con algo de práctica', avanzado: 'Avanzado' };
export const nivelDe = (x: unknown): Nivel | null => (x === 'facil' || x === 'medio' || x === 'avanzado' ? x : null);

export interface TrucoGente { fecha: string; titulo: string; para_que: string; prompt: string; como_usarlo: string; autor: string | null; nombre_original?: string; url_original: string; licencia: string; nivel?: Nivel | null }
export const trucosGente: TrucoGente[] = porFecha(listaDe(import.meta.glob('../../data/trucos-gente.json', { eager: true, import: 'default' }))
  .filter((t: any) => t?.titulo && t?.prompt && esDe(t.url_original, 'https://github.com/f/awesome-chatgpt-prompts/') && !hablaDePago(`${t.titulo} ${t.para_que} ${t.prompt} ${t.como_usarlo}`))
  .map((t: any) => ({ ...t, nivel: nivelDe(t.nivel) })));

export interface Montaje { fecha: string; titulo: string; que_es: string; por_que_mola: string; idea_para_ti: string; hilo_hn: string; repo: string | null; puntos_hn: number; fecha_hn: string | null; nivel?: Nivel | null }
export const montajes: Montaje[] = porFecha(listaDe(import.meta.glob('../../data/montajes.json', { eager: true, import: 'default' }))
  .filter((m: any) => m?.titulo && esDe(m.hilo_hn, 'https://news.ycombinator.com/item?id=') && !hablaDePago(`${m.titulo} ${m.que_es} ${m.por_que_mola} ${m.idea_para_ti}`))
  .map((m: any) => ({ ...m, repo: esDe(m.repo, 'https://github.com/') ? m.repo : null, nivel: nivelDe(m.nivel) })));

export interface Complemento { fecha: string; nombre: string; donde: string; que_hace: string; para_quien: string; ojo: string; repo: string; licencia: string; comprobado: string; nivel?: Nivel | null }
export const complementos: Complemento[] = porFecha(listaDe(import.meta.glob('../../data/complementos.json', { eager: true, import: 'default' }))
  .filter((c: any) => c?.nombre && esDe(c.repo, 'https://github.com/') && !hablaDePago(`${c.nombre} ${c.que_hace} ${c.para_quien} ${c.ojo}`))
  .map((c: any) => ({ ...c, nivel: nivelDe(c.nivel) })));
export const DONDE_COMPLEMENTO: Record<string, string> = { navegador: 'Navegador', vscode: 'VS Code', obsidian: 'Obsidian', movil: 'Móvil', ordenador: 'Ordenador', otro: 'Otros' };


// ── De qué ranking sale cada puesto (9 dic 2026). Una tarea puede juntar varios rankings de LMArena
// (p. ej. «crear vídeos» = crear desde texto + desde imagen + retocar). Si en la pizarra se mezclan,
// cada puesto lleva su etiqueta para que dos «1.º» no confundan.
export const ETIQUETA_RANKING: Record<string, string> = {
  'text:overall': 'en general', 'text:spanish': 'en español', 'text:expert': 'preguntas de experto',
  'text:industry_life_and_physical_and_social_science': 'ciencias',
  'text:industry_writing_and_literature_and_language': 'escribir', 'text:instruction_following': 'seguir instrucciones',
  'text:creative_writing': 'escritura creativa', 'text:coding': 'programar', 'text:industry_software_and_it_services': 'trabajo de software',
  'text:chinese': 'en chino', 'text:english': 'en inglés', 'text:french': 'en francés', 'text:german': 'en alemán', 'text:japanese': 'en japonés',
  'text:math': 'matemáticas', 'search:overall': 'buscar', 'search_factuality:overall': 'acertar datos',
  'text_to_video:overall': 'crear desde texto', 'image_to_video:overall': 'crear desde una imagen', 'video_edit:overall': 'retocar vídeo',
  'text_to_image:overall': 'crear desde texto', 'image_edit:overall': 'retocar imagen',
};
// Un solo ranking por tarea (23 dic 2026). Las fotos y tablas que mezclan varios no se comparan entre sí.
export function rankingUnico(filas: FilaResultado[]): string | null {
  const cats = [...new Set(filas.map((f) => f.categoria).filter(Boolean))];
  return cats.length === 1 ? (cats[0] as string) : null;
}
export const mismoRanking = (foto?: string | null, hoy?: string | null) => !!foto && !!hoy && foto === hoy;
export function etiquetasMezcladas(filas: FilaResultado[]): boolean {
  return new Set(filas.map((f) => f.categoria).filter(Boolean)).size > 1;
}

// ── «Fuera de la carta» (Sergio, 9 dic 2026). Sale en TODAS las guías que tengan alternativas más
// específicas o mejores que las 10 de la carta: (a) en las tareas de imagen y vídeo (rankings propios
// de herramientas especializadas), las que van por delante de alguna de la carta; (b) en las demás,
// las que están en «Por temática» y van por delante de alguna, o cualquiera que iguale o supere a la
// MEJOR de la carta. Se calcula al compilar con data/lmarena.json (los agentes lo bajan cada mañana).
import lmarenaData from '../../data/lmarena.json';
import equivalenciasData from '../../agentes/equivalencias.json';
import { WEBS_FUERA_CARTA } from '../data/webs-fuera-carta';
export const TAREAS_FUERA_CARTA = ['crear-imagenes', 'retocar-fotos', 'crear-videos'];
const normOrg = (s: string) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const orgsCarta: string[] = Object.values((equivalenciasData as any)?.apps ?? {})
  .flatMap((a: any) => a?.lmarena_orgs ?? []).map(normOrg).filter(Boolean);
const esDeLaCarta = (org: string) => { const o = normOrg(org); return orgsCarta.some((c) => o === c || o.startsWith(c)); };
function nombreModelo(m: string): string {
  let s = String(m ?? '').replace(/[-_ ]?\d{8}$/, '');
  if (!/\s/.test(s)) s = s.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export interface FueraCarta { modelo: string; organizacion: string; posicion: number; categoria: string; etiqueta: string | null; tematica: string | null; motivo: 'especializada' | 'mejor'; url: string | null }
export const esTareaEspecializada = (t: Tarea) => TAREAS_FUERA_CARTA.includes(t.slug);
export function fueraDeCarta(t: Tarea, filasCarta: FilaResultado[], max = 6): FueraCarta[] {
  const cats = (lmarenaData as any)?.categorias ?? {};
  const mejores = new Map<string, any>();
  const usado = rankingUnico(filasCarta); // el mismo ranking que la tabla, nunca otro
  for (const clave of usado ? [usado] : (t.lmarena ?? []).slice(0, 1)) {
    for (const fila of cats[clave]?.filas ?? []) {
      const pos = Number(fila.posicion);
      if (!fila.organizacion || !Number.isFinite(pos) || esDeLaCarta(fila.organizacion)) continue;
      const o = normOrg(fila.organizacion);
      const ya = mejores.get(o);
      if (!ya || pos < ya.posicion) mejores.set(o, { ...fila, posicion: pos, categoria: clave });
    }
  }
  const posCarta = filasCarta.map((f) => Number(f.posicion)).filter((n) => Number.isFinite(n) && n > 0);
  const peor = posCarta.length ? Math.max(...posCarta) : 0;
  const mejor = posCarta.length ? Math.min(...posCarta) : 0;
  const herramientas = tematicas.flatMap((s: any) => (s.herramientas ?? []).map((h: any) => ({ n: normOrg(h.nombre), slug: s.slug, url: typeof h.url === 'string' && h.url.startsWith('https://') ? h.url : null })));
  const especializada = esTareaEspecializada(t);
  return [...mejores.values()]
    .map((f) => {
      const modelo = nombreModelo(f.modelo);
      const clave = normOrg(f.organizacion);
      const h = herramientas.find((x) => x.n && (normOrg(modelo).startsWith(x.n) || x.n.startsWith(clave)));
      const web = h?.url ?? WEBS_FUERA_CARTA.find((w) => normOrg(modelo).startsWith(w.prefijo))?.url ?? null;
      return { modelo, organizacion: f.organizacion, posicion: f.posicion, categoria: f.categoria, puntuacion: f.puntuacion, url: web,
        etiqueta: (t.lmarena ?? []).length > 1 ? ETIQUETA_RANKING[f.categoria] ?? null : null, tematica: h?.slug ?? null };
    })
    .filter((f) => peor === 0 || ((especializada || f.tematica) ? f.posicion < peor : f.posicion <= mejor))
    .sort((a, b) => a.posicion - b.posicion || Number(b.puntuacion ?? 0) - Number(a.puntuacion ?? 0))
    .slice(0, max)
    .map(({ puntuacion, ...f }) => ({ ...f, motivo: (especializada || f.tematica ? 'especializada' : 'mejor') as FueraCarta['motivo'] }));
}


// ── «Las que más usan las apps por dentro» (portada). OpenRouter da un nombre técnico por cada versión con su fecha
// («deepseek/deepseek-v4.1-flash-20261214»): aquí se ponen nombres normales y se suman las versiones de un mismo modelo.
// La portada dice «en la última semana»: se suman los 7 últimos días de la serie, y si falta alguno no se enseña.
import serieOpenrouter from '../../data/historico/openrouter.json';
const EMPRESAS: Record<string, string> = {
  deepseek: 'DeepSeek', meta: 'Meta', 'meta-llama': 'Meta', 'z-ai': 'Z.ai', anthropic: 'Anthropic', openai: 'OpenAI', moonshotai: 'Moonshot AI', google: 'Google',
  qwen: 'Alibaba', mistralai: 'Mistral AI', 'x-ai': 'SpaceXSI', microsoft: 'Microsoft', nvidia: 'NVIDIA', minimax: 'MiniMax', xiaomi: 'Xiaomi', tencent: 'Tencent', perplexity: 'Perplexity', amazon: 'Amazon',
};
const ASI_SE_ESCRIBE: Record<string, string> = { deepseek: 'DeepSeek', gpt: 'GPT', glm: 'GLM', minimax: 'MiniMax', mimo: 'MiMo', oss: 'OSS', vl: 'VL', it: 'IT' };
const mayuscula = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);
export function nombreDeUso(id: string): string {
  const base = id.split('/').pop()!.replace(/:.*$/, '').replace(/-\d{8}$/, '');
  return base.split('-').map((p) => ASI_SE_ESCRIBE[p] ?? mayuscula(p)).join(' ').replace(/^GPT (\d)/, 'GPT-$1');
}
export const masUsadas: { cita: string; dias: number; modelos: { nombre: string; empresa: string | null }[] } | null = (() => {
  const d = serieOpenrouter as any;
  if (!d?.cita || !Array.isArray(d.dias)) return null; // la cita es obligatoria (CC BY 4.0)
  const suma = new Map<string, { nombre: string; empresa: string | null; tokens: number }>();
  const semana = d.dias.slice(-7);
  if (semana.length < 7 || Date.parse(semana[6].fecha) - Date.parse(semana[0].fecha) !== 6 * 86400000) return null;
  const filas = semana.flatMap((x: any) => Object.entries(x.modelos ?? {}).map(([modelo, tokens]) => ({ modelo, tokens, proveedor: modelo.includes('/') ? modelo.split('/')[0] : '' })));
  for (const m of filas) {
    if (!(Number(m.tokens) > 0)) continue;
    const nombre = nombreDeUso(m.modelo);
    const clave = `${m.proveedor}/${nombre}`;
    const ya = suma.get(clave);
    if (ya) ya.tokens += Number(m.tokens);
    else suma.set(clave, { nombre, empresa: EMPRESAS[m.proveedor] ?? (m.proveedor ? mayuscula(m.proveedor) : null), tokens: Number(m.tokens) });
  }
  const modelos = [...suma.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 5);
  return modelos.length ? { cita: d.cita, dias: semana.length, modelos } : null;
})();

// Plan gratis de cada IA (regla de Sergio del 18 dic 2026): qué da gratis, con qué límites, y si tiene plan de pago,
// SIN decir cuánto cuesta. Lo escribe solo Claude, dato a dato desde la ayuda oficial (data/plan-gratis.json).
// Red de seguridad: si un texto trae cifras de dinero, precios, ofertas o nombres de planes de pago, la compilación falla.
import planGratisData from '../../data/plan-gratis.json';
export type PlanGratis = { gratis: boolean; tiene_pago: boolean | null; limites: string[]; fuente: string; fuente_nombre: string; comprobado: string };
export const PRECIO = /[€$£¥₹]|\b(USD|EUR|d[oó]lar(es)?|euros?|precios?|cuesta|cuestan|coste|tarifa|oferta|descuento|rebaja|prueba gratis)\b|\b(plus|pro|max|premium|ultra|supergrok|business|enterprise|go)\b/i;
export function planGratisDe(slug: string): PlanGratis | null {
  const p = (planGratisData as any).ias?.[slug] as PlanGratis | undefined;
  if (!p || !Array.isArray(p.limites) || !p.fuente || !p.comprobado) return null;
  for (const t of p.limites) {
    if (PRECIO.test(t)) throw new Error(`data/plan-gratis.json (${slug}): «${t}» habla de precios o nombra un plan de pago.`);
    if (hablaDeLugar(t)) throw new Error(`data/plan-gratis.json (${slug}): «${t}» nombra un lugar.`);
  }
  return p;
}
