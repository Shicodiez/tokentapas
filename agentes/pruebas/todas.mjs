// Pasa todas las pruebas de esta carpeta y dice cuáles fallan (Claude, 31 dic 2026).
// Uso: npm run pruebas            (unos minutos; CON_BUILD=1 compila además la web en las que lo hacían)
// El Explorador tiene sus paquetes en su propia carpeta: si faltan, se instalan antes.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const explorador = path.join(RAIZ, 'agentes/explorador');
if (!fs.existsSync(path.join(explorador, 'node_modules'))) {
  console.log('Instalando lo que necesita el Explorador…');
  spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: explorador, stdio: 'inherit', shell: process.platform === 'win32' });
}
const limite = process.env.CON_BUILD === '1' ? 960000 : 120000;
const mal = [];
const lista = fs.readdirSync(AQUI).filter((f) => f.endsWith('.mjs') && f !== 'todas.mjs').sort();
for (const f of lista) {
  const r = spawnSync(process.execPath, [path.join(AQUI, f)], { cwd: RAIZ, encoding: 'utf8', timeout: limite, maxBuffer: 32 * 1024 * 1024 });
  const bien = r.status === 0;
  console.log(`${bien ? 'bien ' : 'FALLA'}  ${f}`);
  if (!bien) { mal.push(f); console.log(`${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim().split('\n').slice(-8).map((x) => `         ${x.slice(0, 240)}`).join('\n')); }
}
console.log(`\n${lista.length - mal.length} de ${lista.length} bien${mal.length ? `. Fallan: ${mal.join(', ')}` : ''}`);
process.exit(mal.length ? 1 : 0);
