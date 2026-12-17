import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fusionarHerramientaPublicada, validarHerramienta } from '../despensero/lib/tematicas.mjs';
import { proponerHerramienta } from '../despensero/lib/propuesta.mjs';
import { revisarTematicasArchivo } from '../revisor/lib/tematicas.mjs';
import { aplicarAprobadas, comprobarAplicacion } from '../publicador/lib/tematicas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const HOY = '2026-12-10';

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

function tema(slug, nombre, emoji, herramientas = []) {
  return { slug, nombre, emoji, herramientas };
}

function listasBase() {
  return [
    tema('imagen', 'Imagen', '🎨'),
    tema('video', 'Vídeo', '🎬'),
    tema('musica', 'Música', '🎵'),
    tema('voz', 'Voz y audio', '🎙️'),
    tema('programacion', 'Programación', '💻'),
    tema('presentaciones', 'Presentaciones y documentos', '📊'),
    tema('busqueda', 'Búsqueda e investigación', '🔎'),
    tema('otras', 'Para una cosa concreta', '🧩'),
  ];
}

async function escribirJson(ruta, valor) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, `${JSON.stringify(valor, null, 2)}\n`, 'utf8');
}

async function crearRaiz() {
  const raiz = await mkdtemp(path.join(tmpdir(), 'tokentapas-tematicas-'));
  await escribirJson(path.join(raiz, 'data', 'tematicas.json'), listasBase());
  await escribirJson(path.join(raiz, 'agentes', 'revisor', 'estado', 'tematicas.json'), null);
  return raiz;
}

const VIEJA = {
  nombre: 'Vieja',
  url: 'https://vieja.example',
  frase: 'Crea imágenes a partir de una descripción.',
  fuente: 'https://vieja.example',
  cita: 'A tool that creates images from text',
  comprobado: '2026-12-01',
  alta: '2026-12-01',
};

const ALTA_VIDEO = {
  nombre: 'Nueva Video',
  url: 'https://nueva-video.example',
  frase: 'Convierte tus fotos en vídeos cortos con movimiento.',
  fuente: 'https://nueva-video.example',
  cita: 'A desktop studio that generates and edits short AI videos',
  comprobado: HOY,
  alta: HOY,
};

const ALTA_CODIGO = {
  nombre: 'Nueva Código',
  url: 'https://nueva-codigo.example',
  frase: 'Ayuda a escribir y revisar código dentro del editor.',
  fuente: 'https://nueva-codigo.example',
  cita: 'It edits real files and runs terminal commands',
  comprobado: HOY,
  alta: HOY,
};

const ALTA_SERVIDOR = {
  nombre: 'Nueva Servidor',
  url: 'https://nueva-servidor.example',
  frase: 'Ordena y explica los archivos de un servidor.',
  fuente: 'https://nueva-servidor.example',
  cita: 'A terminal assistant for Linux servers',
  comprobado: HOY,
  alta: HOY,
};

const CAMBIO_MALO = {
  ...VIEJA,
  fuente: 'https://www.wikidata.org/wiki/Q999',
  wikidata: 'Q999',
  comprobado: HOY,
};
delete CAMBIO_MALO.cita;

const ALTAS = [
  { ...ALTA_VIDEO, tema: 'video', dominio: 'nueva-video.example' },
  { ...ALTA_CODIGO, tema: 'programacion', dominio: 'nueva-codigo.example' },
  { ...ALTA_SERVIDOR, tema: 'programacion', dominio: 'nueva-servidor.example' },
];

async function montarLote(raiz) {
  const actual = listasBase();
  actual[0].herramientas.push({ ...VIEJA });
  await escribirJson(path.join(raiz, 'data', 'tematicas.json'), actual);

  const propuesta = listasBase();
  propuesta[0].herramientas.push({ ...CAMBIO_MALO });
  propuesta[1].herramientas.push({ ...ALTA_VIDEO });
  propuesta[4].herramientas.push({ ...ALTA_CODIGO }, { ...ALTA_SERVIDOR });
  await escribirJson(path.join(raiz, 'agentes', 'borradores', 'tematicas.json'), propuesta);

  await escribirJson(path.join(raiz, 'agentes', 'borradores', 'tematicas-detalle.json'), {
    version: 1,
    fecha: HOY,
    altas: ALTAS.map((a) => ({
      dominio: a.dominio,
      tema: a.tema,
      nombre: a.nombre,
      alta: HOY,
      fecha: HOY,
      fuente: a.fuente,
      cita: a.cita,
    })),
    bajas: [],
    cambios: [],
    actualizaciones: [],
  });

  await escribirJson(path.join(raiz, 'control', 'tematicas-para-sergio.json'), {
    version: 1,
    herramientas: ALTAS.map((a) => ({
      nombre: a.nombre,
      url: a.url,
      tema: a.tema,
      frase: a.frase,
      fuente: a.fuente,
      cita: a.cita,
      comprobado: a.comprobado,
    })),
  });
  await escribirJson(
    path.join(raiz, 'control', 'decisiones.json'),
    ALTAS.map((a) => ({ tipo: 'tematica', orden: 'vale', dominio: a.dominio })),
  );
  return { actual, propuesta };
}

await prueba('lote con 3 altas buenas y 1 cambio malo: se aprueban solo las altas', async () => {
  const raiz = await crearRaiz();
  try {
    const { actual, propuesta } = await montarLote(raiz);
    const revision = await revisarTematicasArchivo({ raiz, hoy: HOY, permitirWeb: false });

    assert.equal(revision.estado, 'parcial');
    assert.equal(revision.aprobadas.altas.length, 3, 'tienen que aprobarse las 3 altas');
    assert.equal(revision.aprobadas.cambios.length, 0, 'el cambio malo no puede aprobarse');
    assert.equal(revision.veredictos.cambios.length, 1);
    assert.equal(revision.veredictos.cambios[0].estado, 'rechazado');

    const publicadas = aplicarAprobadas({ actual, propuesta, revision });
    assert.deepEqual(
      comprobarAplicacion({ actual, propuesta, revision, resultado: publicadas }),
      [],
      'el resultado tiene que ser válido y aplicar todo lo aprobado',
    );
    const porDominio = new Map(
      publicadas.flatMap((t) => t.herramientas.map((h) => [new URL(h.url).hostname, h])),
    );
    for (const alta of ALTAS) assert.ok(porDominio.has(alta.dominio), `falta el alta ${alta.dominio}`);
    assert.equal(porDominio.size, 4, 'solo deben quedar la vieja y las 3 altas');
    assert.deepEqual(porDominio.get('vieja.example'), VIEJA, 'el cambio rechazado no se aplica');
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
});

await prueba('un cambio que quita la cita se rechaza y la herramienta sigue como estaba', async () => {
  const raiz = await crearRaiz();
  try {
    const { actual, propuesta } = await montarLote(raiz);
    const revision = await revisarTematicasArchivo({ raiz, hoy: HOY, permitirWeb: false });
    const rechazo = revision.veredictos.cambios[0];
    assert.equal(rechazo.estado, 'rechazado');
    assert.ok(
      rechazo.motivos.some((m) => /cita/i.test(m)),
      `el motivo tiene que hablar de la cita: ${rechazo.motivos.join('; ')}`,
    );

    const publicadas = aplicarAprobadas({ actual, propuesta, revision });
    const vieja = publicadas
      .flatMap((t) => t.herramientas)
      .find((h) => h.url === VIEJA.url);
    assert.deepEqual(vieja, VIEJA);
    assert.equal(vieja.cita, VIEJA.cita);
    assert.equal(vieja.fuente, VIEJA.fuente);
    assert.equal(vieja.wikidata, undefined);
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
});

await prueba('revisado_a_mano: no se cambia nombre, frase, cita, fuente ni url', async () => {
  const existente = {
    nombre: 'Revisada',
    url: 'https://revisada.example',
    frase: 'Hace una cosa concreta y la hace bien.',
    fuente: 'https://revisada.example',
    cita: 'A tool that does one concrete thing well',
    comprobado: '2026-12-09',
    revisado_a_mano: '2026-12-09',
  };
  const propuesta = {
    nombre: 'Otro nombre',
    url: 'https://otra.example',
    frase: 'Otra frase completamente distinta.',
    fuente: 'https://www.wikidata.org/wiki/Q111',
    cita: 'Otra cita que no debe entrar',
    wikidata: 'Q111',
    comprobado: HOY,
  };
  const fusion = fusionarHerramientaPublicada(existente, propuesta, { hoy: HOY });
  assert.equal(fusion.nombre, existente.nombre);
  assert.equal(fusion.url, existente.url);
  assert.equal(fusion.frase, existente.frase);
  assert.equal(fusion.fuente, existente.fuente);
  assert.equal(fusion.cita, existente.cita);
  assert.equal(fusion.wikidata, undefined);
  assert.equal(fusion.comprobado, HOY, 'solo la fecha de comprobación se pone al día');

  const resultado = await proponerHerramienta({
    candidato: { nombre: 'Revisada', url: existente.url },
    wikidata: { qid: 'Q111', descripcion: 'Una herramienta', fuente: 'https://www.wikidata.org/wiki/Q111' },
    temas: [],
    hoy: HOY,
    existente,
    preguntarImpl: async () => {
      throw new Error('no se debe llamar a la IA con una herramienta revisada a mano');
    },
  });
  assert.equal(resultado.ok, true);
  assert.equal(resultado.herramienta.frase, existente.frase);
  assert.equal(resultado.herramienta.cita, existente.cita);
  assert.equal(resultado.herramienta.fuente, existente.fuente);
  assert.equal(resultado.herramienta.comprobado, HOY);
});

await prueba('sin revisado_a_mano: una frase y una fuente válidas se conservan, y la cita no se borra', async () => {
  const existente = {
    nombre: 'Vieja',
    url: 'https://vieja.example',
    frase: 'Crea imágenes a partir de una descripción.',
    fuente: 'https://vieja.example',
    cita: 'A tool that creates images from text',
    comprobado: '2026-12-01',
  };
  const propuesta = {
    ...existente,
    frase: 'Otra frase más moderna.',
    fuente: 'https://www.wikidata.org/wiki/Q999',
    wikidata: 'Q999',
    comprobado: HOY,
  };
  delete propuesta.cita;
  const fusion = fusionarHerramientaPublicada(existente, propuesta, { hoy: HOY });
  assert.equal(fusion.frase, existente.frase);
  assert.equal(fusion.fuente, existente.fuente);
  assert.equal(fusion.cita, existente.cita);
  assert.equal(fusion.wikidata, 'Q999');
  assert.equal(fusion.comprobado, HOY);

  const validada = validarHerramienta(
    { ...fusion, tema: 'imagen' },
    { temas: [{ slug: 'imagen', nombre: 'Imagen' }], exigirCita: true, esNueva: false },
  );
  assert.deepEqual(validada.errores, [], 'una fuente oficial con wikidata tiene que seguir siendo válida');
});

await prueba('un cambio de temática aprobado mueve la herramienta de tema', async () => {
  const actual = listasBase();
  actual[0].herramientas.push({ ...VIEJA });
  const propuesta = listasBase();
  propuesta[1].herramientas.push({ ...VIEJA });
  const revision = {
    estado: 'parcial',
    aprobadas: { altas: [], bajas: [], cambios: ['vieja.example'], actualizaciones: [] },
  };
  const resultado = aplicarAprobadas({ actual, propuesta, revision });
  assert.equal(resultado[0].herramientas.length, 0, 'sale de Imagen');
  assert.equal(resultado[1].herramientas.length, 1, 'entra en Vídeo');
  assert.equal(new URL(resultado[1].herramientas[0].url).hostname, 'vieja.example');
  assert.deepEqual(comprobarAplicacion({ actual, propuesta, revision, resultado }), []);
});

await prueba('comprobarAplicacion detecta un alta aprobada que no se ha aplicado', async () => {
  const actual = listasBase();
  const propuesta = listasBase();
  propuesta[1].herramientas.push({ ...ALTA_VIDEO });
  const revision = {
    estado: 'parcial',
    aprobadas: { altas: ['nueva-video.example'], bajas: [], cambios: [], actualizaciones: [] },
  };
  const resultado = listasBase().slice(0, 7);
  const errores = comprobarAplicacion({ actual, propuesta, revision, resultado });
  assert.ok(errores.some((e) => /no se ha aplicado altas/i.test(e)), errores.join('; '));
  assert.ok(errores.some((e) => /7 temáticas|tienen que ser 8/i.test(e)), errores.join('; '));
});

await prueba('Añadir Wikidata a una ficha sin cita conserva su web oficial y se aprueba', async () => {
  const sinCita = { ...VIEJA }; delete sinCita.cita;
  const h = fusionarHerramientaPublicada(sinCita, { nombre: 'Vieja', url: VIEJA.url, frase: VIEJA.frase, fuente: 'https://www.wikidata.org/wiki/Q123', wikidata: 'Q123' }, { hoy: HOY });
  assert.equal(h.fuente, VIEJA.fuente);
  const temas = listasBase();
  const errores = (x) => validarHerramienta({ ...x, tema: 'imagen' }, { temas, exigirCita: true, leniente: true }).errores;
  assert.deepEqual(errores(h), []);
  // Sin Wikidata, o con una fuente de otro sitio, la cita sigue siendo obligatoria
  assert.ok(errores({ ...h, wikidata: undefined }).some((e) => /cita literal/.test(e)));
  assert.ok(errores({ ...h, fuente: 'https://otra.example' }).some((e) => /cita literal/.test(e)));
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
