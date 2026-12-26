// Mapa de la web para los buscadores. Cada dirección lleva <lastmod>: la fecha del último cambio REAL de su contenido
// (auditoría del 22 dic 2026). Sale de las fechas de los datos; para las páginas fijas, del último commit que tocó su
// archivo. Si no se puede saber con seguridad, la dirección va sin fecha (mejor sin fecha que con una inventada).
// Las novedades, trucos y guías llevan además su imagen (sitemap de imágenes).
// integraciones/idiomas.mjs añade después las versiones en otros idiomas, con la misma fecha.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fechasPaginas from '../data/fechas-paginas.json';
import { ias, novedades, tareas, trucos, resultadoDe, portada, tapaDelDia, mejorModelo, planGratisDe, tematicas, trucosGente, montajes, complementos } from '../lib/data';
import { leccionesListas } from '../lib/escuela';
import { hayUnMes } from '../lib/movimientos';
import { guiasFondo } from '../lib/guias-fondo';

const dia = (f?: string | null) => (f && /^\d{4}-\d{2}-\d{2}/.test(f) ? f.slice(0, 10) : null);
const ultima = (...fs: (string | null | undefined)[]) => fs.map(dia).filter(Boolean).sort().at(-1) ?? null;

// Fecha del último commit que tocó un archivo. En un clon parcial (shallow), el commit del borde parece tocarlo todo:
// si el resultado es ese commit, la fecha no es fiable y se usa la de respaldo (o ninguna).
// Cloudflare compila con un clon parcial: para eso está src/data/fechas-paginas.json, con la fecha del último cambio y la huella del
// archivo (la escribe scripts/fechas-paginas.mjs). Solo vale si la huella coincide: si el archivo ha cambiado después, no se usa.
const apuntada = (archivo: string): string | null => {
  const a = (fechasPaginas as Record<string, { fecha: string; huella: string }>)[archivo];
  try { return a && createHash('sha256').update(fs.readFileSync(archivo)).digest('hex').slice(0, 16) === a.huella ? dia(a.fecha) : null; } catch { return null; }
};
let borde: Set<string> | null = null;
function fechaGit(archivo: string, siNo: string | null = null): string | null {
  const respaldo = apuntada(archivo) ?? siNo;
  try {
    if (borde === null) {
      const f = execFileSync('git', ['rev-parse', '--git-path', 'shallow'], { encoding: 'utf8' }).trim();
      borde = new Set(fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\s+/).filter(Boolean) : []);
    }
    const [hash, fecha] = execFileSync('git', ['log', '-1', '--format=%H %cs', '--', archivo], { encoding: 'utf8' }).trim().split(' ');
    if (!hash || borde.has(hash)) return respaldo;
    return dia(fecha);
  } catch { return respaldo; }
}
// Las clases de la escuela llevan escrita su fecha de comprobación («Todo comprobado el …»): de respaldo.
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function comprobadoEn(archivo: string): string | null {
  try {
    const m = fs.readFileSync(archivo, 'utf8').match(/COMPROBADO = '(\d{1,2}) de (\w+) de (\d{4})'/);
    const mes = m ? MESES.indexOf(m[2]) : -1;
    return m && mes >= 0 ? `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
  } catch { return null; }
}
const fechaClase = (slug: string) => { const f = `src/pages/escuela/${slug}.astro`; return fechaGit(f, comprobadoEn(f)); };

const revisadoIA = (i: (typeof ias)[number]) => ultima(i.privacidad?.actualizado, i.especialidades?.actualizado, mejorModelo(i)?.fecha, planGratisDe(i.slug)?.comprobado);
const fechaTarea = (slug: string) => dia(resultadoDe(slug)?.fecha);

export async function GET({ site }: { site: URL }) {
  const fechaNovedades = ultima(...novedades.filter((n) => n.indexar !== false).map((n) => n.fecha));
  const fechaTrucos = ultima(...trucos.filter((t) => t.indexar !== false).map((t) => t.fecha));
  const fechaTareas = ultima(...tareas.map((t) => fechaTarea(t.slug)));
  const paginas: { ruta: string; fecha: string | null; imagen?: string }[] = [
    { ruta: '/', fecha: ultima(portada?.fecha, tapaDelDia?.fecha, fechaNovedades, fechaTrucos) },
    { ruta: '/que-ia-te-pega/', fecha: fechaGit('src/pages/que-ia-te-pega/index.astro') },
    { ruta: '/pregunta-en-la-barra/', fecha: ultima(fechaGit('src/pages/pregunta-en-la-barra/index.astro'), fechaTareas) },
    { ruta: '/que-ia-uso/', fecha: fechaTareas },
    ...tareas.map((t) => ({ ruta: `/que-ia-uso/${t.slug}/`, fecha: fechaTarea(t.slug) })),
    ...(hayUnMes ? [{ ruta: '/quien-sube-y-quien-baja/', fecha: fechaTareas }] : []),
    { ruta: '/guias/', fecha: ultima(...guiasFondo.map((g) => g.comprobado)) },
    ...guiasFondo.map((g) => ({ ruta: `/guias/${g.slug}/`, fecha: ultima(g.comprobado, g.publicado), imagen: `/guias/${g.slug}/og.png` })),
    { ruta: '/escuela/', fecha: ultima(fechaGit('src/pages/escuela/index.astro'), ...leccionesListas.map((l) => fechaClase(l.slug))) },
    ...leccionesListas.map((l) => ({ ruta: `/escuela/${l.slug}/`, fecha: fechaClase(l.slug) })),
    { ruta: '/ias/', fecha: ultima(...ias.map(revisadoIA)) },
    { ruta: '/ia-gratis/', fecha: ultima(...ias.map((i) => planGratisDe(i.slug)?.comprobado)) },
    { ruta: '/novedades/', fecha: fechaNovedades },
    { ruta: '/tematicas/', fecha: ultima(...tematicas.flatMap((t) => t.herramientas.map((h) => h.comprobado ?? h.alta))) },
    { ruta: '/lo-que-se-cuece/', fecha: ultima(...[...trucosGente, ...montajes, ...complementos].map((x) => x.fecha)) },
    { ruta: '/fuentes/', fecha: fechaGit('src/pages/fuentes.astro') },
    { ruta: '/como-lo-hacemos/', fecha: fechaGit('src/pages/como-lo-hacemos.astro') },
    { ruta: '/contacto/', fecha: fechaGit('src/pages/contacto.astro') },
    ...ias.map((i) => ({ ruta: `/ia/${i.slug}/`, fecha: revisadoIA(i) })),
    ...novedades.filter((n) => n.indexar !== false).map((n) => ({ ruta: `/novedades/${n.slug}/`, fecha: dia(n.fecha), imagen: `/novedades/${n.slug}/imagen.png` })),
    { ruta: '/trucos/', fecha: fechaTrucos },
    ...trucos.filter((t) => t.indexar !== false).map((t) => ({ ruta: `/trucos/${t.slug}/`, fecha: dia(t.fecha), imagen: `/trucos/${t.slug}/og.png` })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${paginas
    .map((p) => `  <url><loc>${new URL(p.ruta, site).href}</loc>${p.fecha ? `<lastmod>${p.fecha}</lastmod>` : ''}${p.imagen ? `<image:image><image:loc>${new URL(p.imagen, site).href}</image:loc></image:image>` : ''}</url>`)
    .join('\n')}\n</urlset>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
