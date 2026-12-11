import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ajustarTexto, quitarTraduccion } from '../montador/lib/texto.mjs';
import { elegirTruco, motivosDeTruco, planificarEscenas, duracionTotal } from '../montador/lib/plan.mjs';
import { fabricarVideo, resolverFfmpeg } from '../montador/lib/video.mjs';
import { FPS } from '../montador/lib/pintar.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas-montador');

const resultados = [];

async function prueba(nombre, fn) {
  const inicio = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true });
    console.log(`OK   ${nombre} (${Date.now() - inicio} ms)`);
  } catch (error) {
    resultados.push({ nombre, ok: false, error: error.message });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

const TRUCO6 = {
  fecha: '2026-12-11',
  titulo: 'Un truco de ejemplo con seis pasos',
  pasos: [
    'Abre la aplicación y busca el botón de ajustes.',
    'Pulsa «Enviar» (Submit) y espera unos segundos.',
    'Elige la opción que quieras cambiar.',
    'Confirma el cambio con el botón de guardar.',
    'Cierra la ventana y vuelve a la pantalla principal.',
    'Y comprueba que todo ha quedado como querías.',
  ],
};

const PASO_LARGO = [
  'Esta primera frase es corta y se queda.',
  'Esta segunda frase también es corta y sirve para rellenar el texto de la escena con más palabras.',
  'Esta tercera frase es todavía más larga que las anteriores para que el paso no quepa entero en la pantalla del móvil ni con la letra más pequeña permitida.',
  'Esta cuarta frase sigue añadiendo texto para forzar el recorte por frases completas sin romper ninguna palabra por la mitad.',
  'Esta quinta frase remata la prueba con más contenido del necesario para que sobre espacio.',
].join(' ');

function analizarVideo(ffmpeg, ruta) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-i', ruta], { encoding: 'utf8' });
  const texto = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
  const duracion = texto.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const linea = texto.split('\n').find((l) => l.includes('Video:')) ?? '';
  const dimensiones = linea.match(/(\d{2,5})x(\d{2,5})/);
  const fps = linea.match(/([\d.]+)\s*fps/);
  const codec = linea.match(/Video:\s*([A-Za-z0-9]+)/);
  return {
    segundos: duracion ? Number(duracion[1]) * 3600 + Number(duracion[2]) * 60 + Number(duracion[3]) : null,
    ancho: dimensiones ? Number(dimensiones[1]) : null,
    alto: dimensiones ? Number(dimensiones[2]) : null,
    fps: fps ? Number(fps[1]) : null,
    codec: codec ? codec[1] : null,
  };
}

async function main() {
  await rm(TEMP, { recursive: true, force: true });
  await mkdir(TEMP, { recursive: true });
  const ffmpeg = await resolverFfmpeg();

  await prueba('quita la traducción inglesa de los botones', async () => {
    const salida = quitarTraduccion('Pulsa «Enviar» (Submit) y espera a que Gemini aplique el cambio.');
    assert.equal(salida, 'Pulsa «Enviar» y espera a que Gemini aplique el cambio.');
    assert.equal(quitarTraduccion('Abre «Biblioteca» (Library) arriba.'), 'Abre «Biblioteca» arriba.');
  });

  await prueba('un truco de 6 pasos da 1 + 5 + 1 escenas y el aviso final', async () => {
    const escenas = planificarEscenas(TRUCO6);
    assert.equal(escenas.length, 7);
    assert.equal(escenas[0].tipo, 'portada');
    assert.equal(escenas[escenas.length - 1].tipo, 'cierre');
    const pasos = escenas.slice(1, -1);
    assert.equal(pasos.length, 5);
    assert.equal(pasos[3].tipo, 'paso');
    assert.equal(pasos[4].tipo, 'mas');
    assert.equal(pasos[4].texto, 'Y unos pasos más en la web');
    const total = duracionTotal(escenas);
    assert.ok(total >= 20 && total <= 35, `duración fuera de rango: ${total}`);
  });

  await prueba('un paso larguísimo se corta por frases enteras y no baja de 58 px', async () => {
    const ajuste = ajustarTexto(PASO_LARGO, { maxAncho: 832, maxAlto: 1040, tamMax: 92, tamMin: 58 });
    assert.ok(ajuste.tam >= 58, `tamaño por debajo del mínimo: ${ajuste.tam}`);
    assert.equal(ajuste.recortado, true);
    assert.match(ajuste.texto, /[.!?…]$/);
    assert.ok(PASO_LARGO.startsWith(ajuste.texto), 'el recorte no respeta el texto original');
    for (const palabra of ajuste.texto.split(/\s+/)) {
      assert.ok(PASO_LARGO.includes(palabra), `palabra rota: ${palabra}`);
    }
  });

  await prueba('un truco con pago o lugar no se monta', async () => {
    const pago = motivosDeTruco({ ...TRUCO6, pasos: ['Suscríbete al plan Pro para continuar.'] });
    assert.ok(pago.some((m) => m.tipo === 'pago'), 'no se detectó el pago');
    const lugar = motivosDeTruco({ ...TRUCO6, pasos: ['Abre la aplicación desde España.'] });
    assert.ok(lugar.some((m) => m.tipo === 'lugar'), 'no se detectó el lugar');

    const raizPrueba = path.join(TEMP, 'raiz-bloqueada');
    const fechaBloqueada = '2026-01-02';
    await mkdir(path.join(raizPrueba, 'data'), { recursive: true });
    await writeFile(
      path.join(raizPrueba, 'data', 'trucos.json'),
      JSON.stringify([{ ...TRUCO6, fecha: fechaBloqueada, pasos: ['Suscríbete al plan Pro para continuar.'] }]),
      'utf8',
    );
    const r = spawnSync(process.execPath, [path.join(AQUI, '..', 'montador', 'index.mjs')], {
      cwd: RAIZ,
      encoding: 'utf8',
      env: { ...process.env, TOKENTAPAS_RAIZ: raizPrueba, FFMPEG_PATH: ffmpeg },
    });
    assert.equal(r.status, 0, r.stderr);
    const registro = JSON.parse(
      await readFile(path.join(raizPrueba, 'agentes', 'registro', 'montador.json'), 'utf8'),
    );
    assert.equal(registro.estado, 'sin_video');
    assert.ok(!existsSync(path.join(RAIZ, 'agentes', 'montador', 'salida', `${fechaBloqueada}.mp4`)), 'se creó un vídeo prohibido');
  });

  await prueba('elegir truco usa la fecha pedida y, si no está, el más reciente anterior', async () => {
    const trucos = [
      { fecha: '2026-12-01', titulo: 'Viejo', pasos: ['Uno.'] },
      { fecha: '2026-12-11', titulo: 'Nuevo', pasos: ['Dos.'] },
      { fecha: '2026-12-20', titulo: 'Futuro', pasos: ['Tres.'] },
    ];
    assert.equal(elegirTruco(trucos, '2026-12-11').truco.titulo, 'Nuevo');
    const sinFecha = elegirTruco(trucos, '2026-12-15');
    assert.equal(sinFecha.truco.titulo, 'Nuevo');
    assert.equal(sinFecha.exacta, false);
  });

  await prueba('el vídeo de un truco de 6 pasos sale a 1080x1920, 30 fps y 20-35 s', async () => {
    const escenas = planificarEscenas(TRUCO6);
    const dirSalida = path.join(TEMP, 'video');
    await mkdir(dirSalida, { recursive: true });
    const { ruta, duracion } = await fabricarVideo({ escenas, fecha: TRUCO6.fecha, dirSalida, ffmpeg });
    assert.ok(existsSync(ruta), 'no se creó el vídeo');
    const info = analizarVideo(ffmpeg, ruta);
    assert.equal(info.ancho, 1080, `ancho ${info.ancho}`);
    assert.equal(info.alto, 1920, `alto ${info.alto}`);
    assert.equal(info.fps, FPS, `fps ${info.fps}`);
    assert.ok(info.segundos >= 20 && info.segundos <= 35, `duración ${info.segundos}`);
    assert.ok(Math.abs(info.segundos - duracion) < 1, `duración distinta del plan: ${info.segundos} vs ${duracion}`);
    assert.match(info.codec ?? '', /h264/i);
  });

  await rm(TEMP, { recursive: true, force: true });

  const fallos = resultados.filter((r) => !r.ok);
  console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
  if (fallos.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
