// Control de calidad de las guías a fondo (data/guias-fondo/*.json). Claude, 16 dic 2026.
// Uso: node agentes/pruebas/guias-fondo.mjs   (sale con 1 si alguna guía no cumple)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { motivosDePago } from '../comun/sin-pago.mjs';
import { paisMencionado } from '../comun/paises.mjs';
import { muletillasEn } from '../comun/estilo.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const leer = (f) => JSON.parse(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
const dir = path.join(RAIZ, 'data/guias-fondo');
const slugDe = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const tareas = new Set(leer('agentes/tareas.json').tareas.map((t) => t.slug));
const trucos = new Set(leer('data/trucos.json').map((t) => slugDe(t.titulo)));
const ias = new Set(fs.readdirSync(path.join(RAIZ, 'data/ias')).map((f) => f.replace('.json', '')));
const clases = new Set([...fs.readFileSync(path.join(RAIZ, 'src/lib/escuela.ts'), 'utf8').matchAll(/slug: '([^']+)'/g)].map((m) => m[1]));
const guias = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
const FIJAS = new Set(['/que-ia-uso/', '/tematicas/', '/como-lo-hacemos/', '/ias/', '/trucos/', '/escuela/', '/guias/', '/fuentes/']);
const existe = (u) => { const [a, b] = u.split('/').filter(Boolean); const c = { 'que-ia-uso': tareas, ia: ias, escuela: clases, trucos, guias: new Set(guias.map((g) => g.replace('.json', ''))) }[a]; return FIJAS.has(u) || (!!b && !!c?.has(b)); };

let mal = 0;
for (const f of guias) {
  const g = leer(`data/guias-fondo/${f}`);
  const fallos = [];
  const pedir = (ok, que) => { if (!ok) fallos.push(que); };
  const textos = [g.titulo, g.titulo_google, g.descripcion, g.respuesta, ...g.bloques.flatMap((b) => [b.rotulo, b.titulo, ...(b.parrafos ?? []), ...(b.puntos ?? []), ...(b.pasos ?? []), ...(b.prompts ?? []), ...(b.tarjetas ?? []).flatMap((x) => [x.t, x.d]), ...(b.preguntas ?? []).flatMap((x) => [x.p, x.r])])];
  const palabras = textos.join(' ').split(/\s+/).length;
  pedir(f === `${g.slug}.json`, 'el nombre del archivo no es su slug');
  pedir(g.titulo_google.length <= 65, `título de Google de ${g.titulo_google.length} letras (máximo 65)`);
  pedir(g.descripcion.length >= 70 && g.descripcion.length <= 160, `descripción de ${g.descripcion.length} letras (70-160)`);
  pedir(palabras >= 500, `${palabras} palabras (mínimo 500)`);
  pedir(g.bloques.some((b) => b.pasos?.length), 'no tiene ningún paso a paso');
  pedir(g.bloques.some((b) => b.prompts?.length), 'no tiene ejemplos para copiar');
  pedir(g.bloques.some((b) => /ojo|no te dice/i.test(b.titulo)), 'no tiene avisos');
  pedir(g.bloques.some((b) => b.preguntas?.length >= 3), 'faltan dudas rápidas (3 o más)');
  pedir(g.fuentes.length >= 1 && g.fuentes.every((x) => x.url.startsWith('https://')), 'fuentes sin https');
  pedir(/^\d{4}-\d{2}-\d{2}$/.test(g.publicado) && /^\d{4}-\d{2}-\d{2}$/.test(g.comprobado), 'fechas mal escritas');
  for (const t of textos) {
    pedir(!motivosDePago(t).length, `habla de pago (${motivosDePago(t)[0]?.texto}): ${t.slice(0, 70)}`);
    pedir(paisMencionado(t) === null, `nombra un lugar (${paisMencionado(t)}): ${t.slice(0, 70)}`);
    pedir(!muletillasEn(t).length, `muletilla: ${t.slice(0, 70)}`);
    for (const [, u] of t.matchAll(/\]\((\/[^)]*)\)/g)) pedir(existe(u), `enlace interno que no existe: ${u}`);
  }
  for (const [k, c] of [['tareas', tareas], ['clases', clases], ['trucos', trucos]]) for (const x of g[k] ?? []) pedir(c.has(x), `${k}: «${x}» no existe`);
  console.log(`${fallos.length ? 'MAL' : 'bien'}  ${g.slug} (${palabras} palabras)${fallos.map((x) => `\n      - ${x}`).join('')}`);
  if (fallos.length) mal += 1;
}
process.exit(mal ? 1 : 0);
