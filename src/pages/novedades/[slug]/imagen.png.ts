// Genera /novedades/<slug>/imagen.png al construir la web
import type { APIRoute } from 'astro';
import { novedades, iaPorSlug } from '../../../lib/data';
import { imagenNovedad } from '../../../lib/imagen-novedad';
import sharp from 'sharp';

export function getStaticPaths() {
  return novedades.map((n) => ({ params: { slug: n.slug }, props: { n } }));
}

export const GET: APIRoute = async ({ props }) => {
  const n = (props as any).n;
  const ia = n.ia ? iaPorSlug(n.ia)?.nombre ?? null : null;
  // Se vuelve a guardar con sharp: en torno a 100 KB y rápido (23 dic 2026)
  const png = await sharp(await imagenNovedad({ titulo: n.titulo, ia, tipo: n.tipo })).png({ compressionLevel: 6 }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
