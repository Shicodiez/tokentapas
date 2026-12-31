import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { evaluarCalidad, seccionesDeNovedad } from '../comun/calidad.mjs';
import { muletillasEn, motivoEstilo } from '../comun/estilo.mjs';
import { escribirIndexarEnCrudo, leerNovedades, parsearFrontmatter } from '../comun/calidad-archivo.mjs';
import {
  agregarActualizacion,
  buscarNovedadDelProducto,
  reevaluarNovedad,
} from '../redactor/lib/actualizaciones.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas-calidad');
const HOY = '2026-12-09';

const resultados = [];
const guardado = {};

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
  await writeFile(ruta, typeof valor === 'string' ? valor : `${JSON.stringify(valor, null, 2)}\n`, 'utf8');
}

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

const RELLENO = [
  'Puedes abrir la app y probarlo con una imagen sencilla de tu ordenador.',
  'El cambio se nota sobre todo cuando preparas una portada o un cartel para una red social.',
  'Si el resultado no te convence, vuelve atrás y prueba con otro estilo.',
  'La compañía explica el cambio con un ejemplo de una foto de familia retocada.',
  'No hace falta saber diseño para empezar: la app guía los primeros pasos.',
  'Cuando termines, puedes guardar la imagen o compartirla desde el mismo sitio.',
  'El equipo de soporte recomienda mirar la ayuda si algo no aparece en tu cuenta.',
  'La herramienta funciona igual en el móvil y en el ordenador.',
];

function novedadBuena(titulo = 'Gemini aprende a ordenar fotos con una frase') {
  const parrafos = [
    `Google ha cambiado la forma de ordenar fotos dentro de ${titulo.includes('Gemini') ? 'Gemini' : 'la app'}. Ahora puedes pedirlo con una frase normal, sin menús raros.`,
    'El ejemplo oficial habla de una carpeta con muchas fotos de un viaje. Escribes qué quieres separar y la app lo hace sola.',
    'La compañía cuenta que también funciona con capturas de pantalla. Sirve para encontrar una conversación o una receta sin revisar una por una.',
    'Si el resultado no encaja, puedes corregirlo a mano. La app recuerda el cambio para la próxima vez.',
    'La novedad llega primero a la versión de escritorio. En el móvil aparece dentro del mismo menú de siempre, junto a las demás opciones.',
    'El equipo de soporte recomienda cerrar y abrir la app si el cambio no aparece. También puedes revisar que tienes la última versión instalada.',
  ];
  const queCambia = 'Puedes ordenar tus fotos con una frase y ahorrarte una tarde de arrastrar archivos. Por ejemplo, pides separar las fotos del viaje y la app las agrupa en un momento.';
  const comoProbarlo = 'Abre la app y escribe qué quieres separar en la caja de texto. Después revisa el resultado y corrige lo que sobre o falte.';
  const paraQuien = 'Es para todos: sirve tanto si empiezas como si ya tienes mil fotos guardadas. Lo agradecerás cuando no recuerdes dónde está una imagen.';
  const texto = [
    parrafos.join('\n\n'),
    '## Qué cambia para ti',
    queCambia,
    '## Cómo probarlo',
    comoProbarlo,
    '## Para quién es',
    paraQuien,
  ].join('\n\n');
  return {
    titulo,
    resumen: `${titulo}: una forma más sencilla de ordenar imágenes con una frase.`,
    texto,
    secciones: seccionesDeNovedad(texto),
    archivo: 'novedad-buena.md',
  };
}

const contextoBueno = {
  hoy: HOY,
  fuenteComprobada: true,
  recientes: [],
  textosPublicados: [],
  aporta: true,
};

await prueba('Novedad completa y buena: indexar true', async () => {
  const novedad = novedadBuena();
  const r = evaluarCalidad('novedad', novedad, contextoBueno);
  assert.equal(r.indexar, true, r.motivos.join('; '));
});

await prueba('Sin «Qué cambia para ti»: indexar false con su motivo', async () => {
  const novedad = clonar(novedadBuena());
  novedad.secciones.que_cambia = '';
  novedad.texto = novedad.texto.replace(/## Qué cambia para ti[\s\S]*?## Cómo probarlo/, '## Cómo probarlo');
  const r = evaluarCalidad('novedad', novedad, contextoBueno);
  assert.equal(r.indexar, false);
  assert.ok(r.motivos.some((m) => /qué cambia para ti/i.test(m)), r.motivos.join('; '));
});

await prueba('Dos noticias del mismo modelo en 3 días: la segunda se vuelve «Actualización»', async () => {
  const raiz = path.join(TEMP, 'agrupacion');
  await rm(raiz, { recursive: true, force: true });
  const base = novedadBuena('Nano Banana 3: primera noticia');
  const rutaBase = path.join(raiz, 'data', 'novedades', '2026-12-06-nano-banana-3-primera.md');
  const crudoBase = [
    '---',
    'titulo: "Nano Banana 3: primera noticia"',
    'fecha: "2026-12-06"',
    'resumen: "La primera noticia sobre Nano Banana 3."',
    'ia: "gemini"',
    'tipo: "modelo-nuevo"',
    'fuentes: ["https://blog.google/uno"]',
    'indexar: true',
    '---',
    '',
    base.texto,
    '',
  ].join('\n');
  await escribir(rutaBase, crudoBase);

  const encontrada = await buscarNovedadDelProducto({
    raiz,
    titulo: 'Nano Banana 3: segunda noticia',
    texto: 'Nano Banana 3 llega con cambios.',
    hoy: HOY,
  });
  assert.ok(encontrada, 'debe encontrar la novedad de los últimos 14 días');
  assert.equal(encontrada.fecha, '2026-12-06');

  await agregarActualizacion({
    ruta: rutaBase,
    fecha: HOY,
    texto: 'Nano Banana 3 ya está en más sitios.',
    url: 'https://blog.google/dos',
  });
  const crudo = await readFile(rutaBase, 'utf8');
  assert.match(crudo, /\*\*Actualización del 9 de diciembre de 2026:\*\* Nano Banana 3 ya está en más sitios\./);
  assert.match(crudo, /https:\/\/blog\.google\/dos/);
  assert.equal((crudo.match(/Actualización del/g) ?? []).length, 1, 'no se duplica la actualización');

  const calidad = await reevaluarNovedad({ raiz, ruta: rutaBase, archivo: '2026-12-06-nano-banana-3-primera.md', hoy: HOY });
  assert.equal(calidad.indexar, true, (calidad.motivos ?? []).join('; '));
});

await prueba('Texto con 2 muletillas: rechazado', async () => {
  assert.equal(muletillasEn('Se trata de algo. En resumen, nada.').length >= 2, true);
  assert.ok(motivoEstilo('Se trata de algo. En resumen, nada.'));
  const novedad = clonar(novedadBuena());
  novedad.secciones.que_cambia = 'Se trata de algo nuevo. En resumen, es mejor.';
  novedad.texto = novedad.texto.replace(/## Qué cambia para ti[\s\S]*?## Cómo probarlo/, `## Qué cambia para ti\n\n${novedad.secciones.que_cambia}\n\n## Cómo probarlo`);
  const r = evaluarCalidad('novedad', novedad, contextoBueno);
  assert.equal(r.indexar, false);
});

await prueba('Truco de 120 palabras: indexar false', async () => {
  const palabras = Array.from({ length: 120 }, (_, i) => `palabra${i}`).join(' ');
  const truco = {
    titulo: 'Un truco corto de prueba',
    texto: palabras,
    para_que_te_sirve: 'Sirve para probar el filtro. No tiene otro uso.',
    pasos: [],
    necesitas: [],
  };
  const r = evaluarCalidad('truco', truco, { hoy: HOY, fuenteComprobada: true });
  assert.equal(r.indexar, false, r.motivos.join('; '));
  assert.ok(r.motivos.some((m) => /demasiado corta/i.test(m)), r.motivos.join('; '));
});

await prueba('DeepSeek aporta false quita el indexar; aporta true no salva un campo que falta', async () => {
  const novedad = novedadBuena();
  const noAporta = evaluarCalidad('novedad', novedad, { ...contextoBueno, aporta: false });
  assert.equal(noAporta.indexar, false);
  assert.ok(noAporta.motivos.some((m) => /segunda opinión/i.test(m)));

  const sinCampo = clonar(novedad);
  sinCampo.secciones.para_quien = '';
  const r = evaluarCalidad('novedad', sinCampo, { ...contextoBueno, aporta: true });
  assert.equal(r.indexar, false, 'aporta true no puede dar el indexar si falta un campo');
});

await prueba('Las cuatro de Nano Banana 3: una indexable y tres en false', async () => {
  const raiz = path.join(TEMP, 'nano-banana');
  await rm(raiz, { recursive: true, force: true });
  const dir = path.join(raiz, 'data', 'novedades');
  const base = novedadBuena('Nano Banana 3: primera noticia');
  const otras = [
    ['2026-12-08-google-lleva-nano-banana-3-a-las-busquedas.md', 'Google lleva Nano Banana 3 a las búsquedas'],
    ['2026-12-08-nano-banana-3-llega-a-google-flow.md', 'Nano Banana 3 llega a Google Flow'],
    ['2026-12-09-nano-banana-3-llega-a-google-pics.md', 'Nano Banana 3 llega a Google Pics'],
  ];
  const crear = (fichero, titulo, indexar, motivo = null) => {
    const fm = [
      '---',
      `titulo: ${JSON.stringify(titulo)}`,
      'fecha: "2026-12-08"',
      `resumen: ${JSON.stringify(`Resumen de ${titulo}.`)}`,
      'ia: "gemini"',
      'tipo: "modelo-nuevo"',
      'fuentes: ["https://blog.google/nano"]',
      `indexar: ${indexar}`,
      ...(motivo ? [`motivo_no_indexar: ${JSON.stringify(motivo)}`] : []),
      '---',
      '',
      base.texto,
      '',
    ].join('\n');
    return escribir(path.join(dir, fichero), fm);
  };
  await crear('2026-12-08-nano-banana-3-primera.md', 'Nano Banana 3: primera noticia', true);
  for (const [fichero, titulo] of otras) {
    await crear(fichero, titulo, false, 'repetida: se ha juntado con 2026-12-08-nano-banana-3-primera.md');
  }
  const piezas = await leerNovedades(raiz);
  assert.equal(piezas.filter((p) => p.indexar === true).length, 1);
  assert.equal(piezas.filter((p) => p.indexar === false).length, 3);

  // Y en los datos reales de la web, solo una de las cinco queda indexable.
  const reales = (await leerNovedades(RAIZ)).filter((p) => /nano banana/i.test(p.titulo));
  assert.ok(reales.length >= 4, `hay ${reales.length} novedades de Nano Banana`);
  assert.equal(reales.filter((p) => p.indexar === true).length, 1);
});

await prueba('Frontmatter: indexar y motivo_no_indexar se escriben sin romper el resto', async () => {
  const crudo = '---\ntitulo: "Prueba"\nfecha: "2026-12-09"\n---\n\nTexto.\n';
  const conFalse = escribirIndexarEnCrudo(crudo, { indexar: false, motivo: 'repetida: prueba' });
  assert.match(conFalse, /indexar: false/);
  assert.match(conFalse, /motivo_no_indexar: "repetida: prueba"/);
  const conTrue = escribirIndexarEnCrudo(conFalse, { indexar: true });
  assert.match(conTrue, /indexar: true/);
  assert.ok(!/motivo_no_indexar/.test(conTrue));
  assert.equal(parsearFrontmatter(conTrue).datos.titulo, 'Prueba');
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
