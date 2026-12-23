// «Quién sube y quién baja» en cada guía (16 dic 2026). Sale de data/historico/tareas (lo guarda el Archivista cuando algo cambia).
// Compara la tabla de hoy con la que había hace 30 días (o con la primera guardada). El puesto baila solo con que entre un modelo ajeno,
// así que solo cuenta si además cambia el orden entre las IAs de la carta: subir es adelantar a otra; bajar, que te adelanten.
import { rankingUnico, mismoRanking, type FilaResultado } from './data';
interface Foto { fecha: string; categoria?: string | null; apps: Record<string, { ranking?: { posicion: number | null; modelo: string | null } | null }> }
export interface Movimiento { slug: string; antes: number | null; ahora: number | null; tipo: 'sube' | 'baja' | 'entra' | 'sale'; modeloNuevo: string | null }
const DIAS = 30;
const fotos = Object.fromEntries(Object.entries(import.meta.glob<Foto[]>('../../data/historico/tareas/*.json', { eager: true, import: 'default' }))
  .map(([p, v]) => [p.split('/').pop()!.replace(/\.json$/, ''), v]));
const familia = (m?: string | null) => String(m ?? '').replace(/\s*\([^)]*\)\s*$/, '').replace(/-\d{8}$/, ''); // «Claude Opus 5.5 (High)» y «(Max)» son el mismo
const orden = (puestos: Map<string, number>, slug: string) => [...puestos.values()].filter((p) => p < puestos.get(slug)!).length;

export function movimientosDe(tarea: string, hoy: string, ranking: FilaResultado[]): { desde: string; lista: Movimiento[] } | null {
  // Solo fotos del MISMO ranking que la tabla de hoy (23 dic 2026): si cambia el ranking, un salto de puesto no es de la IA.
  const categoria = rankingUnico(ranking);
  const serie = [...(fotos[tarea] ?? [])].filter((f) => f?.fecha && f.apps && f.fecha < hoy && mismoRanking(f.categoria, categoria)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (!serie.length || !ranking.length) return null;
  const limite = new Date(Date.parse(hoy) - DIAS * 864e5).toISOString().slice(0, 10);
  const foto = serie.filter((f) => f.fecha <= limite).at(-1) ?? serie[0];
  const antes = new Map(Object.entries(foto.apps).filter(([, a]) => Number(a.ranking?.posicion) > 0).map(([s, a]) => [s, Number(a.ranking!.posicion)]));
  const ahora = new Map(ranking.map((f) => [f.slug, Number(f.posicion)]));
  if (!antes.size) return null;
  const comunes = (m: Map<string, number>) => new Map([...m].filter(([s]) => antes.has(s) && ahora.has(s)));
  const a = comunes(antes), b = comunes(ahora);
  const lista: Movimiento[] = [];
  for (const f of ranking) {
    const viejo = antes.get(f.slug), nuevo = Number(f.posicion);
    if (viejo === undefined) { lista.push({ slug: f.slug, antes: null, ahora: nuevo, tipo: 'entra', modeloNuevo: null }); continue; }
    const salto = orden(b, f.slug) - orden(a, f.slug);
    const tipo = salto < 0 && nuevo < viejo ? 'sube' : salto > 0 && nuevo > viejo ? 'baja' : null;
    if (tipo) lista.push({ slug: f.slug, antes: viejo, ahora: nuevo, tipo, modeloNuevo: familia(foto.apps[f.slug].ranking!.modelo) !== familia(f.modelo) ? familia(f.modelo) : null });
  }
  for (const [slug, viejo] of antes) if (!ahora.has(slug)) lista.push({ slug, antes: viejo, ahora: null, tipo: 'sale', modeloNuevo: null });
  // Algún cambio de orden que no es ni subir ni bajar (los dos mejoran, pero uno más): no se dice nada, tampoco que todo sigue igual
  if (!lista.length && [...b.keys()].some((s) => orden(a, s) !== orden(b, s))) return null;
  const peso = { sube: 0, entra: 1, baja: 2, sale: 3 };
  lista.sort((x, y) => peso[x.tipo] - peso[y.tipo] || (x.ahora ?? 999) - (y.ahora ?? 999));
  return { desde: foto.fecha > limite ? foto.fecha : limite, lista };
}

// ¿Hay ya un mes de datos? Entonces existe la página /quien-sube-y-quien-baja/ (src/pages/[resumen].astro).
const todas = Object.values(fotos).flat().map((f) => f?.fecha).filter(Boolean).sort();
export const hayUnMes = process.env.PRUEBA_SUBE === '1' || (todas.length > 0 && Date.parse(todas.at(-1)!) - Date.parse(todas[0]) >= DIAS * 864e5);
