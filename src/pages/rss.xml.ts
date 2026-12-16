// RSS (Sergio, 16 dic 2026): novedades, trucos y, cuando cambien, lo que se publique con fecha. Solo lo que también se le enseña a Google.
// La versión de cada idioma (/en/rss.xml…) la hace integraciones/idiomas.mjs a partir de esta.
import { novedadesEnLista, trucos } from '../lib/data';
import { guiasFondo } from '../lib/guias-fondo';
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export async function GET({ site }: { site: URL }) {
  const piezas = [
    ...guiasFondo.map((g) => ({ url: `/guias/${g.slug}/`, titulo: g.titulo, texto: g.descripcion, fecha: g.publicado })),
    ...novedadesEnLista.filter((n) => n.indexar !== false).map((n) => ({ url: `/novedades/${n.slug}/`, titulo: n.titulo, texto: n.resumen, fecha: n.fecha })),
    ...trucos.filter((t) => t.indexar !== false).map((t) => ({ url: `/trucos/${t.slug}/`, titulo: t.titulo, texto: t.texto, fecha: t.fecha })),
  ].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0)).slice(0, 30);
  const u = (r: string) => new URL(r, site).href;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>TokenTapas</title>
<link>${u('/')}</link>
<description>La IA, en raciones pequeñas.</description>
<language>es</language>
<atom:link href="${u('/rss.xml')}" rel="self" type="application/rss+xml"/>
${piezas.map((p) => `<item><title>${esc(p.titulo)}</title><link>${u(p.url)}</link><guid isPermaLink="true">${u(p.url)}</guid><pubDate>${new Date(`${p.fecha}T08:00:00Z`).toUTCString()}</pubDate><description>${esc(p.texto ?? '')}</description></item>`).join('\n')}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
