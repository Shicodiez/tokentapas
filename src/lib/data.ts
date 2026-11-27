// Lee los datos que genera el robot (carpeta /data). Formato: docs/FORMATO-DATOS.md
export interface Plan { nombre: string; precio_eur_mes: number | null; iva_incluido: boolean; nota?: string }
export interface Oferta { titulo: string; detalle: string; hasta?: string | null; enlace: string; afiliado: boolean }
export interface CambioPrecio { fecha: string; plan: string; antes: number | null; despues: number | null }
export interface IA {
  slug: string; nombre: string; empresa: string; web: string; orden: number; descripcion: string;
  verificado: boolean;
  precios: { actualizado: string | null; fuente: string | null; planes: Plan[] };
  plan_gratis: { actualizado: string | null; fuente: string | null; resumen: string | null; limites: string[] };
  ofertas: Oferta[];
  privacidad: { actualizado: string | null; fuente: string | null; resumen: string | null; puntos: string[] };
  historico_precios: CambioPrecio[];
}
export interface Herramienta { nombre: string; url: string; frase: string; precio: 'gratis' | 'gratis con límites' | 'de pago' }
export interface Tematica { slug: string; nombre: string; emoji: string; herramientas: Herramienta[] }
export interface Novedad { slug: string; titulo: string; fecha: string; resumen: string; ia?: string; fuentes: string[]; Content: any }

const iaFiles = import.meta.glob<IA>('../../data/ias/*.json', { eager: true, import: 'default' });
export const ias: IA[] = Object.values(iaFiles).sort((a, b) => a.orden - b.orden);
export const iaPorSlug = (s: string) => ias.find((i) => i.slug === s);

export interface Tapa { fecha: string; titulo: string; texto: string; enlace?: string | null; fuentes: string[] }
const tapaFiles = import.meta.glob<Tapa>('../../data/tapa-del-dia.json', { eager: true, import: 'default' });
export const tapaDelDia: Tapa | null = Object.values(tapaFiles)[0] ?? null;

import tematicasData from '../../data/tematicas.json';
export const tematicas = tematicasData as Tematica[];

const mdFiles = import.meta.glob<any>('../../data/novedades/*.md', { eager: true });
export const novedades: Novedad[] = Object.entries(mdFiles)
  .map(([path, m]) => ({
    slug: path.split('/').pop()!.replace(/\.md$/, ''),
    titulo: m.frontmatter.titulo, fecha: m.frontmatter.fecha, resumen: m.frontmatter.resumen,
    ia: m.frontmatter.ia, fuentes: m.frontmatter.fuentes ?? [], Content: m.Content,
  }))
  .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

// Precio más barato de pago (para las tarjetas)
export function precioDesde(ia: IA): number | null {
  const p = ia.precios.planes.map((x) => x.precio_eur_mes).filter((x): x is number => typeof x === 'number' && x > 0);
  return p.length ? Math.min(...p) : null;
}
export const euros = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
export const fecha = (s: string) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
