// Pruebas de la revisión SEO del Analista (23 dic 2026). Sin internet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { archivoDeUrl, revisarSeo } from '../analista/lib/seo.mjs';

const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-seo-'));
const pagina = (cuerpo = '') =>
  `<title>Una página de prueba</title><meta name="description" content="${'Descripción de prueba. '.repeat(4)}">${cuerpo}`;
const poner = (ruta, texto) => {
  fs.mkdirSync(path.dirname(path.join(TEMP, ruta)), { recursive: true });
  fs.writeFileSync(path.join(TEMP, ruta), texto);
};
for (const r of ['', 'ias/', 'novedades/', 'tematicas/', 'guias/', 'legal/privacidad/']) poner(`${r}index.html`, pagina());
poner('robots.txt', 'User-agent: *\nSitemap: https://tokentapas.com/sitemap.xml');
poner('sitemap.xml', '<loc>https://tokentapas.com/ias/</loc>');

const comprobacion = () => new Response('<title>Just a moment...</title>', { status: 403, headers: { 'cf-mitigated': 'challenge' } });
const red = (puerta, google = 'SUCCESSFUL') => async (url) =>
  String(url).includes('googleapis')
    ? Response.json({ inspectionResult: { indexStatusResult: { pageFetchState: google, lastCrawlTime: '2026-12-21T01:00:00Z' } } })
    : puerta();
const revisar = (fetchImpl, dist = TEMP) => revisarSeo({ dist, tokenGoogle: 'x', sitioGoogle: 'sc-domain:tokentapas.com', fetchImpl });

let fallos = 0;
async function prueba(nombre, fn) {
  try {
    await fn();
    console.log(`OK   ${nombre}`);
  } catch (error) {
    fallos += 1;
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

await prueba('La comprobación de Cloudflare no cuenta como fallo de la web', async () => {
  const r = await revisar(red(comprobacion));
  assert.equal(r.puerta.estado, 'antirrobots');
  assert.deepEqual(r.problemas, []);
  assert.equal(r.google.paginas[0].entra, true);
});
await prueba('Si Google recibe un 403, avisa', async () => {
  const r = await revisar(red(comprobacion, 'ACCESS_FORBIDDEN'));
  assert.match(r.problemas.join(), /Google recibe un 403/);
});
await prueba('Una caída de verdad sí se avisa', async () => {
  const r = await revisar(red(() => new Response('x', { status: 500 })));
  assert.match(r.problemas.join(), /no contesta bien \(500\)/);
});
await prueba('Sin compilar dice que no ha mirado, sin inventar fallos', async () => {
  const r = await revisar(red(comprobacion), path.join(TEMP, 'nada'));
  assert.equal(r.problemas.length, 1);
  assert.match(r.problemas[0], /no se han podido revisar/);
});
await prueba('Encuentra enlaces y direcciones del sitemap que no existen', async () => {
  poner('index.html', pagina('<a href="/no-existe/">x</a><a href="/ias/">y</a>'));
  poner('sitemap.xml', '<loc>https://tokentapas.com/tampoco/</loc>');
  const r = await revisar(red(comprobacion));
  assert.equal(r.enlaces.rotos.length, 1);
  assert.equal(r.sitemap.rotas.length, 1);
});
await prueba('Nunca lee fuera de dist', async () => {
  assert.equal(archivoDeUrl('https://tokentapas.com/..%2f..%2fetc/passwd', TEMP), null);
});

fs.rmSync(TEMP, { recursive: true, force: true });
process.exitCode = fallos ? 1 : 0;
