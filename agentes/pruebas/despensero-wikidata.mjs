import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { comprobarDominio } from '../comun/red.mjs';
import {
  comprobarWikidata,
  urlApiWikidata,
} from '../despensero/lib/comprobar.mjs';
import { proponerHerramienta } from '../despensero/lib/propuesta.mjs';
import { validarHerramienta } from '../despensero/lib/tematicas.mjs';
import {
  anadirAviso,
  debeRetirarCerrada,
  estadoVacio,
  marcarRevisionManual,
  registrarCerrada,
  resetearCierre,
} from '../despensero/lib/estado.mjs';
import { candidataParaClaude } from '../despensero/lib/candidatas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const HOY = '2026-12-07';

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

function respuestaJson(datos, { estado = 200, retryAfter = null } = {}) {
  return {
    ok: estado >= 200 && estado < 300,
    estado,
    texto: JSON.stringify(datos),
    retryAfter,
    url: '',
  };
}

function entidad({ id, es, en, descEs, descEn, p856, p31 = [], cerrada = false }) {
  const labels = {};
  if (es) labels.es = { language: 'es', value: es };
  if (en) labels.en = { language: 'en', value: en };
  const descriptions = {};
  if (descEs) descriptions.es = { language: 'es', value: descEs };
  if (descEn) descriptions.en = { language: 'en', value: descEn };
  const claims = {};
  if (p856) claims.P856 = [{ mainsnak: { datavalue: { value: p856 } } }];
  if (p31.length > 0) {
    claims.P31 = p31.map((clase) => ({ mainsnak: { datavalue: { value: { id: clase } } } }));
  }
  if (cerrada) {
    claims.P576 = [{ mainsnak: { datavalue: { value: { time: '+2026-01-01T00:00:00Z' } } } }];
  }
  return { id, labels, descriptions, claims };
}

const SUNO_WIKIDATA = entidad({
  id: 'Q123',
  es: 'Suno',
  en: 'Suno',
  descEs: 'Herramienta de inteligencia artificial que crea canciones a partir de una descripción.',
  descEn: 'AI music generator that turns ideas into songs.',
  p856: 'https://suno.com/',
});

function crearApi({ entidades = {}, porP856 = () => [], porNombre = () => [] } = {}) {
  const llamadas = [];
  const pedir = async (url, opciones = {}) => {
    llamadas.push(url);
    assert.equal(opciones.sinRobots, true, 'la API de Wikidata no depende del robots.txt de páginas');
    const u = new URL(url);
    assert.equal(u.hostname, 'www.wikidata.org');
    assert.equal(u.pathname, '/w/api.php');
    assert.equal(u.searchParams.get('format'), 'json');
    assert.equal(u.searchParams.get('maxlag'), '5');

    const action = u.searchParams.get('action');
    if (action === 'query' && u.searchParams.get('list') === 'search') {
      const ids = porP856(u.searchParams.get('srsearch') ?? '');
      return respuestaJson({ batchcomplete: '', query: { search: ids.map((id) => ({ ns: 0, title: id })) } });
    }
    if (action === 'wbsearchentities') {
      const ids = porNombre(u.searchParams.get('search') ?? '');
      return respuestaJson({
        search: ids.map((id) => ({ id, label: entidades[id]?.labels?.es?.value ?? id })),
      });
    }
    if (action === 'wbgetentities') {
      const ids = String(u.searchParams.get('ids') ?? '').split('|').filter(Boolean);
      const entities = {};
      for (const id of ids) entities[id] = entidades[id] ?? { id, missing: '' };
      return respuestaJson({ entities });
    }
    throw new Error(`Petición no simulada: ${url}`);
  };
  return { pedir, llamadas };
}

const opcionesApi = (api) => ({ pedirImpl: api.pedir, esperarImpl: async () => {} });

await prueba('Wikidata: herramienta encontrada por P856', async () => {
  const api = crearApi({
    entidades: { Q123: SUNO_WIKIDATA },
    porP856: (consulta) => (consulta.includes('suno.com') ? ['Q123'] : []),
  });
  const r = await comprobarWikidata(
    { nombre: 'Suno', url: 'https://suno.com', dominio: 'suno.com' },
    opcionesApi(api),
  );
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.qid, 'Q123');
  assert.equal(r.nombre, 'Suno');
  assert.match(r.descripcion, /canciones/i);
  assert.equal(r.p856, 'https://suno.com/');
  assert.equal(r.cerrada, false);
  assert.equal(r.fuente, 'https://www.wikidata.org/wiki/Q123');
  assert.equal(r.origen, 'P856');
  assert.ok(
    !api.llamadas.some((url) => url.includes('wbsearchentities')),
    'no debería buscar por nombre si ya lo encuentra por P856',
  );
});

await prueba('Wikidata: si la empresa y la herramienta comparten web, se queda la herramienta', async () => {
  const empresa = entidad({
    id: 'Q200',
    es: 'Suno, Inc.',
    descEs: 'developer of the Suno AI application',
    p856: 'https://suno.com',
    p31: ['Q783794'],
  });
  const herramienta = entidad({
    id: 'Q201',
    es: 'Suno AI',
    descEs: 'AI music generator',
    p856: 'https://suno.com',
    p31: ['Q189210'],
  });
  const api = crearApi({
    entidades: { Q200: empresa, Q201: herramienta },
    porP856: () => ['Q200', 'Q201'],
  });
  const r = await comprobarWikidata(
    { nombre: 'Suno', url: 'https://suno.com', dominio: 'suno.com' },
    opcionesApi(api),
  );
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.qid, 'Q201');
  assert.equal(r.nombre, 'Suno AI');
});

await prueba('Wikidata: herramienta encontrada por nombre con el dominio correcto', async () => {
  const api = crearApi({
    entidades: { Q123: SUNO_WIKIDATA },
    porNombre: (nombre) => (nombre === 'Suno' ? ['Q123'] : []),
  });
  const r = await comprobarWikidata(
    { nombre: 'Suno', url: 'https://suno.com', dominio: 'suno.com' },
    opcionesApi(api),
  );
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.qid, 'Q123');
  assert.equal(r.origen, 'nombre');
  assert.ok(api.llamadas.some((url) => url.includes('wbsearchentities')));
});

await prueba('Wikidata: homónimo con otro dominio se descarta (caso Gamma)', async () => {
  const insecto = entidad({
    id: 'Q100',
    es: 'Gamma',
    descEs: 'Género de insectos.',
    p856: 'https://insectos.example',
  });
  const ferreteria = entidad({
    id: 'Q101',
    es: 'Gamma',
    descEs: 'Ferretería de barrio.',
    p856: 'https://ferreteria.example',
  });
  const api = crearApi({
    entidades: { Q100: insecto, Q101: ferreteria },
    porNombre: (nombre) => (nombre === 'Gamma' ? ['Q100', 'Q101'] : []),
  });
  const r = await comprobarWikidata(
    { nombre: 'Gamma', url: 'https://gamma.app', dominio: 'gamma.app' },
    opcionesApi(api),
  );
  assert.equal(r.ok, false);
  assert.equal(r.sinFicha, true);
  assert.match(r.motivo, /no tienen una web oficial que coincida/i);
});

await prueba('Wikidata: sin ficha no hay alta y queda para Claude, con el aviso una sola vez', async () => {
  const api = crearApi({ porNombre: () => [] });
  const r = await comprobarWikidata(
    { nombre: 'Napkin AI', url: 'https://www.napkin.ai', dominio: 'napkin.ai' },
    opcionesApi(api),
  );
  assert.equal(r.ok, false);
  assert.equal(r.sinFicha, true);

  const candidata = candidataParaClaude(
    { nombre: 'Napkin AI', titulo: 'Napkin AI lanza sus diagramas', url: 'https://www.napkin.ai' },
    'sin Wikidata: revisión a mano de Claude',
  );
  assert.equal(candidata.motivo, 'sin Wikidata: revisión a mano de Claude');
  assert.equal(candidata.nombre, 'Napkin AI');
  assert.ok(!('frase' in candidata), 'una candidata no puede ser una ficha');

  const estado = estadoVacio();
  const primero = marcarRevisionManual(estado, {
    dominio: 'napkin.ai',
    nombre: 'Napkin AI',
    url: 'https://www.napkin.ai',
    fecha: '2026-12-07',
  });
  if (primero) {
    anadirAviso(estado, {
      nivel: 'ojo',
      texto: 'Napkin AI no está en Wikidata: la revisa Claude a mano.',
    });
  }
  const segundo = marcarRevisionManual(estado, {
    dominio: 'napkin.ai',
    nombre: 'Napkin AI',
    url: 'https://www.napkin.ai',
    fecha: '2026-12-08',
  });
  assert.equal(primero, true);
  assert.equal(segundo, false);
  assert.equal(estado.herramientas['napkin.ai'].revision_manual, true);
  assert.equal(
    estado.avisos.filter((a) => a.texto.includes('no está en Wikidata')).length,
    1,
    'el aviso tiene que salir una sola vez',
  );

  const sinDescripcion = await proponerHerramienta({
    candidato: { nombre: 'Napkin AI', url: 'https://www.napkin.ai' },
    wikidata: {
      qid: 'Q999',
      nombre: 'Napkin AI',
      descripcion: null,
      fuente: 'https://www.wikidata.org/wiki/Q999',
    },
    temas: TEMAS,
    hoy: HOY,
    preguntarImpl: async () => {
      throw new Error('DeepSeek no debería llamarse sin descripción');
    },
  });
  assert.equal(sinDescripcion.ok, false);
  assert.equal(sinDescripcion.descartado, true);
  assert.equal(sinDescripcion.herramienta, undefined);
});

await prueba('Wikidata: cerrada dos días seguidos, se retira', async () => {
  const estado = estadoVacio();
  const primero = registrarCerrada(estado, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-06',
  });
  assert.equal(primero.racha_cerrada, 1);
  assert.equal(debeRetirarCerrada(estado, 'suno.com'), false);

  registrarCerrada(estado, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-07',
  });
  assert.equal(debeRetirarCerrada(estado, 'suno.com'), true);
  assert.deepEqual(estado.herramientas['suno.com'].cerrada_fechas, ['2026-12-06', '2026-12-07']);
});

await prueba('Wikidata: un solo día cerrada, dos veces el mismo día o no encontrada no retira', async () => {
  const unDia = estadoVacio();
  registrarCerrada(unDia, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-07',
  });
  assert.equal(debeRetirarCerrada(unDia, 'suno.com'), false);

  const mismoDia = estadoVacio();
  registrarCerrada(mismoDia, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-07',
  });
  registrarCerrada(mismoDia, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-07',
  });
  assert.equal(debeRetirarCerrada(mismoDia, 'suno.com'), false);

  const noEncontrada = estadoVacio();
  assert.equal(debeRetirarCerrada(noEncontrada, 'suno.com'), false);

  // Cerrada, luego no encontrada, luego cerrada: la racha se rompe.
  const interrumpida = estadoVacio();
  registrarCerrada(interrumpida, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-06',
  });
  marcarRevisionManual(interrumpida, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-07',
  });
  registrarCerrada(interrumpida, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-08',
  });
  assert.equal(debeRetirarCerrada(interrumpida, 'suno.com'), false);

  // Cerrada, luego un 429 (sin respuesta), luego cerrada: tampoco.
  const conFalloDeRed = estadoVacio();
  registrarCerrada(conFalloDeRed, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-06',
  });
  resetearCierre(conFalloDeRed, 'suno.com');
  registrarCerrada(conFalloDeRed, {
    dominio: 'suno.com',
    nombre: 'Suno',
    url: 'https://suno.com',
    fecha: '2026-12-08',
  });
  assert.equal(debeRetirarCerrada(conFalloDeRed, 'suno.com'), false);
});

await prueba('Wikidata: 429 con Retry-After espera y reintenta', async () => {
  const api = crearApi({
    entidades: { Q123: SUNO_WIKIDATA },
    porP856: (consulta) => (consulta.includes('suno.com') ? ['Q123'] : []),
  });
  let primera = true;
  const pedir = async (url, opciones) => {
    if (primera) {
      primera = false;
      return { ok: false, estado: 429, retryAfter: '2', motivo: '429 Too Many Requests', texto: '', url };
    }
    return api.pedir(url, opciones);
  };
  const esperas = [];
  const r = await comprobarWikidata(
    { nombre: 'Suno', url: 'https://suno.com', dominio: 'suno.com' },
    { pedirImpl: pedir, esperarImpl: async (ms) => esperas.push(ms) },
  );
  assert.equal(r.ok, true, r.motivo);
  assert.equal(esperas.length, 1);
  assert.equal(esperas[0], 2000, 'tiene que esperar los 2 segundos de Retry-After');
});

await prueba('Wikidata: maxlag espera y reintenta', async () => {
  const api = crearApi({
    entidades: { Q123: SUNO_WIKIDATA },
    porP856: (consulta) => (consulta.includes('suno.com') ? ['Q123'] : []),
  });
  let primera = true;
  const pedir = async (url, opciones) => {
    if (primera) {
      primera = false;
      return respuestaJson({ error: { code: 'maxlag', lag: 3 } });
    }
    return api.pedir(url, opciones);
  };
  const esperas = [];
  const r = await comprobarWikidata(
    { nombre: 'Suno', url: 'https://suno.com', dominio: 'suno.com' },
    { pedirImpl: pedir, esperarImpl: async (ms) => esperas.push(ms) },
  );
  assert.equal(r.ok, true, r.motivo);
  assert.equal(esperas.length, 1);
  assert.equal(esperas[0], 3000);
});

await prueba('Wikidata: NotebookLM pasa a Gemini Notebook y se propone el cambio de nombre', async () => {
  const wikidata = {
    ok: true,
    qid: 'Q124559107',
    nombre: 'Gemini Notebook',
    descripcion: 'Herramienta de Google que resume documentos y responde preguntas sobre ellos.',
    p856: 'https://notebooklm.google.com',
    fuente: 'https://www.wikidata.org/wiki/Q124559107',
    cerrada: false,
  };
  const resultado = await proponerHerramienta({
    candidato: {
      nombre: 'NotebookLM',
      url: 'https://notebooklm.google.com',
      tema: 'busqueda',
    },
    wikidata,
    temas: TEMAS,
    hoy: HOY,
    preguntarImpl: async () => ({
      json: {
        descartar: false,
        tema: 'busqueda',
        frase: 'Resume tus documentos y contesta preguntas sobre ellos.',
      },
    }),
  });
  assert.equal(resultado.ok, true, (resultado.errores ?? []).join('; '));
  assert.equal(resultado.herramienta.nombre, 'Gemini Notebook');
  assert.deepEqual(resultado.cambio_nombre, { de: 'NotebookLM', a: 'Gemini Notebook' });
  assert.equal(resultado.herramienta.fuente, 'https://www.wikidata.org/wiki/Q124559107');
  assert.equal(resultado.herramienta.wikidata, 'Q124559107');
  assert.ok(!('cita' in resultado.herramienta));

  const validada = validarHerramienta(
    { ...resultado.herramienta, tema: 'busqueda' },
    { temas: TEMAS, exigirCita: true, esNueva: true },
  );
  assert.deepEqual(validada.errores, []);
});

await prueba('Wikidata: ninguna petición sale de la lista blanca', async () => {
  const api = crearApi({
    entidades: { Q123: SUNO_WIKIDATA },
    porP856: (consulta) => (consulta.includes('suno.com') ? ['Q123'] : []),
  });
  const r = await comprobarWikidata(
    { nombre: 'Suno', url: 'https://suno.com', dominio: 'suno.com' },
    opcionesApi(api),
  );
  assert.equal(r.ok, true, r.motivo);
  assert.ok(api.llamadas.length > 0);
  for (const url of api.llamadas) {
    const u = new URL(url);
    assert.equal(u.hostname, 'www.wikidata.org');
    assert.equal(u.pathname, '/w/api.php');
    const permiso = await comprobarDominio(url);
    assert.equal(permiso.permitido, true, `${url}: ${permiso.motivo}`);
  }
  const construida = urlApiWikidata({
    action: 'query',
    list: 'search',
    srsearch: 'haswbstatement:P856="https://suno.com"',
  });
  assert.ok(construida.startsWith('https://www.wikidata.org/w/api.php'));
  assert.ok(construida.includes('maxlag=5'));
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
