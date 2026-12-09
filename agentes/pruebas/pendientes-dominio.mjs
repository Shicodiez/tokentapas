import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { frasesCapacidades, generarGuias, memoriaEnTokens } from '../redactor/lib/guias.mjs';
import { revisarGuia } from '../revisor/lib/guias.mjs';
import { avisosDePasosPublicador } from '../vigilante/lib/publicador.mjs';
import { paisMencionado, sinLugaresTexto } from '../comun/paises.mjs';
import { sanearFicha } from '../comun/fichas.mjs';
import { estadoVacio, resolverNombre } from '../despensero/lib/estado.mjs';
import { revisarTematicasArchivo } from '../revisor/lib/tematicas.mjs';
import {
  motivoRepetida,
  priorizarCandidatos,
  productoDeTexto,
} from '../redactor/lib/repetidas.mjs';
import { hoyMadrid, leerJson, sumarDias } from '../comun/util.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pendientes-dominio');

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

async function prepararRaiz(nombre) {
  const raiz = path.join(TEMP, nombre);
  await rm(raiz, { recursive: true, force: true });
  await mkdir(raiz, { recursive: true });
  return raiz;
}

const FUENTE_LMARENA = {
  nombre: 'LMArena',
  url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset',
  licencia: 'CC BY 4.0',
  fecha_datos: '2026-12-08',
};

async function escribirTarea(raiz, slug, titulo) {
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug, titulo, descripcion: 'x', lmarena: ['text:coding'] }],
  });
}

await prueba('Guías: cada puesto dice de qué ranking es cuando se mezclan categorías (crear-videos)', async () => {
  const raiz = await prepararRaiz('guias-categorias');
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{
      slug: 'crear-videos',
      titulo: 'Crear vídeos',
      descripcion: 'x',
      lmarena: ['text_to_video:overall', 'video_edit:overall'],
    }],
  });
  const resultado = {
    tarea: 'crear-videos',
    titulo: 'Crear vídeos',
    descripcion: 'x',
    fecha: '2026-12-09',
    fuente_ranking: 'lmarena',
    fuentes: [FUENTE_LMARENA],
    ranking: [
      {
        slug: 'gemini', nombre: 'Gemini', modelo: 'Gemini Omni 1.2 Flash',
        posicion: 1, nota: 1540.65, categoria: 'text_to_video:overall',
      },
      {
        slug: 'qwen', nombre: 'Qwen', modelo: 'Wan 3.0',
        posicion: 1, nota: 1423.68, categoria: 'video_edit:overall',
      },
    ],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'crear-videos.json'), resultado);

  const g = await generarGuias({ raiz, hoy: '2026-12-09', log: () => {} });
  assert.deepEqual(g.generadas, ['crear-videos']);
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'crear-videos.json'), null);
  assert.match(guia.resumen, /en el puesto 1 de crear vídeo/);
  assert.match(guia.resumen, /en el puesto 1 de retocar vídeo/);
  const texto = [guia.titulo, guia.resumen, ...(guia.por_que ?? [])].join(' ');
  assert.ok(!/text_to_video|video_edit/.test(texto), 'el texto no puede llevar el código de la categoría');
  assert.ok(guia.por_que.some((f) => /crear vídeo/.test(f)));
  assert.ok(guia.por_que.some((f) => /retocar vídeo/.test(f)));
  const revision = revisarGuia({ guia, resultado, hoy: '2026-12-09' });
  assert.equal(revision.estado, 'aprobado', revision.motivos.join('; '));
});

await prueba('Guías: si todas las apps comparten categoría, el texto se queda como estaba', async () => {
  const raiz = await prepararRaiz('guias-misma-categoria');
  await escribirTarea(raiz, 'programar', 'Programar');
  const resultado = {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-12-09',
    fuente_ranking: 'lmarena', fuentes: [FUENTE_LMARENA],
    ranking: [
      { slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500, categoria: 'text:coding' },
      { slug: 'claude', nombre: 'Claude', modelo: 'Modelo Y', posicion: 2, nota: 1490, categoria: 'text:coding' },
    ],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), resultado);
  await generarGuias({ raiz, hoy: '2026-12-09', log: () => {} });
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.ok(!/puesto \d+ de /.test(guia.resumen), guia.resumen);
  assert.ok(!/puesto \d+ de /.test(guia.por_que.join(' ')), guia.por_que.join(' '));
});

await prueba('Guías: una categoría desconocida no sale en bruto y deja un aviso info', async () => {
  const raiz = await prepararRaiz('guias-categoria-rara');
  await escribirTarea(raiz, 'crear-videos', 'Crear vídeos');
  const resultado = {
    tarea: 'crear-videos', titulo: 'Crear vídeos', descripcion: 'x', fecha: '2026-12-09',
    fuente_ranking: 'lmarena', fuentes: [FUENTE_LMARENA],
    ranking: [
      { slug: 'gemini', nombre: 'Gemini', modelo: 'Modelo X', posicion: 1, nota: 1500, categoria: 'text_to_video:overall' },
      { slug: 'qwen', nombre: 'Qwen', modelo: 'Modelo Y', posicion: 2, nota: 1490, categoria: 'categoria_inventada:overall' },
    ],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'crear-videos.json'), resultado);
  const g = await generarGuias({ raiz, hoy: '2026-12-09', log: () => {} });
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'crear-videos.json'), null);
  const texto = [guia.titulo, guia.resumen, ...(guia.por_que ?? [])].join(' ');
  assert.ok(!/categoria_inventada/.test(texto), 'el código desconocido no puede salir en el texto');
  assert.ok(g.avisos.some((a) => a.nivel === 'info' && /categoria_inventada/.test(a.texto)), JSON.stringify(g.avisos));
});

await prueba('Guías: el cambio de texto hace que se rehaga una guía vieja una vez', async () => {
  const raiz = await prepararRaiz('guias-firma-texto');
  await escribirTarea(raiz, 'programar', 'Programar');
  const resultado = {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-12-09',
    fuente_ranking: 'lmarena', fuentes: [FUENTE_LMARENA],
    ranking: [
      { slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500, categoria: 'text:coding' },
    ],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), resultado);
  await generarGuias({ raiz, hoy: '2026-12-09', log: () => {} });

  const rutaGuia = path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json');
  const guia = await leerJson(rutaGuia, null);
  guia.firma = 'firma-de-la-version-vieja';
  await escribir(rutaGuia, guia);

  const segunda = await generarGuias({ raiz, hoy: '2026-12-09', log: () => {} });
  assert.deepEqual(segunda.generadas, ['programar'], 'la firma vieja tiene que rehacer la guía');
  const nueva = await leerJson(rutaGuia, null);
  assert.notEqual(nueva.firma, 'firma-de-la-version-vieja');
});

await prueba('Memoria: se escribe en tokens, no en palabras (1024, 128.000 y 1.050.000)', async () => {
  assert.equal(memoriaEnTokens(1024), null);
  assert.equal(memoriaEnTokens(7999), null);
  assert.equal(memoriaEnTokens(8000), 'Memoria de 8 mil tokens');
  assert.equal(memoriaEnTokens(128000), 'Memoria de 128 mil tokens');
  assert.equal(memoriaEnTokens(1000000), 'Memoria de 1 millón de tokens');
  assert.equal(memoriaEnTokens(1050000), 'Memoria de 1,05 millones de tokens');
  assert.ok(!frasesCapacidades({ memoria_contexto: 1024 }).some((f) => /Memoria/.test(f)));
  assert.ok(frasesCapacidades({ memoria_contexto: 128000 }).includes('Memoria de 128 mil tokens'));
});

await prueba('Vigilante: avisa si falta un paso del Publicador o si el registro es de ayer', async () => {
  const raiz = await prepararRaiz('vigilante-pasos-publicador');
  const hoy = hoyMadrid();
  const ayer = sumarDias(hoy, -1);
  const diarios = ['explorador', 'verificador', 'archivista', 'redactor', 'revisor', 'publicador'];
  await escribir(
    path.join(raiz, 'control', 'agentes.json'),
    diarios.map((id) => ({ id, nombre: id, estado: 'ok', ultima: `${hoy}T06:00`, resumen: 'ok' })),
  );
  for (const id of diarios) {
    await escribir(path.join(raiz, 'agentes', 'registro', `${id}.json`), {
      agente: id,
      fecha_dia: hoy,
      estado: 'ok',
      publicados: [],
      trucos: { publicados: [] },
    });
  }
  await escribir(path.join(raiz, 'agentes', 'registro', 'publicador.json'), {
    agente: 'publicador', fecha_dia: hoy, estado: 'ok', publicados: [],
  });
  await escribir(path.join(raiz, 'agentes', 'registro', 'publicador-guias.json'), {
    agente: 'publicador-guias', fecha_dia: ayer, estado: 'ok', publicado: false, omitido: 'no había guías nuevas',
  });
  await escribir(path.join(raiz, 'agentes', 'registro', 'publicador-tematicas.json'), {
    agente: 'publicador-tematicas', fecha_dia: hoy, estado: 'ok', publicado: true,
  });
  // Falta publicador-montajes.json.
  await escribir(path.join(raiz, 'agentes', 'registro', 'publicador-trucos-gente.json'), {
    agente: 'publicador-trucos-gente', fecha_dia: hoy, estado: 'ok', publicado: false, omitido: 'no había trucos nuevos',
  });
  await escribir(path.join(raiz, 'agentes', 'registro', 'publicador-complementos.json'), {
    agente: 'publicador-complementos', fecha_dia: hoy, estado: 'ok', publicado: true,
  });
  await escribir(path.join(raiz, 'data', 'trucos-gente.json'), [{ fecha: hoy, titulo: 'x', para_que: 'x', como_usarlo: 'x' }]);
  await escribir(path.join(raiz, 'data', 'montajes.json'), [{ fecha: hoy, titulo: 'x' }]);
  await escribir(path.join(raiz, 'data', 'complementos.json'), [{ fecha: hoy, nombre: 'x' }]);

  const avisos = await avisosDePasosPublicador({ raiz, hoy });
  assert.equal(avisos.length, 2, JSON.stringify(avisos));
  assert.ok(avisos.every((a) => a.nivel === 'urgente'));
  assert.ok(avisos.some((a) => /“Guías”/.test(a.texto) && /ayer|2026-/.test(a.texto)));
  assert.ok(avisos.some((a) => /“Montajes”/.test(a.texto) && /no hay registro/.test(a.texto)));
  assert.ok(!avisos.some((a) => /“Trucos de la gente”/.test(a.texto)), 'un paso sin nada que publicar no es fallo');

  const r = spawnSync(process.execPath, [path.join(RAIZ, 'agentes', 'vigilante', 'index.mjs')], {
    cwd: RAIZ,
    env: { ...process.env, TOKENTAPAS_RAIZ: raiz },
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.equal(r.status, 0, `${(r.stdout ?? '').slice(-800)}\n${(r.stderr ?? '').slice(-800)}`);
  const vigilante = await leerJson(path.join(raiz, 'control', 'vigilante.json'), null);
  assert.ok(vigilante);
  assert.notEqual(vigilante.estado, 'ok', 'con un paso del Publicador caído no puede estar todo en orden');
  assert.ok((vigilante.avisos ?? []).some((a) => a.nivel === 'urgente' && /“Montajes”/.test(a.texto)));
});

await prueba('Lugares: gentilicios, regiones y uniones sí; idiomas no', async () => {
  for (const texto of ['IA china', 'empresa francesa', 'UE-EE. UU.', 'Europa', 'Unión Europea', 'Latinoamérica']) {
    assert.ok(paisMencionado(texto), `debería detectar un lugar en «${texto}»`);
  }
  for (const texto of ['en chino', 'en español', 'en francés', 'chino mandarín', 'traducido al español', 'en japonés']) {
    assert.equal(paisMencionado(texto), null, `«${texto}» es idioma, no lugar`);
  }
  assert.equal(sinLugaresTexto('Funciona en toda Europa.'), null);
  // Listas de idiomas (arreglo de Claude, 9 dic 2026).
  for (const texto of ['Disponible en chino e inglés.', 'Responde en inglés, francés o alemán.', 'Tradúcelo al alemán y al chino mandarín.']) {
    assert.equal(sinLugaresTexto(texto), texto, `«${texto}» son idiomas, no lugares`);
  }
  assert.ok(paisMencionado('Hay versión en chino y una empresa china detrás.'), 'la empresa china sí es un lugar');
});

await prueba('Fichas: descripción, resumen, privacidad y especialidades pasan por el filtro de lugares', async () => {
  const ficha = {
    descripcion: 'Una IA que crea imágenes, hecha por una empresa francesa.',
    privacidad: {
      resumen: 'Funciona en toda Europa.',
      puntos: ['Puedes borrar los chats cuando quieras', 'Tus datos se guardan en Europa.'],
    },
    especialidades: {
      puntos: ['Habla en chino y en inglés', 'Crear imágenes'],
    },
  };
  const limpia = sanearFicha(ficha);
  assert.equal(limpia.descripcion, 'Una IA que crea imágenes.');
  assert.equal(limpia.privacidad.resumen, null);
  assert.deepEqual(limpia.privacidad.puntos, ['Puedes borrar los chats cuando quieras']);
  assert.deepEqual(limpia.especialidades.puntos, ['Habla en chino y en inglés', 'Crear imágenes']);
  assert.equal(ficha.descripcion, 'Una IA que crea imágenes, hecha por una empresa francesa.', 'no se modifica la ficha original');
});

await prueba('Wikidata: el nombre nuevo se aplica solo si se repite al día siguiente', async () => {
  const estado = estadoVacio();
  const primero = resolverNombre(estado, {
    dominio: 'suno.com', nombreActual: 'Suno', nombreWikidata: 'Suno AI', fecha: '2026-12-06',
  });
  assert.equal(primero.nombre, 'Suno', 'el primer día se queda el nombre viejo');
  assert.equal(primero.cambio, false);
  assert.deepEqual(estado.herramientas['suno.com'].nombre_pendiente, { nombre: 'Suno AI', fecha: '2026-12-06' });

  const segundo = resolverNombre(estado, {
    dominio: 'suno.com', nombreActual: 'Suno', nombreWikidata: 'Suno AI', fecha: '2026-12-07',
  });
  assert.equal(segundo.nombre, 'Suno AI');
  assert.equal(segundo.cambio, true);
  assert.deepEqual(segundo.fechas, ['2026-12-06', '2026-12-07']);
  assert.equal(estado.herramientas['suno.com'].nombre_pendiente, null);

  // Cambia un día y al siguiente Wikidata da otro nombre: no se aplica.
  const cambia = estadoVacio();
  resolverNombre(cambia, { dominio: 'x.com', nombreActual: 'Viejo', nombreWikidata: 'Nuevo', fecha: '2026-12-06' });
  const otro = resolverNombre(cambia, { dominio: 'x.com', nombreActual: 'Viejo', nombreWikidata: 'Otro', fecha: '2026-12-07' });
  assert.equal(otro.nombre, 'Viejo');
  assert.equal(otro.cambio, false);
  assert.equal(cambia.herramientas['x.com'].nombre_pendiente.nombre, 'Otro');

  // Vuelve al nombre anterior: se descarta el pendiente.
  const vuelve = resolverNombre(cambia, { dominio: 'x.com', nombreActual: 'Viejo', nombreWikidata: 'Viejo', fecha: '2026-12-08' });
  assert.equal(vuelve.nombre, 'Viejo');
  assert.equal(cambia.herramientas['x.com'].nombre_pendiente, null);
});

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

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

await prueba('Revisor: rechaza un cambio de nombre de Wikidata sin dos días seguidos', async () => {
  const suno = {
    nombre: 'Suno',
    url: 'https://suno.com',
    frase: 'Crea canciones a partir de una idea.',
    fuente: 'https://www.wikidata.org/wiki/Q123',
    wikidata: 'Q123',
    alta: '2026-11-01',
    comprobado: '2026-12-01',
  };
  const actual = clonar(TEMAS);
  actual[2].herramientas.push(clonar(suno));
  const propuesta = clonar(actual);
  propuesta[2].herramientas[0].nombre = 'Suno AI';
  propuesta[2].herramientas[0].comprobado = '2026-12-07';

  const raiz = await prepararRaiz('revisor-nombre-wikidata');
  await escribir(path.join(raiz, 'data', 'tematicas.json'), actual);
  await escribir(path.join(raiz, 'agentes', 'borradores', 'tematicas.json'), propuesta);

  await escribir(path.join(raiz, 'agentes', 'borradores', 'tematicas-detalle.json'), {
    altas: [],
    bajas: [],
    cambios: [{
      dominio: 'suno.com',
      cambio_nombre: { de: 'Suno', a: 'Suno AI', fechas: ['2026-12-06', '2026-12-07'] },
    }],
  });
  const aprobado = await revisarTematicasArchivo({ raiz, hoy: '2026-12-07' });
  assert.equal(aprobado.estado, 'aprobado', (aprobado.motivos ?? []).join('; '));

  await escribir(path.join(raiz, 'agentes', 'borradores', 'tematicas-detalle.json'), {
    altas: [],
    bajas: [],
    cambios: [{
      dominio: 'suno.com',
      cambio_nombre: { de: 'Suno', a: 'Suno AI', fechas: ['2026-12-07'] },
    }],
  });
  const rechazado = await revisarTematicasArchivo({ raiz, hoy: '2026-12-07' });
  assert.equal(rechazado.estado, 'rechazado');
  assert.ok((rechazado.motivos ?? []).some((m) => /dos días seguidos/.test(m)), rechazado.motivos.join('; '));

  await escribir(path.join(raiz, 'agentes', 'borradores', 'tematicas-detalle.json'), {
    altas: [],
    bajas: [],
    cambios: [{
      dominio: 'suno.com',
      cambio_nombre: { de: 'Suno', a: 'Suno AI', fechas: ['2026-12-05', '2026-12-07'] },
    }],
  });
  const salteado = await revisarTematicasArchivo({ raiz, hoy: '2026-12-07' });
  assert.equal(salteado.estado, 'rechazado', 'dos fechas no seguidas tampoco valen');
});

await prueba('Novedades: tres Nano Banana 3 en dos días solo dejan una, y el Revisor la marca repetida', async () => {
  assert.equal(productoDeTexto('Nano Banana 3: edición de imágenes'), 'nano banana 3');
  const candidato = (slug, titulo, fecha) => ({
    slug,
    titulo,
    fecha,
    textoFuente: `${'x'.repeat(160)} ${titulo}`,
    urls: [`https://ejemplo.test/${slug}/${encodeURIComponent(titulo)}`],
    claveDedupe: `url:${slug}:${titulo}`,
    origen: 'rss',
    tipo: 'funcion-nueva',
  });

  const tres = [
    candidato('gemini', 'Nano Banana 3: primera', '2026-12-08'),
    candidato('gemini', 'Nano Banana 3: segunda', '2026-12-09'),
    candidato('gemini', 'Nano Banana 3: tercera', '2026-12-09'),
  ];
  const uno = priorizarCandidatos({ candidatos: tres, recientes: [], hoy: '2026-12-09' });
  assert.equal(uno.ordenados.length, 1);
  assert.equal(uno.descartados.length, 2);
  assert.ok(uno.descartados.every((d) => /repetida/.test(d.motivo)), JSON.stringify(uno.descartados));

  const yaPublicada = priorizarCandidatos({
    candidatos: tres.slice(1),
    recientes: [{ fecha: '2026-12-08', empresa: 'gemini', producto: 'nano banana 3' }],
    hoy: '2026-12-09',
  });
  assert.equal(yaPublicada.ordenados.length, 0, 'si ayer ya salió, hoy no se repite');
  assert.equal(yaPublicada.descartados.length, 2);

  const empresas = [
    candidato('gemini', 'Novedad A', '2026-12-09'),
    candidato('gemini', 'Novedad B', '2026-12-09'),
    candidato('chatgpt', 'Novedad C', '2026-12-09'),
  ];
  const reparto = priorizarCandidatos({ candidatos: empresas, recientes: [], hoy: '2026-12-09' });
  assert.deepEqual(reparto.ordenados.map((c) => c.slug), ['gemini', 'chatgpt', 'gemini']);

  const soloUna = priorizarCandidatos({
    candidatos: [
      candidato('gemini', 'Novedad A', '2026-12-09'),
      candidato('gemini', 'Novedad B', '2026-12-09'),
    ],
    recientes: [],
    hoy: '2026-12-09',
  });
  assert.deepEqual(soloUna.ordenados.map((c) => c.slug), ['gemini', 'gemini']);

  const motivo = motivoRepetida({
    titulo: 'Nano Banana 3 llega a Google Pics',
    texto: 'Edición por capas.',
    hoy: '2026-12-09',
    recientes: [{ fecha: '2026-12-08', producto: 'nano banana 3', titulo: 'Nano Banana 3' }],
  });
  assert.match(motivo, /^repetida:/);
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
