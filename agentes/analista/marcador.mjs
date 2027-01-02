// El marcador de la web (Sergio, 2 ene 2027): no cuenta cuántas páginas publicamos, sino cuántas encuentra la gente.
// Uso: node agentes/analista/marcador.mjs   Solo lee control/indexacion.json (guardadas en Google) y control/analista.json (búsquedas de 28 días).
// No dice si la visita quedó satisfecha: eso hoy no se mide.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const SECCIONES = { ia: 'Fichas de cada IA', ias: 'Lista de las IAs', tematicas: 'Herramientas por temática', 'ia-gratis': 'IA gratis', 'que-ia-uso': 'Qué IA uso', guias: 'Guías', trucos: 'Trucos', escuela: 'Escuela', novedades: 'Novedades' };
export function marcador({ paginas, busquedas, origen = new Map() }) {
  const de = (ruta) => { const t = ruta.split('/'); const l = origen.get(t[1]); return (l ? l[t[2]] ?? t[2] : t[1]) || 'portada'; }; const s = {}; const ver = new Map();
  for (const b of busquedas) { const v = ver.get(b.ruta); ver.set(b.ruta, v ? { impresiones: v.impresiones + b.impresiones, clics: v.clics + b.clics, posicion: Math.min(v.posicion, b.posicion) } : b); } // con y sin https
  for (const p of paginas) {
    const k = SECCIONES[de(p.ruta)] ?? 'Lo demás'; const x = (s[k] ??= { paginas: 0, guardadas: 0, aparecen: 0, top10: 0, con_clic: 0, apariciones: 0, clics: 0 }); const b = ver.get(p.ruta);
    x.paginas++; if (p.v === 'PASS') x.guardadas++; if (b?.impresiones) { x.aparecen++; x.apariciones += b.impresiones; x.clics += b.clics; if (b.posicion <= 10) x.top10++; if (b.clics) x.con_clic++; }
  }
  return s;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const J = async (f) => JSON.parse(await readFile(f, 'utf8')); const i = await J('control/indexacion.json'); const a = (await J('control/analista.json')).search_console; const origen = new Map();
  for (const f of await readdir('src/idiomas/rutas')) origen.set(f.slice(0, -5), Object.fromEntries(Object.entries((await J(`src/idiomas/rutas/${f}`)).secciones).map(([es, otra]) => [otra, es])));
  console.log(`Guardadas en Google: ${i.fecha}. Búsquedas: ${a.actual.desde} a ${a.actual.hasta}.`); console.table(marcador({ paginas: i.paginas, busquedas: a.paginas, origen }));
  console.table(marcador({ paginas: i.paginas.filter((p) => !/^\/(en|pt|fr|de|it|id|tr|nl|pl|ro|sv)\//.test(p.ruta)), busquedas: a.paginas }));
}
