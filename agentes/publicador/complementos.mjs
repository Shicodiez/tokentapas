import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicarComplementos } from './lib/complementos.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');

const args = process.argv.slice(2);
if (args.includes('--sin-complementos') || process.env.PUBLICADOR_SIN_COMPLEMENTOS === '1') {
  console.log('[publicador:complementos] Saltado con --sin-complementos.');
  process.exitCode = 0;
} else {
  publicarComplementos({ raiz: RAIZ })
    .then(({ codigo, registro }) => {
      console.log(`[publicador:complementos] ${registro.resumen} (${registro.duracion_seg ?? 0} s)`);
      process.exitCode = codigo;
    })
    .catch((error) => {
      console.error('[publicador:complementos] Error grave:', error);
      process.exitCode = 1;
    });
}
