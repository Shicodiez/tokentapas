// Pruebas del punto 2 (título para Google y trucos más largos) sin internet.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ejecutarTrucos, esURLTrucoOficial, palabrasTruco, validarPropuesta } from '../redactor/lib/trucos.mjs';
import { validarTituloGoogle } from '../comun/titulo-google.mjs';
import { empresaCanonica, mismaEmpresa } from '../comun/empresa.mjs';
import { empresaDe } from '../redactor/lib/repetidas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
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

// Reutiliza la propuesta buena de la prueba antigua (evita duplicar el texto).
const fuentePruebaAntigua = fs.readFileSync(path.join(AQUI, 'redactor-pasos.mjs'), 'utf8');
const bloqueBuena = fuentePruebaAntigua.match(/const BUENA = (\{[\s\S]*?\n\});/);
const BUENA = new Function(`return (${bloqueBuena[1]});`)();
const clonar = (x) => JSON.parse(JSON.stringify(x));

const HOY = '2026-12-16';
const URL1 = 'https://support.google.com/gemini/answer/14903178?hl=en';
const URL2 = 'https://support.google.com/gemini/answer/14903179?hl=en';
const PAGINA = `Create a chart from a spreadsheet
Gemini can create a chart from a spreadsheet. To do it, open gemini.google.com and sign in with your Google Account.
In the chat box at the bottom, write what chart you want.
Select "Add files" (Add files) and then "Upload" (Upload) to attach your spreadsheet.
Send the message and Gemini creates the chart from your data.
Select "Edit" (Edit) below the chart, explain what you want to change and select "Update" (Update).
You can attach up to 10 files per message, up to 100 MB each.
If Gemini cannot read the file, attach it again.`;
const IAS = [{ slug: 'gemini', nombre: 'Gemini', empresa: 'Google', web: 'https://gemini.google.com', orden: 1 }];
const FUENTES_UNO = {
  gemini: { nombre: 'Gemini', empresa: 'Google', hosts: ['gemini.google.com', 'support.google.com'], trucos: { paginas: [URL1], repos: [], rss: false } },
};
const FUENTES_DOS = {
  gemini: { nombre: 'Gemini', empresa: 'Google', hosts: ['gemini.google.com', 'support.google.com'], trucos: { paginas: [URL1, URL2], repos: [], rss: false } },
};
const abrirPagina = async (url) => ({ ok: true, estado: 200, texto: PAGINA, url });
function respuestaIA(propuesta) {
  return {
    ok: true,
    status: 200,
    async json() {
      return { choices: [{ message: { content: JSON.stringify(propuesta) } }] };
    },
    async text() {
      return JSON.stringify(propuesta);
    },
  };
}
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-bloque5-trucos-'));
let n = 0;
function prepararCarpeta(nombre) {
  n += 1;
  const raiz = path.join(TEMP, `${nombre}-${n}`);
  return {
    raiz,
    ruta: path.join(raiz, 'data', 'trucos.json'),
    usadas: path.join(raiz, 'agentes', 'redactor', 'estado', 'trucos-usados.json'),
  };
}

try {
  await prueba('Grok: xAI y SpaceXSI se reconocen como la misma empresa y spacexsi.com es oficial', async () => {
    assert.equal(empresaCanonica('xAI'), 'spacexsi');
    assert.equal(empresaCanonica('SpaceXSI'), 'spacexsi');
    assert.equal(mismaEmpresa('xAI', 'SpaceXSI'), true);
    assert.equal(empresaDe({ empresa: 'xAI' }), 'grok');
    assert.equal(empresaDe({ empresa: 'SpaceXSI' }), 'grok');
    const cfgGrok = { hosts: ['x.ai', 'spacexsi.com', 'grok.com'], trucos: { paginas: [] } };
    const iaGrok = { slug: 'grok', nombre: 'Grok', empresa: 'SpaceXSI' };
    assert.equal(esURLTrucoOficial('https://spacexsi.com/grok/ayuda', iaGrok, cfgGrok), true);
    assert.equal(esURLTrucoOficial('https://x.ai/ayuda', iaGrok, cfgGrok), true);
  });

  await prueba('Título para Google: uno de 80 letras no vale y no rompe la pieza', async () => {
    const tg = validarTituloGoogle('x'.repeat(80));
    assert.equal(tg.ok, false);
    assert.ok(tg.errores.some((e) => /máximo 65/.test(e)));

    const { raiz, ruta, usadas } = prepararCarpeta('google-malo');
    process.env.DEEPSEEK_API_KEY = 'prueba';
    process.env.REDACTOR_TRUCOS_SIN_HN = '1';
    let llamadas = 0;
    globalThis.fetch = async () => {
      llamadas += 1;
      return respuestaIA({ ...clonar(BUENA), titulo_google: 'x'.repeat(80) });
    };
    const resultado = await ejecutarTrucos({
      raiz,
      rutaTrucos: ruta,
      rutaUsadas: usadas,
      ias: IAS,
      fuentes: FUENTES_UNO,
      hoy: HOY,
      urlForzada: URL1,
      iaForzada: 'gemini',
      build: false,
      abrir: abrirPagina,
    });
    assert.equal(resultado.registro.publicados.length, 1, JSON.stringify(resultado.registro));
    assert.equal(llamadas, 2, 'debe intentarlo dos veces y luego dejar fuera el título');
    const lista = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    assert.equal(lista.length, 1);
    assert.ok(!('titulo_google' in lista[0]), 'el título inválido se ignora');
  });

  await prueba('Título para Google: uno válido se guarda en el truco', async () => {
    const { raiz, ruta, usadas } = prepararCarpeta('google-bueno');
    process.env.DEEPSEEK_API_KEY = 'prueba';
    process.env.REDACTOR_TRUCOS_SIN_HN = '1';
    globalThis.fetch = async () =>
      respuestaIA({ ...clonar(BUENA), titulo_google: 'Cómo hacer un gráfico con Gemini y una hoja' });
    const resultado = await ejecutarTrucos({
      raiz,
      rutaTrucos: ruta,
      rutaUsadas: usadas,
      ias: IAS,
      fuentes: FUENTES_UNO,
      hoy: HOY,
      urlForzada: URL1,
      iaForzada: 'gemini',
      build: false,
      abrir: abrirPagina,
    });
    assert.equal(resultado.registro.publicados.length, 1, JSON.stringify(resultado.registro));
    const lista = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    assert.equal(lista[0].titulo_google, 'Cómo hacer un gráfico con Gemini y una hoja');
  });

  await prueba('Truco corto: se descarta ese candidato y se prueba el siguiente', async () => {
    const corta = clonar(BUENA);
    corta.para_que_te_sirve = 'Te sirve para ver tus números sin montar el gráfico a mano.';
    corta.pasos = [
      'Entra en gemini.google.com y ten la sesión iniciada con tu cuenta de Google.',
      'Pulsa «Añadir archivos» (Add files) y después «Subir» (Upload) para elegir tu hoja de cálculo.',
      'Pulsa «Editar» (Edit) debajo del gráfico, explica qué cambiar y pulsa «Actualizar» (Update).',
    ];
    corta.necesitas = ['Tener la sesión iniciada en Gemini antes de empezar.', 'Hasta 10 archivos por mensaje y de hasta 100 MB cada uno.'];
    assert.ok(palabrasTruco({ ...corta, titulo: corta.titulo }) < 180, `palabras cortas=${palabrasTruco(corta)}`);
    const cortaConGoogle = { ...corta, titulo_google: 'Gráfico con Gemini desde tu hoja de cálculo' };

    const { raiz, ruta, usadas } = prepararCarpeta('corto-siguiente');
    process.env.DEEPSEEK_API_KEY = 'prueba';
    process.env.REDACTOR_TRUCOS_SIN_HN = '1';
    let llamadas = 0;
    globalThis.fetch = async () => {
      llamadas += 1;
      if (llamadas <= 2) return respuestaIA(cortaConGoogle);
      return respuestaIA({ ...clonar(BUENA), titulo_google: 'Gráfico con Gemini desde tu hoja de cálculo' });
    };
    const resultado = await ejecutarTrucos({
      raiz,
      rutaTrucos: ruta,
      rutaUsadas: usadas,
      ias: IAS,
      fuentes: FUENTES_DOS,
      hoy: HOY,
      build: false,
      abrir: abrirPagina,
    });
    assert.equal(resultado.registro.publicados.length, 1, JSON.stringify(resultado.registro));
    assert.ok(llamadas >= 3, `llamadas=${llamadas}`);
    assert.ok(
      resultado.registro.descartados.some((d) => /faltan palabras/.test(d.motivo ?? '')),
      JSON.stringify(resultado.registro.descartados),
    );
  });

  await prueba('Truco corto: si todos los candidatos son cortos, no se publica y queda aviso info', async () => {
    const corta = clonar(BUENA);
    corta.para_que_te_sirve = 'Te sirve para ver tus números sin montar el gráfico a mano.';
    corta.pasos = corta.pasos.slice(0, 3);
    corta.necesitas = ['Tener la sesión iniciada en Gemini antes de empezar.'];
    corta.titulo_google = 'Gráfico con Gemini desde tu hoja de cálculo';
    const { raiz, ruta, usadas } = prepararCarpeta('corto-nadie');
    process.env.DEEPSEEK_API_KEY = 'prueba';
    process.env.REDACTOR_TRUCOS_SIN_HN = '1';
    globalThis.fetch = async () => respuestaIA(corta);
    const resultado = await ejecutarTrucos({
      raiz,
      rutaTrucos: ruta,
      rutaUsadas: usadas,
      ias: IAS,
      fuentes: FUENTES_UNO,
      hoy: HOY,
      urlForzada: URL1,
      iaForzada: 'gemini',
      build: false,
      abrir: abrirPagina,
    });
    assert.equal(resultado.registro.publicados.length, 0);
    assert.equal(fs.existsSync(ruta), false);
    assert.ok(
      resultado.avisosControl.some((a) => a.nivel === 'info' && /Ningún truco confirmado hoy/.test(a.texto)),
      JSON.stringify(resultado.avisosControl),
    );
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
