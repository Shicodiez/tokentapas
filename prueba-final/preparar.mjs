import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { INVITACIONES } from '../agentes/videos/lib/reglas.mjs';
const id = process.argv[2]; const g = JSON.parse(readFileSync(id)).guion;
for (const [k, v] of Object.entries(INVITACIONES)) { mkdirSync(`prueba-final/${k}`, { recursive: true });
  const entero = k === 'test-1';   // uno entero; de los otros, solo la voz del final
  const frases = entero ? g.frases.map((f) => (f.id === 'cierre' ? { ...f, texto: v.frase } : f)) : [{ id: 'cierre', personaje: 'camarero', texto: v.frase }];
  writeFileSync(`prueba-final/${k}/guion.json`, JSON.stringify({ ...g, frases, cartel: [v.cartel, 'tokentapas.com'] })); }
