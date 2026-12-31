import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ejecutarTrucosGente } from '../redactor/lib/trucos-gente.mjs';
import { revisarTrucosGenteArchivo } from '../revisor/lib/trucos-gente.mjs';
import { publicarTrucosGente } from '../publicador/lib/trucos-gente.mjs';
import { ejecutarMontajes } from '../redactor/lib/montajes.mjs';
import { revisarMontajesArchivo } from '../revisor/lib/montajes.mjs';
import { publicarMontajes } from '../publicador/lib/montajes.mjs';
import { ejecutarComplementos } from '../redactor/lib/complementos.mjs';
import { revisarComplementosArchivo } from '../revisor/lib/complementos.mjs';
import { publicarComplementos, repasarComplementos } from '../publicador/lib/complementos.mjs';
import {
  comprobarRepoGitHub,
  esDeLas10Companias,
  licenciaLibre,
  pideClaveObligatoria,
  secuenciaCopiada,
  validarComplemento,
  validarMontaje,
} from '../comun/lo-que-se-cuece.mjs';
import {
  CSV_WEB,
  esPromptDeImagen,
  motivoDescarte,
  permiteOtroDeImagen,
} from '../comun/prompts-chat.mjs';
import { hoyMadrid, leerJson, sumarDias } from '../comun/util.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-lo-que-se-cuece');
const HOY = hoyMadrid();
const AYER = sumarDias(HOY, -1);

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

async function escribirTexto(ruta, texto) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, texto, 'utf8');
}

async function prepararRaiz(nombre) {
  const raiz = path.join(TEMP, nombre);
  await rm(raiz, { recursive: true, force: true });
  await mkdir(raiz, { recursive: true });
  return raiz;
}

function redFalsa(manejadores) {
  return async (url) => {
    for (const [patron, respuesta] of manejadores) {
      const coincide =
        typeof patron === 'function'
          ? patron(String(url)) === true
          : typeof patron === 'string'
            ? String(url).includes(patron)
            : patron.test(String(url));
      if (!coincide) continue;
      if (typeof respuesta === 'function') return respuesta(url);
      if (typeof respuesta === 'string') return { ok: true, estado: 200, texto: respuesta, url };
      if (respuesta && typeof respuesta === 'object' && 'ok' in respuesta) return { ...respuesta, url };
      return { ok: true, estado: 200, texto: JSON.stringify(respuesta), url };
    }
    return { ok: false, estado: 404, motivo: `no simulado: ${url}`, texto: '', url };
  };
}

function deepseekFalso(ficha) {
  return async ({ sistema }) => {
    if (/rechazar/i.test(String(sistema ?? ''))) return { json: { rechazar: false, motivo: '' } };
    return { json: ficha };
  };
}

function conClave(fn) {
  return async () => {
    const antes = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'prueba';
    try {
      await fn();
    } finally {
      if (antes === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = antes;
    }
  };
}

const README_CC0 = `# Awesome ChatGPT Prompts

El código va con licencia MIT. Los prompts y sus datos (prompts.csv, PROMPTS.md)
están dedicados al dominio público bajo CC0 1.0 Universal. The prompts are
dedicated to the public domain under CC0 1.0 Universal.`;

const CSV_TEXTO =
  'act,prompt\n' +
  '"Write a letter","Write a polite letter to [person] asking for [thing] with a calm and friendly tone and no pressure."\n';

const CSV_SOLO_MALOS =
  'act,prompt\n' +
  '"Weekend DIY Project Planner (YAML)","role: Weekend DIY Project Planner\\ngoal: Turn one home DIY project into a realistic two-day plan.\\noutput_format: { materials: [string], schedule: [string] }"\n' +
  '"Blue Alley at Sunrise","A blue-washed stepped alley at sunrise, photographed as a tilt-shift miniature. Photoreal travel photography, wide landscape 16:9. No people, no text."\n';

const CSV_PROGRAMACION =
  'act,prompt\n' +
  '"Python Script Helper","Write a Python script that reads a spreadsheet, cleans the rows and prints a short summary of the errors it finds."\n';

const TRUCO_SALIDA = {
  descartar: false,
  titulo: 'Escribe una carta difícil con calma',
  para_que: 'Sirve para pedir algo incómodo por escrito sin sonar brusco.',
  prompt:
    'Escribe una carta a [persona] para pedir [cosa] con un tono amable y claro, sin sonar exigente ni con prisa.',
  como_usarlo: 'Copia el prompt, cambia lo que va entre corchetes y pégalo en tu IA.',
};

const TRUCO_COMPLETO = {
  fecha: HOY,
  titulo: TRUCO_SALIDA.titulo,
  para_que: TRUCO_SALIDA.para_que,
  prompt: TRUCO_SALIDA.prompt,
  como_usarlo: TRUCO_SALIDA.como_usarlo,
  autor: null,
  url_original: CSV_WEB,
  licencia: 'dominio público (CC0 1.0 Universal)',
  original: {
    act: 'Write a letter',
    prompt: 'Write a polite letter to [person] asking for [thing] with a calm and friendly tone and no pressure.',
  },
};

const HIT_VALIDO = {
  objectID: '1001',
  title: 'Show HN: I made an AI helper that turns messy notes into a weekly plan',
  story_text:
    'It reads my notes and writes a simple weekly plan with the things I should do each day. I use it with my own AI assistant and it saves me time.',
  url: 'https://example.com/notes-helper',
  points: 120,
  created_at: `${AYER}T10:00:00Z`,
};

const MONTAJE_SALIDA = {
  descartar: false,
  titulo: 'Un ayudante que convierte notas en un plan semanal',
  que_es: 'Lee tus notas y las ordena en un plan sencillo con lo que toca cada día.',
  por_que_mola: 'Te ahorra pensar qué hacer primero y deja las tareas repartidas por días.',
  idea_para_ti: 'Pídele a tu IA que lea tus notas y te devuelva un plan corto para la semana.',
};

const REPO_SEARCH = {
  name: 'ai-notes',
  owner: { login: 'someone' },
  description: 'An AI helper that turns messy notes into a clean summary.',
  html_url: 'https://github.com/someone/ai-notes',
  stargazers_count: 520,
  pushed_at: `${AYER}T08:00:00Z`,
  archived: false,
  license: { spdx_id: 'MIT' },
  topics: ['ai', 'notes', 'chrome-extension'],
};

const REPO_DETALLE = {
  name: 'ai-notes',
  owner: { login: 'someone' },
  full_name: 'someone/ai-notes',
  description: REPO_SEARCH.description,
  archived: false,
  stargazers_count: 520,
  pushed_at: `${AYER}T08:00:00Z`,
  created_at: '2026-01-01T00:00:00Z',
  license: { spdx_id: 'MIT' },
  html_url: REPO_SEARCH.html_url,
};

const README_OK = `# AI Notes

AI Notes is a small browser extension that turns messy notes into a clean summary.
It works with your own local model through Ollama, so you can keep everything on your computer.
You can load it by hand in the extensions page.`;

const COMPLEMENTO_SALIDA = {
  descartar: false,
  nombre: 'AI Notes',
  donde: 'navegador',
  que_hace: 'Convierte tus notas desordenadas en un resumen limpio sin salir del navegador.',
  para_quien: 'Para quien toma notas rápidas y luego no las entiende.',
  ojo: 'Se instala a mano y necesita un modelo en tu ordenador para funcionar sin conexión.',
  nivel: 'facil',
};

const TRUCO_PROGRAMACION_SALIDA = {
  descartar: false,
  titulo: 'Limpia una hoja de cálculo con un script',
  para_que: 'Sirve para ordenar datos y ver los errores sin hacerlo a mano.',
  prompt:
    'Escribe un script que lea una hoja de cálculo, limpie las filas y muestre un resumen corto de los errores que encuentre.',
  como_usarlo: 'Copia el prompt, cambia lo que va entre corchetes y pégalo en tu IA.',
  nivel: 'avanzado',
};

const REPO_TERMINAL = {
  ...REPO_SEARCH,
  name: 'ai-term',
  description: 'An AI terminal helper that summarizes long logs in plain words.',
  html_url: 'https://github.com/someone/ai-term',
};

const REPO_TERMINAL_DETALLE = {
  ...REPO_DETALLE,
  name: 'ai-term',
  full_name: 'someone/ai-term',
  description: REPO_TERMINAL.description,
  html_url: REPO_TERMINAL.html_url,
};

function redTrucos({ readme = README_CC0, csv = CSV_TEXTO } = {}) {
  return redFalsa([
    ['/readme', { ok: true, texto: readme }],
    ['prompts.csv', { ok: true, texto: csv }],
  ]);
}

function redMontajes(hits, item = HIT_VALIDO) {
  return redFalsa([
    [
      (url) => String(url).includes('search_by_date'),
      { ok: true, texto: JSON.stringify({ hits }) },
    ],
    [
      (url) => String(url).includes('/api/v1/items/'),
      { ok: true, texto: JSON.stringify(item) },
    ],
  ]);
}

function redComplementos({ repo = REPO_SEARCH, detalle = REPO_DETALLE, readme = README_OK } = {}) {
  return redFalsa([
    [(url) => String(url).includes('/license'), { ok: true, texto: JSON.stringify({ license: { spdx_id: repo.license?.spdx_id ?? 'MIT' } }) }],
    [(url) => String(url).includes('/readme'), { ok: true, texto: readme }],
    [(url) => String(url).includes('/search/repositories'), { ok: true, texto: JSON.stringify({ items: [repo] }) }],
    [(url) => String(url).includes('/repos/'), { ok: true, texto: JSON.stringify(detalle) }],
  ]);
}

// ---------------------------------------------------------------------------
// PARTE 1 — Trucos de la gente
// ---------------------------------------------------------------------------

await prueba('Trucos: la cadena completa publica el truco y lo marca como publicado', conClave(async () => {
  const raiz = await prepararRaiz('trucos-cadena');
  const red = redTrucos();
  const ds = deepseekFalso(TRUCO_SALIDA);

  const propuesta = await ejecutarTrucosGente({ raiz, hoy: HOY, pedirImpl: red, preguntarImpl: ds });
  assert.equal(propuesta.estado, 'ok');
  const borrador = await leerJson(path.join(raiz, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json'), null);
  assert.ok(borrador, propuesta.texto);

  const revision = await revisarTrucosGenteArchivo({ raiz, hoy: HOY, pedirImpl: red, preguntarImpl: ds });
  assert.equal(revision.estado, 'aprobado', (revision.motivos ?? []).join('; '));
  assert.equal(revision.comprobacion.sin_repetir, true);

  const publicacion = await publicarTrucosGente({
    raiz,
    hoy: HOY,
    buildImpl: () => ({ ok: true }),
    actualizarPanel: false,
  });
  assert.equal(publicacion.registro.publicado, true, publicacion.registro.resumen);

  const datos = await leerJson(path.join(raiz, 'data', 'trucos-gente.json'), null);
  assert.equal(datos.length, 1);
  assert.equal(datos[0].titulo, TRUCO_SALIDA.titulo);

  const usados = await leerJson(path.join(raiz, 'agentes', 'redactor', 'estado', 'trucos-gente-usados.json'), null);
  assert.ok(usados.usados.some((u) => u.estado === 'publicado'), JSON.stringify(usados.usados));
}));

await prueba('Trucos: un truco ya publicado se rechaza', async () => {
  const raiz = await prepararRaiz('trucos-repetido');
  await escribir(path.join(raiz, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json'), TRUCO_COMPLETO);
  await escribir(path.join(raiz, 'data', 'trucos-gente.json'), [{
    fecha: AYER,
    titulo: TRUCO_COMPLETO.titulo,
    para_que: TRUCO_COMPLETO.para_que,
    prompt: TRUCO_COMPLETO.prompt,
    como_usarlo: TRUCO_COMPLETO.como_usarlo,
    nombre_original: TRUCO_COMPLETO.original.act,
    url_original: CSV_WEB,
    licencia: TRUCO_COMPLETO.licencia,
  }]);
  const revision = await revisarTrucosGenteArchivo({ raiz, hoy: HOY, pedirImpl: redTrucos() });
  assert.equal(revision.estado, 'rechazado');
  assert.ok(/repetir|repite|publicad/i.test((revision.motivos ?? []).join(' ')), (revision.motivos ?? []).join('; '));
});

await prueba('Trucos: se descarta YAML; uno técnico ya no se descarta; la imagen espera su turno', conClave(async () => {
  const yaml = motivoDescarte({
    act: 'Weekend DIY Project Planner (YAML)',
    prompt: 'role: planner\ntask: plan the weekend\noutput_format: { materials: [string] }',
  });
  assert.ok(yaml);
  const tecnico = motivoDescarte({
    act: 'Electrical Drawing to I/O List',
    prompt: 'Act as a controls technician and write a script to organize the I/O list in a spreadsheet.',
  });
  assert.equal(tecnico, null);
  assert.equal(permiteOtroDeImagen([]), false);
  assert.equal(permiteOtroDeImagen([{ prompt: 'texto uno' }, { prompt: 'texto dos' }]), true);
  assert.equal(
    permiteOtroDeImagen([
      { prompt: 'texto uno' },
      { prompt: 'texto dos' },
      { prompt: 'Una fotografía fotorrealista', nombre_original: 'Blue Alley' },
    ]),
    false,
  );
  assert.equal(esPromptDeImagen({ prompt: 'Una fotografía fotorrealista de una calle' }), true);

  const raiz = await prepararRaiz('trucos-solo-malos');
  const salida = await ejecutarTrucosGente({
    raiz,
    hoy: HOY,
    pedirImpl: redTrucos({ csv: CSV_SOLO_MALOS }),
    preguntarImpl: deepseekFalso(TRUCO_SALIDA),
  });
  assert.equal(salida.estado, 'ok');
  const propuesta = await leerJson(path.join(raiz, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json'), null);
  assert.equal(propuesta, null);
}));

await prueba('Trucos: un prompt de programación entra y se publica con nivel avanzado', conClave(async () => {
  const raiz = await prepararRaiz('trucos-programacion');
  const salida = await ejecutarTrucosGente({
    raiz,
    hoy: HOY,
    pedirImpl: redTrucos({ csv: CSV_PROGRAMACION }),
    preguntarImpl: deepseekFalso(TRUCO_PROGRAMACION_SALIDA),
  });
  assert.equal(salida.estado, 'ok', salida.texto);
  const propuesta = await leerJson(path.join(raiz, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json'), null);
  assert.ok(propuesta, salida.texto);
  assert.equal(propuesta.nivel, 'avanzado');
  assert.equal(propuesta.original.act, 'Python Script Helper');
}));

await prueba('Trucos: un prompt médico y otro que imita a una persona real siguen fuera', () => {
  assert.ok(motivoDescarte({
    act: 'Doctor',
    prompt: 'Diagnose my symptoms and prescribe medication for my illness.',
  }));
  assert.ok(motivoDescarte({
    act: 'Fake celebrity',
    prompt: 'Actúa como una celebridad real y responde como si fueras Elon Musk en una entrevista.',
  }));
});

// ---------------------------------------------------------------------------
// PARTE 2 — Lo que monta la gente
// ---------------------------------------------------------------------------

await prueba('Montajes: un «Show HN» de IA válido entra, se revisa y se publica', conClave(async () => {
  const raiz = await prepararRaiz('montajes-cadena');
  await escribir(path.join(raiz, 'agentes', 'redactor', 'montajes', 'fuentes.json'), {
    endpoint_busqueda: 'https://hn.algolia.com/api/v1/search_by_date',
    dias: 14,
    puntos_minimos: 20,
    max_candidatos: 100,
  });
  const red = redMontajes([HIT_VALIDO]);
  const ds = deepseekFalso(MONTAJE_SALIDA);

  const propuesta = await ejecutarMontajes({ raiz, hoy: HOY, pedirImpl: red, preguntarImpl: ds });
  assert.equal(propuesta.estado, 'ok');
  const borrador = await leerJson(path.join(raiz, 'agentes', 'borradores', 'montajes', 'propuesta.json'), null);
  assert.ok(borrador, propuesta.texto);
  assert.equal(borrador.hilo_hn, 'https://news.ycombinator.com/item?id=1001');
  assert.equal(borrador.repo, null, 'un enlace que no es GitHub no se guarda');

  const revision = await revisarMontajesArchivo({ raiz, hoy: HOY, pedirImpl: red, preguntarImpl: ds });
  assert.equal(revision.estado, 'aprobado', (revision.motivos ?? []).join('; '));

  const publicacion = await publicarMontajes({
    raiz,
    hoy: HOY,
    buildImpl: () => ({ ok: true }),
    actualizarPanel: false,
  });
  assert.equal(publicacion.registro.publicado, true, publicacion.registro.resumen);
  const datos = await leerJson(path.join(raiz, 'data', 'montajes.json'), null);
  assert.equal(datos.length, 1);
  assert.equal(datos[0].repo, null);
  assert.equal(datos[0].titulo, MONTAJE_SALIDA.titulo);
}));

await prueba('Montajes: cripto y precios siguen fuera', conClave(async () => {
  const casos = [
    {
      nombre: 'cripto',
      hit: {
        ...HIT_VALIDO,
        objectID: '2001',
        title: 'Show HN: AI crypto trading bot that finds the best coins',
        story_text: 'My AI bot watches the market and trades crypto for me every day.',
      },
    },
    {
      nombre: 'precios',
      hit: {
        ...HIT_VALIDO,
        objectID: '2003',
        title: 'Show HN: My AI note app costs 20 USD per month',
        story_text: 'It uses AI to sort notes and it costs 20 USD per month for every user.',
      },
    },
  ];

  for (const caso of casos) {
    const raiz = await prepararRaiz(`montajes-${caso.nombre}`);
    const salida = await ejecutarMontajes({
      raiz,
      hoy: HOY,
      pedirImpl: redMontajes([caso.hit], caso.hit),
      preguntarImpl: deepseekFalso(MONTAJE_SALIDA),
    });
    assert.equal(salida.registro.propuesta, null, `${caso.nombre} no debería entrar`);
    const propuesta = await leerJson(path.join(raiz, 'agentes', 'borradores', 'montajes', 'propuesta.json'), null);
    assert.equal(propuesta, null, caso.nombre);
  }
}));

await prueba('Montajes: uno técnico de programadores entra con nivel avanzado', conClave(async () => {
  const hit = {
    ...HIT_VALIDO,
    objectID: '2002',
    title: 'Show HN: An AI SDK for developers to build agents',
    story_text: 'A small SDK and framework so developers can plug an LLM into any backend.',
  };
  const raiz = await prepararRaiz('montajes-programadores');
  const salida = await ejecutarMontajes({
    raiz,
    hoy: HOY,
    pedirImpl: redMontajes([hit], hit),
    preguntarImpl: deepseekFalso(MONTAJE_SALIDA),
  });
  assert.equal(salida.estado, 'ok', salida.texto);
  const propuesta = await leerJson(path.join(raiz, 'agentes', 'borradores', 'montajes', 'propuesta.json'), null);
  assert.ok(propuesta, salida.texto);
  assert.equal(propuesta.nivel, 'avanzado');
}));

await prueba('Montajes: copiar 8 palabras seguidas del original se rechaza', async () => {
  const item = {
    id: '3001',
    titulo: 'Show HN: An AI helper',
    texto:
      'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima',
    enlace: '',
    puntos: 100,
    fecha: AYER,
  };
  const copia = {
    titulo: 'Un ayudante de IA para ordenar notas',
    que_es: 'alpha bravo charlie delta echo foxtrot golf hotel india y algo más para llegar a la frase.',
    por_que_mola: 'Te ahorra pensar qué hacer primero y deja las tareas repartidas por días.',
    idea_para_ti: 'Pídele a tu IA que lea tus notas y te devuelva un plan corto para la semana.',
  };
  assert.ok(secuenciaCopiada(item.texto, copia.que_es, 8));
  const validado = validarMontaje({ salida: copia, item, repo: null, hoy: HOY });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /copia/i.test(e)), (validado.errores ?? []).join('; '));
});

await prueba('Montajes: no se repite el mismo hilo', conClave(async () => {
  const raiz = await prepararRaiz('montajes-repetido');
  await escribir(path.join(raiz, 'agentes', 'redactor', 'estado', 'montajes-usados.json'), {
    version: 1,
    usados: [{
      hilo_hn: 'https://news.ycombinator.com/item?id=1001',
      enlace: HIT_VALIDO.url,
      titulo: HIT_VALIDO.title,
      fecha: AYER,
      estado: 'publicado',
    }],
  });
  const salida = await ejecutarMontajes({
    raiz,
    hoy: HOY,
    pedirImpl: redMontajes([HIT_VALIDO]),
    preguntarImpl: deepseekFalso(MONTAJE_SALIDA),
  });
  assert.equal(salida.registro.propuesta, null);
}));

// ---------------------------------------------------------------------------
// PARTE 3 — Complementos
// ---------------------------------------------------------------------------

await prueba('Complementos: la cadena completa publica y el repaso quita un archivado', conClave(async () => {
  const raiz = await prepararRaiz('complementos-cadena');
  await escribir(path.join(raiz, 'agentes', 'redactor', 'complementos', 'fuentes.json'), {
    endpoint_busqueda: 'https://api.github.com/search/repositories',
    estrellas_minimas: 200,
    dias_cambios: 90,
    busquedas: ['topic:chrome-extension IA'],
  });
  const red = redComplementos();
  const ds = deepseekFalso(COMPLEMENTO_SALIDA);

  const propuesta = await ejecutarComplementos({ raiz, hoy: HOY, pedirImpl: red, preguntarImpl: ds });
  assert.equal(propuesta.estado, 'ok');
  const borrador = await leerJson(path.join(raiz, 'agentes', 'borradores', 'complementos', 'propuesta.json'), null);
  assert.ok(borrador, propuesta.texto);
  assert.equal(borrador.repo, REPO_SEARCH.html_url);

  const revision = await revisarComplementosArchivo({ raiz, hoy: HOY, pedirImpl: red, preguntarImpl: ds });
  assert.equal(revision.estado, 'aprobado', (revision.motivos ?? []).join('; '));

  const publicacion = await publicarComplementos({
    raiz,
    hoy: HOY,
    pedirImpl: red,
    buildImpl: () => ({ ok: true }),
    actualizarPanel: false,
  });
  assert.equal(publicacion.registro.publicado, true, publicacion.registro.resumen);
  const datos = await leerJson(path.join(raiz, 'data', 'complementos.json'), null);
  assert.equal(datos.length, 1);
  assert.equal(datos[0].licencia, 'MIT');

  const repaso = await repasarComplementos({
    datos: [
      { ...datos[0], comprobado: sumarDias(HOY, -40) },
      {
        fecha: '2026-01-01',
        nombre: 'Old Notes',
        donde: 'navegador',
        que_hace: 'Una cosa vieja para probar el repaso.',
        para_quien: 'Para probar el repaso.',
        ojo: 'Es solo una prueba del repaso.',
        repo: 'https://github.com/someone/old-notes',
        licencia: 'MIT',
        estrellas: 300,
        ultimo_cambio: '2026-01-01',
        comprobado: sumarDias(HOY, -40),
        fuente: 'GitHub',
      },
    ],
    hoy: HOY,
    pedirImpl: redFalsa([
      [(url) => String(url).includes('/old-notes/license'), { ok: true, texto: JSON.stringify({ license: { spdx_id: 'MIT' } }) }],
      [(url) => String(url).includes('/old-notes/readme'), { ok: true, texto: README_OK }],
      [(url) => String(url).includes('/old-notes'), { ok: true, texto: JSON.stringify({ ...REPO_DETALLE, name: 'old-notes', full_name: 'someone/old-notes', archived: true, html_url: 'https://github.com/someone/old-notes', pushed_at: '2026-01-01T00:00:00Z' }) }],
      [(url) => String(url).includes('/license'), { ok: true, texto: JSON.stringify({ license: { spdx_id: 'MIT' } }) }],
      [(url) => String(url).includes('/readme'), { ok: true, texto: README_OK }],
      [(url) => String(url).includes('/repos/someone/ai-notes'), { ok: true, texto: JSON.stringify(REPO_DETALLE) }],
    ]),
  });
  assert.equal(repaso.bajas.length, 1, JSON.stringify(repaso.bajas));
  assert.ok(/archivado/i.test(repaso.bajas[0].motivo), repaso.bajas[0].motivo);
  assert.equal(repaso.datos.length, 1);
  assert.equal(repaso.datos[0].comprobado, HOY);
}));

await prueba('Complementos: sin licencia libre no entra', conClave(async () => {
  assert.equal(licenciaLibre('NOASSERTION'), false);
  assert.equal(licenciaLibre('MIT'), true);
  const raiz = await prepararRaiz('complementos-sin-licencia');
  const repo = { ...REPO_SEARCH, license: { spdx_id: 'NOASSERTION' } };
  const salida = await ejecutarComplementos({
    raiz,
    hoy: HOY,
    pedirImpl: redComplementos({ repo }),
    preguntarImpl: deepseekFalso(COMPLEMENTO_SALIDA),
  });
  assert.equal(salida.registro.propuesta, null);
  assert.equal(await leerJson(path.join(raiz, 'agentes', 'borradores', 'complementos', 'propuesta.json'), null), null);
}));

await prueba('Complementos: archivado no entra', conClave(async () => {
  const raiz = await prepararRaiz('complementos-archivado');
  const repo = { ...REPO_SEARCH, archived: true };
  const salida = await ejecutarComplementos({
    raiz,
    hoy: HOY,
    pedirImpl: redComplementos({ repo }),
    preguntarImpl: deepseekFalso(COMPLEMENTO_SALIDA),
  });
  assert.equal(salida.registro.propuesta, null);
}));

await prueba('Complementos: si pide clave obligatoria no entra', conClave(async () => {
  assert.equal(pideClaveObligatoria('You need an API key to use this extension. Create your key first.'), true);
  assert.equal(pideClaveObligatoria('It works with Ollama and a local model; no api key required.'), false);
  const raiz = await prepararRaiz('complementos-clave');
  const salida = await ejecutarComplementos({
    raiz,
    hoy: HOY,
    pedirImpl: redComplementos({ readme: 'You need an API key to use this extension. Create your key first.' }),
    preguntarImpl: deepseekFalso(COMPLEMENTO_SALIDA),
  });
  assert.equal(salida.registro.propuesta, null);
}));

await prueba('Complementos: uno de las 10 compañías no entra', conClave(async () => {
  assert.equal(esDeLas10Companias({ owner: 'openai', repo: 'x' }), true);
  assert.equal(esDeLas10Companias({ owner: 'someone', repo: 'ai-notes' }), false);
  const raiz = await prepararRaiz('complementos-10');
  const repo = { ...REPO_SEARCH, owner: { login: 'openai' } };
  const salida = await ejecutarComplementos({
    raiz,
    hoy: HOY,
    pedirImpl: redComplementos({ repo, detalle: { ...REPO_DETALLE, owner: { login: 'openai' }, full_name: 'openai/ai-notes', html_url: 'https://github.com/openai/ai-notes' } }),
    preguntarImpl: deepseekFalso(COMPLEMENTO_SALIDA),
  });
  assert.equal(salida.registro.propuesta, null);
}));

await prueba('Complementos: uno de terminal entra con nivel avanzado', conClave(async () => {
  const raiz = await prepararRaiz('complementos-terminal');
  const salida = await ejecutarComplementos({
    raiz,
    hoy: HOY,
    pedirImpl: redComplementos({ repo: REPO_TERMINAL, detalle: REPO_TERMINAL_DETALLE }),
    preguntarImpl: deepseekFalso(COMPLEMENTO_SALIDA),
  });
  assert.equal(salida.estado, 'ok', salida.texto);
  const borrador = await leerJson(path.join(raiz, 'agentes', 'borradores', 'complementos', 'propuesta.json'), null);
  assert.ok(borrador, salida.texto);
  assert.equal(borrador.nivel, 'avanzado');
}));

await prueba('GitHub: el README llega aunque la respuesta venga como buffer', async () => {
  const red = redFalsa([
    [(url) => String(url).includes('/readme'), { ok: true, buffer: Buffer.from(README_OK) }],
    [(url) => String(url).includes('/license'), { ok: true, texto: JSON.stringify({ license: { spdx_id: 'MIT' } }) }],
    [(url) => String(url).includes('/repos/'), { ok: true, texto: JSON.stringify(REPO_DETALLE) }],
  ]);
  const detalle = await comprobarRepoGitHub({ owner: 'someone', repo: 'ai-notes', pedirImpl: red });
  assert.equal(detalle.ok, true, detalle.motivo);
  assert.equal(detalle.readme, README_OK);
});

await prueba('Complementos: la ficha inventada se rechaza', async () => {
  const inventada = {
    ...COMPLEMENTO_SALIDA,
    ojo: 'Es la mejor extensión del mundo y gana dinero sola cada día.',
  };
  const validado = validarComplemento({
    salida: inventada,
    repo: { ...REPO_DETALLE, url: REPO_SEARCH.html_url },
    readme: README_OK,
    hoy: HOY,
  });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /dinero|promete/i.test(e)), (validado.errores ?? []).join('; '));
});

// ---------------------------------------------------------------------------
// Vigilante
// ---------------------------------------------------------------------------

await prueba('Vigilante: avisa tras 3 días sin publicar en una sección', async () => {
  const raiz = await prepararRaiz('vigilante-cuece');
  const diarios = ['explorador', 'verificador', 'archivista', 'redactor', 'revisor', 'publicador'];
  await escribir(
    path.join(raiz, 'control', 'agentes.json'),
    diarios.map((id) => ({ id, nombre: id, estado: 'ok', ultima: `${HOY}T06:00`, resumen: 'ok' })),
  );
  for (const id of diarios) {
    await escribir(path.join(raiz, 'agentes', 'registro', `${id}.json`), {
      agente: id,
      fecha_dia: HOY,
      estado: 'ok',
      publicados: [],
      trucos: { publicados: [] },
    });
  }
  await escribir(path.join(raiz, 'data', 'trucos-gente.json'), [{
    fecha: sumarDias(HOY, -3),
    titulo: 'Un truco de prueba',
    para_que: 'Para probar el aviso del vigilante.',
    como_usarlo: 'Se copia y se pega en la IA.',
  }]);
  await escribir(path.join(raiz, 'data', 'montajes.json'), []);
  await escribir(path.join(raiz, 'data', 'complementos.json'), []);

  const r = spawnSync(process.execPath, [path.join(RAIZ, 'agentes', 'vigilante', 'index.mjs')], {
    cwd: RAIZ,
    env: { ...process.env, TOKENTAPAS_RAIZ: raiz },
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.equal(r.status, 0, `${(r.stdout ?? '').slice(-800)}\n${(r.stderr ?? '').slice(-800)}`);

  const vigilante = await leerJson(path.join(raiz, 'control', 'vigilante.json'), null);
  assert.ok(vigilante);
  const aviso = (vigilante.avisos ?? []).find(
    (a) => a.tipo === 'sin-publicar' && /3 días/.test(a.texto) && /Trucos de la gente/.test(a.texto),
  );
  assert.ok(aviso, JSON.stringify(vigilante.avisos));
  assert.equal(aviso.nivel, 'urgente');
  assert.match(aviso.texto, /Trucos de la gente/);

  const panel = await leerJson(path.join(raiz, 'control', 'agentes.json'), null);
  const fila = (panel ?? []).find((x) => x.id === 'vigilante');
  assert.ok(fila);
  assert.ok(
    (fila.avisos ?? []).some((a) => a.nivel === 'ojo' && /3 días/.test(a.texto)),
    JSON.stringify(fila.avisos),
  );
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
