import assert from 'node:assert/strict';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { comprobarDominio, consumirAvisos, pedir } from '../comun/red.mjs';
import { leerJson, sumarDias } from '../comun/util.mjs';
import {
  actualizarTendencias,
  crearFiltroIA,
  filtrarItemsIA,
  normalizarTema,
  parsearFeedTendencias,
  resumenTendencias,
} from '../analista/lib/tendencias.mjs';
import { resumirWikipedia } from '../analista/lib/wikipedia.mjs';
import { combinarTemas } from '../analista/lib/temas.mjs';
import { escribirPropuestas } from '../analista/lib/propuestas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-analista-tendencias');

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

await prueba('RSS de ejemplo: solo se queda lo de IA y guarda el tráfico tal cual', async () => {
  const xml = await readFile(path.join(AQUI, 'fixtures', 'tendencias-rss.xml'), 'utf8');
  const feed = parsearFeedTendencias(xml);
  assert.ok(feed.items.length >= 15, `el ejemplo debe traer bastantes búsquedas (${feed.items.length})`);

  const ia = filtrarItemsIA(feed.items, crearFiltroIA());
  const titulos = ia.map((item) => item.titulo);

  for (const esperado of [
    'ChatGPT', 'Inteligencia artificial', 'Claude', 'DeepSeek', 'Ingeniería de prompts',
    'Gemini', 'Mistral AI', '人工知能', 'Qwen', 'Prompt engineering',
    'Meta AI', 'Grok',
  ]) {
    assert.ok(titulos.includes(esperado), `debería quedarse «${esperado}»`);
  }

  for (const fuera of [
    'Real Madrid contra Barcelona', 'Gran Hermano', 'El tiempo en Sevilla',
    'Apple Vision Pro', 'Noticias de hoy',
    // Revisión de Claude (7 dic): nombres que también son personas o cosas, solos, no cuentan.
    'Kimi', 'Sora',
  ]) {
    assert.ok(!titulos.includes(fuera), `no debería guardar «${fuera}»`);
  }
  const filtro = crearFiltroIA();
  for (const [titulo, esperado] of [
    ['Kimi Antonelli', false], ['Gemini horóscopo', false], ['e aí', false], ['Claude Makélélé', false],
    ['Kimi AI', true], ['Gemini 4', true], ['Llama 4', true], ['GPT-5', true],
  ]) {
    assert.equal(filtro(titulo), esperado, `«${titulo}» debería ser ${esperado ? 'IA' : 'no IA'}`);
  }

  assert.equal(ia.find((item) => item.titulo === 'ChatGPT')?.trafico, '2,000+');
  assert.equal(ia.find((item) => item.titulo === 'Qwen')?.trafico, null);
});

await prueba('dos días seguidos suman días y países; el tráfico es el del día más alto', async () => {
  const dia1 = {
    ES: [{ titulo: 'ChatGPT', trafico: '500+' }],
    MX: [{ titulo: 'ChatGPT', trafico: '200+' }, { titulo: 'Gemini', trafico: '100+' }],
  };
  let estado = actualizarTendencias({
    existente: null,
    porPais: dia1,
    hoy: '2026-12-01',
    maxDias: 60,
  });
  let resumen = resumenTendencias({ estado, hoy: '2026-12-01', dias: 7 });
  let chatgpt = resumen.terminos.find((tema) => tema.tema === 'ChatGPT');
  assert.equal(chatgpt?.dias, 1);
  assert.equal(chatgpt?.paises, 2);

  const dia2 = {
    ES: [{ titulo: 'ChatGPT', trafico: '800+' }],
    AR: [{ titulo: 'ChatGPT', trafico: '100+' }, { titulo: 'Claude', trafico: '50+' }],
  };
  estado = actualizarTendencias({
    existente: estado,
    porPais: dia2,
    hoy: '2026-12-02',
    maxDias: 60,
  });
  resumen = resumenTendencias({ estado, hoy: '2026-12-02', dias: 7 });
  chatgpt = resumen.terminos.find((tema) => tema.tema === 'ChatGPT');
  assert.equal(chatgpt?.dias, 2);
  assert.equal(chatgpt?.paises, 3);
  assert.equal(chatgpt?.trafico, '800+');
  assert.equal(estado.dias.length, 2);
});

await prueba('más de 60 días: se recorta lo viejo y se recalculan primera y última', async () => {
  let estado = null;
  const primeraFecha = '2026-01-01';
  for (let i = 0; i < 61; i += 1) {
    const fecha = sumarDias(primeraFecha, i);
    estado = actualizarTendencias({
      existente: estado,
      porPais: { ES: [{ titulo: 'DeepSeek', trafico: '100+' }] },
      hoy: fecha,
      maxDias: 60,
    });
  }

  assert.equal(estado.dias.length, 60, 'solo se guardan 60 días');
  assert.equal(estado.dias[0], sumarDias(primeraFecha, 1));
  assert.equal(estado.dias[59], sumarDias(primeraFecha, 60));

  const termino = estado.terminos[normalizarTema('DeepSeek')];
  assert.equal(termino?.dias, 60);
  assert.equal(termino?.primera, sumarDias(primeraFecha, 1));
  assert.equal(termino?.ultima, sumarDias(primeraFecha, 60));
});

await prueba('lista blanca: /explore y rutas internas de Trends se rechazan', async () => {
  const permitidas = [
    'https://trends.google.com/trending/rss?geo=ES',
    'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/es.wikipedia/all-access/user/ChatGPT/daily/20261201/20261207',
  ];
  for (const url of permitidas) {
    const r = await comprobarDominio(url);
    assert.equal(r.permitido, true, `${url} debería permitirse: ${r.motivo}`);
  }

  const prohibidas = [
    'https://trends.google.com/explore?q=ia',
    'https://trends.google.com/trends/explore?q=ia',
    'https://trends.google.com/trends/api/explore',
    'https://wikimedia.org/api/rest_v1/page/summary/ChatGPT',
  ];
  for (const url of prohibidas) {
    const r = await comprobarDominio(url);
    assert.equal(r.permitido, false, `${url} debería rechazarse`);
  }

  consumirAvisos();
  const r = await pedir('https://trends.google.com/explore?q=ia');
  assert.equal(r.ok, false);
  assert.equal(r.rechazada, true);
  assert.ok(consumirAvisos().some((aviso) => aviso.tipo === 'dominio'));
});

await prueba('Wikipedia de ejemplo: calcula subidas, bajadas y temas nuevos', async () => {
  const r = resumirWikipedia({
    filas: [
      { tema: 'ChatGPT', proyecto: 'es.wikipedia', titulo: 'ChatGPT', actual: 700, anterior: 600 },
      { tema: 'ChatGPT', proyecto: 'en.wikipedia', titulo: 'ChatGPT', actual: 500, anterior: 400 },
      { tema: 'Claude', proyecto: 'es.wikipedia', titulo: 'Claude (chatbot)', actual: 650, anterior: 500 },
      { tema: 'DeepSeek', proyecto: 'es.wikipedia', titulo: 'DeepSeek', actual: 300, anterior: 500 },
      { tema: 'Qwen', proyecto: 'es.wikipedia', titulo: 'Qwen', actual: 100, anterior: 0 },
      { tema: 'Kimi', proyecto: 'es.wikipedia', titulo: 'Kimi (chatbot)', error: '404' },
    ],
  });

  const chatgpt = r.temas.find((tema) => tema.tema === 'ChatGPT');
  assert.equal(chatgpt?.actual, 1200);
  assert.equal(chatgpt?.anterior, 1000);
  assert.equal(chatgpt?.porcentaje, 20);
  assert.equal(chatgpt?.proyectos.length, 2);
  assert.equal(chatgpt?.sube, false);

  assert.ok(r.subidas.some((tema) => tema.tema === 'Claude' && tema.porcentaje === 30));
  assert.ok(r.bajadas.some((tema) => tema.tema === 'DeepSeek' && tema.porcentaje === -40));

  const qwen = r.temas.find((tema) => tema.tema === 'Qwen');
  assert.equal(qwen?.nuevo, true);
  assert.equal(qwen?.porcentaje, null);
  assert.equal(r.errores, 1);
});

await prueba('temas que suben: junta las dos fuentes y mira si ya hay guía o clase', async () => {
  const contenido = [
    { tipo: 'clase', slug: 'el-prompt-perfecto', titulo: 'El prompt perfecto', descripcion: 'Cómo pedirle las cosas a una IA.' },
  ];
  const temas = combinarTemas({
    tendencias: [{ tema: 'Prompt', dias: 3, paises: 2, trafico: '100+' }],
    wikipedia: {
      temas: [{ tema: 'Prompt', porcentaje: 40, actual: 140, anterior: 100, proyectos: [{}] }],
    },
    contenidoWeb: contenido,
  });

  assert.equal(temas.length, 1);
  assert.equal(temas[0].fuente, 'Google Trends y Wikimedia');
  assert.equal(temas[0].ya_en_web?.[0]?.slug, 'el-prompt-perfecto');
});

await prueba('propuestas: se descartan pago, países, enlaces, cifras inventadas y herramientas generales', async () => {
  const datos = {
    periodo: { desde: '2026-12-01', hasta: '2026-12-07' },
    numero_de_propuestas: 4,
    propuestas_min: 3,
    propuestas_max: 5,
    visitas: { total: 10, anterior: 5, diferencia: 5, porcentaje: 100 },
    paginas: [],
    referentes: [],
    seo: { ok: true, problemas: [] },
    tendencias: [{ tema: 'ChatGPT', dias: 2, paises: 2, fuente: 'Google Trends', ya_en_web: [] }],
    wikipedia: { subidas: [{ tema: 'Claude', porcentaje: 30, actual: 650, anterior: 500 }], bajadas: [] },
    fuentes: [{ nombre: 'Google Trends', cita: 'Data source: Google Trends (https://www.google.com/trends)' }],
  };

  const preguntar = async () => ({
    json: {
      propuestas: [
        {
          tipo: 'guia-nueva',
          titulo: 'Una guía práctica de ChatGPT',
          porque: 'ChatGPT aparece 2 días en las búsquedas y no hay una guía que explique cómo sacarle partido.',
          datos_usados: ['2 días'],
        },
        {
          tipo: 'mejora',
          titulo: 'Mejorar la clase de Claude',
          porque: 'Claude sube un 30 % en Wikipedia y la clase actual se queda corta.',
          datos_usados: ['30 %'],
        },
        {
          tipo: 'seo',
          titulo: 'Añadir los precios de ChatGPT',
          porque: 'Hay búsquedas de precios y planes que no se aprovechan en la web.',
          datos_usados: [],
        },
        {
          tipo: 'mejora',
          titulo: 'Contenido para España',
          porque: 'Hay que adaptar la guía a España y a sus costumbres para que la gente lo entienda.',
          datos_usados: [],
        },
        {
          tipo: 'mejora',
          titulo: 'Guía de 99 trucos',
          porque: 'Una guía con 99 trucos nuevos para la web y para la escuela.',
          datos_usados: ['99'],
        },
        {
          tipo: 'guia-nueva',
          titulo: 'Herramientas para crear imágenes',
          porque: 'Propongo usar ChatGPT para crear imágenes en la guía de imágenes.',
          datos_usados: [],
          herramientas: ['ChatGPT'],
        },
        {
          tipo: 'mejora',
          titulo: 'Mejorar la guía de Gemini',
          porque: 'Puedes ver más en https://example.com/gemini y así la guía queda mejor.',
          datos_usados: [],
        },
      ],
    },
  });

  const r = await escribirPropuestas({ datos, preguntar });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.propuestas.length, 2);
  assert.ok(r.propuestas.every((p) => ['guia-nueva', 'clase-nueva', 'mejora', 'seo'].includes(p.tipo)));
  assert.ok(!r.propuestas.some((p) => /precio|plan|españa|99|example/i.test(`${p.titulo} ${p.porque}`)));
  assert.ok(r.descartadas.length >= 5, 'debe explicar por qué descarta las demás');
});

await prueba('sin claves (ni Cloudflare ni DeepSeek): termina bien y deja el informe', async () => {
  const raiz = path.join(TEMP, 'sin-claves');
  await rm(raiz, { recursive: true, force: true });
  await mkdir(path.join(raiz, 'agentes', 'analista', 'estado'), { recursive: true });
  await mkdir(path.join(raiz, 'control'), { recursive: true });

  const r = spawnSync(process.execPath, [path.join(RAIZ, 'agentes', 'analista', 'index.mjs')], {
    cwd: raiz,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 120000,
    env: {
      ...process.env,
      TOKENTAPAS_RAIZ: raiz,
      ANALISTA_SIN_RED: '1',
      ANALISTA_SITIO: 'http://127.0.0.1:9',
      CF_API_TOKEN: '',
      CF_ACCOUNT_ID: '',
      CF_SITE_TAG: '',
      DEEPSEEK_API_KEY: '',
    },
  });

  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  const salida = await leerJson(path.join(raiz, 'control', 'analista.json'), null);
  assert.ok(salida, 'debe escribir control/analista.json');
  assert.equal(salida.estado, 'sin-claves');
  assert.deepEqual(salida.propuestas, []);
  assert.ok(Array.isArray(salida.tendencias));
  assert.ok(salida.fuentes.some((fuente) => /Data source: Google Trends/.test(fuente.cita)));
  assert.ok(salida.fuentes.some((fuente) => /Wikimedia/.test(fuente.cita)));

  const control = await leerJson(path.join(raiz, 'control', 'agentes.json'), []);
  assert.ok(control.some((fila) => fila.id === 'analista'));
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const fallo of fallos) console.log(`- ${fallo.nombre}: ${fallo.error}`);
  process.exitCode = 1;
}
