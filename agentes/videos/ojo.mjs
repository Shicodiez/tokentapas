// Gemini ve y oye el vídeo terminado, como lo vería alguien en el móvil. Solo tumba fallos graves.
// Uso: node agentes/videos/ojo.mjs trabajo/pequeno.mp4 trabajo/guion.json trabajo/informe.json
import { readFile } from 'node:fs/promises';
import { leerJson, escribirJson } from '../comun/util.mjs';
import { pedirJson, MODELOS } from './lib/gemini.mjs';
const [video, guion, informe] = process.argv.slice(2);
const g = await leerJson(guion); const inf = await leerJson(informe, {});
const pregunta = `Mira y escucha este vídeo corto para redes. Es una serie de muñecos de papel recortado, cutre A PROPÓSITO: mugre, dientes feos, bichos, micrófonos que se cuelan en el plano, cabezas que se abren al hablar, película sucia, zooms bruscos y carteles torcidos están bien y no son fallos. Tampoco lo son los carteles del fondo cortados por el borde.
Tenía que decir: ${g.frases.map((f) => f.texto).join(' ')}
Fuente del truco: ${g.fuente}
Solo son fallos GRAVES: una voz que no se entiende, que se corta o que dice otra palabra; subtítulos que no se leen o no cuadran con la voz; el que habla no sale en pantalla casi nunca; algo falso sobre el truco; algo que ofenda o que una red social pueda retirar.
Devuelve SOLO: {"graves":[{"segundo":0,"que":""}],"leves":[""],"se_entiende":1-10,"gracia":1-10,"resumen":"una frase"}`;
try {
  const { datos, modelo } = await pedirJson([{ inlineData: { mimeType: 'video/mp4', data: (await readFile(video)).toString('base64') } }, { text: pregunta }], { temperatura: 0.2, modelos: MODELOS });
  inf.ojo = { modelo, ...datos };
  if (datos.graves?.length) { inf.bien = false; inf.fallos = [...(inf.fallos ?? []), ...datos.graves.map((x) => `seg. ${x.segundo}: ${x.que}`)]; process.exitCode = 3; }
} catch (e) {
  // Si Gemini no contesta, los demás controles ya han pasado: se apunta y, para publicar solo, hace falta que conteste.
  inf.ojo = { error: e.message }; process.exitCode = 5;
}
await escribirJson(informe, inf); console.log(JSON.stringify(inf.ojo));
