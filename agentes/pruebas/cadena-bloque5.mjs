// Ensayo local de la Cadena con la IA de mentira (bloque 5):
// un martes no publica guía y un miércoles sí. Sin internet.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { procesarGuionista } from '../guionista/index.mjs';
import { SISTEMA_GUIONISTA } from '../guionista/lib/generar.mjs';
import { textosDeGuia } from '../comun/guia-fondo-validacion.mjs';
import { numerosDeTexto } from '../guionista/lib/generar.mjs';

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
const escribir = (ruta, contenido) => {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido, 'utf8');
};
const escribirJson = (ruta, valor) => escribir(ruta, `${JSON.stringify(valor, null, 2)}\n`);

const guiaMuestra = JSON.parse(fs.readFileSync(path.join(RAIZ, 'agentes', 'pruebas', 'datos', 'guia-muestra.json'), 'utf8'));
const respaldoMuestra = JSON.parse(fs.readFileSync(path.join(RAIZ, 'agentes', 'pruebas', 'datos', 'guia-muestra-respaldo.json'), 'utf8'));
const visible = textosDeGuia(guiaMuestra).join('\n');
const menus = [...visible.matchAll(/[^.!?\n]{0,80}(?:→|->|›)[^.!?\n]{0,120}/g)].map((m) => m[0]);
const numeros = [...numerosDeTexto(visible)];
const dossierFalso = {
  ok: true,
  texto: [...respaldoMuestra.respaldo.map((r) => r.cita), ...menus, `Numeros: ${numeros.join(' ')}`].join('\n'),
  enlaces_oficiales: guiaMuestra.fuentes.map((f) => f.url),
  comprobado: guiaMuestra.comprobado,
  paginas: [],
  ayuda_google: [],
  errores: [],
};

const TEMPORALES = [];
function prepararRaiz(nombre) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), `tt-cadena-b5-${nombre}-`));
  TEMPORALES.push(raiz);
  for (const dir of ['control', 'agentes/registro', 'agentes/guionista', 'data/guias-fondo', 'data/ias', 'src/lib']) {
    fs.mkdirSync(path.join(raiz, dir), { recursive: true });
  }
  for (const f of ['agentes/tareas.json', 'data/trucos.json', 'src/lib/escuela.ts']) {
    const origen = path.join(RAIZ, f);
    if (fs.existsSync(origen)) {
      fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true });
      fs.copyFileSync(origen, path.join(raiz, f));
    }
  }
  escribirJson(path.join(raiz, 'agentes/guionista/temas.json'), {
    version: 1,
    actualizado: '2026-12-16',
    temas: [
      {
        slug: 'que-es-mistral-vibe',
        titulo: '¿Qué es Mistral Vibe y cómo se usa?',
        buscan: ['qué es mistral vibe', 'mistral vibe'],
        ia: 'mistral',
        especial: 'puestos',
        dossier: ['/ia/mistral/'],
        ayuda_google: [],
        tareas: ['programar', 'leer-pdfs-y-documentos'],
        clases: ['quien-tiene-que', 'proyectos'],
        estado: 'pendiente',
      },
    ],
  });
  escribirJson(path.join(raiz, 'control/agentes.json'), []);
  return raiz;
}

const llamadas = [];
const deps = {
  compilar: async () => {
    llamadas.push('compilar');
    return { ok: true };
  },
  construir: async () => {
    llamadas.push('dossier');
    return dossierFalso;
  },
  verificarBuild: async ({ raiz }) => {
    llamadas.push('buildGuia');
    escribir(path.join(raiz, 'dist', 'guias', 'que-es-mistral-vibe', 'index.html'), '<html></html>');
    return { ok: true };
  },
  preguntar: async ({ sistema }) => {
    if (sistema === SISTEMA_GUIONISTA) {
      llamadas.push('guion');
      return { json: { ...guiaMuestra, respaldo: respaldoMuestra.respaldo } };
    }
    llamadas.push('opinion');
    return { json: { rechazar: false, motivo: '', problemas: [] } };
  },
};

try {
  await prueba('Cadena (martes): el Guionista no hace nada y la Cadena sigue sin guía', async () => {
    const raiz = prepararRaiz('martes');
    llamadas.length = 0;
    const r = await procesarGuionista({ raiz, hoy: '2026-12-15', forzar: false, ...deps });
    assert.equal(r.saltado, true);
    assert.equal(r.estado, 'ok');
    assert.equal(llamadas.length, 0, 'en martes ni siquiera compila');
    assert.equal(fs.existsSync(path.join(raiz, 'data/guias-fondo/que-es-mistral-vibe.json')), false);
    const temas = JSON.parse(fs.readFileSync(path.join(raiz, 'agentes/guionista/temas.json'), 'utf8'));
    assert.equal(temas.temas[0].estado, 'pendiente');
  });

  await prueba('Cadena (miércoles): el Guionista publica una guía con la IA de mentira', async () => {
    const raiz = prepararRaiz('miercoles');
    llamadas.length = 0;
    const r = await procesarGuionista({ raiz, hoy: '2026-12-16', forzar: false, ...deps });
    assert.equal(r.estado, 'ok', JSON.stringify(r.registro));
    assert.equal(r.publicada?.slug, 'que-es-mistral-vibe', JSON.stringify(r.registro));
    assert.deepEqual(llamadas, ['compilar', 'dossier', 'guion', 'opinion', 'buildGuia']);
    const temas = JSON.parse(fs.readFileSync(path.join(raiz, 'agentes/guionista/temas.json'), 'utf8'));
    assert.equal(temas.temas[0].estado, 'publicada');
    assert.equal(temas.temas[0].fecha_publicada, '2026-12-16');
    assert.ok(fs.existsSync(path.join(raiz, 'data/guias-fondo/que-es-mistral-vibe.json')));
    assert.ok(fs.existsSync(path.join(raiz, 'agentes/registro/guionista-respaldo-que-es-mistral-vibe.json')));
    const control = JSON.parse(fs.readFileSync(path.join(raiz, 'control/agentes.json'), 'utf8'));
    assert.ok(control.some((x) => x.id === 'guionista'));
  });

  await prueba('Cadena: un tema que falla no atasca la cola', async () => {
    const raiz = prepararRaiz('atasco');
    const ruta = path.join(raiz, 'agentes/guionista/temas.json');
    const doc = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    doc.temas.unshift({ ...doc.temas[0], slug: 'tema-dificil', titulo: 'Tema difícil' });
    escribirJson(ruta, doc);
    const malo = async () => ({ json: { titulo: 'no vale' } });
    const uno = await procesarGuionista({ raiz, hoy: '2026-12-16', ...deps, preguntar: malo });
    assert.equal(uno.publicada, null);
    const tras = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    assert.equal(tras.temas[0].slug, 'tema-dificil', 'no cambia el orden del archivo');
    assert.equal(tras.temas[0].fallos, 1);
    const dos = await procesarGuionista({ raiz, hoy: '2026-12-17', ...deps });
    assert.equal(dos.publicada?.slug, 'que-es-mistral-vibe', JSON.stringify(dos.registro));
  });

  await prueba('Cadena: el workflow pone al Guionista entre Publicador y Traductor y su fallo no frena', async () => {
    const yml = fs.readFileSync(path.join(RAIZ, '.github/workflows/cadena.yml'), 'utf8');
    assert.match(yml, /guionista:\s*\n\s+needs:\s*\[comprobar, publicador\]/);
    // GitHub no admite continue-on-error en un job con «uses»: no arrancaría la Cadena.
    assert.doesNotMatch(yml, /^\s+continue-on-error:/m);
    assert.match(yml, /traductor:\s*\n\s+needs:\s*\[comprobar, publicador, guionista\]/);
    assert.match(yml, /vigilante:\s*\n\s+needs:\s*\[comprobar, publicador, guionista, traductor\]/);
    // El Vigilante tiene que correr también cuando falla el Publicador: para eso está.
    assert.match(yml, /vigilante:\s*\n\s+needs:[^\n]*\n\s+if: needs\.comprobar\.outputs\.seguir == 'true' && !cancelled\(\)\n/);
    const g = fs.readFileSync(path.join(RAIZ, '.github/workflows/guionista.yml'), 'utf8');
    assert.match(g, /workflow_call:/);
    assert.match(g, /guion:[\s\S]*?continue-on-error:\s*true/);
    assert.match(g, /workflow_dispatch:/);
    assert.match(g, /agentes\/PARADA/);
  });
} finally {
  for (const raiz of TEMPORALES) {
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
