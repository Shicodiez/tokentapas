import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { esFormatoNuevo } from '../comun/guias.mjs';
import { quitarCamposDePago } from '../comun/fichas.mjs';
import { migrarHistoricoTareas, migrarRaiz } from '../herramientas/migrar-sin-pago.mjs';
import { generarGuias } from '../redactor/lib/guias.mjs';
import { entradaDeResultado, hayCambio, ultimaEntrada } from '../archivista/lib/tareas.mjs';
import { avisosDeCamposDePago } from '../vigilante/lib/datos.mjs';
import { leerJson } from '../comun/util.mjs';
import { avisosPlanGratis, IAS_PLAN_GRATIS } from '../vigilante/lib/plan-gratis.mjs';
import { motivosDePago } from '../comun/sin-pago.mjs';
import { readFileSync } from 'node:fs';

const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-sin-pago');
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

await prueba('formato de guía: pagando cuenta como formato viejo', async () => {
  assert.equal(esFormatoNuevo({ ranking: [] }), true);
  assert.equal(esFormatoNuevo({ ranking: [], pagando: [] }), false);
  assert.equal(esFormatoNuevo({ ranking: [], gratis: [] }), false);
});

await prueba('Verificador: una ficha vieja pierde modelos.pago y los campos de precios', async () => {
  const vieja = {
    slug: 'chatgpt',
    nombre: 'ChatGPT',
    precios: { planes: [] },
    precios_url: 'https://example.com/precios',
    plan_gratis: { resumen: 'x' },
    ofertas: [],
    historico_precios: [],
    modelos: {
      mejor: [{ nombre: 'Modelo X' }],
      pago: [{ nombre: 'Modelo X' }],
      gratis: [{ nombre: 'Modelo Y' }],
    },
  };
  const limpia = quitarCamposDePago(vieja);
  assert.deepEqual(limpia.modelos, { mejor: [{ nombre: 'Modelo X' }] });
  assert.equal(limpia.precios, undefined);
  assert.equal(limpia.precios_url, undefined);
  assert.equal(limpia.plan_gratis, undefined);
  assert.equal(limpia.ofertas, undefined);
  assert.equal(limpia.historico_precios, undefined);
  assert.equal(vieja.modelos.pago.length, 1, 'no se modifica la ficha original');
});

await prueba('Redactor: una guía publicada con pagando se rehace', async () => {
  const raiz = path.join(TEMP, 'guia-pagando');
  await rm(raiz, { recursive: true, force: true });
  await escribir(path.join(raiz, 'data', 'tareas.json'), {
    version: 1,
    tareas: [{ slug: 'programar', titulo: 'Programar', descripcion: 'x', lmarena: ['text:coding'] }],
  });
  const ranking = [
    { slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500, categoria: 'text:coding' },
  ];
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), {
    tarea: 'programar', titulo: 'Programar', descripcion: 'x', fecha: '2026-12-01',
    fuente_ranking: 'lmarena',
    fuentes: [{ nombre: 'LMArena', licencia: 'CC BY 4.0', fecha_datos: '2026-11-22' }],
    ranking,
  });
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt', nombre: 'ChatGPT', modelos: { mejor: [{ id_modelsdev: 'openai/modelo-x' }] },
  });
  await generarGuias({ raiz, hoy: '2026-12-01', log: () => {} });
  await escribir(path.join(raiz, 'data', 'guias', 'programar.json'), {
    tarea: 'programar',
    ranking,
    pagando: ranking,
    resumen: 'Guía vieja con transición.',
  });
  const g = await generarGuias({ raiz, hoy: '2026-12-02', log: () => {} });
  assert.deepEqual(g.generadas, ['programar']);
  const guia = await leerJson(path.join(raiz, 'agentes', 'borradores', 'guias', 'programar.json'), null);
  assert.equal(guia.pagando, undefined);
  assert.equal(guia.generado, '2026-12-02');
  assert.equal(guia.actualizado, '2026-12-01', 'si el ranking no cambia, no se pone fecha nueva');
});

await prueba('Migración: limpia los datos, dos veces seguidas no cambia nada', async () => {
  const raiz = path.join(TEMP, 'migracion');
  await rm(raiz, { recursive: true, force: true });

  await escribir(path.join(raiz, 'data', 'historico', 'tareas', 'programar.json'), [
    {
      fecha: '2026-12-01',
      tarea: 'programar',
      apps: {
        chatgpt: {
          ranking: { posicion: 1, nota: 1500, modelo: 'Modelo X' },
          gratis: { posicion: 2, nota: 1400, modelo: 'Modelo Z' },
          pagando: { posicion: 1, nota: 1500, modelo: 'Modelo X' },
        },
        claude: { gratis: { posicion: 3, nota: 1300, modelo: 'Modelo Y' } },
      },
    },
    {
      fecha: '2026-12-02',
      tarea: 'programar',
      apps: {
        chatgpt: {
          ranking: { posicion: 1, nota: 1500, modelo: 'Modelo X' },
          pagando: { posicion: 1, nota: 1500, modelo: 'Modelo X' },
        },
      },
    },
    {
      fecha: '2026-12-03',
      tarea: 'programar',
      apps: {
        claude: { ranking: { posicion: 2, nota: 1490, modelo: 'Modelo Y' } },
      },
    },
  ]);
  await escribir(path.join(raiz, 'data', 'ias', 'chatgpt.json'), {
    slug: 'chatgpt',
    nombre: 'ChatGPT',
    precios: { planes: [] },
    plan_gratis: { resumen: 'x' },
    ofertas: [],
    historico_precios: [],
    modelos: { mejor: [{ nombre: 'Modelo X' }], pago: [{ nombre: 'Modelo X' }] },
  });
  await escribir(path.join(raiz, 'data', 'resultados', 'programar.json'), {
    tarea: 'programar',
    ranking: [{ slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500 }],
    pagando: [{ slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500 }],
  });
  await escribir(path.join(raiz, 'data', 'resultados', 'indice.json'), {
    tareas: [{ tarea: 'programar', ranking: 1, pagando: 1 }],
  });
  await escribir(path.join(raiz, 'data', 'guias', 'programar.json'), {
    tarea: 'programar',
    ranking: [{ slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500 }],
    pagando: [{ slug: 'chatgpt', nombre: 'ChatGPT', modelo: 'Modelo X', posicion: 1, nota: 1500 }],
  });
  await escribir(path.join(raiz, 'data', 'modelos-gratis.json'), { modelos: [] });

  const primera = await migrarRaiz({ raiz, log: () => {} });
  assert.ok(primera.cambios.includes('data/historico/tareas/programar.json'));
  assert.ok(primera.cambios.includes('data/ias/chatgpt.json'));
  assert.ok(primera.cambios.includes('data/resultados/programar.json'));
  assert.ok(primera.cambios.includes('data/resultados/indice.json'));
  assert.ok(primera.cambios.includes('data/guias/programar.json'));
  assert.ok(primera.sobran.includes('data/modelos-gratis.json'), 'el script avisa, pero no borra');

  const historico = await leerJson(path.join(raiz, 'data', 'historico', 'tareas', 'programar.json'), null);
  assert.equal(historico.length, 2, 'se quita la entrada repetida y la que se queda sin apps');
  assert.deepEqual(historico[0].apps, {
    chatgpt: { ranking: { posicion: 1, nota: 1500, modelo: 'Modelo X' } },
  });
  assert.deepEqual(historico[1].apps, {
    claude: { ranking: { posicion: 2, nota: 1490, modelo: 'Modelo Y' } },
  });

  const ficha = await leerJson(path.join(raiz, 'data', 'ias', 'chatgpt.json'), null);
  assert.deepEqual(ficha.modelos, { mejor: [{ nombre: 'Modelo X' }] });
  assert.equal(ficha.precios, undefined);
  assert.equal(ficha.plan_gratis, undefined);
  assert.equal(ficha.ofertas, undefined);
  assert.equal(ficha.historico_precios, undefined);

  const resultado = await leerJson(path.join(raiz, 'data', 'resultados', 'programar.json'), null);
  const indice = await leerJson(path.join(raiz, 'data', 'resultados', 'indice.json'), null);
  const guia = await leerJson(path.join(raiz, 'data', 'guias', 'programar.json'), null);
  assert.equal(resultado.pagando, undefined);
  assert.equal(indice.tareas[0].pagando, undefined);
  assert.equal(guia.pagando, undefined);

  const segunda = await migrarRaiz({ raiz, log: () => {} });
  assert.deepEqual(segunda.cambios, [], 'la segunda pasada no toca ningún archivo');
});

await prueba('Archivista: tras migrar no mete una entrada nueva por el pagando viejo', async () => {
  const historico = [
    {
      fecha: '2026-12-01',
      tarea: 'programar',
      apps: {
        chatgpt: {
          ranking: { posicion: 1, nota: 1500, modelo: 'Modelo X' },
          pagando: { posicion: 1, nota: 1500, modelo: 'Modelo X' },
        },
      },
    },
  ];
  const migrado = migrarHistoricoTareas(historico);
  const resultado = {
    tarea: 'programar',
    ranking: [{ slug: 'chatgpt', posicion: 1, nota: 1500, modelo: 'Modelo X' }],
  };
  assert.equal(
    hayCambio(ultimaEntrada(migrado), entradaDeResultado(resultado, '2026-12-02')),
    false,
    'el ranking limpio coincide con el resultado actual',
  );
});

await prueba('Vigilante: avisa si quedan pagando o modelos.pago en data/', async () => {
  const avisos = avisosDeCamposDePago(
    {
      tarea: 'programar',
      pagando: [],
      modelos: { mejor: [], pago: [] },
      apps: { chatgpt: { precios: {}, plan_gratis: {}, ofertas: [], historico_precios: [] } },
    },
    'data/resultados/programar.json',
  );
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].tipo, 'pago');
  assert.match(avisos[0].texto, /pagando/);
  assert.match(avisos[0].texto, /modelos\.pago/);
  assert.deepEqual(avisosDeCamposDePago({ ranking: [] }, 'data/resultados/x.json'), []);
});

// Regla nueva del 18 dic 2026: plan gratis y sus límites, sí; precios, no.
await prueba('plan gratis: el archivo real tiene las 10 IAs, con fuente y sin precios', async () => {
  const datos = JSON.parse(readFileSync(new URL('../../data/plan-gratis.json', import.meta.url), 'utf8'));
  for (const slug of IAS_PLAN_GRATIS) {
    const p = datos.ias[slug];
    assert.ok(p, `falta ${slug}`);
    assert.match(p.fuente, /^https:\/\//, `${slug} sin fuente`);
    assert.match(p.comprobado, /^\d{4}-\d{2}-\d{2}$/, `${slug} sin fecha`);
    assert.ok([true, false, null].includes(p.tiene_pago), `${slug}: tiene_pago raro`);
    for (const t of p.limites) assert.deepEqual(motivosDePago(t), [], `${slug}: «${t}»`);
  }
  assert.deepEqual(avisosPlanGratis(datos, datos.ias.chatgpt.comprobado), []);
});

await prueba('plan gratis: el Vigilante avisa de precios, de datos viejos y de huecos', async () => {
  const base = { gratis: true, tiene_pago: true, fuente: 'https://example.com', comprobado: '2026-12-18', limites: ['Tiene un límite diario.'] };
  const ias = Object.fromEntries(IAS_PLAN_GRATIS.map((s) => [s, { ...base }]));
  ias.chatgpt = { ...base, limites: ['Con ChatGPT Plus tienes más.'] };
  ias.claude = { ...base, comprobado: '2026-10-01' };
  delete ias.kimi;
  const avisos = avisosPlanGratis({ ias }, '2026-12-18');
  assert.ok(avisos.some((a) => a.nivel === 'urgente' && /chatgpt/.test(a.texto)), 'precio con nombre de plan');
  assert.ok(avisos.some((a) => /claude \(2026-10-01\)/.test(a.texto)), 'dato viejo');
  assert.ok(avisos.some((a) => /kimi: falta/.test(a.texto)), 'hueco');
  assert.equal(avisosPlanGratis(null, '2026-12-18')[0].nivel, 'urgente');
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
