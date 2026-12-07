import path from 'node:path';
import { access } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escribirJson, estable, leerJson, listarJson } from '../comun/util.mjs';
import { quitarCamposDePago } from '../comun/fichas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');

// Archivos que ya no usa nadie. El script no los borra: solo avisa.
export const ARCHIVOS_QUE_SOBRAN = [
  'data/historico/chatgpt.json',
  'data/historico/claude.json',
  'data/historico/copilot.json',
  'data/historico/deepseek.json',
  'data/historico/gemini.json',
  'data/historico/grok.json',
  'data/historico/kimi.json',
  'data/historico/meta-ai.json',
  'data/historico/mistral.json',
  'data/historico/qwen.json',
  'data/modelos-gratis.json',
  'agentes/explorador/lib/prompt.mjs',
  'agentes/explorador/lib/validar.mjs',
  'agentes/archivista/lib/historico.mjs',
  'agentes/vigilante/estado/ofertas.json',
];

function entradaSinPago(entrada) {
  if (!entrada || typeof entrada !== 'object') return entrada;
  const apps = {};
  for (const [slug, app] of Object.entries(entrada.apps ?? {})) {
    if (!app || typeof app !== 'object') continue;
    // `pagando` era la misma lista que hoy es `ranking`: si una entrada vieja
    // solo tiene `pagando`, se guarda como `ranking` para no perder el
    // histórico. Arreglo de Claude al revisar, 7 dic 2026.
    const ranking = app.ranking && typeof app.ranking === 'object' ? app.ranking
      : app.pagando && typeof app.pagando === 'object' ? app.pagando : null;
    if (!ranking) continue;
    apps[slug] = { ranking };
  }
  return { ...entrada, apps };
}

export function migrarHistoricoTareas(historico) {
  if (!Array.isArray(historico)) return historico;
  const salida = [];
  for (const entrada of historico) {
    const limpia = entradaSinPago(entrada);
    if (!limpia || Object.keys(limpia.apps ?? {}).length === 0) continue;
    const anterior = salida.at(-1);
    if (anterior && estable(anterior.apps) === estable(limpia.apps)) continue;
    salida.push(limpia);
  }
  return salida;
}

function sinClavePagando(valor) {
  if (Array.isArray(valor)) return valor.map(sinClavePagando);
  if (!valor || typeof valor !== 'object') return valor;
  const copia = {};
  for (const [clave, hijo] of Object.entries(valor)) {
    if (clave === 'pagando') continue;
    copia[clave] = sinClavePagando(hijo);
  }
  return copia;
}

export function migrarResultado(resultado) {
  return sinClavePagando(resultado);
}

export function migrarGuia(guia) {
  return sinClavePagando(guia);
}

export function migrarFicha(ficha) {
  return quitarCamposDePago(ficha);
}

async function migrarArchivos({ raiz, dir, migrar, log, cambios }) {
  for (const fichero of await listarJson(path.join(raiz, dir))) {
    const ruta = path.join(raiz, dir, fichero);
    const original = await leerJson(ruta, null);
    if (original === null) continue;
    const nuevo = migrar(original);
    if (estable(nuevo) === estable(original)) continue;
    await escribirJson(ruta, nuevo);
    cambios.push(path.join(dir, fichero).replaceAll('\\', '/'));
    log(`  migrado: ${path.join(dir, fichero)}`);
  }
}

export async function migrarRaiz({ raiz = RAIZ, log = console.log } = {}) {
  const cambios = [];

  await migrarArchivos({
    raiz,
    dir: path.join('data', 'historico', 'tareas'),
    migrar: migrarHistoricoTareas,
    log,
    cambios,
  });
  await migrarArchivos({
    raiz,
    dir: path.join('data', 'ias'),
    migrar: migrarFicha,
    log,
    cambios,
  });
  await migrarArchivos({
    raiz,
    dir: path.join('data', 'resultados'),
    migrar: migrarResultado,
    log,
    cambios,
  });
  await migrarArchivos({
    raiz,
    dir: path.join('data', 'guias'),
    migrar: migrarGuia,
    log,
    cambios,
  });
  await migrarArchivos({
    raiz,
    dir: path.join('agentes', 'borradores', 'guias'),
    migrar: migrarGuia,
    log,
    cambios,
  });

  const sobran = [];
  for (const relativa of ARCHIVOS_QUE_SOBRAN) {
    const ruta = path.join(raiz, ...relativa.split('/'));
    const existe = await access(ruta).then(() => true, () => false);
    if (existe) sobran.push(relativa);
  }
  if (sobran.length > 0) {
    log('Archivos que sobran (el script no los borra):');
    for (const relativa of sobran) log(`  - ${relativa}`);
  }

  log(`Migración terminada: ${cambios.length} archivo(s) cambiado(s).`);
  return { cambios, sobran };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  migrarRaiz()
    .then(({ cambios }) => {
      process.exitCode = 0;
      if (cambios.length === 0) console.log('No había nada que migrar.');
    })
    .catch((error) => {
      console.error('[migrar-sin-pago] Error:', error);
      process.exitCode = 1;
    });
}
