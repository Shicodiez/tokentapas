// Los guiones que escribe Claude y lee Sergio en La cocina ANTES de que se haga el vídeo (Sergio, 26 dic 2026).
// control/guiones.json: solo lo escriben La cocina y Claude, nunca un agente. Cada guion:
//   { id, tema (título exacto de un tema de la web), tipo, cliente, frases: {gancho … remate}, rotulo, pizarra, cartones, coge, icono, titulo, entradilla, alt,
//     estado: 'espera' | 'vale' | 'no', mensaje, fecha }
// La frase «reaccion» la dice el mismo cliente. Lo que ya se ha hecho vídeo se sabe por «escrito» en agentes/registro/videos.json (hechos),
// y lo que no se ha podido hacer, por «escritos_mal» ({ id: { fecha, motivo } }): si Sergio cambia el guion, cambia la fecha y se vuelve a intentar.
import path from 'node:path';
import { leerJson } from '../../comun/util.mjs';
import { FRASES, fallosGuion, ordenar } from './reglas.mjs';
import { TIPOS } from './temas.mjs';

export const RUTA = 'control/guiones.json';
export const leerEscritos = async (raiz) => { const l = await leerJson(path.join(raiz, RUTA), []).catch(() => []); return Array.isArray(l) ? l.filter((g) => g?.id && g.tema && g.frases) : []; };
export const hechosDe = (registro) => new Set((registro.hechos ?? []).map((h) => h.escrito).filter(Boolean));
// Los temas con un guion escrito que aún no se ha hecho: Gemini no los toca.
export const reservados = (escritos, registro) => { const ya = hechosDe(registro); return new Set(escritos.filter((g) => g.estado !== 'no' && !ya.has(g.id)).map((g) => g.tema)); };

export function preparar(g, tema) {
  const listo = ordenar({ ...g.frases, rotulo: g.rotulo, pizarra: g.pizarra, cartones: g.cartones, icono: g.icono, coge: g.coge, titulo: g.titulo, entradilla: g.entradilla, alt: g.alt });
  return { listo, fallos: fallosGuion(listo, { ...tema, solo: true, escrito: true }, []) };
}

// El siguiente guion con Vale: el día de una serie, el suyo; los de serie, solo su día; los demás, por orden de la lista.
// Devuelve { g, tema, listo } o null, y apunta en «mal» los que no se pueden hacer.
export function siguienteEscrito({ escritos, temas, registro, hoy, series = {}, saltar = [] }) {
  const ya = hechosDe(registro); const mal = {}; const dia = String(new Date(`${hoy}T12:00:00Z`).getUTCDay() || 7);
  const libres = escritos.filter((g) => g.estado === 'vale' && !ya.has(g.id) && !saltar.includes(g.id) && registro.escritos_mal?.[g.id]?.fecha !== g.fecha);
  const apuntar = (g, motivo) => { mal[g.id] = { fecha: g.fecha, motivo: String(motivo).slice(0, 400) }; };
  const buenos = libres.flatMap((g) => {
    const tema = temas.find((t) => t.titulo === g.tema);
    if (!tema) { apuntar(g, 'la página de la que salía este consejo ha cambiado: Claude tiene que repasarlo'); return []; }
    const { listo, fallos } = preparar(g, tema);
    if (fallos.length) { apuntar(g, fallos.join('; ')); return []; }
    return [{ g, tema, listo }];
  });
  const elegido = buenos.find((x) => x.tema.tipo === series[dia]) ?? buenos.find((x) => !TIPOS[x.tema.tipo]?.serie) ?? null;
  return { elegido, mal };
}

// Los que Sergio ha aprobado, para que Gemini copie el tono: los últimos cuatro.
export const ejemplosAprobados = (escritos) => escritos.filter((g) => g.estado === 'vale').slice(-4).map((g) => FRASES.map((k) => `${k}: ${g.frases[k]}`).join('\n'));
