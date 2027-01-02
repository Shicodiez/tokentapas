// La cola de los vídeos con el «Vale» de Sergio, que se da en La cocina (control/decisiones.json, tipo "video").
// Sale UNO al día, el que lleve más tiempo con su Vale. Si uno se quedó a medias en alguna red, se termina antes.
// Los vídeos con «redes» (el recopilatorio del mes, solo para YouTube) salen aparte: no le quitan el sitio al del día.
// LAS NOVEDADES VAN PRIMERO (Sergio, 2 ene 2027: «si una novedad sale hoy, quiero el vídeo hoy o como muy tarde al día siguiente»). Un vídeo con
// `hasta` (último día en que es novedad) no espera hora ni turno: sale en cuanto tiene el Vale, la más reciente antes.
// DOS COLAS (Sergio, 2 ene 2027): la de novedades manda. Pasado `hasta`, el vídeo no se pierde: pasa a la otra, que sale cuando no hay novedades.
// La hora cambia cada día (agentes/redes/horario.json) para saber cuál funciona mejor. Si ya ha pasado, sale en cuanto se mire.
//   node agentes/redes/cola.mjs   -> si toca, aprueba el vídeo en videos.json, deja la orden y escribe publicar=si en GITHUB_OUTPUT
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { diasEntre, existe, leerJson, escribirJson, fechaHoraMadrid, sumarDias } from '../comun/util.mjs';

// Última palabra de Sergio sobre cada vídeo: Map(id -> { orden: 'vale' | 'no', fecha, mensaje, puesto })
export function decisionesVideos(decisiones) {
  const m = new Map();
  (Array.isArray(decisiones) ? decisiones : []).forEach((d, puesto) => {
    if (d?.tipo !== 'video' || typeof d.id !== 'string') return;
    if (d.orden === 'vale' || d.orden === 'no') m.set(d.id, { orden: d.orden, fecha: d.fecha ?? '', mensaje: String(d.mensaje ?? '').trim().slice(0, 300), puesto });
    else if (d.orden === 'esperar') m.delete(d.id);
  });
  return m;
}

// Un Vale solo sirve para el vídeo que Sergio vio: si se volvió a grabar después (`grabado`), no cuenta y tiene que volver a darlo (2 ene 2027).
export const valeVigente = (v, d) => d?.orden === 'vale' && (!v.grabado || d.fecha >= v.grabado);

// Las horas van rotando, una por día: así cada hora pasa por todos los días de la semana.
export function horaDe(horario, dia) {
  const horas = horario?.horas ?? [];
  if (!horas.length) return '00:00';
  const n = diasEntre(horario.desde, dia) ?? 0;
  return horas[((n % horas.length) + horas.length) % horas.length];
}

// Una novedad no sale de madrugada, ni pegada a otro vídeo, ni hace que salgan más de dos en un día.
const NOVEDAD = { abre: '08:00', cierra: '23:00', separacion: 3 * 60, alDia: 2 };
const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

export function siguiente({ videos, decisiones, registro, activas, hoy, hora = '23:59', horario = null }) {
  const dichas = decisionesVideos(decisiones); const publicados = registro?.publicados ?? [];
  const en = (id) => publicados.filter((p) => p.video === id);
  const aparte = new Set(videos.filter((v) => v.redes).map((v) => v.id));
  const faltan = (id) => activas.filter((r) => (videos.find((v) => v.id === id)?.redes ?? activas).includes(r) && !en(id).some((p) => p.red === r));
  const conVale = videos.filter((v) => valeVigente(v, dichas.get(v.id))).sort((a, b) => dichas.get(a.id).puesto - dichas.get(b.id).puesto);
  // a medias: empezó a salir hace como mucho 2 días y le falta alguna red
  const medias = conVale.find((v) => en(v.id).length && faltan(v.id).length && en(v.id)[0].fecha.slice(0, 10) >= sumarDias(hoy, -2));
  if (medias) return { video: medias.id, motivo: `«${medias.id}» se quedó a medias: falta ${faltan(medias.id).join(', ')}.` };
  const toca = horaDe(horario, hoy);
  const largo = hora >= toca && conVale.find((v) => aparte.has(v.id) && !en(v.id).length);
  if (largo) return { video: largo.id, motivo: `Sale «${largo.id}», solo en ${largo.redes.join(', ')}.` };
  // «solo» (Sergio, 1 ene 2027): de momento salen nada más que los didácticos. Los demás conservan su Vale y esperan.
  const esperan = conVale.filter((v) => !aparte.has(v.id) && !en(v.id).length && v.id.startsWith(horario?.solo ?? ''));
  const salidosHoy = new Map(publicados.filter((p) => p.fecha.startsWith(hoy) && !aparte.has(p.video)).map((p) => [p.video, p.fecha.slice(11, 16)]));
  const novedad = esperan.filter((v) => v.hasta && v.hasta >= hoy).sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
  if (novedad) {
    let espera;
    const ultima = [...salidosHoy.values()].sort().at(-1);
    if (salidosHoy.size >= NOVEDAD.alDia) espera = 'hoy ya han salido dos vídeos';
    else if (hora < NOVEDAD.abre || hora >= NOVEDAD.cierra) espera = `las novedades salen de ${NOVEDAD.abre} a ${NOVEDAD.cierra}`;
    else if (ultima && minutos(hora) - minutos(ultima) < NOVEDAD.separacion) espera = `ha salido otro a las ${ultima} y se dejan tres horas`;
    else return { video: novedad.id, motivo: `Sale «${novedad.id}»: es novedad y va primero.` };
    return { video: null, motivo: `«${novedad.id}» es novedad y va primero, pero ${espera}.` };
  }
  const nuevo = esperan[0];   // aquí ya no queda ninguna novedad en plazo: las pasadas esperan su turno con las demás
  if (!nuevo) return { video: null, motivo: 'No hay vídeos con Vale esperando.' };
  if (salidosHoy.size) return { video: null, motivo: `Hoy ya ha salido un vídeo. «${nuevo.id}» espera en la cola.` };
  if (hora < toca) return { video: null, motivo: `«${nuevo.id}» sale hoy a partir de las ${toca}.` };
  return { video: nuevo.id, motivo: `Sale «${nuevo.id}».` };
}

// «Comenta GILDA»: solo en el texto de Instagram y solo si el envío por privado está encendido (agentes/redes/comentarios.json).
export const LINEA_GILDA = 'Comenta GILDA y te mandamos el enlace por privado.';
export const conGilda = (v, encendido) => { const t = v.textos?.instagram; return !encendido || !t || t.includes(LINEA_GILDA) ? v : { ...v, textos: { ...v.textos, instagram: t.replace('\n\nVídeo hecho con ayuda de IA.', `\n\n${LINEA_GILDA}\n\nVídeo hecho con ayuda de IA.`) } }; };

export async function cola({ raiz, ahora = fechaHoraMadrid() }) {
  const [hoy, hora] = ahora.split('T');
  const ruta = (r) => path.join(raiz, r);
  if (await existe(ruta('agentes/PARADA'))) return { video: null, motivo: 'Freno echado.' };
  const videos = await leerJson(ruta('agentes/redes/videos.json'), []);
  const s = siguiente({ videos, hoy, hora, horario: await leerJson(ruta('agentes/redes/horario.json'), null), decisiones: await leerJson(ruta('control/decisiones.json'), []), registro: await leerJson(ruta('agentes/registro/redes.json'), {}), activas: await leerJson(ruta('agentes/redes/activas.json'), []) });
  const { activo = false, gilda: pedida = false } = await leerJson(ruta('agentes/redes/comentarios.json'), {}); const gilda = activo === true && pedida === true;
  if (s.video) {
    await escribirJson(ruta('agentes/redes/videos.json'), videos.map((v) => (v.id === s.video ? conGilda({ ...v, aprobado: true }, gilda) : v)));
    await escribirJson(ruta('agentes/redes/orden.json'), { accion: 'publicar', video: s.video });
  }
  return s;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await cola({ raiz: process.cwd() }); console.log(s.motivo);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `publicar=${s.video ? 'si' : 'no'}\n`);
}
