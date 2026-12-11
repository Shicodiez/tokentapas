import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { construirUsuario, validarSalida } from '../redactor/lib/redactar.mjs';
import { validarFormato } from '../revisor/lib/revisar.mjs';
import { motivoEstilo, muletillasEn } from '../comun/estilo.mjs';
import { erroresTematicasConNombre } from '../despensero/lib/tematicas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas-arreglos-11dic');
const HOY = '2026-12-11';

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

async function escribirJson(ruta, valor) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, `${JSON.stringify(valor, null, 2)}\n`, 'utf8');
}

async function leerJson(ruta) {
  return JSON.parse(await readFile(ruta, 'utf8'));
}

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

function dominioDe(url) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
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

const GOMODEL_MALO = {
  nombre: 'GoModel Prueba',
  url: 'https://gomodel-prueba.example',
  tema: 'programacion',
  frase:
    'Una puerta para usar muchos modelos de inteligencia artificial en tu aplicación y cambiar entre ellos sin tocar el código ni reiniciar el programa entero cada vez.',
  fuente: 'https://gomodel-prueba.example',
  cita: 'an open-source AI gateway written in Go',
  comprobado: HOY,
};

const FLEETLAYER_BUENO = {
  nombre: 'Fleetlayer Prueba',
  url: 'https://fleetlayer-prueba.example',
  tema: 'programacion',
  frase: 'Reúne tus asistentes de programación de varios ordenadores en un solo sitio y te deja seguirlos desde el móvil.',
  fuente: 'https://fleetlayer-prueba.example',
  cita: 'Manage your agents across every machine',
  comprobado: HOY,
};

const ESTADO_VACIO = {
  version: 1,
  actualizado: '2026-12-01T10:00',
  herramientas: {},
  altas: [],
  avisos: [],
};

async function prepararDespensero(nombre, { tematicas = TEMAS, estado = ESTADO_VACIO, entradas = [] } = {}) {
  const raiz = path.join(TEMP, nombre);
  await rm(raiz, { recursive: true, force: true });
  await escribirJson(path.join(raiz, 'data', 'tematicas.json'), tematicas);
  await escribirJson(path.join(raiz, 'control', 'tematicas-para-sergio.json'), {
    version: 1,
    actualizado: HOY,
    herramientas: entradas,
    descartadas: [],
  });
  await escribirJson(
    path.join(raiz, 'control', 'decisiones.json'),
    entradas.map((e) => ({
      tipo: 'tematica',
      orden: 'vale',
      dominio: dominioDe(e.url),
      fecha: `${HOY}T10:00`,
      texto: `Diste el Vale a ${e.nombre}.`,
    })),
  );
  await escribirJson(path.join(raiz, 'agentes', 'despensero', 'estado', 'estado.json'), estado);
  return raiz;
}

function ejecutarDespensero(raiz) {
  const env = {
    ...process.env,
    TOKENTAPAS_RAIZ: raiz,
    DESPENSERO_HOY: HOY,
    DESPENSERO_SOLO: 'prueba',
    DESPENSERO_BUSCAR: '0',
  };
  delete env.DEEPSEEK_API_KEY;
  delete env.TOKENTAPAS_ORIGEN;
  delete env.GITHUB_EVENT_NAME;
  delete env.DESPENSERO_SIN_ALTAS;
  return spawnSync(process.execPath, ['agentes/despensero/index.mjs'], {
    cwd: RAIZ,
    env,
    encoding: 'utf8',
    timeout: 120000,
    windowsHide: true,
  });
}

// ---------------------------------------------------------------------------
// Despensero
// ---------------------------------------------------------------------------

await prueba('Despensero: una alta aprobada con frase de 25 palabras no entra y la buena sí', async () => {
  const raiz = await prepararDespensero('altas-aprobadas', {
    entradas: [GOMODEL_MALO, FLEETLAYER_BUENO],
  });
  const ejecucion = ejecutarDespensero(raiz);
  assert.equal(ejecucion.status, 0, `${ejecucion.stdout}\n${ejecucion.stderr}`);

  const propuesta = await leerJson(path.join(raiz, 'agentes', 'borradores', 'tematicas.json'));
  const programacion = propuesta.find((t) => t.slug === 'programacion');
  assert.deepEqual(programacion.herramientas.map((h) => h.nombre), ['Fleetlayer Prueba']);

  const estado = await leerJson(path.join(raiz, 'agentes', 'despensero', 'estado', 'estado.json'));
  assert.deepEqual(estado.altas.map((a) => a.dominio), ['fleetlayer-prueba.example']);

  const registro = await leerJson(path.join(raiz, 'agentes', 'registro', 'despensero.json'));
  assert.equal(registro.propuesta.escrita, true);
  assert.equal(registro.altas.length, 1);
  assert.equal(registro.altas[0].dominio, 'fleetlayer-prueba.example');
  assert.ok(
    registro.avisos.some((a) => /GoModel Prueba.*20 palabras.*no entra hasta que se corrija/i.test(a)),
    registro.avisos.join(' | '),
  );
});

await prueba('Despensero: si la propuesta es inválida, estado.altas no cambia', async () => {
  const actual = clonar(TEMAS);
  const duplicada = {
    nombre: 'Duplicada',
    url: 'https://duplicada.example',
    frase: 'Sirve para ordenar fotos con una frase sencilla y sin complicaciones.',
    fuente: 'https://duplicada.example',
    cita: 'A simple tool to sort photos with one sentence',
    alta: '2026-12-01',
    comprobado: '2026-12-01',
  };
  actual[0].herramientas.push({ ...duplicada });
  actual[1].herramientas.push({ ...duplicada });
  const estado = {
    ...ESTADO_VACIO,
    altas: [{ dominio: 'vieja.example', nombre: 'Vieja', tema: 'otras', fecha: '2026-12-01' }],
  };
  const raiz = await prepararDespensero('propuesta-invalida', {
    tematicas: actual,
    estado,
    entradas: [FLEETLAYER_BUENO],
  });
  const ejecucion = ejecutarDespensero(raiz);
  assert.equal(ejecucion.status, 1, `${ejecucion.stdout}\n${ejecucion.stderr}`);

  const despues = await leerJson(path.join(raiz, 'agentes', 'despensero', 'estado', 'estado.json'));
  assert.deepEqual(despues.altas, estado.altas);

  const registro = await leerJson(path.join(raiz, 'agentes', 'registro', 'despensero.json'));
  assert.equal(registro.estado, 'fallo');
  assert.equal(registro.propuesta.escrita, false);
  assert.match(registro.propuesta.motivo, /repetida/i);
});

await prueba('Despensero: el aviso de validación dice el nombre de la herramienta', async () => {
  const lista = clonar(TEMAS);
  lista[4].herramientas.push({ ...GOMODEL_MALO });
  const errores = erroresTematicasConNombre(
    ['programacion[0]: la frase tiene más de 20 palabras'],
    lista,
  );
  assert.deepEqual(errores, ['GoModel Prueba (programacion[0]): la frase tiene más de 20 palabras']);
});

// ---------------------------------------------------------------------------
// Redactor y RSS
// ---------------------------------------------------------------------------

const URL_RSS = 'https://blog.google/products/gemini/transcripcion-audio/';
const TEXTO_RSS = [
  'Gemini ya puede transcribir audio real dentro de la aplicación, según el anuncio de Google.',
  'La compañía explica que la función escucha voces de personas y también voces generadas por un agente.',
  'El equipo de Google cuenta que el anuncio incluye los pasos para probarlo y que la función llega primero a la app.',
].join(' ');

const CANDIDATO_RSS = {
  slug: 'gemini',
  nombre: 'Gemini',
  empresa: 'Google',
  tipo: 'funcion-nueva',
  titulo: 'Gemini transcribe audio real en su aplicación',
  urls: [URL_RSS],
  textoFuente: TEXTO_RSS,
  origen: 'rss',
};

function salidaRedactor(extra = {}) {
  return {
    titulo: 'Gemini aprende a transcribir audio real',
    resumen: 'Gemini suma una función para pasar a texto voces reales y voces de agente.',
    tipo: 'funcion-nueva',
    entradilla:
      'Gemini incorpora la transcripción de audio real dentro de su aplicación. La novedad también alcanza a las voces que genera un agente.',
    parrafos: [
      'El anuncio cuenta que la herramienta escucha una conversación y la convierte en texto. La compañía dice que funciona con voces de personas y con voces sintéticas.',
      'Google presenta la función dentro de la app de Gemini. El equipo explica que los detalles completos aparecen en el anuncio oficial enlazado al final.',
    ],
    que_cambia:
      'Ahora puedes pasar una conversación a texto sin usar otro programa. Por ejemplo, grabas una reunión y la app te devuelve el contenido escrito.',
    como_probarlo:
      'Los pasos para probarlo están en el anuncio oficial, enlazado abajo. Si no lo ves aún, mira su ayuda.',
    lo_que_no_se_sabe: '',
    para_quien:
      'Es para todos: sirve si empiezas y si ya usas la app a diario. Lo agradecerás cuando tengas que repasar una conversación.',
    como_encaja: '',
    citas: [
      {
        dato: 'qué permite la función',
        fuente: URL_RSS,
        cita: 'Gemini ya puede transcribir audio real dentro de la aplicación',
      },
    ],
    ...extra,
  };
}

const COMO_PROBARLO_VIEJO =
  'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.';

await prueba('Redactor RSS: no se puede decir que la compañía no ha explicado cómo probarlo', async () => {
  const validado = validarSalida({
    salida: salidaRedactor({ como_probarlo: COMO_PROBARLO_VIEJO }),
    candidato: CANDIDATO_RSS,
    hoy: HOY,
  });
  assert.equal(validado.ok, false);
  assert.ok(
    (validado.errores ?? []).some((e) => /extracto RSS/i.test(e)),
    (validado.errores ?? []).join('; '),
  );
});

await prueba('Redactor GitHub: la misma frase de «Cómo probarlo» sí pasa', async () => {
  const candidato = { ...CANDIDATO_RSS, origen: 'github' };
  const validado = validarSalida({
    salida: salidaRedactor({ como_probarlo: COMO_PROBARLO_VIEJO }),
    candidato,
    hoy: HOY,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
});

await prueba('Redactor RSS con ayuda oficial: se comporta como una fuente completa', async () => {
  const candidato = {
    ...CANDIDATO_RSS,
    fuentesAyuda: [{ url: 'https://support.google.com/gemini/answer/1', texto: 'Pasos de la ayuda oficial.' }],
  };
  const validado = validarSalida({
    salida: salidaRedactor({ como_probarlo: COMO_PROBARLO_VIEJO }),
    candidato,
    hoy: HOY,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  const usuario = construirUsuario(candidato, HOY);
  assert.doesNotMatch(usuario, /extracto del RSS/i);
});

await prueba('Redactor RSS: «Lo que no se sabe todavía» se devuelve vacío', async () => {
  const texto = 'Google no ha contado cuándo estará lista para todos. Tampoco ha detallado si llegará a la versión web.';
  const validado = validarSalida({
    salida: salidaRedactor({ lo_que_no_se_sabe: texto }),
    candidato: CANDIDATO_RSS,
    hoy: HOY,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.equal(validado.lo_que_no_se_sabe, '');
  assert.ok(!validado.texto.includes('## Lo que no se sabe todavía'));
});

await prueba('Redactor GitHub: «Lo que no se sabe todavía» sigue como antes', async () => {
  const texto = 'Google no ha contado cuándo estará lista para todos. Tampoco ha detallado si llegará a la versión web.';
  const validado = validarSalida({
    salida: salidaRedactor({ lo_que_no_se_sabe: texto }),
    candidato: { ...CANDIDATO_RSS, origen: 'github' },
    hoy: HOY,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.equal(validado.lo_que_no_se_sabe, texto);
  assert.ok(validado.texto.includes('## Lo que no se sabe todavía'));
});

await prueba('Redactor RSS: el prompt avisa de que el texto es un extracto', async () => {
  const usuario = construirUsuario(CANDIDATO_RSS, HOY);
  assert.match(usuario, /extracto del RSS/i);
  assert.match(usuario, /no digas que la compañía no lo ha explicado/i);
});

// ---------------------------------------------------------------------------
// Estilo: una sola muletilla
// ---------------------------------------------------------------------------

await prueba('Estilo: una sola muletilla hace que el Revisor rechace la novedad', async () => {
  const cuerpo = [
    'Se trata de una novedad que cambia la forma de trabajar con imágenes en la aplicación. La herramienta permite aplicar estilos ya preparados sin escribir una descripción larga.',
    'El anuncio explica que la edición se hace con un toque y que el resto de la imagen se mantiene igual. También cuenta que la función llega primero a la app.',
    '## Qué cambia para ti',
    'Ahora puedes dar un estilo preparado a una imagen y cambiar solo el fondo. Por ejemplo, preparas la portada de un trabajo y ajustas el fondo sin rehacer el texto.',
    '## Cómo probarlo',
    'Los pasos para probarlo están en el anuncio oficial, enlazado abajo. Si no lo ves aún, mira su ayuda.',
    '## Para quién es',
    'Es para todos: sirve si empiezas y si ya diseñas a menudo. Lo agradecerás cuando quieras un resultado rápido con un estilo concreto.',
  ].join('\n\n');
  const formato = validarFormato({
    datos: {
      titulo: 'Una novedad de prueba para el control de muletillas',
      resumen: 'Un resumen de prueba que sirve para comprobar el control de una sola muletilla.',
      fecha: HOY,
      tipo: 'funcion-nueva',
      ia: 'gemini',
      fuentes: [URL_RSS],
    },
    cuerpo,
    hoy: HOY,
  });
  assert.equal(muletillasEn('Se trata de algo.').length, 1);
  assert.ok(motivoEstilo('Se trata de algo.'));
  assert.ok(
    formato.errores.some((e) => /muletillas/i.test(e)),
    formato.errores.join('; '),
  );
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
