// Guardián del fallo 4 (23 dic 2026): la ficha («qué da gratis») y la guía («qué es y para qué sirve») de una IA no se pisan.
// Uso: node agentes/pruebas/ficha-y-guia.mjs   (sin internet y sin paquetes)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearContextoGuias, validarGuiaFondo, SOLO_EN_LA_FICHA, textosDeGuia } from '../comun/guia-fondo-validacion.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const contexto = crearContextoGuias(RAIZ);
const guias = [...contexto.guias].map((s) => JSON.parse(leer(`data/guias-fondo/${s}.json`)));

// 1. Las guías publicadas: una por IA y ninguna habla de lo gratis
const conIa = guias.filter((g) => g.ia);
assert.equal(new Set(conIa.map((g) => g.ia)).size, conIa.length, 'hay dos guías para la misma IA');
for (const g of guias) for (const t of textosDeGuia(g)) assert.ok(!SOLO_EN_LA_FICHA.test(t), `${g.slug}: «${t.slice(0, 80)}»`);

// 2. El control rechaza una guía que pisa a la ficha
const buena = guias.find((g) => g.slug === 'que-es-grok');
const fallosDe = (cambio) => validarGuiaFondo({ ...buena, ...cambio }, { contexto }).fallos;
assert.deepEqual(fallosDe({}), []);
assert.ok(fallosDe({ titulo_google: 'Grok gratis: qué da y con qué límites' }).some((f) => /pisa/.test(f)));
assert.ok(fallosDe({ respuesta: `${buena.respuesta} Se puede usar gratis.` }).some((f) => /ficha/.test(f)));

// 3. El filtro de los agentes es el mismo que el de la web
const web = leer('src/lib/data.ts').match(/export const hablaDePago = [^\n]*?&& \/(.+)\/i\.test/)?.[1];
assert.equal(SOLO_EN_LA_FICHA.source, web, 'el filtro de src/lib/data.ts y el de los agentes ya no son iguales');
console.log('bien: ficha y guía no se pisan');
