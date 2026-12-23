// Pruebas del fallo 6 (23 dic 2026): se cuenta quién llega desde Instagram y TikTok. Sin internet ni paquetes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agregar } from '../analista/lib/cloudflare.mjs';
import { MARCAS, faltanReglas, sinPrefijo } from '../comun/marcas-redes.mjs';
import { mensajeGilda } from '../redes/comentarios.mjs';
import { textosRedes } from '../videos/lib/reglas.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let fallos = 0;
function prueba(nombre, fn) {
  try { fn(); console.log(`OK   ${nombre}`); } catch (error) { fallos += 1; console.log(`FALLO ${nombre}: ${error.message}`); }
}
const fila = (requestPath, count, refererHost = '') => ({ count, dimensions: { date: '2026-12-23', requestPath, refererHost } });
const GUION = { rotulo: ['¿Una', 'prueba?'], entradilla: 'Una prueba', titulo: 'Prueba' };
const TRUCO = { titulo: 'Una prueba', pagina: '/trucos/una-prueba/', ia: 'Gemini' };

prueba('el texto de cada red lleva su marca, y el Analista la reconoce', () => {
  const t = textosRedes(GUION, TRUCO);
  for (const [red, m] of Object.entries(MARCAS)) {
    const ruta = t[red].match(/tokentapas\.com(\/\S+)/)?.[1];
    assert.equal(ruta, `/${m}/trucos/una-prueba/`);
    assert.deepEqual(agregar([fila(ruta, 3)]).por_red, [{ red, visitas: 3 }]);
  }
});
prueba('el enlace de GILDA cuenta como Instagram', () => {
  for (const p of ['/trucos/una-prueba/', undefined]) assert.equal(sinPrefijo(new URL(mensajeGilda(p).match(/https:\S+/)[0]).pathname).red, 'instagram');
});
prueba('la página se suma entera, venga de donde venga, y lo demás no cambia', () => {
  const a = agregar([fila('/trucos/x/', 2), fila('/ig/trucos/x/', 3), fila('/tt/trucos/x/', 1), fila('/ig/', 1), fila('/ias/', 1, 'www.youtube.com'), fila('/', 5)]);
  assert.equal(a.visitas, 13);
  assert.deepEqual(a.paginas.find((p) => p.ruta === '/trucos/x/'), { ruta: '/trucos/x/', visitas: 6 });
  assert.deepEqual(a.por_red, [{ red: 'instagram', visitas: 4 }, { red: 'tiktok', visitas: 1 }, { red: 'youtube', visitas: 1 }]);
});
prueba('la web tiene las reglas para abrir esos enlaces', () => {
  assert.deepEqual(faltanReglas(fs.readFileSync(path.join(RAIZ, 'public', '_redirects'), 'utf8')), []);
  assert.equal(faltanReglas('').length, 6);
});
if (fallos) process.exit(1);
