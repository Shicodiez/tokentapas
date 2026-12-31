import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  cambiosEntre,
  esChatGeneral,
  mismoSitio,
  validarCitaWeb,
  validarFrase,
  validarHerramienta,
  validarListaTematicas,
} from '../despensero/lib/tematicas.mjs';
import { revisarTematicasArchivo } from '../revisor/lib/tematicas.mjs';
import {
  comprobarLicencia,
  CSV_WEB,
  motivoDescarte,
  validarTraduccion,
} from '../comun/prompts-chat.mjs';
import { revisarTrucosGenteArchivo } from '../revisor/lib/trucos-gente.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas-despensero');
const HOY = '2026-12-04';

delete process.env.DEEPSEEK_API_KEY;

const resultados = [];

async function prueba(nombre, fn) {
  const inicio = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true, ms: Date.now() - inicio });
    console.log(`OK   ${nombre} (${Date.now() - inicio} ms)`);
  } catch (error) {
    resultados.push({ nombre, ok: false, ms: Date.now() - inicio, error: error.message });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

async function escribir(ruta, valor) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, `${JSON.stringify(valor, null, 2)}\n`, 'utf8');
}

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

const TEMAS = [
  { slug: 'imagen', nombre: 'Imagen', emoji: '🎨', herramientas: [] },
  { slug: 'video', nombre: 'Vídeo', emoji: '🎬', herramientas: [] },
  { slug: 'musica', nombre: 'Música', emoji: '🎵', herramientas: [] },
  { slug: 'voz', nombre: 'Voz y audio', emoji: '🎙️', herramientas: [] },
  { slug: 'programacion', nombre: 'Programación', emoji: '💻', herramientas: [] },
  { slug: 'presentaciones', nombre: 'Presentaciones y documentos', emoji: '📊', herramientas: [] },
  { slug: 'busqueda', nombre: 'Búsqueda e investigación', emoji: '🔎', herramientas: [] },
  { slug: 'otras', nombre: 'Para una cosa concreta', emoji: '🧩', herramientas: [] },
];

const TEXTO_WEB =
  '<html><body><h1>Suno</h1>' +
  '<p>Suno is an AI music generator that turns your ideas into songs. You can create songs, download them and use them in your own projects.</p>' +
  '<p>It works in the browser and you can cancel whenever you want.</p>' +
  '</body></html>';

const pedirTematicas = async (url) => ({ ok: true, estado: 200, texto: TEXTO_WEB, url });

const SUNO = {
  nombre: 'Suno',
  url: 'https://suno.com',
  frase: 'Crea canciones con letra y voz a partir de una descripción.',
  fuente: 'https://suno.com',
  cita: 'Suno is an AI music generator that turns your ideas into songs',
  alta: '2026-12-04',
  comprobado: HOY,
};

const README_CC0 = `# Awesome ChatGPT Prompts

El código va con licencia MIT. Los prompts y sus datos (prompts.csv, PROMPTS.md)
están dedicados al dominio público bajo CC0 1.0 Universal. The prompts are
dedicated to the public domain under CC0 1.0 Universal.`;

const README_MIT = `# Awesome ChatGPT Prompts

Everything in this repository is licensed under the MIT License. The prompts and
the data are part of the repository and follow the same MIT terms for everyone
who wants to use, copy or change them.`;

const CSV_BUENO =
  'act,prompt\n' +
  '"Write a letter","Write a polite letter to [person] asking for [thing]."\n' +
  '"Study plan","Make a simple study plan for [subject] with short daily tasks."\n' +
  '"Explain slowly","Explain [topic] to me as if I were a beginner, with a simple example."\n';

function pedirTrucos({ readme = README_CC0, csv = CSV_BUENO } = {}) {
  return async (url) => {
    if (String(url).includes('/readme')) return { ok: true, estado: 200, texto: readme, url };
    if (String(url).includes('prompts.csv')) return { ok: true, estado: 200, texto: csv, url };
    return { ok: false, estado: 404, motivo: 'no está en la prueba', texto: '', url };
  };
}

const TRUCO_BUENO = {
  fecha: HOY,
  titulo: 'Escribe una carta difícil con calma',
  para_que: 'Sirve para pedir algo incómodo por escrito sin sonar brusco.',
  prompt: 'Escribe una carta a [persona] para pedir [cosa] con tono amable y claro.',
  como_usarlo: 'Copia el prompt, cambia lo que va entre corchetes y pégalo en tu IA.',
  autor: null,
  url_original: CSV_WEB,
  licencia: 'dominio público (CC0 1.0 Universal)',
  original: {
    act: 'Write a letter',
    prompt: 'Write a polite letter to [person] asking for [thing].',
  },
};

async function prepararTematicas(nombre, { actual = null, propuesta, detalle } = {}) {
  const raiz = path.join(TEMP, nombre);
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tematicas.json'), actual ?? TEMAS);
  await escribir(path.join(raiz, 'agentes', 'borradores', 'tematicas.json'), propuesta);
  await escribir(path.join(raiz, 'agentes', 'borradores', 'tematicas-detalle.json'), detalle);
  return raiz;
}

async function prepararTruco(nombre, { propuesta = TRUCO_BUENO, publicados = [], usados = [] } = {}) {
  const raiz = path.join(TEMP, nombre);
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json'), propuesta);
  if (publicados.length > 0) await escribir(path.join(raiz, 'data', 'trucos-gente.json'), publicados);
  if (usados.length > 0) await escribir(path.join(raiz, 'agentes', 'redactor', 'estado', 'trucos-gente-usados.json'), { version: 1, usados });
  return raiz;
}

// ---------------------------------------------------------------------------
// PARTE 1 — Despensero / Por temática
// ---------------------------------------------------------------------------

await prueba('Despensero: alta correcta con cita literal de qué hace', async () => {
  const propuesta = clonar(TEMAS);
  propuesta[2].herramientas.push({ ...SUNO });
  const raiz = await prepararTematicas('alta-correcta', {
    propuesta,
    detalle: { altas: [{ dominio: 'suno.com', alta: HOY }], bajas: [], cambios: [] },
  });
  const rev = await revisarTematicasArchivo({ raiz, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(rev.estado, 'aprobado', (rev.motivos ?? []).join('; '));
  assert.equal(rev.comprobacion.citas_comprobadas, 1);
});

await prueba('Despensero: rechazo de un alta sin cita', async () => {
  const propuesta = clonar(TEMAS);
  const sinCita = { ...SUNO };
  delete sinCita.cita;
  propuesta[2].herramientas.push(sinCita);
  const raiz = await prepararTematicas('sin-cita', {
    propuesta,
    detalle: { altas: [{ dominio: 'suno.com', alta: HOY }], bajas: [], cambios: [] },
  });
  const rev = await revisarTematicasArchivo({ raiz, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(rev.estado, 'rechazado');
  assert.ok((rev.motivos ?? []).some((m) => /cita/i.test(m)), rev.motivos.join('; '));
});

await prueba('Despensero: la web de la cita no puede ser de otro sitio', async () => {
  const r = validarHerramienta(
    { ...SUNO, url: 'https://otro-sitio.example', fuente: 'https://suno.com' },
    { temas: TEMAS, exigirCita: true, esNueva: true },
  );
  assert.ok(r.errores.some((e) => /mismo sitio/i.test(e)), r.errores.join('; '));
});

await prueba('Despensero: mismo sitio en dominios de empresa, distinto en plataformas compartidas', async () => {
  assert.equal(mismoSitio('https://notebooklm.google.com', 'https://support.google.com'), true);
  assert.equal(mismoSitio('https://suno.com', 'https://www.suno.com'), true);
  assert.equal(mismoSitio('https://alguien.vercel.app', 'https://otro.vercel.app'), false);
  assert.equal(mismoSitio('https://alguien.vercel.app', 'https://alguien.vercel.app'), true);
});

await prueba('Despensero: una frase que habla de dinero o planes se rechaza', async () => {
  assert.ok(validarFrase('Se puede usar gratis y tiene un plan Pro.').length > 0);
  // 18 dic 2026: «free plan» ya pasa; un precio, no.
  assert.ok(validarCitaWeb('The plan costs $20 per month', { texto: 'The plan costs $20 per month' }).length > 0);
  assert.equal(validarCitaWeb('The free plan includes credits', { texto: 'The free plan includes credits' }).some((e) => /dinero|planes/i.test(e)), false);
});

await prueba('Despensero: rechazo de un chat general y de una suite', async () => {
  assert.equal(esChatGeneral({ nombre: 'ChatGPT', url: 'https://chatgpt.com' }), true);
  const chat = validarHerramienta(
    {
      nombre: 'ChatGPT',
      url: 'https://chatgpt.com',
      frase: 'Charla de todo un poco con una IA.',
      fuente: 'https://chatgpt.com',
      cita: 'ChatGPT helps you get answers and ideas',
      comprobado: HOY,
    },
    { temas: TEMAS, exigirCita: true, esNueva: true },
  );
  assert.ok(chat.errores.some((e) => /chat general/i.test(e)), chat.errores.join('; '));
  assert.equal(esChatGeneral({ nombre: 'Adobe Firefly', url: 'https://firefly.adobe.com' }), true);
});

await prueba('Despensero: no se repite una herramienta por su dominio', async () => {
  const propuesta = clonar(TEMAS);
  propuesta[2].herramientas.push({ ...SUNO });
  propuesta[5].herramientas.push({ ...SUNO, nombre: 'Suno otra vez' });
  const errores = validarListaTematicas(propuesta, { actual: TEMAS });
  assert.ok(errores.some((e) => /repetida/i.test(e)), errores.join('; '));
});

await prueba('Despensero: baja solo tras dos fallos seguidos en fechas distintas', async () => {
  const conSuno = clonar(TEMAS);
  conSuno[2].herramientas.push({ ...SUNO, alta: '2026-11-01', comprobado: '2026-11-01' });

  const uno = await prepararTematicas('baja-un-fallo', {
    actual: conSuno,
    propuesta: clonar(TEMAS),
    detalle: { altas: [], cambios: [], bajas: [{ dominio: 'suno.com', fallos: 1, fechas: ['2026-12-03'] }] },
  });
  const revUno = await revisarTematicasArchivo({ raiz: uno, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(revUno.estado, 'rechazado');
  assert.ok((revUno.motivos ?? []).some((m) => /dos comprobaciones/i.test(m)), revUno.motivos.join('; '));

  const dos = await prepararTematicas('baja-dos-fallos', {
    actual: conSuno,
    propuesta: clonar(TEMAS),
    detalle: { altas: [], cambios: [], bajas: [{ dominio: 'suno.com', fallos: 2, fechas: ['2026-12-02', '2026-12-03'] }] },
  });
  const revDos = await revisarTematicasArchivo({ raiz: dos, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(revDos.estado, 'aprobado', (revDos.motivos ?? []).join('; '));
});

await prueba('Despensero: cambio de frase con cita nueva; sin cita se rechaza', async () => {
  const conSuno = clonar(TEMAS);
  conSuno[2].herramientas.push({ ...SUNO, alta: '2026-11-01', comprobado: '2026-11-01' });
  const propuesta = clonar(TEMAS);
  propuesta[2].herramientas.push({
    ...SUNO,
    frase: 'Convierte una idea en una canción con letra y voz.',
    alta: '2026-11-01',
    comprobado: HOY,
  });
  const raiz = await prepararTematicas('cambio-frase', {
    actual: conSuno,
    propuesta,
    detalle: { altas: [], bajas: [], cambios: [{ dominio: 'suno.com' }] },
  });
  const rev = await revisarTematicasArchivo({ raiz, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(rev.estado, 'aprobado', (rev.motivos ?? []).join('; '));

  const sinCita = clonar(propuesta);
  delete sinCita[2].herramientas[0].cita;
  const raizSin = await prepararTematicas('cambio-sin-cita', {
    actual: conSuno,
    propuesta: sinCita,
    detalle: { altas: [], bajas: [], cambios: [{ dominio: 'suno.com' }] },
  });
  const revSin = await revisarTematicasArchivo({ raiz: raizSin, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(revSin.estado, 'rechazado');
});

await prueba('Despensero: la fecha de comprobación se puede poner al día sin cambiar la frase', async () => {
  const conSuno = clonar(TEMAS);
  conSuno[2].herramientas.push({ ...SUNO, alta: '2026-11-01', comprobado: '2026-11-01' });
  const propuesta = clonar(TEMAS);
  propuesta[2].herramientas.push({ ...SUNO, alta: '2026-11-01', comprobado: HOY });
  const raiz = await prepararTematicas('fecha-al-dia', {
    actual: conSuno,
    propuesta,
    detalle: { altas: [], bajas: [], cambios: [], actualizaciones: [{ dominio: 'suno.com', comprobado: HOY }] },
  });
  const rev = await revisarTematicasArchivo({ raiz, hoy: HOY, pedirImpl: pedirTematicas });
  assert.equal(rev.estado, 'aprobado', (rev.motivos ?? []).join('; '));
  assert.equal(rev.comprobacion.actualizaciones, 1);
});

await prueba('Despensero: un slug inventado o un tema inventado se rechazan', async () => {
  const propuesta = clonar(TEMAS);
  propuesta.push({ slug: 'nuevo', nombre: 'Nuevo', emoji: '🆕', herramientas: [] });
  const errores = validarListaTematicas(propuesta, { actual: TEMAS });
  assert.ok(errores.some((e) => /tienen que ser 8/i.test(e)), errores.join('; '));

  const r = validarHerramienta(
    { ...SUNO, tema: 'inventado' },
    { temas: TEMAS, exigirCita: true, esNueva: true },
  );
  assert.ok(r.errores.some((e) => /tema/i.test(e)), r.errores.join('; '));
});

await prueba('Despensero: cambiosEntre detecta altas, bajas y cambios sin precios', async () => {
  const actual = clonar(TEMAS);
  actual[2].herramientas.push({ ...SUNO });
  const propuesta = clonar(TEMAS);
  propuesta[2].herramientas.push({ ...SUNO, frase: 'Convierte una idea en una canción con letra y voz.' });
  propuesta[3].herramientas.push({ ...SUNO, nombre: 'Otra', url: 'https://otra.example' });
  const c = cambiosEntre(actual, propuesta);
  assert.equal(c.bajas.length, 0);
  assert.equal(c.cambios.length, 1);
  assert.equal(c.altas.length, 1);
});

// ---------------------------------------------------------------------------
// PARTE 2 — Trucos de la gente
// ---------------------------------------------------------------------------

// 18 dic 2026: «gratis» ya vale; lo que se rechaza es un precio o un plan con nombre.
await prueba('Trucos de la gente: una traducción que habla de precios se rechaza', async () => {
  const malo = {
    ...TRUCO_BUENO,
    titulo: 'Pide un descuento en el plan Pro',
    para_que: 'Sirve para que el plan Pro te cueste 10 € menos.',
  };
  const r = validarTraduccion({ salida: malo, original: TRUCO_BUENO.original, hoy: HOY });
  assert.equal(r.ok, false);
  assert.ok((r.errores ?? []).some((e) => /dinero|planes/i.test(e)), (r.errores ?? []).join('; '));
});

await prueba('Trucos de la gente: licencia distinta de CC0 no se publica', async () => {
  const r = await comprobarLicencia({ pedirImpl: pedirTrucos({ readme: README_MIT }) });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /CC0|dominio público/i);

  const raiz = await prepararTruco('truco-licencia-mit');
  const rev = await revisarTrucosGenteArchivo({ raiz, hoy: HOY, pedirImpl: pedirTrucos({ readme: README_MIT }) });
  assert.equal(rev.estado, 'rechazado');
  assert.ok((rev.motivos ?? []).some((m) => /licencia/i.test(m)), rev.motivos.join('; '));
});

await prueba('Trucos de la gente: un prompt de la lista de descartes se rechaza', async () => {
  const descarte = motivoDescarte({
    act: 'Doctor',
    prompt: 'Diagnose my symptoms and prescribe medication for my illness.',
  });
  assert.ok(descarte, 'debe estar en la lista de descartes');

  const propuesta = {
    ...TRUCO_BUENO,
    titulo: 'Hazte pasar por un médico para diagnósticos',
    original: {
      act: 'Doctor',
      prompt: 'Diagnose my symptoms and prescribe medication for my illness.',
    },
  };
  const csv =
    'act,prompt\n' +
    '"Doctor","Diagnose my symptoms and prescribe medication for my illness."\n' +
    '"Write a letter","Write a polite letter to [person] asking for [thing]."\n';
  const raiz = await prepararTruco('truco-descarte', { propuesta });
  const rev = await revisarTrucosGenteArchivo({ raiz, hoy: HOY, pedirImpl: pedirTrucos({ csv }) });
  assert.equal(rev.estado, 'rechazado');
  assert.ok((rev.motivos ?? []).some((m) => /descarte|médico|delicado/i.test(m)), rev.motivos.join('; '));
});

await prueba('Trucos de la gente: no se repite un prompt ya publicado', async () => {
  const raiz = await prepararTruco('truco-repetido', {
    publicados: [{ ...TRUCO_BUENO, original: undefined }],
  });
  const rev = await revisarTrucosGenteArchivo({ raiz, hoy: HOY, pedirImpl: pedirTrucos() });
  assert.equal(rev.estado, 'rechazado');
  assert.ok((rev.motivos ?? []).some((m) => /repetir|repite|publicad/i.test(m)), rev.motivos.join('; '));
});

await prueba('Trucos de la gente: alta correcta con cita y enlace al original', async () => {
  const raiz = await prepararTruco('truco-bueno');
  const rev = await revisarTrucosGenteArchivo({ raiz, hoy: HOY, pedirImpl: pedirTrucos() });
  assert.equal(rev.estado, 'aprobado', (rev.motivos ?? []).join('; '));
  assert.equal(rev.fuente, CSV_WEB);
  assert.equal(rev.comprobacion.licencia, true);
  assert.equal(rev.comprobacion.original_en_csv, true);
  assert.equal(rev.comprobacion.sin_repetir, true);
});

// ---------------------------------------------------------------------------
// Compilación real de la web
// ---------------------------------------------------------------------------

// La web ya se compila entera en cada subida (con su control de calidad). Aquí, solo si se pide: CON_BUILD=1
if (process.env.CON_BUILD === '1') await prueba('npm run build', async () => {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const conCli = existsSync(npmCli);
  const comando = conCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const args = conCli ? [npmCli, 'run', 'build'] : ['run', 'build'];
  const r = spawnSync(comando, args, {
    cwd: RAIZ,
    encoding: 'utf8',
    timeout: 900000,
    windowsHide: true,
    shell: !conCli && process.platform === 'win32',
    env: process.env,
  });
  assert.equal(r.status, 0, `${(r.stdout ?? '').slice(-800)}\n${(r.stderr ?? '').slice(-800)}`);
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
