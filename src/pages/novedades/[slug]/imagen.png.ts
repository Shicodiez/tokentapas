// Genera /novedades/<slug>/imagen.png al construir la web
import type { APIRoute } from 'astro';
import { novedades, iaPorSlug } from '../../../lib/data';
import { imagenNovedad } from '../../../lib/imagen-novedad';

export function getStaticPaths() {
  return novedades.map((n) => ({ params: { slug: n.slug }, props: { n } }));
}

export const GET: APIRoute = async ({ props }) => {
  const n = (props as any).n;
  const ia = n.ia ? iaPorSlug(n.ia)?.nombre ?? null : null;
  const png = await imagenNovedad({ titulo: n.titulo, ia, tipo: n.tipo });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
