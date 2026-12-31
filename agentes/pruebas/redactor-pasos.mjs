import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ejecutarTrucos,
  validarListaTrucos,
  validarPropuesta,
} from '../redactor/lib/trucos.mjs';
import { SISTEMA_SEGUNDA_OPINION } from '../revisor/lib/revisar.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas-redactor-pasos');
const HOY = '2026-12-07';
const URL_PAGINA = 'https://support.google.com/gemini/answer/14903178?hl=en';

const PAGINA = `Create a chart from a spreadsheet
Gemini can create a chart from a spreadsheet. To do it, open gemini.google.com and sign in with your Google Account.
In the chat box at the bottom, write what chart you want.
Select "Add files" (Add files) and then "Upload" (Upload) to attach your spreadsheet.
Send the message and Gemini creates the chart from your data.
Select "Edit" (Edit) below the chart, explain what you want to change and select "Update" (Update).
You can attach up to 10 files per message, up to 100 MB each.
If Gemini cannot read the file, attach it again.`;

const IAS = [
  {
    slug: 'gemini',
    nombre: 'Gemini',
    empresa: 'Google',
    web: 'https://gemini.google.com',
    orden: 1,
  },
];

const FUENTES = {
  gemini: {
    nombre: 'Gemini',
    empresa: 'Google',
    hosts: ['gemini.google.com', 'support.google.com'],
    trucos: { paginas: [URL_PAGINA], repos: [], rss: false },
  },
};

const PAGINA_API = `Use the Gemini API from the terminal
To use the Gemini API, you need an API key. Open a terminal and set your API key.
Send a request with a short question and Gemini returns an answer in the terminal.
If the command fails, check that the API key is set.
You can change the question and send another request.`;

const BUENA_API = {
  titulo: 'Pide respuestas a Gemini desde la terminal',
  texto:
    'Puedes usar la API de Gemini desde una terminal y recibir la respuesta allí; antes necesitas una clave de API y saber abrir la terminal. Con una petición corta obtienes la contestación sin salir de la ventana.',
  para_que_te_sirve:
    'Te sirve para consultar a Gemini sin abrir el navegador. Por ejemplo, cuando estás trabajando en una carpeta y no quieres cambiar de ventana. También vale para probar una duda rápida mientras preparas un documento o revisas un archivo del proyecto.',
  categoria: 'Otro',
  dificultad: 'Avanzado',
  cita: 'To use the Gemini API, you need an API key',
  pasos: [
    'Abre una terminal en tu ordenador y prepara el entorno con calma.',
    'Comprueba que tienes una clave de API de Gemini y que está configurada antes de lanzar la petición.',
    'Envía una petición con una pregunta corta y espera la respuesta de Gemini en la misma terminal.',
    'Si el comando da error, revisa que la clave de API siga puesta y vuelve a intentarlo.',
    'Cambia la pregunta por otra y envía una nueva petición para ver cómo cambia la contestación.',
  ],
  necesitas: [
    'Necesitas saber abrir una terminal en tu ordenador y tener una clave de API de Gemini.',
    'La clave de API tiene que estar configurada antes de enviar la petición a Gemini.',
  ],
};

const BUENA = {
  titulo: 'Pide a Gemini un gráfico con los datos de tu hoja de cálculo',
  texto:
    'Adjunta una hoja de cálculo y pide un gráfico con tus datos; Gemini lo crea a partir de la hoja que subes en la conversación. Luego puedes cambiar el tipo o las etiquetas y actualizarlo.',
  para_que_te_sirve:
    'Te sirve para enseñar tus números sin montar el gráfico a mano. Por ejemplo, cuando tienes que presentar las ventas del mes en una reunión y quieres una imagen clara. También te saca de un apuro si preparas una entrega para clase o para tu equipo y no quieres perder tiempo maquetando la hoja de cálculo.',
  categoria: 'Otro',
  dificultad: 'Fácil',
  cita: 'Gemini can create a chart from a spreadsheet',
  pasos: [
    'Entra en gemini.google.com y ten la sesión iniciada con tu cuenta de Google.',
    'En la caja de texto de abajo, escribe qué gráfico quieres. Por ejemplo: «Hazme un gráfico de barras con las ventas de cada mes».',
    'Pulsa «Añadir archivos» (Add files) y después «Subir» (Upload) para elegir tu hoja de cálculo entre tus archivos.',
    'Envía el mensaje y Gemini te dibuja el gráfico con tus datos en la misma conversación.',
    'Pulsa «Editar» (Edit) debajo del gráfico, explica qué cambiar y pulsa «Actualizar» (Update).',
  ],
  necesitas: [
    'Tener la sesión iniciada en Gemini antes de empezar.',
    'Hasta 10 archivos por mensaje y de hasta 100 MB cada uno; si Gemini no puede leer el archivo, vuelve a adjuntarlo.',
  ],
};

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

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

async function escribir(ruta, valor) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, `${JSON.stringify(valor, null, 2)}\n`, 'utf8');
}

function prepararCarpeta(nombre) {
  const raiz = path.join(TEMP, nombre);
  return { raiz, ruta: path.join(raiz, 'data', 'trucos.json'), usadas: path.join(raiz, 'agentes', 'redactor', 'estado', 'trucos-usados.json') };
}

function respuestaIA(propuesta, contador) {
  if (contador) contador.llamadas += 1;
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

async function abrirPagina(url) {
  return { ok: true, estado: 200, texto: PAGINA, url };
}

function trucoViejo(i) {
  const url = `https://support.google.com/gemini/answer/${1000 + i}?hl=en`;
  return {
    fecha: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
    titulo: `Truco de prueba número ${i} para comprobar la lista`,
    texto:
      'Este es un truco de prueba que sirve para comprobar que la lista no recorta los trucos antiguos cuando se añade uno nuevo.',
    categoria: 'Otro',
    dificultad: 'Fácil',
    ia: 'gemini',
    enlace: url,
    fuentes: [url],
    respaldo: { tipo: 'web', url, fecha: null },
  };
}

const contexto = { candidato: { slug: 'gemini', url: URL_PAGINA }, paginaTexto: PAGINA, hoy: HOY, ias: IAS, fuentes: FUENTES };

await prueba('Una propuesta buena se acepta y se guarda con pasos y necesitas', async () => {
  const validado = validarPropuesta({ salida: clonar(BUENA), ...contexto });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.equal(validado.truco.pasos.length, 5);
  assert.equal(validado.truco.necesitas.length, 2);

  const { raiz, ruta, usadas } = prepararCarpeta('publica-bien');
  await rm(raiz, { recursive: true, force: true });
  process.env.DEEPSEEK_API_KEY = 'prueba';
  process.env.REDACTOR_TRUCOS_SIN_HN = '1';
  globalThis.fetch = async () => respuestaIA(BUENA);

  const resultado = await ejecutarTrucos({
    raiz,
    rutaTrucos: ruta,
    rutaUsadas: usadas,
    ias: IAS,
    fuentes: FUENTES,
    hoy: HOY,
    urlForzada: URL_PAGINA,
    iaForzada: 'gemini',
    build: false,
    abrir: abrirPagina,
  });

  assert.equal(resultado.registro.publicados.length, 1, JSON.stringify(resultado.registro));
  const lista = JSON.parse(await readFile(ruta, 'utf8'));
  assert.equal(lista.length, 1);
  assert.deepEqual(lista[0].pasos, BUENA.pasos);
  assert.deepEqual(lista[0].necesitas, BUENA.necesitas);
  const claves = Object.keys(lista[0]);
  assert.ok(claves.indexOf('pasos') > claves.indexOf('fuentes'));
  assert.ok(claves.indexOf('pasos') < claves.indexOf('respaldo'));
  assert.ok(claves.indexOf('necesitas') < claves.indexOf('respaldo'));
});

await prueba('Un truco de la API se acepta como Avanzado y explica en necesitas qué hace falta', async () => {
  const contextoApi = { ...contexto, paginaTexto: PAGINA_API };
  const validado = validarPropuesta({ salida: clonar(BUENA_API), ...contextoApi });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.equal(validado.truco.dificultad, 'Avanzado');
  assert.ok(validado.truco.necesitas.some((n) => /terminal/i.test(n)));

  const sinNecesitas = clonar(BUENA_API);
  sinNecesitas.necesitas = [];
  const malo = validarPropuesta({ salida: sinNecesitas, ...contextoApi });
  assert.equal(malo.ok, false);
  assert.ok(
    (malo.errores ?? []).some((e) => /avanzado.*necesitas|necesitas.*avanzado/i.test(e)),
    (malo.errores ?? []).join('; '),
  );

  const { raiz, ruta, usadas } = prepararCarpeta('publica-api-avanzado');
  await rm(raiz, { recursive: true, force: true });
  process.env.DEEPSEEK_API_KEY = 'prueba';
  process.env.REDACTOR_TRUCOS_SIN_HN = '1';
  globalThis.fetch = async () => respuestaIA(BUENA_API);
  const resultado = await ejecutarTrucos({
    raiz,
    rutaTrucos: ruta,
    rutaUsadas: usadas,
    ias: IAS,
    fuentes: FUENTES,
    hoy: HOY,
    urlForzada: URL_PAGINA,
    iaForzada: 'gemini',
    build: false,
    abrir: async (url) => ({ ok: true, estado: 200, texto: PAGINA_API, url }),
  });
  assert.equal(resultado.registro.publicados.length, 1, JSON.stringify(resultado.registro));
  const lista = JSON.parse(await readFile(ruta, 'utf8'));
  assert.equal(lista[0].dificultad, 'Avanzado');
  assert.deepEqual(lista[0].necesitas, BUENA_API.necesitas);
});

await prueba('La segunda opinión de una novedad técnica no rechaza por el tema', async () => {
  assert.ok(!/solo resulta útil para empresas o programadores/i.test(SISTEMA_SEGUNDA_OPINION));
  assert.match(SISTEMA_SEGUNDA_OPINION, /aunque el tema sea avanzado/);
  assert.match(SISTEMA_SEGUNDA_OPINION, /desde principiantes hasta gente con experiencia/);
  assert.match(SISTEMA_SEGUNDA_OPINION, /nunca rechaces por el público/i);
});

await prueba('Se rechaza un nombre original entre paréntesis que no está en la página', async () => {
  const mala = clonar(BUENA);
  mala.pasos[2] = 'Pulsa «Añadir fotos» (Add photos) para elegir tu hoja de cálculo.';
  const validado = validarPropuesta({ salida: mala, ...contexto });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /nombre original|Add photos/i.test(e)), (validado.errores ?? []).join('; '));
});

await prueba('Se rechaza una cifra inventada en los pasos o en necesitas', async () => {
  const mala = clonar(BUENA);
  mala.necesitas = ['Hasta 25 archivos por mensaje.'];
  const validado = validarPropuesta({ salida: mala, ...contexto });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /cifras.*25|25.*página oficial/i.test(e)), (validado.errores ?? []).join('; '));
});

await prueba('Se rechaza un paso copiado de la página', async () => {
  const mala = clonar(BUENA);
  mala.pasos[3] = 'If Gemini cannot read the file, attach it again.';
  const validado = validarPropuesta({ salida: mala, ...contexto });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /copia un trozo/i.test(e)), (validado.errores ?? []).join('; '));
});

// 18 dic 2026: «gratis» ya vale; se rechaza un precio y un plan con nombre.
await prueba('Se rechaza un paso con un precio y otro con un plan', async () => {
  const gratis = clonar(BUENA);
  gratis.pasos[0] = 'Entra en gemini.google.com y paga 20 € para usar el gráfico.';
  const uno = validarPropuesta({ salida: gratis, ...contexto });
  assert.equal(uno.ok, false);
  assert.ok((uno.errores ?? []).some((e) => /dinero o planes/i.test(e)), (uno.errores ?? []).join('; '));

  const plan = clonar(BUENA);
  plan.necesitas = ['Necesitas el plan Pro de Gemini.'];
  const dos = validarPropuesta({ salida: plan, ...contexto });
  assert.equal(dos.ok, false);
  assert.ok((dos.errores ?? []).some((e) => /dinero o planes/i.test(e)), (dos.errores ?? []).join('; '));
});

await prueba('Se rechaza un paso que nombra un país', async () => {
  const mala = clonar(BUENA);
  mala.pasos[0] = 'Entra en gemini.google.com desde España y ten la sesión iniciada.';
  const validado = validarPropuesta({ salida: mala, ...contexto });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /país o una región/i.test(e)), (validado.errores ?? []).join('; '));
});

await prueba('Se rechazan pasos numerados, con menos de 3 pasos y con una URL http', async () => {
  const numerado = clonar(BUENA);
  numerado.pasos[0] = '1. Entra en gemini.google.com y ten la sesión iniciada.';
  const uno = validarPropuesta({ salida: numerado, ...contexto });
  assert.equal(uno.ok, false);
  assert.ok((uno.errores ?? []).some((e) => /numerado|viñetas/i.test(e)), (uno.errores ?? []).join('; '));

  const pocos = clonar(BUENA);
  pocos.pasos = pocos.pasos.slice(0, 2);
  const dos = validarPropuesta({ salida: pocos, ...contexto });
  assert.equal(dos.ok, false);
  assert.ok((dos.errores ?? []).some((e) => /al menos 3/i.test(e)), (dos.errores ?? []).join('; '));

  const enlace = clonar(BUENA);
  enlace.pasos[0] = 'Entra en https://gemini.google.com y ten la sesión iniciada.';
  const tres = validarPropuesta({ salida: enlace, ...contexto });
  assert.equal(tres.ok, false);
  assert.ok((tres.errores ?? []).some((e) => /enlaces con http/i.test(e)), (tres.errores ?? []).join('; '));
});

await prueba('Sin pasos válidos tras los reintentos, el truco no se publica', async () => {
  const { raiz, ruta, usadas } = prepararCarpeta('sin-pasos');
  await rm(raiz, { recursive: true, force: true });
  process.env.DEEPSEEK_API_KEY = 'prueba';
  process.env.REDACTOR_TRUCOS_SIN_HN = '1';

  const mala = clonar(BUENA);
  mala.pasos = mala.pasos.slice(0, 2);
  const contador = { llamadas: 0 };
  globalThis.fetch = async () => respuestaIA(mala, contador);

  const resultado = await ejecutarTrucos({
    raiz,
    rutaTrucos: ruta,
    rutaUsadas: usadas,
    ias: IAS,
    fuentes: FUENTES,
    hoy: HOY,
    urlForzada: URL_PAGINA,
    iaForzada: 'gemini',
    build: false,
    abrir: abrirPagina,
  });

  assert.equal(resultado.registro.publicados.length, 0);
  assert.ok(contador.llamadas >= 2, `solo hubo ${contador.llamadas} llamadas`);
  assert.equal(existsSync(ruta), false);
  assert.ok(
    (resultado.registro.descartados ?? []).some((d) => /no ha pasado la comprobación/i.test(d.motivo ?? '')),
    JSON.stringify(resultado.registro.descartados),
  );
});

await prueba('Con 35 trucos, al añadir uno nuevo quedan 36 sin borrar ninguno', async () => {
  const { raiz, ruta, usadas } = prepararCarpeta('treinta-y-cinco');
  await rm(raiz, { recursive: true, force: true });
  const actuales = Array.from({ length: 35 }, (_, i) => trucoViejo(i + 1));
  await escribir(ruta, actuales);
  process.env.DEEPSEEK_API_KEY = 'prueba';
  process.env.REDACTOR_TRUCOS_SIN_HN = '1';
  globalThis.fetch = async () => respuestaIA(BUENA);

  const nuevo = 'https://support.google.com/gemini/answer/999999?hl=en';
  const resultado = await ejecutarTrucos({
    raiz,
    rutaTrucos: ruta,
    rutaUsadas: usadas,
    ias: IAS,
    fuentes: FUENTES,
    hoy: HOY,
    urlForzada: nuevo,
    iaForzada: 'gemini',
    build: false,
    abrir: abrirPagina,
  });

  assert.equal(resultado.registro.publicados.length, 1, JSON.stringify(resultado.registro));
  const lista = JSON.parse(await readFile(ruta, 'utf8'));
  assert.equal(lista.length, 36);
  assert.equal(lista[0].titulo, BUENA.titulo);
  assert.equal(lista.filter((t) => t.titulo.startsWith('Truco de prueba')).length, 35);
});

await prueba('Los 5 trucos actuales de data/trucos.json pasan validarListaTrucos', async () => {
  const lista = JSON.parse(await readFile(path.join(RAIZ, 'data', 'trucos.json'), 'utf8'));
  const ias = [];
  for (const fichero of (await readdir(path.join(RAIZ, 'data', 'ias'))).filter((f) => f.endsWith('.json'))) {
    ias.push(JSON.parse(await readFile(path.join(RAIZ, 'data', 'ias', fichero), 'utf8')));
  }
  const fuentes = JSON.parse(await readFile(path.join(RAIZ, 'agentes', 'redactor', 'fuentes.json'), 'utf8'));
  const errores = validarListaTrucos(lista, { hoy: HOY, ias, fuentes });
  assert.deepEqual(errores, []);
});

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
