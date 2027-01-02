// La nota de cada vídeo con las cifras de Instagram (control/redes.json). Uso: node agentes/videos/didactico/nota.mjs
// Metas nuestras, no de Instagram: que al empezar se vaya el 30 % o menos y que se vea al menos la mitad. Hay que mirarla antes de escribir otro guion.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const METAS = { abandono: 30, visto: 50, personas: 80 };
export function nota(v) {
  const i = v.redes?.instagram ?? {}; if (!(i.personas >= METAS.personas) || i.abandono == null || !i.segundos || !v.segundos) return { id: v.id, nota: 'sin datos' };
  const visto = Math.round((i.segundos / v.segundos) * 100); const engancha = i.abandono <= METAS.abandono; const retiene = visto >= METAS.visto;
  return { id: v.id, abandono: i.abandono, visto, comentarios: i.comentarios ?? 0, compartidos: i.compartidos ?? 0, engancha, retiene, nota: engancha && retiene ? 'aprobado' : 'suspenso' };
}
// En qué frase se cansan los que pasan el arranque (idea de Sergio, 2 ene 2027). La media mezcla a los que se van al empezar con los demás: se quitan los primeros,
// que han visto entre 0 y 3 segundos, y queda lo que aguanta de media el resto. Es un cálculo aproximado, no la gráfica de Instagram: unos se van antes y otros después.
export function aguantan(v) {
  const i = v.redes?.instagram ?? {}; if (nota(v).nota === 'sin datos' || i.abandono >= 100) return null; const fuera = i.abandono / 100;
  return [3, 0].map((x) => Math.min(v.segundos, Math.max(3, Math.round(((i.segundos - fuera * x) / (1 - fuera)) * 10) / 10)));
}
// La frase que suena en ese segundo, repartiendo la duración según las letras de cada frase.
export function fraseEn(frases, dura, segundo) {
  const total = frases.reduce((n, f) => n + f.texto.length, 0); let t = 0;
  for (const f of frases) { t += (f.texto.length / total) * dura; if (segundo <= t) return f; } return frases.at(-1);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { videos } = JSON.parse(await readFile('control/redes.json', 'utf8'));
  const G = 'agentes/videos/didactico/guiones'; const guiones = await Promise.all((await readdir(G)).map(async (f) => JSON.parse(await readFile(`${G}/${f}`, 'utf8'))));
  for (const v of videos) {
    const n = nota(v); if (n.nota === 'sin datos') { console.log(`${n.id}: sin datos`); continue; }
    console.log(`${n.nota.toUpperCase()} ${n.id}: se va al empezar ${n.abandono} %, se ve el ${n.visto} %, ${n.comentarios} comentarios, ${n.compartidos} compartidos`);
    const a = aguantan(v); const g = guiones.find((x) => x.id === v.id); const fs = g ? [...new Set(a.map((x) => fraseEn(g.frases, v.segundos, x)))].map((f) => `«${f.texto}»`).join(' / ') : '';
    console.log(`   los que pasan el arranque aguantan de media entre ${a[0]} y ${a[1]} s de ${Math.round(v.segundos)}${fs ? `: ${fs}` : ''}`);
  }
}
