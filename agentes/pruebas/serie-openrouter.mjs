// Pruebas de la serie diaria de OpenRouter (23 dic 2026). Sin internet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { avisosSerieOpenrouter, desdeParaPedir, juntarSerie } from '../comun/serie-openrouter.mjs';
import { avisosAnalistaSeo } from '../vigilante/lib/guardianes.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INICIO = '2026-12-02';
const META = { fuente: 'OpenRouter', url: 'u', licencia: 'CC BY 4.0', cita: 'Source: x', as_of: 'x' };
const dia = (n, tokens = 1) => ({ fecha: `2026-12-${String(n).padStart(2, '0')}`, modelos: { 'a/b': tokens } });
const serie = (...n) => juntarSerie(null, META, n.map((x) => dia(x)));
const del = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

let fallos = 0;
function prueba(nombre, fn) {
  try {
    fn();
    console.log(`OK   ${nombre}`);
  } catch (error) {
    fallos += 1;
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

prueba('Un día nuevo se añade y no borra los anteriores', () => {
  const s = juntarSerie(serie(2, 3), META, [dia(4)]);
  assert.deepEqual(s.dias.map((d) => d.fecha), ['2026-12-02', '2026-12-03', '2026-12-04']);
});
prueba('Repetir la pasada no duplica, y una corrección manda', () => {
  const s = juntarSerie(serie(2, 3), META, [dia(3, 9)]);
  assert.equal(s.dias.length, 2);
  assert.equal(s.dias[1].modelos['a/b'], 9);
});
prueba('Una descarga vacía no estropea nada', () => {
  assert.equal(juntarSerie(serie(2, 3), META, [{ fecha: '2026-12-03', modelos: {} }]).dias[1].modelos['a/b'], 1);
});
prueba('Sin huecos pide 7 días; con hueco, desde el primero que falta', () => {
  assert.equal(desdeParaPedir(serie(...del(2, 22)), '2026-12-22', INICIO), '2026-12-16');
  assert.equal(desdeParaPedir(serie(...del(2, 4), ...del(6, 22)), '2026-12-22', INICIO), '2026-12-05');
});
prueba('Avisa si se para, si hay huecos o si no existe; ayer es lo normal', () => {
  const buena = serie(...del(2, 22));
  assert.deepEqual(avisosSerieOpenrouter(buena, '2026-12-23', INICIO), []);
  assert.match(avisosSerieOpenrouter(buena, '2026-12-26', INICIO)[0], /parada/);
  assert.match(avisosSerieOpenrouter(serie(2, 4), '2026-12-05', INICIO)[0], /faltan 1/);
  assert.equal(avisosSerieOpenrouter(null, '2026-12-23', INICIO).length, 1);
});
prueba('El Verificador sube el archivo de la serie', () => {
  const yml = fs.readFileSync(path.join(RAIZ, '.github', 'workflows', 'verificador.yml'), 'utf8');
  assert.match(yml, /data\/historico\/openrouter\.json/);
});
prueba('El aviso de Google solo salta si Google no entra', () => {
  const seo = (entra) => ({ fecha: '2026-12-21', seo: { paginas: [{}], puerta: { estado: 'antirrobots' }, google: { paginas: [{ ruta: '/', entra }] } } });
  assert.deepEqual(avisosAnalistaSeo(seo(true), '2026-12-21'), []);
  assert.match(avisosAnalistaSeo(seo(false), '2026-12-21')[0], /Google no puede entrar/);
});

process.exitCode = fallos ? 1 : 0;
