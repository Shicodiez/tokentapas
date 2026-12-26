// Apunta en src/data/fechas-paginas.json la fecha del último cambio de cada página fija, para el mapa de la web (sitemap.xml.ts).
// Cloudflare compila con un clon parcial y no puede saberla por git. Uso: node scripts/fechas-paginas.mjs, con el repositorio entero,
// después de guardar el cambio en git. Lo pasa solo el Traductor cada vez que cambia una página (.github/workflows/traductor.yml).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
if (git('rev-parse', '--is-shallow-repository') === 'true') { console.log('Clon parcial: no se tocan las fechas.'); process.exit(0); }
const RUTA = 'src/data/fechas-paginas.json';
const paginas = ['src/pages/que-ia-te-pega/index.astro', 'src/pages/pregunta-en-la-barra/index.astro', 'src/pages/fuentes.astro', 'src/pages/como-lo-hacemos.astro', 'src/pages/contacto.astro',
  ...fs.readdirSync('src/pages/escuela').filter((f) => f.endsWith('.astro')).map((f) => `src/pages/escuela/${f}`)];
const antes = fs.existsSync(RUTA) ? JSON.parse(fs.readFileSync(RUTA, 'utf8')) : {}; const fechas = {};
for (const p of paginas) {
  const huella = createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16);
  if (antes[p]?.huella === huella) { fechas[p] = antes[p]; continue; }
  if (git('status', '--porcelain', '--', p)) { console.log(`${p}: con cambios sin guardar; se salta.`); continue; }
  fechas[p] = { fecha: git('log', '-1', '--format=%cs', '--', p), huella };
}
fs.writeFileSync(RUTA, JSON.stringify(fechas, null, 2) + '\n');
console.log(`${Object.keys(fechas).length} fechas apuntadas.`);
