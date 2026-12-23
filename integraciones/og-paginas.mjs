// Imagen propia para compartir cada página (plan de promoción, fase 1, 10 dic 2026).
// Al terminar el build, recorre dist/: a cada página que aún usa la imagen genérica (/og.png)
// le dibuja su pizarra con su título y su sección, la guarda como <página>/og.png y cambia su og:image.
// La portada se queda con la imagen general. Las novedades ya traen la suya.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { paginasTraducidas } from './idiomas.mjs';
import { pizarraOg } from '../src/lib/pizarra-og.mjs';

const SECCIONES = {
  'que-ia-uso': ['TokenTapas · ¿Qué IA uso?', 'otra'],
  'que-ia-te-pega': ['TokenTapas · ¿Qué IA te pega?', 'otra'],
  'pregunta-en-la-barra': ['TokenTapas · Pregunta en la barra', 'funcion-nueva'],
  'ia-gratis': ['TokenTapas · IA gratis', 'otra'],
  ia: ['TokenTapas · La carta', 'modelo-nuevo'],
  ias: ['TokenTapas · La carta', 'modelo-nuevo'],
  escuela: ['TokenTapas · La escuela', 'funcion-nueva'],
  trucos: ['TokenTapas · Trucos de la casa', 'funcion-nueva'],
  tematicas: ['TokenTapas · Por temática', 'otra'],
  guias: ['TokenTapas · Guías', 'funcion-nueva'],
  novedades: ['TokenTapas · Novedades', 'otra'],
  'lo-que-se-cuece': ['TokenTapas · Lo que se cuece', 'otra'],
  legal: ['TokenTapas · Lo legal', 'privacidad'],
};

const entidades = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => entidades[e]);

function* paginas(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* paginas(p);
    else if (e.name === 'index.html') yield p;
  }
}

export default function ogPaginas() {
  return {
    name: 'og-paginas',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        if (process.env.SIN_IMAGENES === '1') return; // pasadas de comprobación del traductor
        const raiz = fileURLToPath(dir);
        const dibujos = Object.fromEntries(['otra', 'modelo-nuevo', 'funcion-nueva', 'privacidad'].map((t) =>
          [t, fs.readFileSync(path.join(process.cwd(), 'src/lib/tipos', `${t}.svg`), 'utf8')]));
        let hechas = 0;
        for (const archivo of paginas(raiz)) {
          const rel = path.relative(raiz, path.dirname(archivo)).split(path.sep).join('/');
          if (!rel) continue; // portada: imagen general
          let html = fs.readFileSync(archivo, 'utf8');
          const meta = html.match(/<meta property="og:image" content="([^"]*)"/);
          if (!meta || !/\/og\.png$/.test(meta[1]) || meta[1].endsWith(`/${rel}/og.png`)) continue;
          const tit = html.match(/<meta property="og:title" content="([^"]*)"/);
          if (!tit) continue;
          const { origen = rel, idioma, tr } = paginasTraducidas.get(rel) ?? {};
          if (idioma && !idioma.latino) continue; // la letra de tiza no tiene ese alfabeto: imagen general
          const seccion = origen.split('/')[0];
          let [etiqueta, dibujo] = SECCIONES[seccion] ?? ['TokenTapas', 'otra'];
          if (idioma) etiqueta = ['TokenTapas', tr(etiqueta.replace('TokenTapas · ', ''))].filter(Boolean).join(' · ');
          // Tarjetas del test: el camarero con la tapa de esa IA y «¿Y a ti?»
          const delTest = seccion === 'que-ia-te-pega' && (origen.split('/')[1] ?? 'claude');
          const extra = delTest ? { dibujoPng: fs.readFileSync(path.join(process.cwd(), 'src/lib/test-ia', `${delTest}.png`)), destacado: origen.includes('/') ? (idioma ? tr('¿Y a ti?') : '¿Y a ti?') : null } : { dibujoSvg: dibujos[dibujo] };
          // Se vuelve a guardar con sharp: pesa en torno a 100 KB en vez de 130-170 y cuesta unos 15 ms (la paleta reducida pesaba menos pero hacía el build tan lento que los agentes se pasaban de los 5 minutos, 23 dic 2026)
          const png = await sharp(await pizarraOg({ titulo: decodificar(tit[1]), etiqueta, ...extra })).png({ compressionLevel: 6 }).toBuffer();
          fs.writeFileSync(path.join(path.dirname(archivo), 'og.png'), png);
          if (idioma && /^novedades\/./.test(origen)) await sharp(png).resize(480).webp({ quality: 72 }).toFile(path.join(path.dirname(archivo), 'miniatura.webp')); // lista de Novedades
          const nueva = new URL(`/${rel}/og.png`, meta[1]).href;
          html = html.replace(meta[0], `<meta property="og:image" content="${nueva}"`);
          fs.writeFileSync(archivo, html);
          hechas++;
        }
        logger.info(`Imágenes para compartir creadas: ${hechas}`);
      },
    },
  };
}
