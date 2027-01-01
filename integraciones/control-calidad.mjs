// Control de calidad al construir la web (auditoría de Perplexity del 22 dic 2026).
// Cada fallo que encontró la auditoría tiene aquí una comprobación, para que no vuelva a pasar:
// si una plantilla se rompe, el build falla y no se publica nada (el Publicador lo deshace y el Vigilante avisa).
//   - ERRORES: rompen el build. Solo cosas que dependen del código de las plantillas, nunca de un dato del día,
//     para que un dato raro de un agente no pare la web entera.
//   - AVISOS: se escriben en el registro del build y en dist/calidad.json, pero no paran nada.
// Se ejecuta la última, después de idiomas y de las imágenes para compartir.
import { MARCAS, faltanReglas } from '../agentes/comun/marcas-redes.mjs';
import { todas, reparto } from '../src/lib/test-ia-equilibrio.mjs';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HUBS = ['/que-ia-uso/', '/ias/', '/novedades/', '/trucos/', '/escuela/', '/tematicas/', '/guias/', '/lo-que-se-cuece/'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const PRESUPUESTO_CSS = 60 * 1024; // CSS comprimido en la primera visita
const LETRA_MINIMA = 0.85; // rem
const TAREAS_CON_APP = Object.keys(JSON.parse(fs.readFileSync(new URL('../data/modelos-app.json', import.meta.url), 'utf8')).tareas);
const SCRIPTS_PERMITIDOS = ['static.cloudflareinsights.com'];

function* htmls(dir, raiz = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* htmls(p, raiz);
    else if (e.name.endsWith('.html')) yield path.relative(raiz, p).split(path.sep).join('/');
  }
}
const rutaDe = (archivo) => (archivo === '404.html' ? '/404/' : `/${archivo.replace(/index\.html$/, '')}`);
const fechaLarga = (t) => { const m = t.match(/(\d{1,2}) de (\w+) de (\d{4})/); if (!m) return null; const mes = MESES.indexOf(m[2]); return mes < 0 ? null : `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
const texto = (h) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const tipos = (objs) => new Set(objs.flatMap((o) => [].concat(o['@type'] ?? [])));

export function revisar(raiz, { hoy } = {}) {
  const errores = [], avisos = [];
  const mal = (ruta, que) => errores.push(`${ruta}: ${que}`);
  const ojo = (ruta, que) => avisos.push(`${ruta}: ${que}`);
  const paginas = [...htmls(raiz)].map((archivo) => ({ archivo, ruta: rutaDe(archivo), html: fs.readFileSync(path.join(raiz, archivo), 'utf8') }))
    .filter((p) => !p.archivo.startsWith('pagefind/') && /<html/.test(p.html));
  const espanol = paginas.filter((p) => /<html lang="es"/.test(p.html));
  const porRuta = new Map(espanol.map((p) => [p.ruta, p]));

  for (const p of paginas) {
    const noindex = /<meta name="robots" content="noindex"/.test(p.html);
    // Datos estructurados: que se lean bien siempre
    const ld = [];
    for (const [, j] of p.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { ld.push(JSON.parse(j)); } catch (e) { mal(p.ruta, `JSON-LD que no se puede leer (${e.message})`); }
    }
    // Analítica: un solo contador de visitas y ningún script de fuera que no esté permitido
    const contadores = (p.html.match(/static\.cloudflareinsights\.com\/beacon/g) ?? []).length;
    if (contadores > 1) mal(p.ruta, `${contadores} contadores de visitas (debe haber uno)`);
    for (const [, src] of p.html.matchAll(/<script[^>]+src="(https?:\/\/[^"]+)"/g)) {
      if (!SCRIPTS_PERMITIDOS.some((d) => new URL(src).hostname === d)) mal(p.ruta, `script de fuera no permitido: ${src}`);
    }
    // Tarjetas para compartir
    for (const m of ['twitter:title', 'twitter:description']) if (!p.html.includes(`name="${m}"`)) mal(p.ruta, `falta ${m}`);
    if (!p.html.includes('property="og:image:alt"')) mal(p.ruta, 'falta og:image:alt');
    // hreflang: x-default siempre a la versión española
    const xdef = p.html.match(/hreflang="x-default" href="([^"]+)"/);
    if (xdef && /\/(en|pt|fr|de|it|id|tr|nl|pl|ro|sv)\//.test(new URL(xdef[1]).pathname)) mal(p.ruta, `x-default apunta a ${xdef[1]} y no a la versión española`);
    if (/hreflang="pt"/.test(p.html)) mal(p.ruta, 'hreflang «pt»: el portugués de la web es pt-BR');

    // Lo que se le esconde solo a Google (1 ene 2027): en español, únicamente las noticias sueltas
    if (/<html lang="es"/.test(p.html) && /name="googlebot" content="noindex"/.test(p.html) && !/^\/novedades\/[^/]+\/$/.test(p.ruta)) mal(p.ruta, 'escondida a Google sin motivo');
    if (noindex || p.ruta === '/404/') continue;
    const t = tipos(ld);
    if (!t.has('Organization')) mal(p.ruta, 'falta Organization en los datos estructurados');
    if (![...t].some((x) => x === 'Article' || /Page$/.test(x))) mal(p.ruta, 'falta el tipo de página (WebPage, Article…) en los datos estructurados');
    const base = p.ruta.replace(/^\/(en|pt|fr|de|it|id|tr|nl|pl|ro|sv)\//, '/');
    const esPieza = /<html lang="es"/.test(p.html) && /^\/(novedades|trucos|guias)\/[^/]+\/$/.test(p.ruta);
    if (esPieza) {
      const a = ld.find((o) => o['@type'] === 'Article');
      if (!a) mal(p.ruta, 'falta Article');
      else for (const k of ['headline', 'datePublished', 'author', 'image']) if (!a[k]) mal(p.ruta, `Article sin ${k}`);
      if (a && !a.publisher?.logo) mal(p.ruta, 'Article sin el logo del editor');
    }
    if (p.ruta === '/' && !t.has('WebSite')) mal(p.ruta, 'falta WebSite');
    if (/^\/que-ia-uso\/[^/]+\/$/.test(p.ruta) && /class="carta res-lista"/.test(p.html)) {
      if (!t.has('ItemList')) mal(p.ruta, 'la lista de resultados no va como ItemList');
      const d = ld.find((o) => o['@type'] === 'Dataset');
      if (!d) mal(p.ruta, 'los resultados no van como Dataset');
      else for (const k of ['license', 'creditText', 'dateModified']) if (!d[k]) mal(p.ruta, `Dataset sin ${k}`);
    }
    if (/^\/ia\/[^/]+\/$/.test(p.ruta) && !ld.some((o) => o.about)) mal(p.ruta, 'la ficha no dice de qué IA habla (about)');
    // Imagen propia de cada tarea (23 dic 2026): si hay resultados, va el gráfico «Así de cerca están»
    if (/<html lang="es"/.test(p.html) && /^\/que-ia-uso\/[^/]+\/$/.test(p.ruta) && (p.html.match(/class="carta res-lista"[\s\S]*?<\/ol>/)?.[0].match(/<li/g) ?? []).length >= 2 && !p.html.includes('class="grafico-notas"')) mal(p.ruta, 'falta el gráfico «Así de cerca están»');
    // Modelo del ranking y modelo de la app gratis (fallo 5, 23 dic 2026): en las tareas de data/modelos-app.json, siempre
    if (/<html lang="es"/.test(p.html) && TAREAS_CON_APP.some((t) => p.ruta === `/que-ia-uso/${t}/`) && /class="carta res-lista"/.test(p.html) && !p.html.includes('data-modelos-app=')) mal(p.ruta, 'falta «¿Y qué modelo te toca en la app gratis?»');
    // Un solo ranking por tarea (23 dic 2026): la etiqueta «ranking «…»» solo sale en la pizarra si se mezclan varios
    if (/class="[^"]*\bres-cat\b/.test(p.html)) mal(p.ruta, 'la pizarra mezcla puestos de rankings distintos (cada tarea, una sola clave en agentes/tareas.json)');
    if (HUBS.includes(base) && !/<h2[\s>]/.test(p.html)) mal(p.ruta, 'índice sin ningún H2');
    // Avisos de buscador (dependen de los datos: no paran el build)
    const tit = p.html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
    if (!tit) mal(p.ruta, 'página sin título');
    else if (tit.length > 70) ojo(p.ruta, `título largo (${tit.length} letras)`);
    const des = p.html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
    if (des.length < 70 || des.length > 165) ojo(p.ruta, `descripción de ${des.length} letras (mejor entre 70 y 160)`);
  }

  // Fechas: nada de rótulos ambiguos ni «del día» con algo de otro día (en español; las traducciones salen de lo mismo)
  for (const p of espanol) {
    const txt = texto(p.html);
    const ambiguo = txt.match(/Datos del \d|Datos comprobados el/i);
    if (ambiguo) mal(p.ruta, `rótulo de fecha ambiguo «${ambiguo[0]}…»: usa «Ranking del…» o «Revisado el…»`);
    // Auditoría de ChatGPT (23 dic 2026): no hay datos públicos de cuánta gente usa cada IA, así que no se puede decir «las más usadas».
    const sinFuente = txt.match(/IAs? que más se usan|IAs? más usadas|que más usa la gente/i);
    if (sinFuente) mal(p.ruta, `afirmación sin fuente «${sinFuente[0]}»: di «las que comparamos»`);
  }
  const portada = porRuta.get('/');
  if (portada && hoy) {
    const txt = texto(portada.html);
    // «En la última semana» tiene que ser una semana sumada, no el último día (23 dic 2026)
    if (/última semana en OpenRouter/.test(txt) && !portada.html.includes('data-dias="7"')) mal('/', '«Las que más usan las apps» dice «última semana» y no suma 7 días');
    if (txt.includes('La tapa del día')) {
      const servida = fechaLarga(txt.match(/Servida el ([^.]+)\./)?.[1] ?? '');
      if (servida && servida < hoy) mal('/', `«La tapa del día» es del ${servida}`);
    }
  }

  // Un mismo dato, una sola versión: el modelo de cada IA en la carta y en su ficha
  const carta = porRuta.get('/ias/');
  if (carta) {
    for (const [, slug, bloque] of carta.html.matchAll(/<a href="\/ia\/([^/"]+)\/">([\s\S]*?)<\/a>/g)) {
      const enCarta = bloque.match(/Su modelo más fuerte: <span[^>]*>([^<]+)<\/span>/)?.[1];
      const ficha = porRuta.get(`/ia/${slug}/`);
      const enFicha = ficha?.html.match(/class="detras-modelo">\s*<span class="nombre"[^>]*>([^<]+)<\/span>/)?.[1];
      if ((enCarta || enFicha) && enCarta !== enFicha) mal(`/ia/${slug}/`, `la carta dice «${enCarta ?? '—'}» y la ficha «${enFicha ?? '—'}»`);
    }
  }

  // Ficha y guía de la misma IA no se pisan en Google (fallo 4, 23 dic 2026): la guía responde «qué es y para qué sirve»; la ficha, «qué da gratis».
  for (const g of espanol) {
    const slug = g.html.match(/<article[^>]* data-ficha="([^"]+)"/)?.[1];
    if (!slug) continue;
    const ruta = `/ia/${slug}/`, ficha = porRuta.get(ruta);
    if (!ficha) { mal(g.ruta, `su ficha ${ruta} no existe`); continue; }
    const titulo = (p) => p.html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
    if (!ficha.html.includes(`data-guia="${g.ruta.split('/')[2]}"`)) mal(ruta, `no sabe que tiene guía (${g.ruta})`);
    if (!/gratis/i.test(titulo(ficha)) || /qué es|para qué sirve/i.test(titulo(ficha))) mal(ruta, `pisa a su guía: el título tiene que ir de «qué da gratis» y pone «${titulo(ficha)}»`);
    if (/gratis|límites/i.test(titulo(g))) mal(g.ruta, `pisa a su ficha: el título habla de lo gratis («${titulo(g)}»)`);
    if (ficha.html.includes('id="t-destaca"')) mal(ruta, '«Para qué destaca» va en la guía, no en la ficha');
    if (!ficha.html.includes(`href="${g.ruta}"`) || !g.html.includes(`href="${ruta}"`)) mal(ruta, `la ficha y su guía (${g.ruta}) tienen que enlazarse`);
  }

  // La web solo carga programas, estilos e imágenes de sitios permitidos en public/_headers (31 dic 2026)
  const cab = path.join(raiz, '_headers');
  const csp = fs.existsSync(cab) ? fs.readFileSync(cab, 'utf8').match(/Content-Security-Policy: (.+)/)?.[1] ?? '' : '';
  for (const d of ['default-src', 'script-src', 'object-src', 'frame-ancestors']) if (!csp.includes(`${d} '`)) mal('/_headers', `falta «${d}» en Content-Security-Policy`);
  const fuera = new Map();
  for (const p of paginas) for (const [, dir] of p.html.matchAll(/<(?:script|img|iframe|source|video|audio)\b[^>]*?\ssrc="(https?:\/\/[^"/]+)/g)) if (dir !== 'https://tokentapas.com' && !csp.includes(dir)) fuera.set(dir, p.ruta);
  for (const [dir, ruta] of fuera) mal(ruta, `carga algo de ${dir}, que no está permitido en public/_headers: el navegador lo bloquearía`);

  // OpenAI retiró los GPTs el 11 dic 2026 y la web seguía diciendo que se podían usar (26 dic 2026)
  for (const p of paginas) if (/GPTs que ya existen|GPTs[^<.]{0,80}retirar|los que ya existen se pueden seguir usando/.test(p.html)) mal(p.ruta, 'dice que los GPTs de ChatGPT siguen activos: OpenAI los retiró el 11 dic 2026');

  // Enlaces de Instagram y TikTok (/ig/ y /tt/): si faltan sus reglas, dejan de abrirse los de los vídeos publicados (fallo 6)
  const saltos = path.join(raiz, '_redirects');
  for (const r of faltanReglas(fs.existsSync(saltos) ? fs.readFileSync(saltos, 'utf8') : '')) mal('/_redirects', `falta la regla «${r}»`);
  for (const m of Object.values(MARCAS)) if (fs.existsSync(path.join(raiz, m))) mal(`/${m}/`, 'esa dirección está reservada para los enlaces de las redes');

  // Test «¿Qué IA te pega?» (fallo 7, 23 dic 2026): tiene que llevar el ajuste del día o vuelve a salir casi siempre la misma
  const test = porRuta.get('/que-ia-te-pega/');
  if (test) {
    let datos = {};
    try { datos = JSON.parse(test.html.match(/id="test-datos">([\s\S]*?)<\/script>/)?.[1] ?? '{}'); } catch { /* sin datos: falla abajo */ }
    if (!datos.slugs?.length || !datos.slugs.every((s) => datos.ajuste?.[s] > 0)) mal(test.ruta, 'el test sale sin el ajuste que reparte los resultados (src/lib/test-ia-equilibrio.mjs)');
    else {
      const filas = todas(datos.orden, datos.pesos, datos.slugs), r = reparto(filas, datos.slugs.map((s) => datos.ajuste[s]));
      r.forEach((x, i) => { if (x < .05 || x > .25) ojo(test.ruta, `${datos.slugs[i]} sale en el ${(100 * x).toFixed(1)} % de los tests`); });
    }
  } else mal('/que-ia-te-pega/', 'no existe');

  // Mapa de la web: fechas de verdad
  const mapa = path.join(raiz, 'sitemap.xml');
  if (fs.existsSync(mapa)) {
    const xml = fs.readFileSync(mapa, 'utf8');
    const urls = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)];
    const sin = urls.filter((m) => !m[2]).length;
    if (urls.length && sin / urls.length > 0.2) ojo('/sitemap.xml', `${sin} de ${urls.length} direcciones sin fecha (lastmod)`);
    for (const m of urls) {
      if (m[2] && !/^\d{4}-\d{2}-\d{2}$/.test(m[2])) mal('/sitemap.xml', `fecha mal escrita en ${m[1]}: ${m[2]}`);
      else if (m[2] && hoy && m[2] > hoy) mal('/sitemap.xml', `fecha en el futuro en ${m[1]}: ${m[2]}`);
    }
  } else mal('/sitemap.xml', 'no existe');

  // Rendimiento: presupuesto de CSS y letra mínima
  const astro = path.join(raiz, '_astro');
  if (fs.existsSync(astro)) {
    let css = 0;
    for (const f of fs.readdirSync(astro).filter((f) => f.endsWith('.css'))) {
      const datos = fs.readFileSync(path.join(astro, f));
      css += zlib.gzipSync(datos).length;
      for (const [, n] of datos.toString().matchAll(/font-size:\s*(\d*\.?\d+)rem/g)) {
        if (Number(n) < LETRA_MINIMA) { mal(`/_astro/${f}`, `letra de ${n}rem (mínimo ${LETRA_MINIMA}rem)`); break; }
      }
    }
    if (css > PRESUPUESTO_CSS) mal('/_astro/', `el CSS pesa ${Math.round(css / 1024)} KB comprimido (máximo ${PRESUPUESTO_CSS / 1024} KB)`);
  }
  return { errores, avisos, paginas: paginas.length };
}

export default function controlCalidad() {
  return {
    name: 'control-calidad',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const raiz = fileURLToPath(dir);
        const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
        const r = revisar(raiz, { hoy });
        // Freno de Google (1 ene 2027): nada de tandas. Si quien compila es una persona o Claude, falla; en Cloudflare y en los agentes
        // solo avisa, para no dejar la web parada (allí vigila agentes/vigilante/lib/google.mjs).
        const tope = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'control', 'tope-google.json'), 'utf8'));
        const direcciones = (fs.readFileSync(path.join(raiz, 'sitemap.xml'), 'utf8').match(/<loc>/g) ?? []).length;
        if (direcciones > tope.direcciones + tope.margen) {
          const t = `Google vería ${direcciones} direcciones y el tope es ${tope.direcciones} + ${tope.margen}. Nada de publicar en tanda: docs/ANTES-DE-PUBLICAR.md`;
          (process.env.CF_PAGES || process.env.GITHUB_ACTIONS ? r.avisos : r.errores).push(t);
        }
        fs.writeFileSync(path.join(raiz, 'calidad.json'), JSON.stringify({ fecha: hoy, ...r }, null, 1));
        for (const a of r.avisos.slice(0, 30)) logger.warn(a);
        if (r.avisos.length > 30) logger.warn(`… y ${r.avisos.length - 30} avisos más (dist/calidad.json)`);
        if (r.errores.length) {
          for (const e of r.errores.slice(0, 50)) logger.error(e);
          throw new Error(`Control de calidad: ${r.errores.length} fallos (lista completa en dist/calidad.json). No se publica hasta arreglarlos.`);
        }
        logger.info(`Control de calidad: ${r.paginas} páginas revisadas, sin fallos (${r.avisos.length} avisos).`);
      },
    },
  };
}
