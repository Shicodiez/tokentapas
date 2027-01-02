// La nota de cada vídeo con las cifras de Instagram (control/redes.json). Uso: node agentes/videos/didactico/nota.mjs
// Metas nuestras, no de Instagram: que al empezar se vaya el 30 % o menos y que se vea al menos la mitad. Hay que mirarla antes de escribir otro guion.
import { readFile } from 'node:fs/promises';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const METAS = { abandono: 30, visto: 50, personas: 80 };
export function nota(v) {
  const i = v.redes?.instagram ?? {}; if (!(i.personas >= METAS.personas) || i.abandono == null || !i.segundos || !v.segundos) return { id: v.id, nota: 'sin datos' };
  const visto = Math.round((i.segundos / v.segundos) * 100); const engancha = i.abandono <= METAS.abandono; const retiene = visto >= METAS.visto;
  return { id: v.id, abandono: i.abandono, visto, comentarios: i.comentarios ?? 0, compartidos: i.compartidos ?? 0, engancha, retiene, nota: engancha && retiene ? 'aprobado' : 'suspenso' };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { videos } = JSON.parse(await readFile('control/redes.json', 'utf8'));
  for (const n of videos.map(nota)) console.log(n.nota === 'sin datos' ? `${n.id}: sin datos` : `${n.nota.toUpperCase()} ${n.id}: se va al empezar ${n.abandono} %, se ve el ${n.visto} %, ${n.comentarios} comentarios, ${n.compartidos} compartidos`);
}
