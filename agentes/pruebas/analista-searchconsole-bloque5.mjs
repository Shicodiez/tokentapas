// Pruebas del Analista con Search Console y de la hoja mensual (bloque 5).
// Sin internet: se usa un fetch de mentira y una hoja temporal.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  carpetaIdioma,
  filtrarConsultas,
  motivoConsultaPrivada,
  obtenerSearchConsole28,
  obtenerSearchConsoleMes,
} from '../analista/lib/searchconsole.mjs';
import {
  construirHojaMensual,
  guardarHojaMensual,
  leerMensual,
  mesPendiente,
  rangoMesAnterior,
} from '../analista/lib/mensual.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const resultados = [];
async function prueba(nombre, fn) {
  const inicio = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true });
    console.log(`OK   ${nombre} (${Date.now() - inicio} ms)`);
  } catch (error) {
    resultados.push({ nombre, ok: false, error });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

const HOY = '2026-12-16';
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-analista-bloque5-'));

function respuestaFake(rows, status = 200) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => ({ rows }),
    text: async () => JSON.stringify({ rows }),
  };
}

await prueba('Search Console: con 403 devuelve sin-acceso y no lanza', async () => {
  let llamadas = 0;
  const fetchImpl = async () => {
    llamadas += 1;
    return respuestaFake([], 403);
  };
  const r = await obtenerSearchConsole28({ token: 'token-de-prueba', hoy: HOY, fetchImpl });
  assert.equal(r.estado, 'sin-acceso');
  assert.equal(llamadas, 1);

  const r2 = await obtenerSearchConsole28({ token: '', hoy: HOY, fetchImpl });
  assert.equal(r2.estado, 'sin-acceso');
});

await prueba('Search Console: últimos 28 días frente a los 28 anteriores y por carpeta de idioma', async () => {
  const peticiones = [];
  const fetchImpl = async (url, opciones) => {
    assert.ok(url.includes('searchAnalytics/query'));
    assert.equal(opciones.method, 'POST');
    assert.equal(opciones.headers.Authorization, 'Bearer token-de-prueba');
    const cuerpo = JSON.parse(opciones.body);
    peticiones.push(cuerpo);
    if (cuerpo.dimensions[0] === 'query') {
      const actual = cuerpo.startDate === '2026-11-16';
      const rows = actual
        ? [
            { keys: ['cómo usar gemini'], clicks: 30, impressions: 300, ctr: 0.1, position: 3.2 },
            { keys: ['juan.perez@example.com'], clicks: 1, impressions: 5, ctr: 0.2, position: 5 },
            { keys: ['600 123 456'], clicks: 1, impressions: 2, ctr: 0.5, position: 8 },
            { keys: ['Juan Pérez'], clicks: 2, impressions: 8, ctr: 0.25, position: 4 },
            { keys: ['gemini para estudiar'], clicks: 4, impressions: 40, ctr: 0.1, position: 6 },
          ]
        : [{ keys: ['gemini'], clicks: 10, impressions: 100, ctr: 0.1, position: 4 }];
      return respuestaFake(rows);
    }
    const actual = cuerpo.startDate === '2026-11-16';
    return respuestaFake(
      actual
        ? [
            { keys: ['https://tokentapas.com/'], clicks: 50, impressions: 400, ctr: 0.125, position: 2 },
            { keys: ['https://tokentapas.com/en/guias/que-es-grok/'], clicks: 20, impressions: 200, ctr: 0.1, position: 5 },
            { keys: ['https://tokentapas.com/pt/trucos/algo/'], clicks: 5, impressions: 50, ctr: 0.1, position: 8 },
          ]
        : [
            { keys: ['https://tokentapas.com/'], clicks: 40, impressions: 300, ctr: 0.133, position: 2.5 },
            { keys: ['https://tokentapas.com/en/guias/que-es-grok/'], clicks: 10, impressions: 100, ctr: 0.1, position: 6 },
            { keys: ['https://tokentapas.com/pt/trucos/algo/'], clicks: 2, impressions: 20, ctr: 0.1, position: 9 },
          ],
    );
  };
  const r = await obtenerSearchConsole28({ token: 'token-de-prueba', hoy: HOY, fetchImpl, idiomas: ['en', 'pt'] });
  assert.equal(r.estado, 'ok');
  assert.equal(peticiones.length, 4);
  assert.equal(peticiones[0].startDate, '2026-11-16');
  assert.equal(peticiones[0].endDate, '2026-12-13');
  assert.equal(peticiones[2].startDate, '2026-10-19');
  assert.equal(peticiones[2].endDate, '2026-11-15');
  assert.deepEqual(r.actual, { desde: '2026-11-16', hasta: '2026-12-13' });
  assert.equal(r.total.clics, 75);
  assert.equal(r.total.impresiones, 650);
  assert.equal(r.total_anterior.clics, 52);
  assert.equal(r.total_anterior.impresiones, 420);
  assert.deepEqual(r.por_idioma.es, { clics: 50, impresiones: 400, ctr: 50 / 400 });
  assert.deepEqual(r.por_idioma.en, { clics: 20, impresiones: 200, ctr: 0.1 });
  assert.deepEqual(r.por_idioma.pt, { clics: 5, impresiones: 50, ctr: 0.1 });
  assert.equal(r.consultas_quitadas, 3);
  assert.deepEqual(
    r.consultas.map((c) => c.consulta),
    ['cómo usar gemini', 'gemini para estudiar'],
  );
  assert.equal(r.paginas.length, 3);
});

await prueba('Search Console: quita correos, teléfonos, nombres con apellidos y lugares', async () => {
  const privadas = [
    'juan.perez@example.com',
    '+34 600 123 456',
    'María García',
    'juan perez',
    'cómo usar ChatGPT en España',
    'gemini en méxico',
  ];
  for (const q of privadas) {
    assert.ok(motivoConsultaPrivada(q), `debería quedar fuera: ${q}`);
  }
  const validas = ['cómo usar gemini', 'chatgpt gratis', 'mejor ia para estudiar'];
  for (const q of validas) assert.equal(motivoConsultaPrivada(q), null, `no debería caer: ${q}`);

  const { consultas, quitadas } = filtrarConsultas([
    { keys: ['juan.perez@example.com'], clicks: 1, impressions: 10 },
    { keys: ['mejor ia para estudiar'], clicks: 2, impressions: 20 },
  ]);
  assert.equal(quitadas, 1);
  assert.equal(consultas.length, 1);
  assert.equal(consultas[0].consulta, 'mejor ia para estudiar');
});

await prueba('Search Console: ruta por carpeta de idioma (sin carpeta = español)', async () => {
  assert.equal(carpetaIdioma('https://tokentapas.com/trucos/algo/', ['en', 'pt'], 'sc-domain:tokentapas.com'), 'es');
  assert.equal(carpetaIdioma('https://tokentapas.com/en/trucos/algo/', ['en', 'pt'], 'sc-domain:tokentapas.com'), 'en');
  assert.equal(carpetaIdioma('https://tokentapas.com/pt/', ['en', 'pt'], 'sc-domain:tokentapas.com'), 'pt');
});

await prueba('Hoja mensual: datos completos, frases, ideas y sin medir quién vuelve', async () => {
  const hoja = construirHojaMensual({
    hoy: HOY,
    cfActual: {
      visitas: 1200,
      paginas: [
        { ruta: '/', visitas: 700 },
        { ruta: '/guias/que-es-grok/', visitas: 500 },
      ],
      referentes: [{ origen: 'google.com', visitas: 900 }],
    },
    cfAnterior: { visitas: 1000 },
    searchConsole: {
      estado: 'ok',
      por_idioma: { es: { clics: 50, impresiones: 500, ctr: 0.1 }, en: { clics: 10, impresiones: 100, ctr: 0.1 } },
      paginas: Array.from({ length: 12 }, (_, i) => ({
        url: `https://tokentapas.com/p${i + 1}`,
        ruta: `/p${i + 1}`,
        clics: i,
        impresiones: 100 - i,
      })),
      consultas: [
        { consulta: 'chatgpt', clics: 20, impresiones: 200 },
        { consulta: 'cómo ordenar fotos viejas', clics: 1, impresiones: 80 },
        ...Array.from({ length: 25 }, (_, i) => ({
          consulta: `consulta ${i + 1}`,
          clics: 0,
          impresiones: 10 + i,
        })),
      ],
    },
    guias: [
      { slug: 'guia-noviembre', titulo: 'Guía de noviembre', publicado: '2026-11-12' },
      { slug: 'guia-diciembre', titulo: 'Guía de diciembre', publicado: '2026-12-02' },
    ],
    contenidoWeb: [{ tipo: 'ficha', slug: 'chatgpt', titulo: 'ChatGPT', descripcion: 'ChatGPT' }],
    generado: '2026-12-01T10:00',
  });
  assert.equal(hoja.mes, '2026-11');
  assert.deepEqual(hoja.periodo, { desde: '2026-11-01', hasta: '2026-11-30', mes_anterior: '2026-10' });
  assert.equal(hoja.visitas.total, 1200);
  assert.equal(hoja.visitas.anterior, 1000);
  assert.equal(hoja.visitas.diferencia, 200);
  assert.equal(hoja.visitas.porcentaje, 20);
  assert.equal(hoja.paginas.length, 2);
  assert.equal(hoja.origenes[0].origen, 'google.com');
  assert.equal(hoja.search_console.estado, 'ok');
  assert.equal(hoja.search_console.paginas.length, 10);
  assert.equal(hoja.search_console.busquedas.length, 20);
  assert.equal(hoja.guias_publicadas.length, 1);
  assert.equal(hoja.guias_publicadas[0].slug, 'guia-noviembre');
  assert.ok(hoja.ideas_guias.some((i) => i.busqueda === 'cómo ordenar fotos viejas'));
  assert.ok(!hoja.ideas_guias.some((i) => i.busqueda === 'chatgpt'));
  assert.equal(hoja.frases.length, 3);
  assert.match(hoja.frases[0], /^Han subido/);
  assert.match(hoja.frases[1], /^Lo que más trae gente es/);
  assert.match(hoja.frases[2], /^Yo miraría/);
  const texto = JSON.stringify(hoja);
  assert.ok(!/recurrent|vuelve|fidelidad|usuarios_que_repiten/i.test(texto));
});

await prueba('Hoja mensual: mes sin datos deja las partes en null y la frase lo dice', async () => {
  const hoja = construirHojaMensual({
    hoy: HOY,
    cfActual: null,
    cfAnterior: null,
    searchConsole: { estado: 'sin-acceso' },
    guias: [],
    contenidoWeb: [],
    generado: '2026-12-01T10:00',
  });
  assert.equal(hoja.visitas, null);
  assert.equal(hoja.paginas, null);
  assert.equal(hoja.origenes, null);
  assert.equal(hoja.ideas_guias, null);
  assert.equal(hoja.search_console.estado, 'sin-acceso');
  assert.equal(hoja.search_console.por_idioma, null);
  assert.equal(hoja.search_console.paginas, null);
  assert.equal(hoja.search_console.busquedas, null);
  assert.equal(hoja.frases.length, 3);
  assert.ok(hoja.frases.some((f) => /no hay datos/i.test(f)));
  assert.ok(hoja.frases.some((f) => /Google/i.test(f)));
});

await prueba('Hoja mensual: primera pasada del mes, guarda 12 meses y no repite el mismo mes', async () => {
  const ruta = path.join(TEMP, 'mensual.json');
  const rango = rangoMesAnterior('2026-12-07');
  assert.equal(rango.mes, '2026-11');
  const inicial = await mesPendiente({ ruta, hoy: '2026-12-07' });
  assert.equal(inicial.pendiente, true);

  for (let i = 0; i < 15; i += 1) {
    const d = new Date(Date.UTC(2025, i, 1));
    const mes = d.toISOString().slice(0, 7);
    await guardarHojaMensual({
      ruta,
      hoja: {
        mes,
        periodo: { desde: `${mes}-01`, hasta: `${mes}-28`, mes_anterior: mes },
        visitas: null,
        paginas: null,
        origenes: null,
        search_console: { estado: 'sin-datos', por_idioma: null, paginas: null, busquedas: null },
        guias_publicadas: [],
        ideas_guias: null,
        frases: ['a', 'b', 'c'],
        generado: '2026-12-01T10:00',
      },
    });
  }
  const doc = await leerMensual(ruta);
  assert.equal(doc.meses.length, 12);
  assert.equal(doc.meses[0].mes, '2025-04');
  assert.equal(doc.meses[11].mes, '2026-03');

  await guardarHojaMensual({
    ruta,
    hoja: {
      mes: '2026-11',
      periodo: { desde: '2026-11-01', hasta: '2026-11-30', mes_anterior: '2026-10' },
      visitas: null,
      paginas: null,
      origenes: null,
      search_console: { estado: 'sin-datos', por_idioma: null, paginas: null, busquedas: null },
      guias_publicadas: [],
      ideas_guias: null,
      frases: ['a', 'b', 'c'],
      generado: '2026-12-01T10:00',
    },
  });
  const tras = await mesPendiente({ ruta, hoy: '2026-12-07' });
  assert.equal(tras.pendiente, true, 'una hoja sin visitas se vuelve a intentar');
  await guardarHojaMensual({ ruta, hoja: { ...tras.hojaActual, visitas: { total: 10, anterior: null, diferencia: null, porcentaje: null } } });
  assert.equal((await mesPendiente({ ruta, hoy: '2026-12-14' })).pendiente, false);
  assert.equal((await mesPendiente({ ruta, hoy: '2027-01-02' })).pendiente, false, 'Google aún no ha cerrado el mes');
  const siguiente = await mesPendiente({ ruta, hoy: '2027-01-05' });
  assert.equal(siguiente.mes, '2026-12');
  assert.equal(siguiente.pendiente, true);
});

await prueba('Hoja mensual: sin mes anterior no se inventa una comparación', async () => {
  const hoja = construirHojaMensual({ hoy: HOY, cfActual: { visitas: 184, paginas: [], referentes: [] } });
  assert.match(hoja.frases[0], /184 visitas; del mes anterior no hay datos/);
});

await prueba('Hoja mensual: Search Console del mes pide el rango completo del mes anterior', async () => {
  let visto = null;
  const fetchImpl = async (url, opciones) => {
    const c = JSON.parse(opciones.body);
    visto = c;
    return respuestaFake([{ keys: ['https://tokentapas.com/en/x/'], clicks: 1, impressions: 2, ctr: 0.5, position: 1 }]);
  };
  const r = await obtenerSearchConsoleMes({
    token: 'tok',
    desde: '2026-11-01',
    hasta: '2026-11-30',
    idiomas: ['en'],
    fetchImpl,
  });
  assert.equal(r.estado, 'ok');
  assert.equal(visto.startDate, '2026-11-01');
  assert.equal(visto.endDate, '2026-11-30');
});

await prueba('Analista: el workflow pide id-token y usa la federación sin claves', async () => {
  const yml = fs.readFileSync(path.join(RAIZ, '.github', 'workflows', 'analista.yml'), 'utf8');
  assert.match(yml, /id-token:\s*write/);
  assert.match(yml, /google-github-actions\/auth@v2/);
  assert.match(yml, /token_format:\s*access_token/);
  assert.match(yml, /access_token_scopes:\s*["']?https:\/\/www\.googleapis\.com\/auth\/webmasters\.readonly/);
  assert.match(yml, /continue-on-error:\s*true/);
  assert.match(yml, /SEARCH_CONSOLE_ACCESS_TOKEN/);
  assert.match(yml, /control\/mensual\.json/);
  assert.ok(!/credentials_json|private_key/i.test(yml));
});

try {
  fs.rmSync(TEMP, { recursive: true, force: true });
} catch {
  /* nada */
}
const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error?.stack ?? f.error}`);
  process.exitCode = 1;
}
