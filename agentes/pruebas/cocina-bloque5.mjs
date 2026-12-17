// Comprueba la copia de La cocina del bloque 5 (fuera del repo).
// No abre navegador: revisa el HTML y que el JavaScript se puede interpretar.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// La cocina solo vive en el PC: aquí se pasa su ruta en COCINA_HTML. Sin ella, no hay nada que probar.
const HTML = process.env.COCINA_HTML ?? '';
if (!HTML) {
  console.log('Saltada: falta COCINA_HTML con la ruta de La cocina.');
  process.exit(0);
}
const resultados = [];
async function prueba(nombre, fn) {
  try {
    await fn();
    resultados.push({ nombre, ok: true });
    console.log(`OK   ${nombre}`);
  } catch (error) {
    resultados.push({ nombre, ok: false, error });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

const html = fs.existsSync(HTML) ? fs.readFileSync(HTML, 'utf8') : '';

await prueba('La cocina bloque 5: existe la copia con la hoja del mes y la tarjeta del Guionista', async () => {
  assert.ok(html.length > 5000, 'no existe o está vacía');
  assert.match(html, /<h2>La hoja del mes<\/h2>/);
  assert.match(html, /id="hoja-mes"/);
  assert.match(html, /id:"guionista", nombre:"Guionista"/);
  assert.match(html, /AGENTES\.length \+ " agentes"/); // el recuento sale de la lista, no está escrito a mano
  for (const id of ['traductor', 'revisor-idiomas', 'videos', 'redes', 'medidor', 'comentarios']) assert.ok(html.includes(`{id:"${id}"`), `falta ${id}`);
  assert.match(html, /Se pararán los " \+ AGENTES\.length/);
  assert.match(html, /control\/mensual\.json/);
  assert.match(html, /function pintarMensual\(\)/);
  assert.match(html, /pintarMensual\(\)/);
  assert.match(html, /ideas_guias/);
  assert.match(html, /por_idioma/);
});

await prueba('La cocina bloque 5: el freno y los botones Vale/No siguen conectados', async () => {
  assert.match(html, /id="freno"/);
  assert.match(html, /id="freno-botones"/);
  assert.match(html, /data-freno="parar"/);
  assert.match(html, /data-freno="cancelar"/);
  assert.match(html, /data-freno="arrancar"/);
  assert.match(html, /data-accion="si"/);
  assert.match(html, /data-accion="no"/);
  assert.match(html, /agentes\/PARADA/);
  assert.match(html, /function pintarFreno\(/);
  assert.match(html, /\$\("#lista-comandas"\)\.addEventListener\("click"/);
  assert.match(html, /\$\("#freno"\)\.addEventListener\("click"/);
  assert.match(html, /data-tem="vale"/);
  assert.match(html, /data-tem="no"/);
});

await prueba('La cocina bloque 5: el JavaScript se puede interpretar sin errores', async () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 1, 'no hay script');
  for (const script of scripts) {
    // Intentar interpretarlo con Function comprueba la sintaxis sin ejecutarlo.
    // Quitamos el await de nivel superior si lo hubiera, que Function no admite.
    const sinTopLevelAwait = script.replace(/^\s*await\s+/gm, 'void ');
    assert.doesNotThrow(() => new Function(sinTopLevelAwait), 'el script tiene errores de sintaxis');
  }
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) process.exitCode = 1;
