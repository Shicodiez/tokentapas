import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hoyMadrid } from './util.mjs';
import { decidir, esDespertador, escribirMarca, leerMarca } from './marcas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ ? path.resolve(process.env.TOKENTAPAS_RAIZ) : path.resolve(AQUI, '..', '..');
const HOY = hoyMadrid();
const EVENTO = String(process.env.GITHUB_EVENT_NAME ?? 'local').trim();
const ORIGEN = String(process.env.GITHUB_EVENT_WORKFLOW_RUN_EVENT ?? '').trim();
const DESPERTADOR = esDespertador(process.env.TOKENTAPAS_ORIGEN);
const HORA_MADRID = Number(
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(new Date()),
);

async function marcas() {
  return {
    explorador: await leerMarca(RAIZ, 'explorador-ok'),
    verificador: await leerMarca(RAIZ, 'verificador-ok'),
    cadena: await leerMarca(RAIZ, 'cadena-ok'),
  };
}

if (process.argv[2] === 'marcar') {
  const tipo = process.argv[3];
  if (tipo !== 'cadena') {
    console.error(`[gate] marca desconocida: ${tipo}`);
    process.exitCode = 1;
  } else if (EVENTO !== 'workflow_run' || ORIGEN === 'workflow_dispatch') {
    console.error(`[gate] la cadena no se marca (evento=${EVENTO}, origen=${ORIGEN || 'ninguno'})`);
  } else {
    const explorador = await leerMarca(RAIZ, 'explorador-ok');
    const verificador = await leerMarca(RAIZ, 'verificador-ok');
    const pasadaProgramada =
      explorador?.fecha === HOY && explorador?.ejecutado === true && explorador?.modo === 'programado';
    const pasadaManual = explorador?.fecha === HOY && explorador?.ejecutado === true && explorador?.modo === 'manual';
    const modo = pasadaProgramada ? 'programado' : pasadaManual ? 'manual' : verificador?.modo === 'manual' ? 'manual' : 'programado';
    await escribirMarca(RAIZ, 'cadena-ok', {
      fecha: HOY,
      ejecutado: true,
      modo,
      motivo: 'cadena completa terminada',
    });
    console.log('[gate] cadena marcada como ejecutada hoy');
  }
  process.exit(process.exitCode ?? 0);
}

const tipo = String(process.argv[2] ?? '').trim();
const resultado = decidir({
  tipo,
  evento: EVENTO,
  origen: ORIGEN,
  despertador: DESPERTADOR,
  marcas: await marcas(),
  hoy: HOY,
  horaMadrid: HORA_MADRID,
});

console.error(`[gate ${tipo}] ${resultado.seguir ? 'sí' : 'no'}: ${resultado.motivo}`);
console.log(resultado.seguir ? 'true' : 'false');
