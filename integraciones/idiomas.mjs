// La web en varios idiomas (Sergio, 15 dic 2026: «el máximo número de idiomas posible»).
// Las páginas se escriben UNA vez, en español. Al terminar el build, esto coge cada página de dist/, cambia sus frases por las de
// la memoria de cada idioma y la guarda en su dirección (/en/…, /pt/…), con su canonical, hreflang, sitemap y selector de idioma.
//   - src/idiomas/<código>.json   textos fijos de la web (los escribe Claude; mandan)
//   - data/i18n/<código>.json     textos de cada día (los escribe el agente traductor)
//   - src/idiomas/patrones.mjs    frases que el código escribe siempre igual
// Regla: nunca sale una página a medias. Si a un recuadro le falta algo, se quita el recuadro (data-idioma en las plantillas);
// si le falta a la página, esa página no existe en ese idioma y los enlaces llevan a la española.
// Lo que falta por traducir queda en pendientes-idiomas/<código>.json (no se sube a GitHub): es la lista de trabajo del traductor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { segmentos, segmentoSuelto, traduccionValida, soloMarcas, montar, escaparAttr } from './idiomas/segmentos.mjs';
import { IDIOMAS, ORIGEN } from './idiomas/config.mjs';
import { porPatron } from '../src/idiomas/patrones.mjs';

// Para og-paginas: de qué página española sale cada traducida. «en/ai/claude» → { origen: 'ia/claude', idioma }
export const paginasTraducidas = new Map();

const leer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw new Error(`${f}: ${e.message}`); } };
const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
function* htmls(dir, raiz = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* htmls(p, raiz);
    else if (e.name === 'index.html' || (dir === raiz && e.name === '404.html')) yield path.relative(raiz, p).split(path.sep).join('/');
  }
}
const dentro = (x, b) => x.ini >= b.ini && x.fin <= b.fin;

function traductor(idioma, raizProyecto) {
  const memoria = { ...leer(path.join(raizProyecto, 'data/i18n', `${idioma.codigo}.json`)), ...leer(path.join(raizProyecto, 'src/idiomas', `${idioma.codigo}.json`)) };
  const minusculas = new Map(Object.keys(memoria).map((k) => [k.toLowerCase(), k]));
  const tarea = (t) => { const k = minusculas.get(t); const v = k && memoria[k]; return v ? v.charAt(0).toLowerCase() + v.slice(1) : null; };
  return (es) => {
    if (soloMarcas(es)) return es;
    const v = Object.hasOwn(memoria, es) ? memoria[es] : porPatron(es, idioma.codigo, tarea);
    return traduccionValida(es, v) ? v : null;
  };
}

export default function idiomas() {
  return {
    name: 'idiomas',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const raiz = fileURLToPath(dir);
        const proyecto = process.cwd();
        const sitio = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').match(/<link rel="canonical" href="([^"]+?)\/"/)[1];
        paginasTraducidas.clear();

        // 1. Páginas españolas, troceadas. `ruta` es la dirección: «/ia/claude/»
        const paginas = [...htmls(raiz)].map((archivo) => {
          const html = fs.readFileSync(path.join(raiz, archivo), 'utf8');
          const ruta = archivo === '404.html' ? '/404/' : `/${archivo.replace(/index\.html$/, '')}`;
          return { archivo, ruta, html };
        }).filter((p) => p.html.includes('data-idiomas')); // /guias/ solo redirige: no lleva plantilla
        for (const p of paginas) { p.segs = segmentos(p.html); p.noindex = /<meta name="robots" content="noindex"/.test(p.html); }

        // 2. Qué páginas existen en cada idioma y con qué dirección
        const versiones = new Map(paginas.map((p) => [p.ruta, { [ORIGEN.codigo]: p.ruta }]));
        const listos = [];
        for (const idioma of IDIOMAS) {
          const tr = traductor(idioma, proyecto);
          const faltan = new Map();
          const rutas = new Map(), usadas = new Set();
          for (const p of paginas) {
            const completas = p.segs.bloques.filter((b) => b.tipo === 'completa');
            p.malos = p.segs.filter((s) => tr(s.es) === null);
            for (const s of p.malos) faltan.set(s.es, [...(faltan.get(s.es) ?? []), p.ruta].slice(0, 5));
            if (p.malos.some((s) => !completas.some((b) => dentro(s, b)))) continue;
            let r;
            if (p.ruta === '/') r = `/${idioma.codigo}/`;
            else if (p.ruta === '/404/') r = `/${idioma.codigo}/404/`;
            else {
              const [sec, ...resto] = p.ruta.split('/').filter(Boolean);
              const clave = [sec, ...resto].join('/');
              if (!idioma.secciones[sec]) throw new Error(`Idiomas: falta la sección «${sec}» en ${idioma.codigo} (integraciones/idiomas/config.mjs)`);
              let ultimo = resto.length ? idioma.paginas[clave] : '';
              if (resto.length && !ultimo) {
                if (sec === 'ia') ultimo = resto[0];
                else { // trucos y novedades: dirección sacada de su título traducido (sin «Cómo se hace:»)
                  const h1 = p.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
                  const ini = h1.index + h1[0].indexOf('>') + 1;
                  const s = p.segs.find((x) => x.clase === 'texto' && x.ini >= ini && x.fin <= h1.index + h1[0].length);
                  const fecha = resto[0].match(/^\d{4}-\d{2}-\d{2}-/)?.[0] ?? '';
                  ultimo = fecha + slug(montar(s, tr(s.es), idioma.formato).replace(/<[^>]+>/g, ''));
                }
              }
              r = `/${idioma.codigo}/${idioma.secciones[sec]}/${ultimo ? `${ultimo}/` : ''}`;
              if (usadas.has(r)) r = r.replace(/\/$/, '-2/');
            }
            usadas.add(r); rutas.set(p.ruta, r);
          }
          // Recuadros que se quitan y páginas que se quedan sin lo imprescindible (repetir hasta que no cambie nada)
          const quitar = new Map();
          for (let cambia = true; cambia;) {
            cambia = false;
            for (const p of paginas) {
              if (!rutas.has(p.ruta)) continue;
              const sinVersion = (b) => [...p.html.slice(b.ini, b.fin).matchAll(/href="(\/[^"#?]*)/g)].some(([, h]) => versiones.has(h) && !rutas.has(h));
              const completas = p.segs.bloques.filter((b) => b.tipo === 'completa');
              const fuera = completas.filter((b) => p.malos.some((s) => dentro(s, b)) || sinVersion(b));
              for (const b of p.segs.bloques.filter((x) => x.tipo !== 'completa')) {
                const hijos = completas.filter((h) => dentro(h, b));
                if (!hijos.length || !hijos.every((h) => fuera.includes(h))) continue;
                if (b.tipo === 'con-hijos') fuera.push(b);
                else { rutas.delete(p.ruta); cambia = true; }
              }
              quitar.set(p.ruta, fuera);
            }
          }
          for (const [es, r] of rutas) if (es !== '/404/') versiones.get(es)[idioma.codigo] = r;
          listos.push({ idioma, tr, rutas, quitar });
          const dirPend = path.join(proyecto, 'pendientes-idiomas');
          fs.mkdirSync(dirPend, { recursive: true });
          fs.writeFileSync(path.join(dirPend, `${idioma.codigo}.json`), JSON.stringify([...faltan].map(([es, en]) => ({ es, paginas: en })), null, 1));
          logger.info(`${idioma.nombre}: ${rutas.size} de ${paginas.length} páginas; faltan ${faltan.size} textos por traducir`);
        }

        // 3. Piezas comunes a todas: selector y hreflang
        const todos = [{ codigo: ORIGEN.codigo, html: ORIGEN.codigo, nombre: ORIGEN.nombre }, ...IDIOMAS].filter((i) => i.codigo === ORIGEN.codigo || versiones.get('/')[i.codigo]);
        const selector = (ruta, actual, etiqueta) => `<nav class="idiomas" aria-label="${etiqueta}"><ul>${todos.map((i) => {
          const r = (ruta !== '/404/' && versiones.get(ruta)?.[i.codigo]) || versiones.get('/')[i.codigo];
          return `<li><a href="${r}" lang="${i.html}" hreflang="${i.html}" title="${i.nombre}"${i.codigo === actual ? ' aria-current="true"' : ''}>${i.codigo.toUpperCase()}</a></li>`;
        }).join('')}</ul></nav>`;
        const alternas = (ruta) => {
          const v = versiones.get(ruta);
          return Object.keys(v).length < 2 ? [] : [...Object.entries(v), ['x-default', v.en ?? v.es]].map(([c, r]) => [c, sitio + r]);
        };
        const vestir = (html, p, codigo, etiqueta) => html
          .replace(/<div data-idiomas[^>]*><\/div>/, () => selector(p.ruta, codigo, etiqueta))
          .replace('</head>', () => `${p.noindex ? '' : alternas(p.ruta).map(([c, u]) => `<link rel="alternate" hreflang="${c}" href="${u}" />`).join('')}</head>`)
          .replace(/ data-idioma="[^"]*"/g, '');

        // 4. Escribir las traducidas
        for (const { idioma, tr, rutas, quitar } of listos) {
          const sueltas = (t) => { const s = segmentoSuelto(t); const v = tr(s.es); return v === null ? t : montar(s, v, idioma.formato); };
          // Dirección interna → la de este idioma (también la imagen de compartir de esa página). null si no existe.
          const enIdioma = (u) => {
            const [, camino, cola] = u.match(/^([^?#]*)(.*)$/);
            const m = camino.match(/^(.*\/)(og\.png|imagen\.png)?$/);
            return m && rutas.has(m[1]) ? rutas.get(m[1]) + (m[2] ? 'og.png' : '') + cola : null;
          };
          for (const p of paginas) {
            const ruta = rutas.get(p.ruta);
            if (!ruta) continue;
            const fuera = quitar.get(p.ruta) ?? [];
            const cambios = fuera.filter((b) => !fuera.some((o) => o !== b && dentro(b, o) && !(dentro(o, b) && fuera.indexOf(o) > fuera.indexOf(b)))).map((b) => ({ ini: b.ini, fin: b.fin, por: '' }));
            for (const s of p.segs) {
              if (fuera.some((b) => dentro(s, b))) continue;
              const t = montar(s, tr(s.es), idioma.formato);
              cambios.push({ ini: s.ini, fin: s.fin, por: s.clase === 'atributo' ? `${s.nombre}="${escaparAttr(t)}"` : s.clase === 'titulo' ? escaparAttr(t) : s.antes + t + s.despues });
            }
            cambios.sort((a, b) => b.ini - a.ini);
            let html = p.html;
            for (const c of cambios) html = html.slice(0, c.ini) + c.por + html.slice(c.fin);
            html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (_, j) => {
              const andar = (o, padre) => {
                if (Array.isArray(o)) return o.map((x) => andar(x, padre));
                if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, andar(v, { tipo: o['@type'], k })]));
                if (typeof o !== 'string') return o;
                if (padre?.k === 'inLanguage') return idioma.html;
                if (o.startsWith(`${sitio}/`)) { const u = enIdioma(o.slice(sitio.length)); return u ? sitio + u : o; }
                return ['headline', 'description', 'name'].includes(padre?.k) && !['Person', 'Organization'].includes(padre.tipo) ? sueltas(o) : o;
              };
              return `<script type="application/ld+json">${JSON.stringify(andar(JSON.parse(j))).replace(/</g, '\\u003c')}</script>`;
            });
            html = html
              .replace(/ (href|src)="(\/[^"/][^"]*|\/)"/g, (todo, a, u) => {
                const n = enIdioma(u);
                if (n) return ` ${a}="${n}"`;
                return a === 'href' && versiones.has(u.replace(/[?#].*$/, '')) ? `${todo} hreflang="${ORIGEN.codigo}"` : todo;
              })
              .replace(/(creativecommons\.org\/[^"]*\/deed\.)es"/g, `$1${idioma.html.toLowerCase()}"`)
              .replace(/<html lang="[^"]*"/, `<html lang="${idioma.html}"`)
              .replace(/(<link rel="canonical" href=")[^"]*/, `$1${sitio}${ruta}`)
              .replace(/(<meta property="og:url" content=")[^"]*/, `$1${sitio}${ruta}`)
              .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${idioma.og}`)
              .replace(/(<meta property="og:image" content=")[^"]*/, `$1${sitio}/og.png`); // og-paginas dibuja después la suya
            html = vestir(html, p, idioma.codigo, idioma.etiqueta);
            const archivo = p.ruta === '/404/' ? `${idioma.codigo}/404.html` : `${ruta.slice(1)}index.html`;
            fs.mkdirSync(path.join(raiz, path.dirname(archivo)), { recursive: true });
            fs.writeFileSync(path.join(raiz, archivo), html);
            if (p.ruta !== '/404/') paginasTraducidas.set(ruta.replace(/^\/|\/$/g, ''), { origen: p.ruta.replace(/^\/|\/$/g, ''), idioma });
          }
        }
        for (const p of paginas) fs.writeFileSync(path.join(raiz, p.archivo), vestir(p.html, p, ORIGEN.codigo, ORIGEN.etiqueta));

        // 5. Sitemap: cada página con todas sus versiones
        const mapa = path.join(raiz, 'sitemap.xml');
        const rutasMapa = [...fs.readFileSync(mapa, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
        const url = (r, es) => `  <url><loc>${sitio}${r}</loc>${alternas(es).map(([c, u]) => `<xhtml:link rel="alternate" hreflang="${c}" href="${u}"/>`).join('')}</url>`;
        fs.writeFileSync(mapa, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rutasMapa.flatMap((es) => Object.values(versiones.get(es) ?? { es }).map((r) => url(r, versiones.has(es) ? es : '/'))).join('\n')}\n</urlset>`);
      },
    },
  };
}
