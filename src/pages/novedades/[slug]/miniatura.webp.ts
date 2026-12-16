// Miniatura ligera para la lista de Novedades: la misma imagen, en pequeño (unos 8 KB en vez de más de 100).
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { GET as imagen, getStaticPaths } from './imagen.png';
export { getStaticPaths };
export const GET: APIRoute = async (ctx) => {
  const png = Buffer.from(await (await imagen(ctx) as Response).arrayBuffer());
  const webp = await sharp(png).resize(480).webp({ quality: 72 }).toBuffer();
  return new Response(new Uint8Array(webp), { headers: { 'Content-Type': 'image/webp' } });
};
