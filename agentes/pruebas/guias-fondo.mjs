// Control de calidad de las guías a fondo (data/guias-fondo/*.json). Claude, 16 dic 2026.
// Uso: node agentes/pruebas/guias-fondo.mjs   (sale con 1 si alguna guía no cumple)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearContextoGuias, validarGuiaFondo } from '../comun/guia-fondo-validacion.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = path.join(RAIZ, 'data/guias-fondo');
const guias = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
const contexto = crearContextoGuias(RAIZ);

let mal = 0;
for (const f of guias) {
  const g = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const { fallos, palabras } = validarGuiaFondo(g, { contexto, minPalabras: 500 });
  if (f !== `${g.slug}.json`) fallos.unshift('el nombre del archivo no es su slug');
  console.log(`${fallos.length ? 'MAL' : 'bien'}  ${g.slug} (${palabras} palabras)${fallos.map((x) => `\n      - ${x}`).join('')}`);
  if (fallos.length) mal += 1;
}
process.exit(mal ? 1 : 0);
