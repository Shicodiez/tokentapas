import { ias, novedades } from '../lib/data';
export async function GET({ site }: { site: URL }) {
  const rutas = ['/', '/ias/', '/novedades/', '/tematicas/', '/guias/',
    ...ias.map((i) => `/ia/${i.slug}/`), ...novedades.map((n) => `/novedades/${n.slug}/`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rutas.map((r) => `  <url><loc>${new URL(r, site).href}</loc></url>`).join('\n')}\n</urlset>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
