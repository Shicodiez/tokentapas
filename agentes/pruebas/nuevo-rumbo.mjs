import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { comprobarDominio, consumirAvisos, pedir, valorarRobots } from '../comun/red.mjs';
import { parsearFeed } from '../comun/rss.mjs';
import { calcularResultados } from '../comun/resultados.mjs';
import { descargarLmarena } from '../explorador/lib/lmarena.mjs';
import { descargarEpoch } from '../explorador/lib/epoch.mjs';
import { descargarModelsdev } from '../explorador/lib/modelsdev.mjs';
import { descargarOpenrouter } from '../explorador/lib/openrouter.mjs';
import { verificarEpoch } from '../verificador/lib/fuentes.mjs';
import { generarGuias } from '../redactor/lib/guias.mjs';
import { revisarGuia } from '../revisor/lib/guias.mjs';
import { entradaDeResultado, hayCambio } from '../archivista/lib/tareas.mjs';
import { decidir } from '../comun/marcas.mjs';
import { motivoSaltarPasada } from '../despensero/lib/estado.mjs';
import { clasificar } from '../redactor/lib/noticias.mjs';
import { TIPOS } from '../redactor/lib/ranking.mjs';
import { leerJson } from '../comun/util.mjs';
import { hablaDePago, motivosDePago } from '../comun/sin-pago.mjs';
import { sanearFicha } from '../comun/fichas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas');
const HOY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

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

// Regla nueva del 18 dic 2026: «gratis», sus límites y «tiene plan de pago»
// SÍ pasan; cifras, precios, ofertas y nombres de planes de pago, NO.
await prueba('filtro sin precios: deja gratis y «de pago», tira cifras, precios y nombres de planes', async () => {
  for (const texto of [
    'Cuesta 20 USD al mes.',
    'Tiene un plan Pro para equipos.',
    'ChatGPT Plus incluye más.',
    'Pagando el año entero cuesta menos.',
    '20 €/mes',
    'Mira ofertas de trabajo. Busca candidatos para una oferta.',
    'Mira su página de precios.',
    'Prueba gratis durante 7 días.',
    'Con SuperGrok tienes más.',
    'Hay un descuento para estudiantes.',
  ]) {
    assert.equal(hablaDePago(texto), true, `debería marcar «${texto}»`);
  }
  for (const texto of [
    'El programa resuelve problemas de matemáticas.',
    'Una herramienta profesional.',
    'Plan de estudios para aprender.',
    'La oferta de empleo está abierta.',
    'Crea imágenes a partir de texto.',
    'Es gratis y sin límites.',
    'Tiene plan gratis, con límites, y plan de pago.',
    'Solo con suscripción.',
    'En alta calidad se paga.',
    'Free tier available.',
    'En el plan gratuito puedes hacer 10 investigaciones al mes.',
    '¿Cuánto tarda en responder?',
  ]) {
    assert.equal(hablaDePago(texto), false, `no debería marcar «${texto}»`);
    assert.deepEqual(motivosDePago(texto), []);
  }
});

await prueba('novedades: solo quedan 4 tipos y lo que es solo precio se descarta', async () => {
  assert.deepEqual(TIPOS, ['funcion-nueva', 'modelo-nuevo', 'privacidad', 'otra']);
  assert.equal(clasificar({ titulo: 'OpenAI sube el precio de ChatGPT Plus', texto: 'La suscripción cuesta más.' }), 'otra');
  assert.equal(clasificar({ titulo: 'Gemini lanza una función nueva', texto: 'Ahora puedes editar imágenes.' }), 'funcion-nueva');
  assert.equal(
    clasificar({ titulo: 'Anthropic presenta su nuevo modelo', texto: 'Introducing Claude 6, now available.' }),
    'modelo-nuevo',
  );
  assert.equal(clasificar({ titulo: 'Cambia la política de privacidad', texto: 'Nuevos datos sobre el entrenamiento.' }), 'privacidad');
});

await prueba('lista blanca: Meta, X y Reddit se rechazan', async () => {
  for (const url of ['https://meta.ai/', 'https://www.facebook.com/x', 'https://x.com/a', 'https://reddit.com/r/a']) {
    const r = await comprobarDominio(url);
    assert.equal(r.permitido, false, `${url} debería estar prohibido`);
  }
  const pricing = await comprobarDominio('https://openai.com/chatgpt/pricing/');
  assert.equal(pricing.permitido, false, 'las páginas de precios no se abren');
  const feed = await comprobarDominio('https://openai.com/news/rss.xml');
  assert.equal(feed.permitido, true, 'el RSS oficial sí se permite');
  const parquet = await comprobarDominio(
    'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/resolve/main/text/latest-00000-of-00001.parquet',
  );
  assert.equal(parquet.permitido, true, 'la descarga directa del Parquet sí se permite');
  const cdn = await comprobarDominio('https://us.aws.cdn.hf.co/xet-bridge-us/abc/def?x=1');
  assert.equal(cdn.permitido, true, 'el CDN real de Hugging Face sí se permite con su ruta');
  const cdnOtraRuta = await comprobarDominio('https://us.aws.cdn.hf.co/otra-cosa/abc');
  assert.equal(cdnOtraRuta.permitido, false, 'el CDN no se abre para rutas distintas');
  const viejo = await comprobarDominio('https://datasets-server.huggingface.co/filter?x=1');
  assert.equal(viejo.permitido, false, 'datasets-server ya no está en la lista blanca');
});

await prueba('petición real a un dominio prohibido: se rechaza y se apunta', async () => {
  consumirAvisos();
  const r = await pedir('https://meta.ai/');
  assert.equal(r.ok, false);
  assert.equal(r.rechazada, true);
  const avisos = consumirAvisos();
  assert.ok(avisos.some((a) => a.tipo === 'dominio' && /meta/i.test(a.url ?? '')), 'debe quedar un aviso de dominio');
});

await prueba('robots.txt: permite y prohíbe según la regla más larga', async () => {
  const txt = 'User-agent: *\nDisallow: /privado\nAllow: /privado/ok\n';
  assert.equal(valorarRobots(txt, '/privado/x').permitido, false);
  assert.equal(valorarRobots(txt, '/privado/ok/1').permitido, true);
  assert.equal(valorarRobots(txt, '/otra').permitido, true);
});

await prueba('fuente real: RSS oficial de OpenAI', async () => {
  consumirAvisos();
  const r = await pedir('https://openai.com/news/rss.xml');
  assert.equal(r.ok, true, r.motivo);
  const feed = parsearFeed(r.texto);
  assert.ok(feed.items.length > 10, 'el feed debe traer artículos');
  assert.ok(feed.items.some((i) => i.enlace && i.titulo), 'los artículos deben tener título y enlace');
});

await prueba('fuente real: LMArena (Hugging Face, CC BY 4.0)', async () => {
  const r = await descargarLmarena({ tareas: [{ lmarena: ['text:overall'] }], log: () => {} });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.licencia, 'CC BY 4.0');
  const filas = r.categorias['text:overall']?.filas ?? [];
  assert.ok(filas.length > 50, 'debe haber filas de la categoría overall');
  assert.ok(filas.every((f) => typeof f.modelo === 'string' && Number.isFinite(Number(f.posicion))));
});

await prueba('LMArena: un 503 en la descarga directa deja un motivo claro', async () => {
  const r = await descargarLmarena({
    tareas: [{ lmarena: ['text:overall'] }],
    log: () => {},
    pedirImpl: async (url) => {
      if (String(url).includes('/api/datasets/')) {
        return { ok: true, texto: JSON.stringify({ tags: ['license:cc-by-4.0'] }) };
      }
      return { ok: false, estado: 503, motivo: 'la fuente respondió 503', texto: '' };
    },
  });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /503/);
  assert.match(r.motivo, /1 de 1/);
  assert.ok((r.avisos ?? []).some((a) => /503/.test(a)), 'el aviso del conjunto debe guardarse aunque falle');
});

await prueba('fuente real: Epoch AI (CC BY 4.0)', async () => {
  const r = await descargarEpoch({ log: () => {} });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.licencia, 'CC BY 4.0');
  assert.ok(Object.keys(r.benchmarks).length >= 3, 'debe haber benchmarks');
  assert.ok((r.benchmarks.gpqa_diamond?.resultados ?? []).length > 0, 'GPQA debe traer resultados');
});

await prueba('fuente real: models.dev (MIT)', async () => {
  const r = await descargarModelsdev({ proveedores: ['openai', 'anthropic'], log: () => {} });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.licencia, 'MIT');
  assert.ok(Object.keys(r.modelos).length > 5, 'debe haber modelos con capacidades');
  const alguno = Object.values(r.modelos)[0];
  assert.ok(typeof alguno.lee_imagenes === 'boolean');
});

await prueba('fuente real: OpenRouter (Data API documentada y salto sin secreto)', async () => {
  const original = process.env.OPENROUTER_API_KEY;

  if (original) {
    const conClave = await descargarOpenrouter({ limite: 10, log: () => {} });
    if (conClave.ok) {
      assert.ok(conClave.modelos.length > 0);
      assert.match(conClave.cita, /Source: OpenRouter/);
      assert.match(conClave.cita, /CC BY 4\.0/);
      assert.match(conClave.url_api, /\/api\/v1\/datasets\/rankings-daily/);
    } else {
      assert.equal(conClave.saltada, true, conClave.motivo);
      assert.match(conClave.motivo, /401|403|clave/);
      assert.match(conClave.documentacion, /data-api/);
    }
  }

  delete process.env.OPENROUTER_API_KEY;
  const sinClave = await descargarOpenrouter({ limite: 10, log: () => {} });
  assert.equal(sinClave.saltada, true);
  assert.match(sinClave.motivo, /OPENROUTER_API_KEY/);
  if (original) process.env.OPENROUTER_API_KEY = original;
});

await prueba('ranking único: mejor modelo por compañía y sin campos de plan', async () => {
  const raiz = path.join(TEMP, 'resultados');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  await escribir(path.join(raiz, 'agentes', 'equivalencias.json'), {
    apps: {
      chatgpt: { lmarena_orgs: ['openai'] },
      claude: { lmarena_orgs: ['anthropic'] },
    },
  });
  await escribir(path.join(raiz, 'data', 'lmarena.json'), {
    licencia: 'CC BY 4.0',
    fecha_datos: '2026-11-22',
    categorias: {
      'text:coding': {
        fecha_datos: '2026-11-22',
        filas: [
          { posicion: 1, modelo: 'Modelo X', organizacion: 'openai', puntuacion: 1500, votos: 10, fecha: '2026-11-22' },
          { posicion: 2, modelo: 'Modelo Y', organizacion: 'anthropic', puntuacion: 1490, votos: 10, fecha: '2026-11-22' },
        ],
      },
    },
  });
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', empresa: 'OpenAI', orden: 1,
    modelos: { mejor: [{ nombre: 'Modelo X', id_lmarena: 'Modelo X' }] },
  });
  await escribir(path.join(raiz, 'data', 'ias', 'claude.json'), {
    slug: 'claude', nombre: 'Claude', empresa: 'Anthropic', orden: 2,
    modelos: { mejor: [] },
  });
  const r = await calcularResultados({ raiz, hoy: '2026-12-01', escribir: false, log: () => {} });
  const t = r.resultados[0];
  assert.equal(t.gratis, undefined, 'ya no existe la lista gratis');
  assert.equal(t.pagando, undefined, 'ya no existe la copia de transición pagando');
  assert.equal(t.ranking.length, 2, 'el ranking sale del mejor modelo de cada compañía en LMArena');
  for (const fila of t.ranking) {
    assert.equal(fila.nombre_plan, undefined);
    assert.equal(fila.nota_plan, undefined);
    assert.equal(fila.fuente_plan, undefined);
    assert.equal(fila.fecha_plan, undefined);
  }
});

await prueba('descarga directa caída: se mantienen los últimos resultados buenos', async () => {
  const raiz = path.join(TEMP, 'caida');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  await escribir(path.join(raiz, 'agentes', 'equivalencias.json'), {
    apps: { chatgpt: { lmarena_orgs: ['openai'] } },
  });
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', empresa: 'OpenAI', orden: 1, modelos: { mejor: [] },
  });
  const anterior = {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-11-30', fecha_datos: '2026-11-30',
    fuente_ranking: 'lmarena',
    fuentes: [{ nombre: 'LMArena', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', licencia: 'CC BY 4.0', fecha_datos: '2026-11-30' }],
    ranking: [{ slug: 'claude', nombre: 'Claude', modelo: 'Modelo Y', posicion: 2, nota: 1490 }],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), anterior);

  const r = await calcularResultados({ raiz, hoy: '2026-12-03', escribir: true, log: () => {} });
  assert.equal(r.resultados[0].preservado, true);
  assert.equal(r.resultados[0].ranking.length, 1);
  assert.equal(r.resultados[0].fecha_datos, '2026-11-30');
  const disco = await leerJson(path.join(raiz, 'data', 'resultados', 'programar.json'), null);
  assert.equal(disco.ranking.length, 1, 'no se puede machacar el resultado bueno con listas vacías');
  assert.equal(disco.fecha, '2026-11-30');
});

await prueba('LMArena vacía en mates: se ordena con los exámenes de Epoch AI', async () => {
  const raiz = path.join(TEMP, 'epoch-mates');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{
      slug: 'mates-y-deberes',
      titulo: 'Estudiar y hacer deberes de mates',
      descripcion: 'x',
      lmarena: ['text:math'],
      epoch: ['math_level_5'],
    }],
  });
  await escribir(path.join(raiz, 'agentes', 'equivalencias.json'), {
    apps: {
      chatgpt: { lmarena_orgs: ['openai'], epoch_orgs: ['OpenAI'] },
      claude: { lmarena_orgs: ['anthropic'], epoch_orgs: ['Anthropic'] },
    },
  });
  await escribir(path.join(raiz, 'data', 'lmarena.json'), {
    licencia: 'CC BY 4.0', fecha_datos: '2026-11-30', categorias: {},
  });
  await escribir(path.join(raiz, 'data', 'epoch.json'), {
    licencia: 'CC BY 4.0', fecha_datos: '2026-11-27',
    benchmarks: {
      math_level_5: {
        nombre: 'MATH Level 5', fecha_datos: '2026-11-27',
        resultados: [
          { modelo: 'gpt-5.6-luna_max', organizacion: 'OpenAI', puntuacion: 0.9833, fecha: '2026-08-06' },
          { modelo: 'claude-sonnet-5-5_max', organizacion: 'Anthropic', puntuacion: 0.95, fecha: '2026-09-30' },
        ],
      },
    },
  });
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', empresa: 'OpenAI', orden: 1, modelos: { mejor: [] },
  });
  await escribir(path.join(raiz, 'data', 'ias', 'claude.json'), {
    slug: 'claude', nombre: 'Claude', empresa: 'Anthropic', orden: 2, modelos: { mejor: [] },
  });

  const r = await calcularResultados({ raiz, hoy: '2026-12-03', escribir: false, log: () => {} });
  const mates = r.resultados[0];
  assert.equal(mates.fuente_ranking, 'epoch');
  assert.equal(mates.fecha_datos, '2026-11-27');
  assert.equal(mates.fuentes[0].nombre, 'Epoch AI');
  assert.equal(mates.ranking.length, 2, 'el ranking sale del mejor modelo de cada compañía en Epoch');
  assert.equal(mates.gratis, undefined);
  assert.equal(mates.ranking[0].slug, 'chatgpt');
  assert.equal(mates.ranking[0].posicion, 1);
  assert.equal(mates.ranking[0].nota, 0.9833);
});

await prueba('licencia cambiada: la fuente no se publica', async () => {
  // Sin internet: una descarga falsa que sigue en CC BY 4.0 (la propuesta dice MIT).
  const descargar = async () => ({ ok: true, licencia: 'CC BY 4.0', benchmarks: {} });
  const r = await verificarEpoch({ propuesta: { licencia: 'MIT', benchmarks: {} }, descargar });
  assert.equal(r.ok, false);
  assert.equal(r.licencia_cambiada, true);
  assert.equal(r.datos, null);
});

await prueba('guías: los números salen del código, sin pago, y el Revisor las comprueba', async () => {
  const raiz = path.join(TEMP, 'guias');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  const resultado = {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-12-01',
    fuente_ranking: 'lmarena',
    fuentes: [{ nombre: 'LMArena', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', licencia: 'CC BY 4.0', fecha_datos: '2026-11-22' }],
    ranking: [
      { slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500, categoria: 'text:coding' },
      { slug: 'claude', nombre: 'Claude', modelo: 'Modelo Y', posicion: 2, nota: 1490, categoria: 'text:coding' },
    ],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), resultado);
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', modelos: { mejor: [{ id_modelsdev: 'openai/modelo-x' }] },
  });
  await escribir(path.join(raiz, 'data', 'modelsdev.json'), {
    licencia: 'MIT', modelos: { 'openai/modelo-x': { lee_imagenes: true, razona: true, memoria_contexto: 100000 } },
  });
  const g = await generarGuias({ raiz, hoy: '2026-12-01', log: () => {} });
  assert.deepEqual(g.generadas, ['programar']);
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.equal(guia.ranking[0].posicion, 1);
  assert.equal(guia.pagando, undefined, 'la guía ya no lleva la copia de transición');
  assert.equal(guia.gratis, undefined);
  assert.match(guia.resumen, /ChatGPT con Modelo X/);
  assert.equal(guia.por_que, undefined, 'la guía ya no genera por_que');
  const textoGuia = [
    guia.titulo,
    guia.resumen,
    ...(guia.por_que ?? []),
    ...Object.values(guia.que_sabe_hacer ?? {}).flat(),
  ].join(' ');
  assert.ok(!hablaDePago(textoGuia), `la guía no puede hablar de pago: ${JSON.stringify(motivosDePago(textoGuia))}`);
  const revision = revisarGuia({ guia, resultado, hoy: '2026-12-01' });
  assert.equal(revision.estado, 'aprobado', revision.motivos.join('; '));

  const copia = JSON.parse(JSON.stringify(guia));
  copia.ranking[0].posicion = 99;
  const mala = revisarGuia({ guia: copia, resultado, hoy: '2026-12-01' });
  assert.equal(mala.estado, 'rechazado');
});

await prueba('guías sin datos: explican la causa real y no hablan de votos de LMArena', async () => {
  const raiz = path.join(TEMP, 'guias-sin-datos');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  const resultado = {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-12-03',
    fecha_datos: null, fuente_ranking: 'lmarena',
    fuentes: [{ nombre: 'LMArena', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', licencia: 'CC BY 4.0', fecha_datos: null }],
    ranking: [],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), resultado);
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', modelos: { mejor: [] },
  });
  await generarGuias({ raiz, hoy: '2026-12-03', log: () => {} });
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.match(guia.resumen, /Hoy no han llegado los datos de LMArena/);
  assert.equal(guia.por_que, undefined);
  assert.ok(!/votos públicos de LMArena/.test(JSON.stringify(guia)));
  const revision = revisarGuia({ guia, resultado, hoy: '2026-12-03' });
  assert.equal(revision.estado, 'aprobado', revision.motivos.join('; '));
});

function resultadoConApps(n = 8) {
  const ranking = Array.from({ length: n }, (_, i) => ({
    slug: `app${i + 1}`,
    nombre: `App ${i + 1}`,
    modelo: `Modelo ${i + 1}`,
    posicion: i + 1,
    nota: 1500 - i,
    categoria: 'text:coding',
  }));
  return {
    tarea: 'programar',
    titulo: 'Programar',
    descripcion: 'x',
    fecha: '2026-12-01',
    fuente_ranking: 'lmarena',
    fuentes: [{ nombre: 'LMArena', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', licencia: 'CC BY 4.0', fecha_datos: '2026-11-22' }],
    ranking,
  };
}

async function prepararGuia(raiz, resultado) {
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), resultado);
}

await prueba('guías: Redactor y Revisor comparan las mismas 5 apps del resultado', async () => {
  const raiz = path.join(TEMP, 'guias-cinco');
  const resultado = resultadoConApps(8);
  await prepararGuia(raiz, resultado);

  const g = await generarGuias({ raiz, hoy: '2026-12-01', log: () => {} });
  assert.deepEqual(g.generadas, ['programar']);
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.equal(guia.ranking.length, 5, 'el Redactor escribe las 5 primeras apps');
  assert.equal(guia.pagando, undefined);

  const revision = revisarGuia({ guia, resultado, hoy: '2026-12-01' });
  assert.equal(revision.estado, 'aprobado', revision.motivos.join('; '));

  const guiaCompleta = { ...guia, ranking: resultado.ranking };
  const rechazo = revisarGuia({ guia: guiaCompleta, resultado, hoy: '2026-12-01' });
  assert.equal(rechazo.estado, 'rechazado', 'el Revisor no acepta más apps de las que escribe el Redactor');
});

await prueba('guías: una guía rechazada se reescribe al día siguiente, una vez al día', async () => {
  const raiz = path.join(TEMP, 'guias-rechazada');
  const resultado = resultadoConApps(8);
  await prepararGuia(raiz, resultado);

  const g1 = await generarGuias({ raiz, hoy: '2026-12-01', log: () => {} });
  assert.deepEqual(g1.generadas, ['programar']);
  await escribir(path.join(raiz, 'agentes', 'revisor', 'estado', 'guias', 'programar.json'), {
    tarea: 'programar',
    estado: 'rechazado',
    motivos: ['prueba'],
  });

  const g2 = await generarGuias({ raiz, hoy: '2026-12-02', log: () => {} });
  assert.deepEqual(g2.generadas, ['programar'], 'al día siguiente se vuelve a escribir aunque la firma no cambie');
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.equal(guia.fecha, '2026-12-01', 'la fecha de creación no se mueve');
  assert.equal(guia.actualizado, '2026-12-01', 'si el ranking no cambia, la fecha de actualización tampoco');

  const g3 = await generarGuias({ raiz, hoy: '2026-12-02', log: () => {} });
  assert.deepEqual(g3.generadas, []);
  assert.ok(
    g3.omitidas.some((o) => o.tarea === 'programar' && /ya se rehízo hoy/.test(o.motivo)),
    'no se puede reescribir dos veces el mismo día',
  );
});

await prueba('guías: la guía publicada en formato viejo se rehace', async () => {
  const raiz = path.join(TEMP, 'guias-formato-viejo');
  const resultado = resultadoConApps(8);
  await prepararGuia(raiz, resultado);

  await generarGuias({ raiz, hoy: '2026-12-01', log: () => {} });
  await escribir(path.join(raiz, 'data', 'guias', 'programar.json'), {
    tarea: 'programar',
    resumen: 'Texto viejo que habla de gratis.',
    gratis: [{ slug: 'app1', nombre: 'App 1', posicion: 1 }],
    pagando: [{ slug: 'app2', nombre: 'App 2', posicion: 2 }],
  });

  const g2 = await generarGuias({ raiz, hoy: '2026-12-02', log: () => {} });
  assert.deepEqual(g2.generadas, ['programar'], 'si lo publicado es viejo se rehace aunque la firma no cambie');
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.equal(guia.fecha, '2026-12-01');
  assert.equal(guia.actualizado, '2026-12-01', 'el ranking no ha cambiado: no se pone fecha nueva');
  assert.ok(Array.isArray(guia.ranking));
  assert.equal(guia.gratis, undefined);
});

await prueba('fichas: los puntos de privacidad y especialidades no hablan de planes', async () => {
  const ficha = {
    slug: 'prueba',
    privacidad: {
      resumen: 'En el plan Pro puedes desactivar que entrenen con tus conversaciones.',
      puntos: [
        'Gratis hasta 5 proyectos',
        'En el plan Pro puedes desactivar que entrenen con tus conversaciones.',
        'Puedes borrar los chats cuando quieras',
      ],
    },
    especialidades: {
      puntos: ['Chatear gratis con modelos de IA', 'Crear imágenes'],
    },
  };

  const limpia = sanearFicha(ficha);
  assert.deepEqual(limpia.privacidad.puntos, [
    'Puedes desactivar que entrenen con tus conversaciones.',
    'Puedes borrar los chats cuando quieras',
  ]);
  assert.equal(limpia.privacidad.resumen, 'Puedes desactivar que entrenen con tus conversaciones.');
  assert.deepEqual(limpia.especialidades.puntos, ['Crear imágenes']);
  for (const punto of [...limpia.privacidad.puntos, ...limpia.especialidades.puntos]) {
    assert.ok(!hablaDePago(punto), `no puede hablar de pago: ${JSON.stringify(motivosDePago(punto))}`);
  }
  assert.equal(ficha.privacidad.puntos.length, 3, 'no se modifica la ficha original');
});

await prueba('Archivista: guarda solo cuando cambia algo y ya no lee pagando', async () => {
  const r1 = { tarea: 'programar', ranking: [{ slug: 'claude', posicion: 2, nota: 1490, modelo: 'Modelo Y' }] };
  const a = entradaDeResultado(r1, '2026-12-01');
  const b = entradaDeResultado(r1, '2026-12-02');
  assert.equal(hayCambio(a, b), false, 'sin cambios no debe haber entrada nueva');
  assert.ok(a.apps.claude.ranking, 'el histórico guarda ranking');
  assert.equal(a.apps.claude.gratis, undefined);
  assert.equal(a.apps.claude.pagando, undefined);
  const soloViejo = entradaDeResultado({ tarea: 'programar', pagando: r1.ranking }, '2026-12-02');
  assert.deepEqual(soloViejo.apps, {}, 'sin ranking no se archiva nada');
  const r2 = { ...r1, ranking: [{ slug: 'claude', posicion: 1, nota: 1500, modelo: 'Modelo Y' }] };
  assert.equal(hayCambio(a, entradaDeResultado(r2, '2026-12-02')), true);
});

await prueba('Puerta: una pasada saltada no lanza Verificador ni Cadena; una real sí', async () => {
  const hoy = '2026-12-01';
  const exploradorOk = { fecha: hoy, ejecutado: true, modo: 'programado' };
  const verificadorOk = { fecha: hoy, ok: true };

  assert.equal(decidir({ tipo: 'explorador', evento: 'schedule', marcas: {}, hoy, horaMadrid: 4 }).seguir, false);
  assert.equal(decidir({ tipo: 'explorador', evento: 'schedule', marcas: {}, hoy, horaMadrid: 6 }).seguir, true);
  assert.equal(
    decidir({ tipo: 'explorador', evento: 'schedule', marcas: { explorador: exploradorOk }, hoy, horaMadrid: 6 }).seguir,
    false,
  );
  assert.equal(decidir({ tipo: 'explorador', evento: 'workflow_dispatch', marcas: {}, hoy, horaMadrid: 4 }).seguir, true);

  assert.equal(decidir({ tipo: 'verificador', evento: 'workflow_run', marcas: {}, hoy }).seguir, false);
  assert.equal(
    decidir({ tipo: 'verificador', evento: 'workflow_run', marcas: { explorador: { ...exploradorOk, fecha: '2026-11-30' } }, hoy }).seguir,
    false,
  );
  assert.equal(decidir({ tipo: 'verificador', evento: 'workflow_run', marcas: { explorador: exploradorOk }, hoy }).seguir, true);
  assert.equal(decidir({ tipo: 'verificador', evento: 'workflow_dispatch', marcas: {}, hoy }).seguir, true);

  assert.equal(
    decidir({ tipo: 'cadena', evento: 'workflow_run', origen: 'workflow_run', marcas: {}, hoy }).seguir,
    false,
  );
  assert.equal(
    decidir({
      tipo: 'cadena',
      evento: 'workflow_run',
      origen: 'workflow_run',
      marcas: { explorador: exploradorOk, verificador: verificadorOk },
      hoy,
    }).seguir,
    true,
  );
  assert.equal(
    decidir({
      tipo: 'cadena',
      evento: 'workflow_run',
      origen: 'workflow_run',
      marcas: { explorador: exploradorOk, verificador: verificadorOk, cadena: { fecha: hoy } },
      hoy,
    }).seguir,
    false,
  );
  assert.equal(
    decidir({
      tipo: 'cadena',
      evento: 'workflow_run',
      origen: 'workflow_run',
      marcas: { explorador: exploradorOk, verificador: verificadorOk, cadena: { fecha: hoy, modo: 'manual' } },
      hoy,
    }).seguir,
    true,
  );
  assert.equal(
    decidir({ tipo: 'cadena', evento: 'workflow_run', origen: 'workflow_dispatch', marcas: { verificador: verificadorOk }, hoy }).seguir,
    true,
  );
  assert.equal(decidir({ tipo: 'cadena', evento: 'workflow_dispatch', marcas: {}, hoy }).seguir, true);
});

await prueba('Puerta: el despertador cuenta como la pasada programada', async () => {
  const hoy = '2026-12-05';
  const exploradorOk = { fecha: hoy, ejecutado: true, modo: 'programado' };
  const despertador = { evento: 'workflow_dispatch', despertador: true };

  assert.equal(decidir({ tipo: 'explorador', ...despertador, marcas: {}, hoy, horaMadrid: 5 }).seguir, false);
  assert.equal(decidir({ tipo: 'explorador', ...despertador, marcas: {}, hoy, horaMadrid: 6 }).seguir, true);
  assert.equal(
    decidir({ tipo: 'explorador', ...despertador, marcas: { explorador: exploradorOk }, hoy, horaMadrid: 7 }).seguir,
    false,
  );
  assert.equal(
    decidir({ tipo: 'explorador', evento: 'schedule', marcas: { explorador: exploradorOk }, hoy, horaMadrid: 6 }).seguir,
    false,
  );
  assert.equal(
    decidir({ tipo: 'explorador', evento: 'workflow_dispatch', despertador: false, marcas: { explorador: exploradorOk }, hoy, horaMadrid: 5 })
      .seguir,
    true,
  );
});

await prueba('Despensero: el despertador no repite la pasada del día', async () => {
  const hoy = '2026-12-05';
  const previoOk = { fecha_dia: hoy, modo: 'programado', estado: 'ok' };

  assert.equal(
    motivoSaltarPasada({ evento: 'workflow_dispatch', despertador: true, horaMadrid: 6, hoy, previo: null }),
    'hora',
  );
  assert.equal(
    motivoSaltarPasada({ evento: 'workflow_dispatch', despertador: true, horaMadrid: 7, hoy, previo: null }),
    null,
  );
  assert.equal(
    motivoSaltarPasada({ evento: 'workflow_dispatch', despertador: true, horaMadrid: 8, hoy, previo: previoOk }),
    'repetida',
  );
  assert.equal(
    motivoSaltarPasada({ evento: 'schedule', despertador: false, horaMadrid: 8, hoy, previo: previoOk }),
    'repetida',
  );
  assert.equal(
    motivoSaltarPasada({ evento: 'workflow_dispatch', despertador: false, horaMadrid: 6, hoy, previo: previoOk }),
    null,
  );
});

await prueba('Cadena: se marca tras un Explorador del despertador', async () => {
  const raiz = path.join(TEMP, 'cadena-despertador');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'agentes', 'registro', 'explorador-ok.json'), {
    fecha: HOY,
    ejecutado: true,
    modo: 'programado',
  });
  await escribir(path.join(raiz, 'agentes', 'registro', 'verificador-ok.json'), {
    fecha: HOY,
    ok: true,
    modo: 'programado',
  });

  const r = spawnSync(process.execPath, [path.join(RAIZ, 'agentes', 'comun', 'gate.mjs'), 'marcar', 'cadena'], {
    cwd: raiz,
    encoding: 'utf8',
    windowsHide: true,
    env: {
      ...process.env,
      TOKENTAPAS_RAIZ: raiz,
      GITHUB_EVENT_NAME: 'workflow_run',
      GITHUB_EVENT_WORKFLOW_RUN_EVENT: 'workflow_run',
    },
  });
  assert.equal(r.status, 0, r.stderr);
  const marca = await leerJson(path.join(raiz, 'agentes', 'registro', 'cadena-ok.json'), null);
  assert.equal(marca?.fecha, HOY);
  assert.equal(marca?.ejecutado, true);
  assert.equal(marca?.modo, 'programado');
});

await prueba('recuento real: 18 tareas con ranking y sin transición de pago', async () => {
  const lmarena = await leerJson(path.join(RAIZ, 'data', 'lmarena.json'), null);
  assert.ok(lmarena, 'hace falta data/lmarena.json (se genera con el Verificador)');
  const r = await calcularResultados({ raiz: RAIZ, hoy: '2026-12-01', escribir: false, log: () => {} });
  assert.equal(r.resultados.length, 18);
  for (const t of r.resultados) {
    console.log(`   ${t.tarea}: ranking ${t.ranking.length}`);
    assert.equal(t.pagando, undefined);
  }
  assert.ok(r.resultados.some((t) => t.ranking.length > 0), 'debe haber apps en el ranking');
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
  assert.equal(r.status, 0, `${(r.stdout ?? '').slice(-600)}\n${(r.stderr ?? '').slice(-600)}`);
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
