import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicarMontajes } from './lib/montajes.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');

const args = process.argv.slice(2);
if (args.includes('--sin-montajes') || process.env.PUBLICADOR_SIN_MONTAJES === '1') {
  console.log('[publicador:montajes] Saltado con --sin-montajes.');
  process.exitCode = 0;
} else {
  publicarMontajes({ raiz: RAIZ })
    .then(({ codigo, registro }) => {
      console.log(`[publicador:montajes] ${registro.resumen} (${registro.duracion_seg ?? 0} s)`);
      process.exitCode = codigo;
    })
    .catch((error) => {
      console.error('[publicador:montajes] Error grave:', error);
      process.exitCode = 1;
    });
}
