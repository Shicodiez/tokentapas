// Las órdenes de terminal y el portugués casi igual al español no se rechazan; lo que sigue en español, sí.
import assert from 'node:assert/strict';
import { revisarTraduccion } from '../traductor/lib/control.mjs';
const r = (es, tr, codigo) => revisarTraduccion(es, tr, { codigo });
const a = 'Instala el plugin: claude plugin install nanolize@nanolize', c = 'Chorus Review: revisar código escrito por IA con contexto visual';
assert.equal(r(a, 'Install the plugin: claude plugin install nanolize@nanolize', 'en'), null);
assert.equal(r(c, 'Chorus Review: revisar código escrito por IA com contexto visual', 'pt'), null);
for (const [t, i] of [[a, 'en'], [a, 'it'], [c, 'en'], [c, 'pt']]) assert.ok(r(t, t, i), `${i}: «${t}» sigue en español`);
console.log('OK traductor-ordenes');
