// El recopilatorio del mes (Sergio, 17 dic 2026): junta los vídeos ya publicados que más se han visto en uno largo y apaisado, solo para YouTube.
// Sin IA y sin gastar Gemini: todo son vídeos que ya tienen su Vale. Aun así, el resultado espera el «Vale» de Sergio en La cocina.
//   node agentes/videos/recopilar.mjs elegir <carpeta con los vídeos de la rama «videos»> <lista.json>   -> código 4 si no hay bastantes
//   python agentes/videos/recopilar.py <carpeta> <lista.json> <salida.mp4> <hoja.jpg>                     -> escribe también «inicio» en la lista
//   node agentes/videos/recopilar.mjs guardar <lista.json> <url>
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerJson, escribirJson, existe, hoyMadrid, fechaHoraMadrid, sumarDias } from '../comun/util.mjs';
import { comprobar } from '../redes/lib/youtube.mjs';

export const MINIMO = 8, MAXIMO = 10;
const REGISTRO = 'agentes/registro/recopilatorios.json';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Vídeos que pueden entrar: salidos en los últimos 45 días, que no estén ya en otro recopilatorio y de los que se guarda el archivo.
export async function elegir({ raiz, carpeta, hoy = hoyMadrid() }) {
  const leer = (f, d) => leerJson(path.join(raiz, f), d);
  if (await existe(path.join(raiz, 'agentes/PARADA'))) return { motivo: 'Freno echado.' };
  const reg = await leer(REGISTRO, { hechos: [] });
  const id = `recopilatorio-${hoy.slice(0, 7)}`;
  if (reg.hechos.some((h) => h.id === id)) return { motivo: 'El de este mes ya está hecho.' };
  const usados = new Set(reg.hechos.flatMap((h) => h.videos));
  const { publicados = [] } = await leer('agentes/registro/redes.json', {});
  const { hechos = [] } = await leer('agentes/registro/videos.json', {});
  const vistas = new Map(((await leer('control/redes.json', {}))?.videos ?? []).map((v) => [v.id, v.vistas ?? 0]));
  const textos = new Map((await leer('agentes/redes/videos.json', [])).map((v) => [v.id, v.textos]));
  const salida = new Map(); for (const p of publicados) if (!salida.has(p.video) || p.fecha < salida.get(p.video)) salida.set(p.video, p.fecha);
  const pueden = [];
  for (const [video, fecha] of salida) {
    const f = hechos.find((h) => h.id === video);
    if (!f || usados.has(video) || fecha.slice(0, 10) < sumarDias(hoy, -45)) continue;
    const guardado = await leerJson(path.join(carpeta, `${video}.json`), null);
    if (!guardado?.escena || !(await existe(path.join(carpeta, `${video}.mp4`)))) continue;
    // Se corta antes del cartel final, que es igual en todos. El último lo lleva.
    pueden.push({ id: video, fecha, vistas: vistas.get(video) ?? 0, titulo: textos.get(video)?.youtube?.titulo ?? f.truco, rotulo: guardado.guion.rotulo, dur: guardado.escena.dur, corte: Math.round((guardado.escena.props.cartel - .55) * 30) / 30 });
  }
  if (pueden.length < MINIMO) return { motivo: `Hay ${pueden.length} vídeos para juntar y hacen falta ${MINIMO}.` };
  const videos = pueden.sort((a, b) => b.vistas - a.vistas).slice(0, MAXIMO).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  return { id, fecha: hoy, videos };
}

const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function textosDe(l) {
  const mes = MESES[Number(l.fecha.slice(5, 7)) - 1]; const n = l.videos.length; const sinSignos = (t) => t.replace(/[<>]/g, '');
  // Los capítulos de YouTube empiezan siempre en 0:00 y van de 10 segundos para arriba.
  const capitulos = l.videos.map((v, i) => `${reloj(i ? v.inicio : 0)} ${sinSignos(v.titulo)}`).join('\n');
  return { youtube: { titulo: `${n} trucos de IA contados en la barra de un bar (${mes})`,
    descripcion: `Lo que más habéis visto de nuestro camarero, todo seguido.\n\n${capitulos}\n\nCada truco, paso a paso: https://tokentapas.com/videos/\n\n¿Y a ti qué IA te pega? Haz el test: https://tokentapas.com/que-ia-te-pega/\n\nVídeo hecho con ayuda de IA.\n\n#IA #InteligenciaArtificial`,
    etiquetas: ['IA', 'inteligencia artificial', 'trucos de IA', 'recopilatorio'] } };
}

export async function guardar({ raiz, lista, url }) {
  const textos = textosDe(lista); const malos = comprobar({ textos });
  if (malos.length) throw new Error(`Los textos no valen: ${malos.join('; ')}`);
  const truco = `Recopilatorio: ${textos.youtube.titulo}`;
  const v = { id: lista.id, aprobado: false, truco, largo: true, redes: ['youtube'], archivo: url, ancho: 1920, alto: 1080, idioma: 'es', alt: `Recopilatorio de ${lista.videos.length} vídeos cortos del camarero, dibujados con papel recortado en un bar.`, textos };
  const f = path.join(raiz, 'agentes/redes/videos.json'); const todos = await leerJson(f, []);
  await escribirJson(f, [...todos.filter((x) => x.id !== v.id), v].slice(-30));
  const reg = { agente: 'recopilatorios', hechos: [], ...(await leerJson(path.join(raiz, REGISTRO), {})) };
  reg.hechos = [...reg.hechos.filter((h) => h.id !== lista.id), { id: lista.id, fecha: lista.fecha, truco, tipo: 'recopilatorio', dur: lista.dur, videos: lista.videos.map((x) => x.id) }];
  await escribirJson(path.join(raiz, REGISTRO), Object.assign(reg, { fecha: fechaHoraMadrid(), estado: 'ok', resumen: `Hecho «${truco}». Espera el Vale de Sergio en La cocina.` }));
  return v;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [que, a, b] = process.argv.slice(2); const raiz = process.cwd();
  if (que === 'elegir') { const l = await elegir({ raiz, carpeta: a }); if (!l.videos) { console.log(l.motivo); process.exitCode = 4; } else { await escribirJson(b, l); console.log(`${l.id}: ${l.videos.map((v) => v.titulo).join(' | ')}`); } }
  else if (que === 'guardar') console.log((await guardar({ raiz, lista: await leerJson(a), url: b })).id);
  else throw new Error('Uso: elegir | guardar');
}
