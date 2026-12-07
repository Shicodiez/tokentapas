// Lee los datos que genera el robot (carpeta /data). Formato: docs/FORMATO-DATOS.md
// Precio tal cual lo publica la compañía: cifra + moneda ("USD", "EUR"...). impuestos_incluidos: true/false según diga su web, null si no lo dice.
export interface Plan { nombre: string; precio_mes: number | null; moneda: string | null; impuestos_incluidos: boolean | null; nota?: string }
export interface Oferta { titulo: string; detalle: string; hasta?: string | null; enlace: string | null; afiliado: boolean }
export interface CambioPrecio { fecha: string; plan: string; moneda: string | null; antes: number | null; despues: number | null }
export interface IA {
  slug: string; nombre: string; empresa: string; web: string; orden: number; descripcion: string;
  antes_se_llamaba?: string | null; // nombre anterior si la IA cambió de nombre (ej.: Mistral Vibe, antes Le Chat)
  verificado: boolean;
  precios: { actualizado: string | null; fuente: string | null; planes: Plan[] };
  plan_gratis: { actualizado: string | null; fuente: string | null; resumen: string | null; limites: string[] };
  ofertas: Oferta[];
  privacidad: { actualizado: string | null; fuente: string | null; resumen: string | null; puntos: string[] };
  especialidades?: { actualizado: string | null; fuente: string | null; puntos: string[] };
  historico_precios: CambioPrecio[];
  // Su mejor modelo actual (4 dic 2026: `modelos.mejor`; transición: `modelos.pago`). Apartado 10 de docs/FORMATO-DATOS.md.
  // Los campos de precios y planes de arriba siguen en los datos, pero la web ya NO los enseña (web sin nada de pago).
  modelos?: { mejor?: ModeloPlan[]; pago?: ModeloPlan[]; gratis?: ModeloPlan[] } | null;
  precios_url?: string | null;
}
export interface ModeloPlan { nombre: string; id_lmarena?: string | null; id_modelsdev?: string | null; fuente?: string | null; nota?: string | null; fecha?: string | null }
export interface Herramienta { nombre: string; url: string; frase: string; fuente?: string; cita?: string; alta?: string; comprobado?: string }
export interface Tematica { slug: string; nombre: string; emoji: string; herramientas: Herramienta[] }
export interface Novedad { slug: string; titulo: string; fecha: string; resumen: string; ia?: string; tipo: Tipo; fuentes: string[]; Content: any }

const iaFiles = import.meta.glob<IA>('../../data/ias/*.json', { eager: true, import: 'default' });
export const ias: IA[] = Object.values(iaFiles).sort((a, b) => a.orden - b.orden);
export const iaPorSlug = (s: string) => ias.find((i) => i.slug === s);

export interface Tapa { fecha: string; titulo: string; texto: string; enlace?: string | null; fuentes: string[] }
const tapaFiles = import.meta.glob<Tapa>('../../data/tapa-del-dia.json', { eager: true, import: 'default' });
export const tapaDelDia: Tapa | null = Object.values(tapaFiles)[0] ?? null;

// Trucos de la casa (portada). Formato: docs/FORMATO-DATOS.md, apartado 5.
export interface Truco { fecha: string; titulo: string; texto: string; categoria: string; dificultad: string; ia?: string | null; enlace?: string | null; fuentes: string[] }
const trucoFiles = import.meta.glob<Truco[]>('../../data/trucos.json', { eager: true, import: 'default' });
export const trucos: Truco[] = [...(Object.values(trucoFiles)[0] ?? [])]
  .filter((t) => t && t.titulo && t.fuentes?.length)
  .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

import tematicasData from '../../data/tematicas.json';
export const tematicas = tematicasData as Tematica[];

import { TIPOS, type Tipo } from './imagen-novedad';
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
    titulo: m.frontmatter.titulo, fecha: m.frontmatter.fecha, resumen: m.frontmatter.resumen,
    ia: m.frontmatter.ia, tipo: tipoDe(m.frontmatter.tipo, path), fuentes: m.frontmatter.fuentes ?? [], Content: m.Content,
    texto: typeof m.rawContent === 'function' ? m.rawContent() : '',
  }))
  .filter((n) => n.tipo !== null && !novedadConPago(n.titulo, n.resumen, n.texto))
  .map(({ texto, ...n }) => n as Novedad)
  .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

// Precio con su moneda, tal cual: 20 $, 18 €, 9,99 £ (otras monedas, con su código: 150 CNY)
const SIMBOLOS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£' };
export function dinero(n: number, moneda: string | null): string {
  const cifra = n.toLocaleString('es-ES', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const m = (moneda ?? '').toUpperCase();
  return `${cifra} ${SIMBOLOS[m] ?? m}`.trim();
}

// Plan de pago más barato (para la pizarra). Solo compara planes con la misma moneda que el primero de pago.
export function precioDesde(ia: IA): { precio: number; moneda: string | null } | null {
  const pago = ia.precios.planes.filter((x) => typeof x.precio_mes === 'number' && x.precio_mes > 0);
  if (!pago.length) return null;
  const moneda = pago[0].moneda;
  const mismos = pago.filter((x) => x.moneda === moneda);
  return { precio: Math.min(...mismos.map((x) => x.precio_mes as number)), moneda };
}

export const NOTA_IMPUESTOS = 'Precios oficiales, tal cual los publica cada compañía. Los impuestos dependen de tu país.';
export const fecha = (s: string) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

// «Para picar» (portada): tres cazuelas sacadas de los datos comprobados. Si no hay dato, esa cazuela no sale.
const hoy = new Date().toISOString().slice(0, 10);
const comprobadas = () => ias.filter((i) => i.verificado);
export const esGratisSolo = (ia: IA) => ia.verificado && precioDesde(ia) === null && ia.precios.planes.some((x) => x.precio_mes === 0);
export function masBarata(): { ia: IA; precio: number; moneda: string | null } | null {
  // Solo se comparan precios en la misma moneda (dólares), para no mezclar.
  const c = comprobadas().map((ia) => ({ ia, d: precioDesde(ia) })).filter((x) => x.d && x.d.moneda === 'USD');
  if (!c.length) return null;
  const m = c.reduce((a, b) => (b.d!.precio < a.d!.precio ? b : a));
  return { ia: m.ia, precio: m.d!.precio, moneda: m.d!.moneda };
}
export const gratisDeVerdad = (): IA | null => comprobadas().find(esGratisSolo) ?? null;
export function ofertaDelDia(): { ia: IA; ofertas: Oferta[] } | null {
  for (const ia of comprobadas()) {
    const vivas = ia.ofertas.filter((o) => !o.hasta || o.hasta >= hoy);
    if (vivas.length) return { ia, ofertas: vivas };
  }
  return null;
}
// Fecha de la última revisión de precios (para la etiqueta de la pizarra)
export function ultimaRevision(): string | null {
  const f = ias.map((i) => i.precios.actualizado).filter(Boolean) as string[];
  return f.length ? f.sort().at(-1)! : null;
}
export const fechaCorta = (s: string) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

// ── Resultados con UN SOLO ranking (4 dic 2026, web sin nada de pago). Formato: docs/FORMATO-DATOS.md, apartados 11 y 12.
// Los escriben los agentes. Transición: si el archivo aún no trae `ranking`, se lee `pagando` (es la misma lista). `gratis` ya no se usa.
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
// La lista única: `ranking`; mientras dure la transición, `pagando`.
export const rankingDe = (x: any): FilaResultado[] =>
  Array.isArray(x?.ranking) && x.ranking.length ? x.ranking : Array.isArray(x?.pagando) ? x.pagando : [];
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
  fuente_ranking?: string | null; ranking?: FilaResultado[]; pagando?: FilaResultado[]; gratis?: unknown; que_sabe_hacer?: Record<string, string[]>; por_que?: string[]; fuentes?: Fuente[];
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
// Palabras de pago: si un texto escrito por los agentes aún las trae (guía antigua), no se publica.
export const hablaDePago = (t?: string | null) => !!t && /gratis|de pago|\bpagar\b|\bpagando\b|precio|suscrip|plan (gratis|plus|pro)|\bplanes\b|€|\$|d[oó]lar|\beuros?\b/i.test(t);
export const guiaDe = (slug: string): Guia | null => guiaFiles[slug] ?? null;

// ── Fichas: su mejor modelo de ahora (4 dic 2026). Sale de `modelos.mejor` (lo escribe código desde LMArena);
// mientras dure la transición, de `modelos.pago` (mismo contenido). Sin dato: «por confirmar».
export function mejorModelo(ia: IA): ModeloPlan | null {
  const m = ia.modelos?.mejor?.[0] ?? ia.modelos?.pago?.[0] ?? null;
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
