import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicarTrucosGente } from './lib/trucos-gente.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');

publicarTrucosGente({ raiz: RAIZ })
  .then(({ codigo, registro }) => {
    console.log(`[publicador:trucos-gente] ${registro.resumen} (${registro.duracion_seg ?? 0} s)`);
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[publicador:trucos-gente] Error grave:', error);
    process.exitCode = 1;
  });
