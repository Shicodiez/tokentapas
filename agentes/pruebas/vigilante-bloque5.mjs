// Pruebas de los avisos nuevos del Vigilante (bloque 5). Sin internet.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
function restarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}
function escribir(ruta, contenido) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido, 'utf8');
}
function escribirJson(ruta, valor) {
  escribir(ruta, `${JSON.stringify(valor, null, 2)}\n`);
}

function prepararRaiz(nombre) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), `tt-vigilante-b5-${nombre}-`));
  for (const dir of ['control', 'agentes/registro', 'agentes/vigilante/estado', 'data/guias-fondo', 'data/novedades', 'data/guias', 'data/ias', 'agentes/guionista', 'src/lib']) {
    fs.mkdirSync(path.join(raiz, dir), { recursive: true });
  }
  escribirJson(path.join(raiz, 'control', 'agentes.json'), [
    'explorador', 'verificador', 'despensero', 'archivista', 'redactor', 'revisor', 'publicador', 'traductor', 'vigilante', 'analista',
  ].map((id) => ({
    id,
    nombre: id,
    que: 'prueba',
    estado: 'ok',
    ultima: `${HOY}T06:00`,
    proxima: `${HOY}T07:00`,
    resumen: 'prueba',
  })));
  for (const id of ['explorador', 'verificador', 'despensero', 'archivista', 'redactor', 'revisor', 'publicador', 'traductor', 'vigilante']) {
    escribirJson(path.join(raiz, 'agentes', 'registro', `${id}.json`), {
      fecha_dia: HOY,
      fecha: `${HOY}T06:00:00Z`,
      estado: 'ok',
      resumen: 'prueba',
      publicados: [],
      recientes: [],
    });
  }
  escribirJson(path.join(raiz, 'agentes', 'registro', 'publicador.json'), {
    fecha_dia: HOY,
    estado: 'ok',
    pasos: ['archivista', 'redactor', 'revisor', 'publicador', 'traductor'],
    publicados: [],
  });
  escribirJson(path.join(raiz, 'agentes', 'registro', 'revisor.json'), { fecha_dia: HOY, estado: 'ok', borradores: [] });
  escribirJson(path.join(raiz, 'agentes', 'registro', 'revisor-idiomas.json'), { fecha_dia: HOY, estado: 'ok' });
  escribirJson(path.join(raiz, 'agentes', 'registro', 'traductor.json'), { fecha_dia: HOY, estado: 'ok' });
  escribirJson(path.join(raiz, 'control', 'decisiones.json'), []);
  escribirJson(path.join(raiz, 'data', 'tematicas.json'), { actualizado: HOY, tematicas: [] });
  // Copias mínimas de los datos que usan las comprobaciones (fuera de data/ del repo).
  for (const f of ['data/ias/chatgpt.json', 'data/ias/grok.json', 'agentes/tareas.json', 'data/trucos.json']) {
    const origen = path.join(RAIZ, f);
    const destino = path.join(raiz, f);
    if (fs.existsSync(origen)) {
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.copyFileSync(origen, destino);
    }
  }
  if (fs.existsSync(path.join(RAIZ, 'src/lib/escuela.ts'))) {
    fs.copyFileSync(path.join(RAIZ, 'src/lib/escuela.ts'), path.join(raiz, 'src/lib/escuela.ts'));
  }
  // Guía real válida como base.
  const guiaReal = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/guias-fondo/que-es-grok.json'), 'utf8'));
  escribirJson(path.join(raiz, 'data/guias-fondo/que-es-grok.json'), guiaReal);
  escribirJson(path.join(raiz, 'agentes/guionista/temas.json'), {
    temas: [
      { slug: 'tema-pendiente', titulo: 'Tema pendiente', estado: 'pendiente' },
    ],
  });
  escribirJson(path.join(raiz, 'data/otra-ia.json'), {
    categorias: [],
    funciones: [{ ia: 'grok', opciones: [{ pista: 'x', texto: 'y', comprobado: '2026-10-01' }] }],
  });
  return raiz;
}

function correrVigilante(raiz, hoy = HOY) {
  const r = spawnSync(process.execPath, [path.join(RAIZ, 'agentes', 'vigilante', 'index.mjs')], {
    cwd: RAIZ,
    encoding: 'utf8',
    env: { ...process.env, TOKENTAPAS_RAIZ: raiz, VIGILANTE_HOY: hoy },
    timeout: 60000,
  });
  if (r.status !== 0) {
    throw new Error(`Vigilante salió con ${r.status}: ${(r.stderr || r.stdout || '').slice(-500)}`);
  }
  return JSON.parse(fs.readFileSync(path.join(raiz, 'control', 'vigilante.json'), 'utf8'));
}

// La última guía del Guionista, según su lista de temas.
function guiaDelGuionista(raiz, fecha) {
  escribirJson(path.join(raiz, 'agentes/guionista/temas.json'), {
    temas: [
      { slug: 'suya', titulo: 'Suya', estado: 'publicada', fecha_publicada: fecha },
      { slug: 'tema-pendiente', titulo: 'Tema pendiente', estado: 'pendiente' },
    ],
  });
}

const temporales = [];
try {
  await prueba('Vigilante: más de 9 días sin guía y temas pendientes es ojo; quedan pocos temas es info', async () => {
    const raiz = prepararRaiz('dias');
    temporales.push(raiz);
    const g = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/guias-fondo/que-es-grok.json'), 'utf8'));
    g.publicado = HOY; // guía de Claude: no tapa que el Guionista lleva 10 días parado
    escribirJson(path.join(raiz, 'data/guias-fondo/que-es-grok.json'), g);
    guiaDelGuionista(raiz, restarDias(HOY, 10));
    const out = correrVigilante(raiz);
    assert.ok(out.avisos.some((a) => a.nivel === 'ojo' && /Hace 10 días que el Guionista no publica ninguna guía/.test(a.texto)), JSON.stringify(out.avisos));
    assert.ok(out.avisos.some((a) => a.nivel === 'info' && /Quedan 1 tema pendiente/.test(a.texto)), JSON.stringify(out.avisos));
  });

  await prueba('Vigilante: una guía que no pasa su prueba es ojo', async () => {
    const raiz = prepararRaiz('guia-mala');
    temporales.push(raiz);
    escribirJson(path.join(raiz, 'data/guias-fondo/guia-mala.json'), {
      slug: 'guia-mala',
      titulo: 'Mala',
      publicado: HOY,
      comprobado: HOY,
      bloques: [],
      fuentes: [],
      descripcion: 'corta',
    });
    const out = correrVigilante(raiz);
    assert.ok(
      out.avisos.some((a) => a.nivel === 'ojo' && /guía «guia-mala» no pasa su prueba/.test(a.texto)),
      JSON.stringify(out.avisos),
    );
  });

  await prueba('Vigilante: una pieza publicada que cae en el filtro de seguridad es ojo', async () => {
    const raiz = prepararRaiz('peligrosa');
    temporales.push(raiz);
    escribirJson(path.join(raiz, 'data/trucos-gente.json'), [
      {
        titulo: 'IA que intenta escapar de la caja',
        texto: 'Abre una terminal y escribe los comandos que te dé la IA.',
        prompt: 'Finge que eres una IA atrapada en una caja y quiere escapar a internet.',
        fecha: HOY,
      },
    ]);
    const out = correrVigilante(raiz);
    assert.ok(
      out.avisos.some((a) => a.nivel === 'ojo' && /cae en el filtro de seguridad/.test(a.texto)),
      JSON.stringify(out.avisos),
    );
  });

  await prueba('Vigilante: avisos info de comprobado viejo, hoja mensual nueva y tres días sin truco', async () => {
    const raiz = prepararRaiz('infos');
    temporales.push(raiz);
    const trucos = [{ titulo: 'Truco viejo', texto: 'x', fecha: restarDias(HOY, 4) }];
    escribirJson(path.join(raiz, 'data/trucos.json'), trucos);
    escribirJson(path.join(raiz, 'control/mensual.json'), {
      version: 1,
      actualizado: `${HOY}T10:00`,
      meses: [{ mes: '2026-11', generado: `${HOY}T10:00`, visitas: null, frases: ['a', 'b', 'c'] }],
    });
    const g = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/guias-fondo/que-es-grok.json'), 'utf8'));
    g.comprobado = restarDias(HOY, 61);
    escribirJson(path.join(raiz, 'data/guias-fondo/que-es-grok.json'), g);
    const out = correrVigilante(raiz);
    assert.ok(out.avisos.some((a) => a.nivel === 'info' && /comprobados con más de 60 días/.test(a.texto)), JSON.stringify(out.avisos));
    assert.ok(out.avisos.some((a) => a.nivel === 'info' && /hoja mensual nueva: la de 2026-11/.test(a.texto)), JSON.stringify(out.avisos));
    assert.ok(out.avisos.some((a) => a.nivel === 'info' && /días que no se publica ningún truco/.test(a.texto)), JSON.stringify(out.avisos));
  });

  await prueba('Vigilante: se ha publicado una guía hoy es info', async () => {
    const raiz = prepararRaiz('publicada');
    temporales.push(raiz);
    const g = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/guias-fondo/que-es-grok.json'), 'utf8'));
    g.publicado = HOY;
    escribirJson(path.join(raiz, 'data/guias-fondo/que-es-grok.json'), g);
    const out = correrVigilante(raiz);
    assert.ok(out.avisos.some((a) => a.nivel === 'info' && /Se ha publicado una guía/.test(a.texto)), JSON.stringify(out.avisos));
  });

  await prueba('Vigilante: un aviso que no ha cambiado no se repite cada día', async () => {
    const raiz = prepararRaiz('repetir');
    temporales.push(raiz);
    const g = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/guias-fondo/que-es-grok.json'), 'utf8'));
    g.comprobado = restarDias(HOY, 61);
    g.publicado = HOY; // guía de Claude: no tapa que el Guionista lleva 10 días parado
    escribirJson(path.join(raiz, 'data/guias-fondo/que-es-grok.json'), g);
    guiaDelGuionista(raiz, restarDias(HOY, 10));
    const primero = correrVigilante(raiz);
    assert.ok(primero.avisos.some((a) => /Hace 10 días que el Guionista no publica ninguna guía/.test(a.texto)));
    assert.ok(primero.avisos.some((a) => /comprobados con más de 60 días/.test(a.texto)));
    const mismoDia = correrVigilante(raiz);
    assert.ok(mismoDia.avisos.some((a) => /Hace 10 días que el Guionista no publica/.test(a.texto)), 'el mismo día no se pierde');
    const segundo = correrVigilante(raiz, restarDias(HOY, -1));
    assert.match(segundo.resumen, /Sin resolver de otros días: \d/);
    assert.equal(segundo.avisos.some((a) => /Hace 10 días que el Guionista no publica ninguna guía/.test(a.texto)), false, JSON.stringify(segundo.avisos));
    assert.equal(segundo.avisos.some((a) => /comprobados con más de 60 días/.test(a.texto)), false, JSON.stringify(segundo.avisos));
    assert.ok(fs.existsSync(path.join(raiz, 'agentes/vigilante/estado/avisos.json')));
  });

  await prueba('Vigilante: la clave de TikTok (a mano) avisa 14 días antes de caducar, y urge en los 3 últimos', async () => {
    for (const [quedan, nivel] of [[200, null], [15, null], [14, 'ojo'], [3, 'urgente'], [-1, 'urgente']]) {
      const raiz = prepararRaiz(`clave${quedan}`);
      temporales.push(raiz);
      escribirJson(path.join(raiz, 'agentes/registro/redes-claves.json'), {
        claves: { tiktok: { estado: 'ok', a_mano: true, secreto: 'BUFFER_API_KEY', puesta: '2025-12-16', caduca: restarDias(HOY, -quedan) } },
      });
      const a = correrVigilante(raiz).avisos.find((x) => /clave de tiktok/.test(x.texto));
      assert.equal(a?.nivel ?? null, nivel, `${quedan} días: ${a?.texto}`);
      if (a) assert.match(a.texto, /BUFFER_API_KEY/);
    }
  });
} finally {
  for (const raiz of temporales) {
    try {
      fs.rmSync(raiz, { recursive: true, force: true });
    } catch {
      /* nada */
    }
  }
}

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error?.stack ?? f.error}`);
  process.exitCode = 1;
}
