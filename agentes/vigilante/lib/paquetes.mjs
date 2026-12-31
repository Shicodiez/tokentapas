// Paquetes con fallos de seguridad conocidos (31 dic 2026). Pregunta al registro de npm con la lista de paquetes, sin instalar nada.
import { spawnSync } from 'node:child_process';

export function leerAuditoria(texto) {
  let d; try { d = JSON.parse(texto); } catch { return null; }
  const n = d?.metadata?.vulnerabilities;
  if (!n) return null;
  return { graves: (n.high ?? 0) + (n.critical ?? 0), leves: (n.moderate ?? 0) + (n.low ?? 0), nombres: Object.keys(d.vulnerabilities ?? {}).sort() };
}

const preguntar = (carpeta) => spawnSync('npm', ['audit', '--package-lock-only', '--json'], { cwd: carpeta, encoding: 'utf8', timeout: 60000, maxBuffer: 2e7 }).stdout;

// Si npm no contesta no se inventa nada: devuelve un aviso de que no se ha podido mirar.
export function avisosPaquetes(carpetas, auditar = preguntar) {
  const avisos = [];
  for (const { nombre, carpeta } of carpetas) {
    const r = leerAuditoria(auditar(carpeta));
    if (!r) { avisos.push({ nivel: 'info', texto: `Hoy no se ha podido mirar si los paquetes de ${nombre} tienen fallos de seguridad.` }); continue; }
    if (r.graves + r.leves === 0) continue;
    avisos.push({ nivel: r.graves ? 'ojo' : 'info', texto: `Paquetes de ${nombre} con fallos conocidos (${r.graves} graves, ${r.leves} leves): ${r.nombres.slice(0, 5).join(', ')}. Claude tiene que actualizarlos.` });
  }
  return avisos;
}
