// El medidor: apunta cuatro veces al día cómo va cada vídeo en cada red y deja el análisis para La cocina.
//   node agentes/redes/medir.mjs   -> escribe agentes/registro/redes-medidas.json (lo apuntado) y control/redes.json (el análisis)
// Solo lee: no publica ni cambia nada en las redes. Lo que una red no cuenta queda como null, nunca como 0.
// Cada vídeo se mide durante 30 días. Se mide varias veces al día porque los vídeos salen a horas distintas y hay que
// compararlos con la misma edad (a las 72 horas de salir), no el mismo día del calendario.

import path from 'node:path';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { existe, leerJson, escribirJson, fechaHoraMadrid } from '../comun/util.mjs';
import { analizar, valorA } from './analisis.mjs';
import * as bluesky from './lib/bluesky.mjs';
import * as instagram from './lib/instagram.mjs';
import * as threads from './lib/threads.mjs';
import * as tiktok from './lib/tiktok.mjs';
import * as youtube from './lib/youtube.mjs';

const REDES = { bluesky, youtube, instagram, threads, tiktok };
const HORAS_MEDIR = 30 * 24;
const EDADES = [24, 72, 168]; // lo que se guarda de un vídeo cuando ya no se mide

// «2026-12-17T12:59» es hora de Madrid, sin decirlo. Devuelve los milisegundos de verdad.
export function msMadrid(fecha) {
  const comoUTC = Date.parse(`${fecha}:00Z`);
  const desfase = Date.parse(`${fechaHoraMadrid(new Date(comoUTC))}:00Z`) - comoUTC;
  return comoUTC - desfase;
}

// Deja de un vídeo ya cerrado solo las edades que se usan y la última medida.
export function resumir(puntos) {
  const fijos = EDADES.map((h) => {
    const p = { h };
    for (const c of ['vistas', 'gusta', 'comentarios', 'compartidos']) p[c] = valorA(puntos, h, c);
    return p;
  }).filter((p) => p.vistas !== null || p.gusta !== null);
  return [...fijos, puntos.at(-1)];
}

const limpio = (v) => Object.fromEntries(Object.entries(v).filter(([, n]) => n !== null && n !== undefined).map(([k, n]) => [k, typeof n === 'number' ? Math.round(n * 10) / 10 : n]));

// Una línea por vídeo y red: el archivo crece poco y los cambios se leen bien.
async function guardarMedidas(ruta, m) {
  const { medidas, ...resto } = m;
  const filas = Object.entries(medidas).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, `${JSON.stringify(resto, null, 1).replace(/\n}$/, '')},\n "medidas": {\n${filas}\n }\n}\n`, 'utf8');
}

export async function medir({ raiz, claves = {}, pedir = fetch, ahora = new Date() }) {
  const ruta = (r) => path.join(raiz, r);
  if (await existe(ruta('agentes/PARADA'))) return { estado: 'parado', resumen: 'Freno echado: no se mide nada.' };
  const fichero = ruta('agentes/registro/redes-medidas.json');
  // Si el archivo está roto, mejor parar que empezar de cero y perder lo apuntado.
  const m = (await existe(fichero)) ? JSON.parse(await readFile(fichero, 'utf8')) : { agente: 'medidor', redes: {}, seguidores: {}, medidas: {} };
  const { publicados = [] } = await leerJson(ruta('agentes/registro/redes.json'), {});
  const activas = await leerJson(ruta('agentes/redes/activas.json'), []);
  const cuando = fechaHoraMadrid(ahora);
  const horas = (p) => Math.round((ahora - msMadrid(p.fecha)) / 360000) / 10;
  const mal = []; let apuntados = 0;

  for (const red of activas.filter((r) => REDES[r])) {
    const suyos = publicados.filter((p) => p.red === red && horas(p) >= 0 && horas(p) <= HORAS_MEDIR);
    if (!suyos.length) continue;
    const antes = m.redes[red] ?? {};
    try {
      const d = await REDES[red].medir({ claves, pedir }, suyos.map((p) => p.id));
      for (const p of suyos) {
        const v = limpio(d.videos[p.id] ?? {});
        // Buffer solo refresca una vez al día: la medida vale para cuando Buffer la leyó, no para ahora.
        const { leido, ...cifras } = v;
        const h = leido ? Math.round((Date.parse(leido) - msMadrid(p.fecha)) / 360000) / 10 : horas(p);
        if (!Object.keys(cifras).length || !(h >= 0)) continue;
        const puntos = (m.medidas[`${p.video}|${red}`] ??= []);
        if (puntos.length && h - puntos.at(-1).h < 0.5) puntos.pop();
        puntos.push({ h, ...cifras });
        apuntados++;
      }
      if (Number.isFinite(d.seguidores)) {
        const dia = cuando.slice(0, 10); const s = (m.seguidores[red] ??= []);
        if (s.at(-1)?.[0] === dia) s.pop();
        s.push([dia, d.seguidores]); m.seguidores[red] = s.slice(-90);
      }
      const fallo = d.fallos?.[0] ?? null;
      if (fallo) mal.push(`${red}: ${fallo}`);
      m.redes[red] = { bien: fallo && !Object.keys(d.videos).length ? antes.bien ?? null : cuando, falta_permiso: d.falta_permiso ?? null, fallo };
    } catch (e) {
      mal.push(`${red}: ${e.message}`);
      m.redes[red] = { ...antes, fallo: e.message };
    }
  }
  for (const p of publicados) {
    const k = `${p.video}|${p.red}`;
    if (horas(p) > HORAS_MEDIR && m.medidas[k]?.length > EDADES.length + 1) m.medidas[k] = resumir(m.medidas[k]);
  }
  const estado = mal.length ? 'error' : 'ok';
  const faltan = Object.entries(m.redes).filter(([, r]) => r.falta_permiso).map(([n, r]) => `${n} (${r.falta_permiso})`);
  const resumen = [`Medidas apuntadas: ${apuntados}.`, faltan.length && `Falta permiso en: ${faltan.join(', ')}.`, ...mal.map((x) => `FALLO ${x}`)].filter(Boolean).join(' ');
  Object.assign(m, { fecha: cuando, estado, resumen });
  await guardarMedidas(fichero, m);

  const { hechos = [] } = await leerJson(ruta('agentes/registro/videos.json'), {});
  const { hechos: largos = [] } = await leerJson(ruta('agentes/registro/recopilatorios.json'), {});
  const personajes = await leerJson(ruta('agentes/videos/piezas/personajes.json'), []);
  const horario = await leerJson(ruta('agentes/redes/horario.json'), null);
  await escribirJson(ruta('control/redes.json'), analizar({ publicados, hechos: [...hechos, ...largos], personajes, activas, horario, medido: m }));
  return { estado, resumen };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await medir({ raiz: process.cwd(), claves: process.env });
  console.log(r.resumen);
  if (r.estado === 'error') process.exitCode = 1;
}
