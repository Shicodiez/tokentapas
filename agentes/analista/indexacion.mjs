// Pregunta a Google, dirección por dirección del sitemap, si la tiene guardada (Claude, 31 dic 2026).
// Y saca las búsquedas por página, día, país y aparato. Solo lee. Tope de Google: 2.000 al día.
// Uso: SEARCH_CONSOLE_ACCESS_TOKEN=… node agentes/analista/indexacion.mjs   (necesita `dist/`; los lunes)
//      … indexacion.mjs --solo-busquedas   (cada día, sin compilar: es lo que mira la alarma del Vigilante, lib/google.mjs)
import { readFile, writeFile } from 'node:fs/promises';
import { urlsDelSitemap } from './lib/seo.mjs';

const guardar = (d) => writeFile(SALIDA, JSON.stringify(d, null, 0).replace(/\{"ruta"/g, '\n{"ruta"') + '\n');
const token = process.env.SEARCH_CONSOLE_ACCESS_TOKEN;
const SITIO = 'sc-domain:tokentapas.com';
const BASE = 'https://tokentapas.com';
const SALIDA = 'control/indexacion.json';
const TOPE = 1900;
if (!token) { console.error('Sin permiso de Google: no se cambia nada.'); process.exit(1); }

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function pedir(url, cuerpo) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(40000),
      });
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) return { fallo: r.status };
    } catch { /* se repite */ }
    await espera(4000 * (i + 1));
  }
  return { fallo: 'sin respuesta' };
}

const SOLO = process.argv.includes('--solo-busquedas');
const antes = JSON.parse(await readFile(SALIDA, 'utf8').catch(() => '{}'));
const urls = SOLO ? [] : urlsDelSitemap(await readFile('dist/sitemap.xml', 'utf8'), BASE);
const cola = urls.slice(0, TOPE);
const paginas = [];
async function obrero() {
  while (cola.length) {
    const url = cola.shift();
    const d = await pedir('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
      { inspectionUrl: url, siteUrl: SITIO, languageCode: 'es' });
    const s = d?.inspectionResult?.indexStatusResult;
    paginas.push(s
      ? { ruta: new URL(url).pathname, v: s.verdict, s: s.coverageState, f: s.pageFetchState, u: s.lastCrawlTime?.slice(0, 10) ?? null, c: s.googleCanonical && s.googleCanonical !== url ? s.googleCanonical : undefined }
      : { ruta: new URL(url).pathname, fallo: d?.fallo ?? 'vacío' });
    await espera(300);
  }
}
await Promise.all(Array.from({ length: 5 }, obrero));

const dia = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const busquedas = {};
for (const [nombre, dims, tope] of [['dia', ['date'], 100], ['pais', ['country'], 60], ['aparato', ['device'], 5], ['pagina_consulta', ['page', 'query'], 1500], ['apariencia', ['searchAppearance'], 20]]) {
  const d = await pedir(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITIO)}/searchAnalytics/query`,
    { startDate: dia(40), endDate: dia(1), dimensions: dims, rowLimit: tope, dataState: 'all' });
  busquedas[nombre] = d.fallo ? d : (d.rows ?? []).map((x) => [...x.keys, x.clicks, x.impressions, +x.position.toFixed(1)]);
}
if (SOLO) {
  // Si Google no contesta, no se toca lo de ayer: la alarma avisa sola cuando los datos se quedan viejos.
  if (!Array.isArray(busquedas.dia) || !busquedas.dia.length) { console.error('Google no ha dado las búsquedas por día.'); process.exit(1); }
  await guardar({ ...antes, busquedas, busquedas_fecha: dia(0) });
  console.log('Búsquedas al día:', busquedas.dia.slice(-7));
  process.exit(0);
}
const sitemaps = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITIO)}/sitemaps`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => null);

const resumen = {};
for (const p of paginas) { const k = p.s ?? `sin dato (${p.fallo})`; resumen[k] = (resumen[k] ?? 0) + 1; }
paginas.sort((a, b) => a.ruta.localeCompare(b.ruta));
if (paginas.every((p) => p.fallo)) { console.error('Google no ha contestado a ninguna:', resumen); process.exit(1); }
const guardadas = paginas.filter((p) => p.v === 'PASS').length;
const historia = [...(antes.historia ?? []).filter((h) => h.fecha !== dia(0)), { fecha: dia(0), total: urls.length, guardadas }].slice(-60);
await guardar({ fecha: dia(0), total: urls.length, resumen, historia, sitemaps: sitemaps?.sitemap ?? null, busquedas, busquedas_fecha: dia(0), paginas });
console.log(resumen);
