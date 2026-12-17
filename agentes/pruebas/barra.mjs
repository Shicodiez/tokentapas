// Control de «Pregunta en la barra»: textos (nada de pago, lugares ni muletillas), tareas que existen y, en cada idioma,
// que las frases de datos/barra-frases.json caigan en su encargo. Frases nuevas que fallen en la web: añadirlas allí.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { ENCARGOS, EXTRAS, textosBarra } from '../../src/lib/barra.mjs';
import { buscar, esUrgente, limpiar } from '../../src/lib/barra-buscar.mjs';
import { paisMencionado } from '../comun/paises.mjs';
import { motivoEstilo } from '../comun/estilo.mjs';
const leer = (f) => JSON.parse(fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
const tareas = leer('agentes/tareas.json').tareas.map((t) => t.slug);
const ids = ENCARGOS.map((e) => e.id);
assert.equal(new Set(ids).size, ids.length, 'encargo repetido');
for (const t of tareas) assert.ok(ENCARGOS.some((e) => e.tarea === t), `ningún encargo usa la tarea ${t}`);
for (const e of ENCARGOS) {
  assert.ok(tareas.includes(e.tarea), `${e.id}: tarea desconocida`);
  assert.ok(leer(`data/resultados/${e.tarea}.json`).ranking.length, `${e.id}: sin ranking`);
  for (const x of e.extras) assert.ok(EXTRAS[x.replace('*', '')], `${e.id}: casilla desconocida ${x}`);
}
for (const t of textosBarra()) {
  assert.ok(!/gratis|de pago|\bpag(o|ar|as)\b|\bcobr|precio|suscrip|€|\$/i.test(t), `habla de pago: ${t}`);
  assert.equal(paisMencionado(t), null, `nombra un lugar: ${t}`);
  assert.equal(motivoEstilo(t), null, t);
}
const idiomas = ['es', ...leer('src/idiomas/lista.json').map((i) => i.codigo)], frases = leer('agentes/pruebas/datos/barra-frases.json');
let fallos = 0;
for (const c of idiomas) {
  if (!fs.existsSync(new URL(`../../src/lib/barra/claves/${c}.json`, import.meta.url))) { console.log(`${c}: SIN PALABRAS`); fallos += 1; continue; }
  const claves = leer(`src/lib/barra/claves/${c}.json`);
  for (const id of ids) if (id !== 'otra-cosa') assert.ok(claves[id], `${c}: faltan las palabras de ${id}`);
  for (const [id, lista] of Object.entries(claves)) {
    assert.ok(id === '_urgente' || ids.includes(id), `${c}: sobra ${id}`);
    for (const k of lista.split(' ')) { const s = k.replace(/^\d:/, ''); assert.equal(s.replace(/[=*_]/g, ' ').trim().replace(/ +/g, ' '), limpiar(s.replace(/[=*_]/g, ' ')), `${c}/${id}: «${k}» lleva acentos o mayúsculas`); }
  }
  let bien = 0, segundo = 0; const lista = frases[c] ?? [];
  for (const [f, id] of lista) {
    const r = esUrgente(f, claves) ? ['_urgente'] : buscar(f, claves);
    if ((r[0] ?? null) === id) bien += 1; else { if (r.slice(1, 4).includes(id)) segundo += 1; console.log(`  ${c}: «${f}» → ${r.slice(0, 4)} (era ${id})`); }
  }
  console.log(`${c}: ${bien} de ${lista.length} a la primera, ${segundo} como alternativa`);
  if (!lista.length || bien / lista.length < .9) fallos += 1;
}
assert.equal(fallos, 0, 'hay idiomas sin palabras o que aciertan menos del 90 %');
console.log('«Pregunta en la barra»: correcto');
