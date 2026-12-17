// Los vídeos ya publicados en las redes, para /videos/ (la página del enlace del perfil, 17 dic 2026).
// Sale de lo que apuntan los agentes: agentes/registro/redes.json (dónde ha salido cada uno) y agentes/registro/videos.json (de qué página sale).
// Cada vídeo se llama como la página de la web de la que sale: así el nombre ya está traducido y no hay que escribir nada.
import salidas from '../../agentes/registro/redes.json';
import fichas from '../../agentes/registro/videos.json';
import { iaPorSlug, novedades, preguntaTarea, slugDe, tareas, tematicas, trucos } from './data';
import { guiasFondo } from './guias-fondo';
import { leccionesListas } from './escuela';

export interface VideoWeb { id: string; fecha: string; titulo: string; pagina: string; enlaces: { red: string; url: string }[] }
const ORDEN = ['instagram', 'tiktok', 'youtube', 'threads', 'bluesky', 'pinterest'];
const NOMBRES: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', threads: 'Threads', bluesky: 'Bluesky', pinterest: 'Pinterest' };

const titulos = new Map<string, string>([
  ...trucos.map((t) => [`/trucos/${t.slug}/`, t.titulo] as const),
  ...guiasFondo.map((g) => [`/guias/${g.slug}/`, g.titulo] as const),
  ...novedades.map((n) => [`/novedades/${n.slug}/`, n.titulo] as const),
  ...tareas.map((t) => [`/que-ia-uso/${t.slug}/`, preguntaTarea(t)] as const),
  ...leccionesListas.map((l) => [`/escuela/${l.slug}/`, l.titulo] as const),
  ...(tematicas.length ? [['/tematicas/', 'Por temática'] as const] : []),
  ['/lo-que-se-cuece/', 'Lo que se cuece'],
]);
const tituloDe = (pagina: string) => titulos.get(pagina) ?? iaPorSlug(pagina.split('/')[2] ?? '')?.nombre ?? null;

export const videosPublicados: VideoWeb[] = (() => {
  const por = new Map<string, VideoWeb>();
  for (const p of (salidas as any).publicados ?? []) {
    const f = ((fichas as any).hechos ?? []).find((h: any) => h.id === p.video);
    // Los primeros vídeos no apuntaban la página: eran todos de trucos. El recopilatorio del mes no enseña un truco: no va aquí.
    const pagina = f?.pagina ?? (f?.truco && !f.tipo ? `/trucos/${slugDe(f.truco)}/` : null);
    const titulo = pagina && tituloDe(pagina);
    if (!titulo || !/^https:\/\//.test(p.enlace ?? '')) continue;
    const v = por.get(p.video) ?? { id: p.video, fecha: p.fecha, titulo, pagina, enlaces: [] };
    v.enlaces.push({ red: p.red, url: p.enlace });
    por.set(p.video, v);
  }
  return [...por.values()].map((v) => ({ ...v, enlaces: v.enlaces.sort((a, b) => ORDEN.indexOf(a.red) - ORDEN.indexOf(b.red)).map((e) => ({ red: NOMBRES[e.red] ?? e.red, url: e.url })) }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
})();
