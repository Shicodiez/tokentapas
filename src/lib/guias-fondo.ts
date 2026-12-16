// «Guías»: respuestas largas a lo que la gente busca en Google (bloque 4, Claude, 16 dic 2026).
// Un archivo por guía en data/guias-fondo/<slug>.json. Formato: docs/FORMATO-DATOS.md, apartado «Guías a fondo».
// (data/guias/ es otra cosa: el texto de las 18 tareas de «¿Qué IA uso para…?».)
import { hablaDePago, hablaDeLugar, tareas, trucos, type Tarea, type Truco } from './data';
import { leccionesListas, type LeccionEscuela } from './escuela';

export interface BloqueGuia {
  rotulo: string; titulo: string; oliva?: boolean;
  especial?: 'puestos' | 'tabla-tareas' | 'mas-primeras'; // datos vivos que pone el código
  parrafos?: string[]; puntos?: string[]; pasos?: string[]; prompts?: string[];
  tarjetas?: { t: string; d: string }[]; preguntas?: { p: string; r: string }[];
}
export interface GuiaFondo {
  slug: string; ia: string | null; publicado: string; comprobado: string;
  titulo: string; titulo_google: string; descripcion: string; respuesta: string;
  bloques: BloqueGuia[]; fuentes: { nombre: string; url: string }[];
  tareas?: string[]; clases?: string[]; trucos?: string[];
}

// Todo lo que se lee en la página, para pasarle los filtros de siempre (nada de pago, ningún lugar).
const textosDe = (g: GuiaFondo) => [g.titulo, g.titulo_google, g.descripcion, g.respuesta, ...g.bloques.flatMap((b) => [
  b.rotulo, b.titulo, ...(b.parrafos ?? []), ...(b.puntos ?? []), ...(b.pasos ?? []), ...(b.prompts ?? []),
  ...(b.tarjetas ?? []).flatMap((x) => [x.t, x.d]), ...(b.preguntas ?? []).flatMap((x) => [x.p, x.r])])];
export const guiasFondo: GuiaFondo[] = Object.values(import.meta.glob<GuiaFondo>('../../data/guias-fondo/*.json', { eager: true, import: 'default' }))
  .filter((g) => {
    const malo = !g?.slug || !g.bloques?.length || !g.fuentes?.length || textosDe(g).some((t) => hablaDePago(t) || hablaDeLugar(t));
    if (malo) console.warn(`Guía a fondo «${g?.slug}»: no se publica (falta algo o habla de pago o de un lugar).`);
    return !malo;
  })
  .sort((a, b) => (a.publicado === b.publicado ? a.titulo.localeCompare(b.titulo, 'es') : a.publicado < b.publicado ? 1 : -1));
export const guiaDeIA = (slug: string) => guiasFondo.find((g) => g.ia === slug);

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
