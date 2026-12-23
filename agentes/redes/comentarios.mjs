// Los comentarios de los vídeos (Sergio, 17 dic 2026). Cada dos horas:
//   1. contesta los que tienen el «Vale» de Sergio (control/decisiones.json, tipo "comentario", con el texto que él ha dado por bueno);
//   2. si está encendido, manda el enlace por privado a quien ha comentado GILDA en Instagram;
//   3. lee los que siguen sin contestar, les prepara una respuesta (lib/respuestas.mjs, sin IA) y los deja cifrados para La cocina.
// No se guarda ningún nombre de usuario. El texto de un comentario solo existe dentro del sobre cifrado, en la rama «comentarios», que no tiene historial.
//   node agentes/redes/comentarios.mjs <sobre.json>   -> escribe el sobre y, si ha cambiado, sobre=si en GITHUB_OUTPUT
import { conPrefijo } from '../comun/marcas-redes.mjs';
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existe, leerJson, escribirJson, fechaHoraMadrid, hash, sumarDias } from '../comun/util.mjs';
import { todosLosTemas } from '../videos/lib/temas.mjs';
import { REDES } from './lib/comentarios.mjs';
import { borradorDe, pideGilda } from './lib/respuestas.mjs';
import { cerrar } from './lib/sobre.mjs';

const REGISTRO = 'agentes/registro/comentarios.json';
const MAX_PENDIENTES = 40, MAX_PRIVADOS = 60;   // por pasada
export const idDe = (red, id) => hash(`${red}|${id}`, 20);
export const mensajeGilda = (pagina) => `¡Marchando! Aquí lo tienes entero, paso a paso: https://tokentapas.com${conPrefijo(pagina ?? '/videos/', 'instagram')}\n\nEste mensaje es automático. Si necesitas algo más, escríbelo aquí y lo leemos.`;

// Lo último que ha dicho Sergio de cada comentario
export function decisiones(lista) {
  const m = new Map();
  for (const d of Array.isArray(lista) ? lista : []) if (d?.tipo === 'comentario' && d.id && ['vale', 'no'].includes(d.orden)) m.set(d.id, { orden: d.orden, texto: String(d.texto_respuesta ?? '').replace(/\s+\n/g, '\n').trim() });
  return m;
}
const valeTexto = (t) => t.length > 1 && [...t].length <= 290 && !/[<>]/.test(t);

export async function pasada({ raiz, claves = {}, pedir = fetch, redes = REDES, ahora = fechaHoraMadrid() }) {
  const ruta = (r) => path.join(raiz, r); const leer = (f, d) => leerJson(ruta(f), d); const hoy = ahora.slice(0, 10);
  const conf = await leer('agentes/redes/comentarios.json', {});
  if (await existe(ruta('agentes/PARADA'))) return { estado: 'parado', resumen: 'Freno echado.' };
  if (conf.activo !== true) return { estado: 'apagado', resumen: 'Los comentarios están apagados.' };
  const reg = { agente: 'comentarios', hechos: {}, ...(await leer(REGISTRO, {})) };
  const dichas = decisiones(await leer('control/decisiones.json', [])); const llaves = (await leer('control/llaves-cocina.json', [])).slice(-4);
  const { publicados = [] } = await leer('agentes/registro/redes.json', {}); const { hechos: fichas = [] } = await leer('agentes/registro/videos.json', {});
  const temas = await todosLosTemas(raiz, hoy); const barra = await leer('src/lib/barra/claves/es.json', {});
  const pendientes = [], mal = [], faltan = {}; let contestados = 0, privados = 0;

  for (const red of (conf.redes ?? []).filter((r) => redes[r])) {
    const suyos = publicados.filter((p) => p.red === red && p.fecha.slice(0, 10) >= sumarDias(hoy, -(conf.dias ?? 14)));
    if (!suyos.length) continue;
    try {
      const sesion = await redes[red].entrar({ claves, pedir });
      for (const p of suyos) {
        const ficha = fichas.find((f) => f.id === p.video) ?? {};
        for (const c of await redes[red].leer(sesion, p.id)) {
          const id = idDe(red, c.id); const antes = reg.hechos[id];
          if (c.mio) continue;
          const d = dichas.get(id);
          const apunta = (que) => { reg.hechos[id] = { ...reg.hechos[id], red, fecha: ahora, ...que }; };
          // GILDA: un mensaje por comentario, nunca dos. Se apunta antes de mandarlo: si se corta, mejor ninguno que repetido.
          if (conf.gilda === true && redes[red].privado && pideGilda(c.texto)) {
            if (!antes?.privado && privados < MAX_PRIVADOS && String(c.fecha).slice(0, 10) > sumarDias(hoy, -7)) {
              apunta({ privado: true }); privados++;
              try { await redes[red].privado(sesion, c, mensajeGilda(ficha.pagina)); } catch (e) { if (e.permiso) { delete reg.hechos[id]; privados--; faltan[`${red}, GILDA`] = e.permiso; } else mal.push(`${red}, GILDA: ${e.message}`); }
            }
            continue;   // ya está atendido: no hace falta contestar en público
          }
          if (c.contestado || antes?.contestado || d?.orden === 'no') continue;
          if (d?.orden === 'vale') {
            if (!valeTexto(d.texto)) { mal.push(`${red}: una respuesta con Vale está vacía o pasa de 290 letras`); continue; }
            try { await redes[red].contestar(sesion, c, d.texto); apunta({ contestado: true }); contestados++; } catch (e) { if (e.permiso) faltan[`${red}, contestar`] = e.permiso; else mal.push(`${red}, contestar: ${e.message}`); }
            continue;
          }
          const b = borradorDe(c, { temas, claves: barra, duelo: ficha.tipo === 'duelo' });
          pendientes.push({ id, red, fecha: String(c.fecha).slice(0, 16), video: p.video, titulo: ficha.truco ?? '', enlace: p.enlace, texto: c.texto.slice(0, 1000), ...b });
        }
      }
    } catch (e) { if (e.permiso) faltan[red] = e.permiso; else mal.push(`${red}: ${e.message}`); }
  }
  for (const [k, v] of Object.entries(reg.hechos)) if (v.fecha.slice(0, 10) < sumarDias(hoy, -60)) delete reg.hechos[k];
  pendientes.sort((a, b) => (a.fecha < b.fecha ? 1 : -1)); pendientes.splice(MAX_PENDIENTES);
  const huella = hash(JSON.stringify([pendientes.map((x) => [x.id, x.borrador]), llaves.map((l) => l.id)]), 16);
  const sobre = llaves.length && huella !== reg.huella ? { actualizado: ahora, cuantos: pendientes.length, ...(await cerrar(pendientes, llaves)) } : null;
  if (sobre) reg.huella = huella;
  const avisos = Object.entries(faltan).map(([n, x]) => `${n} (${x})`);
  const resumen = [`${pendientes.length} por contestar, ${contestados} contestados, ${privados} enlaces por privado.`, !llaves.length && pendientes.length && 'La cocina aún no ha dejado su llave: ábrela una vez con la llave de GitHub puesta.', avisos.length && `Falta permiso: ${avisos.join(', ')}.`, ...mal.map((x) => `FALLO ${x}`)].filter(Boolean).join(' ');
  Object.assign(reg, { fecha: ahora, estado: mal.length ? 'error' : 'ok', pendientes: pendientes.length, falta_permiso: faltan, resumen });
  await escribirJson(ruta(REGISTRO), reg);
  return { estado: reg.estado, resumen, sobre };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await pasada({ raiz: process.cwd(), claves: process.env }); console.log(r.resumen);
  if (r.sobre) { await escribirJson(process.argv[2], r.sobre); if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'sobre=si\n'); }
  if (r.estado === 'error') process.exitCode = 1;
}
