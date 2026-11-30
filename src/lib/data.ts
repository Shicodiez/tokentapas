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
}
export interface Herramienta { nombre: string; url: string; frase: string; precio: 'gratis' | 'gratis con límites' | 'de pago' }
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
// tipo: uno de los 9 de docs/FORMATO-DATOS.md. Si falta, «otra». Si no es válido, la web no se publica.
function tipoDe(t: unknown, archivo: string): Tipo {
  if (t === undefined || t === null || t === '') return 'otra';
  if ((TIPOS as readonly string[]).includes(t as string)) return t as Tipo;
  throw new Error(`Novedad ${archivo}: tipo «${t}» no válido. Tiene que ser uno de: ${TIPOS.join(', ')}`);
}

const mdFiles = import.meta.glob<any>('../../data/novedades/*.md', { eager: true });
export const novedades: Novedad[] = Object.entries(mdFiles)
  .map(([path, m]) => ({
    slug: path.split('/').pop()!.replace(/\.md$/, ''),
    titulo: m.frontmatter.titulo, fecha: m.frontmatter.fecha, resumen: m.frontmatter.resumen,
    ia: m.frontmatter.ia, tipo: tipoDe(m.frontmatter.tipo, path), fuentes: m.frontmatter.fuentes ?? [], Content: m.Content,
  }))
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
