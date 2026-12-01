import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { comprobarDominio, consumirAvisos, pedir, pedirJson, valorarRobots } from '../comun/red.mjs';
import { parsearFeed } from '../comun/rss.mjs';
import { calcularResultados } from '../comun/resultados.mjs';
import { descargarLmarena } from '../explorador/lib/lmarena.mjs';
import { descargarEpoch } from '../explorador/lib/epoch.mjs';
import { descargarModelsdev } from '../explorador/lib/modelsdev.mjs';
import { descargarOpenrouter } from '../explorador/lib/openrouter.mjs';
import { verificarEntradaModelo, verificarEpoch } from '../verificador/lib/fuentes.mjs';
import { generarGuias } from '../redactor/lib/guias.mjs';
import { revisarGuia } from '../revisor/lib/guias.mjs';
import { entradaDeResultado, hayCambio } from '../archivista/lib/tareas.mjs';
import { decidir } from '../comun/marcas.mjs';
import { actualizarConRss } from '../comun/modelos-gratis.mjs';
import { leerJson } from '../comun/util.mjs';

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

await prueba('lista blanca: Meta, X y Reddit se rechazan', async () => {
  for (const url of ['https://meta.ai/', 'https://www.facebook.com/x', 'https://x.com/a', 'https://reddit.com/r/a']) {
    const r = await comprobarDominio(url);
    assert.equal(r.permitido, false, `${url} debería estar prohibido`);
  }
  const pricing = await comprobarDominio('https://openai.com/chatgpt/pricing/');
  assert.equal(pricing.permitido, false, 'las páginas de precios no se abren');
  const feed = await comprobarDominio('https://openai.com/news/rss.xml');
  assert.equal(feed.permitido, true, 'el RSS oficial sí se permite');
  const hf = await comprobarDominio('https://datasets-server.huggingface.co/filter?x=1');
  assert.equal(hf.permitido, true, 'la API de LMArena sí se permite');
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

await prueba('modelo por plan: se rechaza un cambio sin cita literal', async () => {
  const feeds = [{ url: 'https://openai.com/news/rss.xml' }];
  const malo = await verificarEntradaModelo({
    app: 'chatgpt',
    entrada: {
      nombre: 'GPT-5.1',
      plan: 'pago',
      fuente: feeds[0].url,
      cita: 'GPT-9 Luna is now the default for free users.',
      fecha: HOY,
    },
    feeds,
    hoy: HOY,
  });
  assert.equal(malo.ok, false, 'una cita que no está en el RSS debe rechazarse');

  const bueno = await verificarEntradaModelo({
    app: 'chatgpt',
    entrada: {
      nombre: 'GPT-5.1',
      plan: 'pago',
      fuente: feeds[0].url,
      cita: 'GPT-5.1 starts rolling out today to paid users.',
      fecha: HOY,
    },
    feeds,
    hoy: HOY,
  });
  assert.equal(bueno.ok, true, bueno.motivo);
});

await prueba('Gratis sin modelo confirmado: la app no sale', async () => {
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
    modelos: { gratis: [], pago: [{ nombre: 'Modelo X', id_lmarena: 'Modelo X' }] },
  });
  await escribir(path.join(raiz, 'data', 'ias', 'claude.json'), {
    slug: 'claude', nombre: 'Claude', empresa: 'Anthropic', orden: 2,
    modelos: { gratis: [], pago: [] },
  });
  let r = await calcularResultados({ raiz, hoy: '2026-12-01', escribir: false, log: () => {} });
  assert.equal(r.resultados[0].gratis.length, 0, 'sin modelo gratis confirmado no debe salir nadie en Gratis');
  assert.equal(r.resultados[0].pagando.length, 2, 'Pagando sale del mejor modelo de cada compañía en LMArena');

  await escribir(path.join(raiz, 'data', 'ias', 'claude.json'), {
    slug: 'claude', nombre: 'Claude', empresa: 'Anthropic', orden: 2,
    modelos: { gratis: [{ nombre: 'Modelo Y', id_lmarena: 'Modelo Y' }], pago: [] },
  });
  r = await calcularResultados({ raiz, hoy: '2026-12-01', escribir: false, log: () => {} });
  assert.equal(r.resultados[0].gratis.length, 1);
  assert.equal(r.resultados[0].gratis[0].slug, 'claude');
});

await prueba('licencia cambiada: la fuente no se publica', async () => {
  const r = await verificarEpoch({ propuesta: { licencia: 'MIT', benchmarks: {} } });
  assert.equal(r.ok, false);
  assert.equal(r.licencia_cambiada, true);
  assert.equal(r.datos, null);
});

await prueba('guías: los números salen del código y el Revisor las comprueba', async () => {
  const raiz = path.join(TEMP, 'guias');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  const resultado = {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-12-01',
    fuentes: [{ nombre: 'LMArena', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', licencia: 'CC BY 4.0', fecha_datos: '2026-11-22' }],
    gratis: [{ slug: 'claude', nombre: 'Claude', modelo: 'Modelo Y', posicion: 2, nota: 1490, categoria: 'text:coding' }],
    pagando: [{ slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500, categoria: 'text:coding' }],
  };
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), resultado);
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', modelos: { gratis: [], pago: [{ id_modelsdev: 'openai/modelo-x' }] },
  });
  await escribir(path.join(raiz, 'data', 'modelsdev.json'), {
    licencia: 'MIT', modelos: { 'openai/modelo-x': { lee_imagenes: true, razona: true, memoria_contexto: 100000 } },
  });
  const g = await generarGuias({ raiz, hoy: '2026-12-01', log: () => {} });
  assert.deepEqual(g.generadas, ['programar']);
  const guia = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), 'utf8'));
  assert.equal(guia.gratis[0].posicion, 2);
  assert.equal(guia.pagando[0].nota, 1500);
  assert.ok(!/España/.test(JSON.stringify(guia)));
  const revision = revisarGuia({ guia, resultado, hoy: '2026-12-01' });
  assert.equal(revision.estado, 'aprobado', revision.motivos.join('; '));

  const copia = JSON.parse(JSON.stringify(guia));
  copia.gratis[0].posicion = 99;
  const mala = revisarGuia({ guia: copia, resultado, hoy: '2026-12-01' });
  assert.equal(mala.estado, 'rechazado');
});

await prueba('Archivista: guarda solo cuando cambia algo', async () => {
  const r1 = { tarea: 'programar', gratis: [{ slug: 'claude', posicion: 2, nota: 1490, modelo: 'Modelo Y' }], pagando: [] };
  const a = entradaDeResultado(r1, '2026-12-01');
  const b = entradaDeResultado(r1, '2026-12-02');
  assert.equal(hayCambio(a, b), false, 'sin cambios no debe haber entrada nueva');
  const r2 = { ...r1, gratis: [{ slug: 'claude', posicion: 1, nota: 1500, modelo: 'Modelo Y' }] };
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

await prueba('modelos-gratis: un anuncio más antiguo que el dato actual se rechaza', async () => {
  const datos = {
    version: 1,
    actualizado: '2026-11-30',
    apps: {
      chatgpt: {
        nombre: 'GPT-5.6 Luna',
        id_lmarena: 'GPT-5.6 Luna',
        fuente: 'https://openai.com/news/rss.xml',
        nota: 'dato actual',
        fecha: '2026-11-30',
      },
    },
  };
  const viejo = actualizarConRss({
    datos,
    propuestas: [
      {
        slug: 'chatgpt',
        nombre: 'GPT-5.1',
        id_lmarena: 'GPT-5.1',
        fuente: 'https://openai.com/news/rss.xml',
        nota: 'anuncio viejo',
        fecha: '2025-11-12',
      },
    ],
    hoy: '2026-12-01',
  });
  assert.equal(viejo.cambios.length, 0);
  assert.equal(viejo.datos.apps.chatgpt.nombre, 'GPT-5.6 Luna');
  assert.match(viejo.ignorados[0].motivo, /no es más nuevo/);

  const nuevo = actualizarConRss({
    datos,
    propuestas: [
      {
        slug: 'chatgpt',
        nombre: 'GPT-6 Luna',
        id_lmarena: 'GPT-6 Luna',
        fuente: 'https://openai.com/news/rss.xml',
        nota: 'anuncio nuevo',
        fecha: '2026-12-01',
      },
    ],
    hoy: '2026-12-01',
  });
  assert.equal(nuevo.cambios.length, 1);
  assert.equal(nuevo.datos.apps.chatgpt.nombre, 'GPT-6 Luna');
});

await prueba('recuento real de Gratis y Pagando en las 18 tareas', async () => {
  const lmarena = await leerJson(path.join(RAIZ, 'data', 'lmarena.json'), null);
  assert.ok(lmarena, 'hace falta data/lmarena.json (se genera con el Verificador)');
  const r = await calcularResultados({ raiz: RAIZ, hoy: '2026-12-01', escribir: false, log: () => {} });
  assert.equal(r.resultados.length, 18);
  for (const t of r.resultados) {
    console.log(`   ${t.tarea}: Gratis ${t.gratis.length}, Pagando ${t.pagando.length}`);
  }
  assert.ok(r.resultados.some((t) => t.pagando.length > 0), 'debe haber apps en Pagando');
});

await prueba('npm run build', async () => {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const conCli = existsSync(npmCli);
  const comando = conCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const args = conCli ? [npmCli, 'run', 'build'] : ['run', 'build'];
  const r = spawnSync(comando, args, {
    cwd: RAIZ,
    encoding: 'utf8',
    timeout: 300000,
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


