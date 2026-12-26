// «Guías»: respuestas largas a lo que la gente busca en Google (bloque 4, Claude, 16 dic 2026).
// Un archivo por guía en data/guias-fondo/<slug>.json. Formato: docs/FORMATO-DATOS.md, apartado «Guías a fondo».
// (data/guias/ es otra cosa: el texto de las 18 tareas de «¿Qué IA uso para…?».)
import { hablaDePago, hablaDeLugar, tareas, trucos, resultadoDe, iaPorSlug, type Tarea, type Truco, type FilaResultado } from './data';
import { leccionesListas, type LeccionEscuela } from './escuela';

export interface BloqueGuia {
  rotulo: string; titulo: string; oliva?: boolean;
  especial?: 'puestos' | 'tabla-tareas' | 'mas-primeras' | 'cara-a-cara'; // datos vivos que pone el código
  parrafos?: string[]; puntos?: string[]; pasos?: string[]; prompts?: string[];
  tarjetas?: { t: string; d: string }[]; preguntas?: { p: string; r: string }[];
}
export interface GuiaFondo {
  slug: string; ia: string | null; comparar?: [string, string]; atasco?: string; empresa_de?: string; practica?: boolean; publicado: string; comprobado: string;
  titulo: string; titulo_google: string; descripcion: string; respuesta: string;
  bloques: BloqueGuia[]; fuentes: { nombre: string; url: string }[];
  tareas?: string[]; clases?: string[]; trucos?: string[];
}

// Todo lo que se lee en la página, para pasarle los filtros de siempre (nada de pago, ningún lugar).
const textosDe = (g: GuiaFondo) => [g.titulo, g.titulo_google, g.descripcion, g.respuesta, ...g.bloques.flatMap((b) => [
  b.rotulo, b.titulo, ...(b.parrafos ?? []), ...(b.puntos ?? []), ...(b.pasos ?? []), ...(b.prompts ?? []),
  ...(b.tarjetas ?? []).flatMap((x) => [x.t, x.d]), ...(b.preguntas ?? []).flatMap((x) => [x.p, x.r])])];
// Las guías prácticas enseñan el camino gratis: pueden decir «gratis» y «de pago», nunca precios (igual que `sinPalabrasGratis` de los agentes).
const soloGratis = (t: string) => t.replace(/gratis|de pago|suscripci[oó]n(es)?|sin pagar/gi, ' ');
export const guiasFondo: GuiaFondo[] = Object.values(import.meta.glob<GuiaFondo>('../../data/guias-fondo/*.json', { eager: true, import: 'default' }))
  .filter((g) => {
    const malo = (g?.atasco && !iaPorSlug(g.atasco)) || (g?.comparar && (g.comparar.length !== 2 || !g.comparar.every(iaPorSlug))) || !g?.slug || !g.bloques?.length || !g.fuentes?.length || (g.practica && (g.ia || g.comparar || g.atasco)) || textosDe(g).some((t) => hablaDePago(g.practica ? soloGratis(t) : t) || hablaDeLugar(t));
    if (malo) console.warn(`Guía a fondo «${g?.slug}»: no se publica (falta algo o habla de pago o de un lugar).`);
    return !malo;
  })
  .sort((a, b) => (a.publicado === b.publicado ? a.titulo.localeCompare(b.titulo, 'es') : a.publicado < b.publicado ? 1 : -1));
export const guiaDeIA = (slug: string) => guiasFondo.find((g) => g.ia === slug);

// Comparativas (fase 2 del plan de visitas, 17 dic 2026): guías con `comparar: [ia, ia]`.
export const comparativas = guiasFondo.filter((g) => g.comparar);
export const comparativasDe = (slug: string) => comparativas.filter((g) => g.comparar!.includes(slug));
// «¿Se te ha atascado?» (17 dic 2026): guías con `atasco: ia`, para quien busca un error concreto.
export const atascos = guiasFondo.filter((g) => g.atasco);
export const atascosDe = (slug: string) => atascos.filter((g) => g.atasco === slug);
// «Cómo se hace, por el camino gratis» (26 dic 2026): guías con `practica: true`.
export const practicas = guiasFondo.filter((g) => g.practica);
// Guía sobre la empresa que hace una IA (23 dic 2026): `empresa_de: ia`. Se enlaza desde la ficha de esa IA.
export const empresaDe = (slug: string) => guiasFondo.find((g) => g.empresa_de === slug);
// Las 18 tareas repartidas según cuál de las dos va delante hoy. `fuera`: alguna de las dos no sale en esa lista.
export function caraACara([a, b]: [string, string]) {
  const filas = tareas.map((t) => {
    const r = resultadoDe(t.slug);
    const de = (s: string): FilaResultado | null => r?.ranking.find((f) => f.slug === s) ?? null;
    return { t, a: de(a), b: de(b), fecha: r?.fecha_datos ?? r?.fecha ?? null };
  }).filter((x) => x.a || x.b);
  const dos = filas.filter((x) => x.a && x.b);
  return {
    ganaA: dos.filter((x) => x.a!.posicion < x.b!.posicion), ganaB: dos.filter((x) => x.b!.posicion < x.a!.posicion),
    empate: dos.filter((x) => x.a!.posicion === x.b!.posicion), fuera: filas.filter((x) => !x.a || !x.b),
    fecha: filas.map((x) => x.fecha).filter(Boolean).sort().at(-1) ?? null, total: filas.length,
  };
}

// Texto con **negrita** y [enlace](url). Lo demás se escapa: en los datos no puede entrar HTML.
const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const rico = (t: string) => escapar(t)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)/g, (_, txt, u) => `<a href="${u}"${u[0] === '/' ? '' : ' rel="noopener nofollow"'}>${txt}</a>`);

export const relacionadoDe = (g: GuiaFondo): { tareas: Tarea[]; clases: LeccionEscuela[]; trucos: Truco[] } => ({
  tareas: tareas.filter((t) => g.tareas?.includes(t.slug)),
  clases: leccionesListas.filter((l) => g.clases?.includes(l.slug)),
  trucos: trucos.filter((t) => t.indexar !== false && g.trucos?.includes(t.slug)),
});
