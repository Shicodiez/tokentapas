import { ias, novedades, tareas, trucos } from '../lib/data';
import { leccionesListas } from '../lib/escuela';
import { hayUnMes } from '../lib/movimientos';
import { guiasFondo } from '../lib/guias-fondo';
export async function GET({ site }: { site: URL }) {
  const rutas = ['/', '/que-ia-te-pega/', '/pregunta-en-la-barra/', '/que-ia-uso/', ...tareas.map((t) => `/que-ia-uso/${t.slug}/`), ...(hayUnMes ? ['/quien-sube-y-quien-baja/'] : []), '/guias/', ...guiasFondo.map((g) => `/guias/${g.slug}/`), '/escuela/', ...leccionesListas.map((l) => `/escuela/${l.slug}/`), '/ias/', '/ia-gratis/', '/novedades/', '/tematicas/', '/lo-que-se-cuece/', '/fuentes/', '/como-lo-hacemos/',
    ...ias.map((i) => `/ia/${i.slug}/`), ...novedades.filter((n) => n.indexar !== false).map((n) => `/novedades/${n.slug}/`), '/trucos/', ...trucos.filter((t) => t.indexar !== false).map((t) => `/trucos/${t.slug}/`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rutas.map((r) => `  <url><loc>${new URL(r, site).href}</loc></url>`).join('\n')}\n</urlset>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
