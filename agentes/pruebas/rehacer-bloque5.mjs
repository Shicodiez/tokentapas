// Pruebas de rehacer novedades y su workflow manual (bloque 5). Sin internet.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  marcarNoIndexar,
  rehacerNovedadArchivo,
} from '../herramientas/rehacer-novedades.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const resultados = [];
async function prueba(nombre, fn) {
  const inicio = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true });
    console.log(`OK   ${nombre} (${Date.now() - inicio} ms)`);
  } catch (error) {
    resultados.push({ nombre, ok: false, error });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-rehacer-bloque5-'));
const ANTIGUA = `---
titulo: "Una novedad antigua de prueba"
titulo_google: "Novedad antigua de prueba para Google"
fecha: "2026-12-03"
resumen: "Una novedad antigua de prueba que se va a rehacer como reportaje."
ia: "chatgpt"
tipo: "funcion-nueva"
fuentes: ["https://openai.com/index/bringing-dots-to-more-people-in-chatgpt"]
---

OpenAI ha anunciado una función nueva de prueba. El texto viejo es corto y habla de cómo funciona.

**Actualización del 5 de diciembre de 2026:** se añadió un detalle importante que hay que conservar tal cual.
`;

function preparar() {
  const dir = fs.mkdtempSync(path.join(TEMP, 'caso-'));
  fs.mkdirSync(path.join(dir, 'data', 'novedades'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'data', 'ias'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'agentes', 'redactor'), { recursive: true });
  fs.copyFileSync(path.join(RAIZ, 'agentes', 'redactor', 'fuentes.json'), path.join(dir, 'agentes', 'redactor', 'fuentes.json'));
  fs.copyFileSync(path.join(RAIZ, 'data', 'ias', 'chatgpt.json'), path.join(dir, 'data', 'ias', 'chatgpt.json'));
  const ruta = path.join(dir, 'data', 'novedades', '2026-12-03-una-novedad-antigua-de-prueba.md');
  fs.writeFileSync(ruta, ANTIGUA, 'utf8');
  return { dir, ruta };
}

const TEXTO_LARGO = Array.from(
  { length: 80 },
  (_, i) => `Frase de prueba número ${i + 1} con detalle suficiente para superar las doscientas veinte palabras de la fuente oficial.`,
).join(' ');

const RESULTADO_REDACTOR = {
  ok: true,
  formatoReportaje: true,
  titulo: 'ChatGPT lleva sus dots a más gente: qué cambia y cómo probarlo',
  titulo_google: null,
  resumen: 'ChatGPT abre los dots a más personas y esta es la guía para entender qué cambia y cómo probarlo.',
  tipo: 'funcion-nueva',
  citas: [{ cita: 'dots', url: 'https://openai.com/index/bringing-dots-to-more-people-in-chatgpt' }],
  texto: [
    'OpenAI ha abierto los dots de ChatGPT a más personas y aquí te contamos cómo funciona.',
    '',
    '## Qué cambia para ti',
    '',
    'Ahora más gente puede usar los dots, que ayudan a organizar tareas del día a día.',
    '',
    '## Cómo probarlo',
    '',
    'Los pasos están en la ayuda oficial y en el anuncio de OpenAI.',
    '',
    '## Para quién es',
    '',
    'Para quien quiera probar un asistente que toma la iniciativa.',
  ].join('\n'),
};

function depsBase({ redactar = RESULTADO_REDACTOR, fuente = TEXTO_LARGO, evaluar = { indexar: true, motivos: [] } } = {}) {
  return {
    leerFuente: async () => ({ ok: true, texto: fuente, verificacion: [{ tipo: 'web', url: 'https://openai.com/index/bringing-dots-to-more-people-in-chatgpt' }] }),
    ampliarGoogle: async ({ candidato }) => ({ candidato }),
    contexto: async () => null,
    redactar: async () => redactar,
    revisar: async ({ crudo }) => {
      assert.match(crudo, /formato: "reportaje"/);
      return { estado: 'aprobado', segunda_opinion: { aporta: true }, motivos: [] };
    },
    leerContexto: async () => ({ recientes: [], textosPublicados: [] }),
    evaluar: () => evaluar,
    escribir: async ({ ruta, contenido }) => {
      fs.writeFileSync(ruta, contenido, 'utf8');
      return { ok: true };
    },
    escribirTexto: async (ruta, contenido) => fs.writeFileSync(ruta, contenido, 'utf8'),
    iasValidas: ['chatgpt'],
    fuentesExplorador: {},
  };
}

try {
  await prueba('Rehacer: conserva fecha, dirección, fuentes, titulo_google y Actualizaciones', async () => {
    const { dir, ruta } = preparar();
    const r = await rehacerNovedadArchivo({ raiz: dir, ruta, hoy: '2026-12-16', deps: depsBase() });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(path.basename(ruta), '2026-12-03-una-novedad-antigua-de-prueba.md');
    const nuevo = fs.readFileSync(ruta, 'utf8');
    assert.match(nuevo, /^---\n/);
    assert.match(nuevo, /fecha: "2026-12-03"/);
    assert.match(nuevo, /titulo_google: "Novedad antigua de prueba para Google"/);
    assert.match(nuevo, /formato: "reportaje"/);
    assert.match(nuevo, /fuentes: \["https:\/\/openai\.com\/index\/bringing-dots-to-more-people-in-chatgpt"\]/);
    assert.ok(nuevo.includes('**Actualización del 5 de diciembre de 2026:** se añadió un detalle importante que hay que conservar tal cual.'));
    assert.match(nuevo, /## Qué cambia para ti/);
    assert.match(nuevo, /indexar: true/);
  });

  await prueba('Rehacer: si la fuente no da para 220 palabras se queda igual y se marca indexar: false', async () => {
    const { dir, ruta } = preparar();
    const corta = 'Solo hay unas pocas palabras en la fuente oficial.';
    const r = await rehacerNovedadArchivo({
      raiz: dir,
      ruta,
      hoy: '2026-12-16',
      deps: depsBase({ fuente: corta }),
    });
    assert.equal(r.marcada_no_indexar, true);
    const nuevo = fs.readFileSync(ruta, 'utf8');
    assert.match(nuevo, /indexar: false/);
    assert.match(nuevo, /motivo_no_indexar: "la fuente no da para 220 palabras/);
    assert.match(nuevo, /fecha: "2026-12-03"/);
    assert.match(nuevo, /fuentes: \["https:\/\/openai\.com\/index\/bringing-dots-to-more-people-in-chatgpt"\]/);
    assert.ok(nuevo.includes('El texto viejo es corto y habla de cómo funciona.'));
    assert.ok(nuevo.includes('**Actualización del 5 de diciembre de 2026:** se añadió un detalle importante que hay que conservar tal cual.'));
    assert.ok(!nuevo.includes('## Qué cambia para ti'));
  });

  await prueba('Rehacer: si el filtro de calidad la deja corta, se marca indexar: false', async () => {
    const { dir, ruta } = preparar();
    const r = await rehacerNovedadArchivo({
      raiz: dir,
      ruta,
      hoy: '2026-12-16',
      deps: depsBase({ evaluar: { indexar: false, motivos: ['demasiado corta: 120 palabras y hacen falta 220'] } }),
    });
    assert.equal(r.marcada_no_indexar, true);
    const nuevo = fs.readFileSync(ruta, 'utf8');
    assert.match(nuevo, /indexar: false/);
    assert.match(nuevo, /motivo_no_indexar:/);
    assert.ok(nuevo.includes('El texto viejo es corto y habla de cómo funciona.'));
  });

  await prueba('Rehacer: copiar 8 palabras no saca la novedad de Google', async () => {
    const { dir, ruta } = preparar();
    const antes = fs.readFileSync(ruta, 'utf8');
    const r = await rehacerNovedadArchivo({
      raiz: dir,
      ruta,
      hoy: '2026-12-16',
      deps: depsBase({ redactar: { ok: false, motivo: 'copia una secuencia de 8 palabras de la fuente' } }),
    });
    assert.notEqual(r.marcada_no_indexar, true);
    assert.equal(fs.readFileSync(ruta, 'utf8'), antes);
  });

  await prueba('Rehacer: marcarNoIndexar no toca el cuerpo ni el resto del frontmatter', async () => {
    const nuevo = marcarNoIndexar(ANTIGUA, 'motivo de prueba');
    assert.match(nuevo, /^---\n/);
    assert.match(nuevo, /^fecha: "2026-12-03"$/m);
    assert.match(nuevo, /indexar: false/);
    assert.match(nuevo, /motivo_no_indexar: "motivo de prueba"/);
    assert.ok(nuevo.endsWith('\n\n**Actualización del 5 de diciembre de 2026:** se añadió un detalle importante que hay que conservar tal cual.\n'));
  });

  await prueba('Rehacer: el workflow manual tiene max y solo y usa la clave de GitHub', async () => {
    const yml = fs.readFileSync(path.join(RAIZ, '.github', 'workflows', 'rehacer-novedades.yml'), 'utf8');
    assert.match(yml, /workflow_dispatch:/);
    assert.match(yml, /max:/);
    assert.match(yml, /solo:/);
    assert.match(yml, /DEEPSEEK_API_KEY:\s*\$\{\{\s*secrets\.DEEPSEEK_API_KEY\s*\}\}/);
    assert.match(yml, /rehacer-novedades\.mjs/);
    assert.match(yml, /--max=/);
    assert.match(yml, /data\/novedades/);
    assert.ok(!/private_key|credentials_json/i.test(yml));
  });
} finally {
  try {
    fs.rmSync(TEMP, { recursive: true, force: true });
  } catch {
    /* nada */
  }
}

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error?.stack ?? f.error}`);
  process.exitCode = 1;
}
