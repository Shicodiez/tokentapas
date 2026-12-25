// Lo que Sergio cambia a mano en La cocina antes de dar el Vale a un vídeo (idea de Sergio, 18 dic 2026).
// Las dos cosas llegan como decisiones en control/decisiones.json:
//   { tipo: "textos",  id, textos: { bluesky, youtube: {titulo, descripcion}, instagram, threads: {texto}, tiktok, pinterest: {titulo, descripcion} }, fecha }
//   { tipo: "rehacer", id, frases: { gancho, pulla, repregunta, solucion, reaccion, remate }, fecha }
// Textos: los aplica el agente de Redes (redes.yml) en agentes/redes/videos.json, tal cual, si pasan los filtros de siempre.
// Guion: lo rehace el agente de Vídeos (videos.yml, orden «rehacer») con ESE guion exacto: sin Gemini, no gasta cupo.
// Lo que ha pasado con cada cosa queda en agentes/registro/textos.json y en «rehechos» de agentes/registro/videos.json, y La cocina lo enseña.
//   node agentes/videos/editar.mjs textos                -> aplica los textos pendientes; escribe cambios=si en GITHUB_OUTPUT
//   node agentes/videos/editar.mjs guion <guion.json>    -> prepara el guion del vídeo a rehacer (sale con 4 si no hay ninguno)
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerJson, escribirJson, fechaHoraMadrid, hash } from '../comun/util.mjs';
import { motivosDePago } from '../comun/sin-pago.mjs';
import { decisionesVideos } from '../redes/cola.mjs';
import { FRASES, fallosGuion, ordenar } from './lib/reglas.mjs';
import { todosLosTemas } from './lib/temas.mjs';
import { comprobar as bluesky } from '../redes/lib/bluesky.mjs';
import { comprobar as youtube } from '../redes/lib/youtube.mjs';
import { comprobar as instagram } from '../redes/lib/instagram.mjs';
import { comprobar as threads } from '../redes/lib/threads.mjs';
import { comprobar as pinterest } from '../redes/lib/pinterest.mjs';
import { comprobar as tiktok } from '../redes/lib/tiktok.mjs';

const COMPROBAR = { bluesky, youtube, instagram, threads, pinterest, tiktok };
export const NOMBRE = { bluesky: 'Bluesky', youtube: 'YouTube', instagram: 'Instagram', threads: 'Threads', pinterest: 'Pinterest', tiktok: 'TikTok' };
const MARCA = /hecho con ayuda de IA/i;
const ENLACE = /tokentapas\.com/i;
const REG_TEXTOS = 'agentes/registro/textos.json';
const REG_VIDEOS = 'agentes/registro/videos.json';
// Cada decisión se reconoce por su fecha y su contenido: si Sergio repite lo mismo, no se hace dos veces.
export const claveDe = (d) => hash(`${d.fecha}|${JSON.stringify(d.textos ?? d.frases ?? {})}`, 12);

// La última decisión de cada tipo para cada vídeo
export function ultimas(decisiones, tipo) {
  const m = new Map();
  for (const d of Array.isArray(decisiones) ? decisiones : []) if (d?.tipo === tipo && typeof d.id === 'string') m.set(d.id, d);
  return m;
}

// Lo que cambia Sergio en cada red: solo texto. Etiquetas de YouTube, tema de Threads y enlace de Pinterest se quedan como estaban.
export function mezclar(viejos = {}, nuevos = {}) {
  const t = structuredClone(viejos); const s = (x) => (typeof x === 'string' ? x.replace(/\r\n/g, '\n').trim() : undefined);
  for (const red of ['bluesky', 'instagram', 'tiktok']) if (s(nuevos[red]) !== undefined) t[red] = s(nuevos[red]);
  if (nuevos.youtube) t.youtube = { ...t.youtube, ...(s(nuevos.youtube.titulo) !== undefined && { titulo: s(nuevos.youtube.titulo) }), ...(s(nuevos.youtube.descripcion) !== undefined && { descripcion: s(nuevos.youtube.descripcion) }) };
  if (nuevos.threads && s(nuevos.threads.texto ?? nuevos.threads) !== undefined) t.threads = { ...t.threads, texto: s(nuevos.threads.texto ?? nuevos.threads) };
  if (nuevos.pinterest) t.pinterest = { ...t.pinterest, ...(s(nuevos.pinterest.titulo) !== undefined && { titulo: s(nuevos.pinterest.titulo) }), ...(s(nuevos.pinterest.descripcion) !== undefined && { descripcion: s(nuevos.pinterest.descripcion) }) };
  return t;
}

// Los filtros de siempre, red a red: sin precios, con la marca de IA y con el enlace, y lo que pida cada red (largo, etiquetas…).
export function fallosTextos(v, redes) {
  const f = []; const t = v.textos ?? {};
  for (const red of redes) {
    const n = NOMBRE[red] ?? red;
    const partes = { bluesky: [t.bluesky], instagram: [t.instagram], tiktok: [t.tiktok], youtube: [t.youtube?.titulo, t.youtube?.descripcion], threads: [t.threads?.texto], pinterest: [t.pinterest?.titulo, t.pinterest?.descripcion] }[red] ?? [];
    const cuerpo = red === 'youtube' ? t.youtube?.descripcion : red === 'pinterest' ? t.pinterest?.descripcion : partes[0];
    for (const x of partes) for (const m of motivosDePago(x ?? '')) f.push(`${n}: habla de precios («${m.muestra ?? m.texto ?? m}»)`);
    if (cuerpo && !MARCA.test(cuerpo)) f.push(`${n}: falta «Vídeo hecho con ayuda de IA.»`);
    if (cuerpo && !ENLACE.test(cuerpo)) f.push(`${n}: falta el enlace a tokentapas.com`);
    if (partes.some((x) => /[<>]/.test(x ?? ''))) f.push(`${n}: quita los signos < y >`);
    for (const x of COMPROBAR[red]?.({ ...v, textos: t }) ?? []) f.push(`${n}: ${x}`);
  }
  return [...new Set(f)];
}

// Aplica en agentes/redes/videos.json los textos que Sergio ha cambiado y aún no se han aplicado.
// Solo en vídeos que todavía no han salido en ninguna red. Si algo no pasa, no se cambia nada de ese vídeo y queda apuntado por qué.
export async function aplicarTextos({ raiz, ahora = fechaHoraMadrid() }) {
  const r = (x) => path.join(raiz, x);
  const decisiones = await leerJson(r('control/decisiones.json'), []);
  const registro = await leerJson(r(REG_TEXTOS), {});
  const videos = await leerJson(r('agentes/redes/videos.json'), []);
  const activas = await leerJson(r('agentes/redes/activas.json'), []);
  const salidos = new Set((await leerJson(r('agentes/registro/redes.json'), {})).publicados?.map((p) => p.video) ?? []);
  let cambios = false; const hechos = [];
  for (const [id, d] of ultimas(decisiones, 'textos')) {
    const clave = claveDe(d);
    if (registro[id]?.clave === clave) continue;
    const i = videos.findIndex((v) => v.id === id);
    let estado, fallos = [];
    if (i < 0) { estado = 'fallo'; fallos = ['ese vídeo ya no está en la lista']; }
    else if (salidos.has(id)) { estado = 'fallo'; fallos = ['el vídeo ya ha salido: sus textos ya no se pueden cambiar']; }
    else {
      const nuevo = { ...videos[i], textos: mezclar(videos[i].textos, d.textos) };
      // Se miran todas las redes que tienen texto, también Pinterest aunque aún no esté activa, para que no falle el día que se active
      const redes = [...new Set([...activas, ...Object.keys(nuevo.textos).filter((k) => COMPROBAR[k])])];
      fallos = fallosTextos(nuevo, redes);
      if (!fallos.length) { videos[i] = { ...nuevo, editado: ahora }; estado = 'ok'; }
      else estado = 'fallo';
    }
    registro[id] = { clave, estado, fallos, fecha: ahora, pedido: d.fecha ?? '' };
    cambios = true; hechos.push(`${id}: ${estado === 'ok' ? 'textos cambiados' : `NO se cambian (${fallos.join('; ')})`}`);
  }
  if (cambios) {
    await escribirJson(r('agentes/redes/videos.json'), videos);
    // solo se guardan los 30 últimos
    await escribirJson(r(REG_TEXTOS), Object.fromEntries(Object.entries(registro).sort((a, b) => String(a[1].fecha).localeCompare(String(b[1].fecha))).slice(-30)));
  }
  return { cambios, hechos };
}

// El guion que pide Sergio, comprobado con las mismas reglas que los de Gemini (solo las de las frases: el resto no cambia).
const DE_FRASES = new RegExp(`^(${FRASES.join('|')}):|^falta «|^en total|^la solución no dice|^consejo peligroso`);
export function fallosFrases(frases, truco) {
  const g = ordenar({ ...frases, cartones: [], icono: null });
  return fallosGuion({ ...g, rotulo: ['¿A?', '¿B?'], pizarra: ['A', 'B'] }, truco, []).filter((f) => DE_FRASES.test(f));
}

// El vídeo que toca rehacer: la última petición de cada vídeo que aún no se ha hecho y que Sergio no ha decidido ya.
export async function pendienteRehacer(raiz) {
  const decisiones = await leerJson(path.join(raiz, 'control/decisiones.json'), []);
  const hechos = (await leerJson(path.join(raiz, REG_VIDEOS), {})).rehechos ?? {};
  const dichas = decisionesVideos(decisiones);
  const videos = await leerJson(path.join(raiz, 'agentes/redes/videos.json'), []);
  for (const [id, d] of ultimas(decisiones, 'rehacer')) {
    if (hechos[id]?.clave === claveDe(d) || dichas.has(id)) continue;
    const v = videos.find((x) => x.id === id); if (v) return { d, v };
  }
  return null;
}

export async function apuntarRehecho(raiz, id, datos) {
  const ruta = path.join(raiz, REG_VIDEOS); const reg = await leerJson(ruta, {});
  reg.rehechos = { ...(reg.rehechos ?? {}), [id]: { ...datos, fecha: fechaHoraMadrid() } };
  reg.rehechos = Object.fromEntries(Object.entries(reg.rehechos).slice(-30));
  await escribirJson(ruta, reg);
}

// Prepara el guion.json del vídeo a rehacer a partir del que se usó para hacerlo (rama «videos»), con las frases de Sergio.
// Devuelve null si no hay nada que rehacer, o { guion } / { fallos }.
export async function prepararRehacer({ raiz, pedir = fetch }) {
  const p = await pendienteRehacer(raiz); if (!p) return null;
  const { d, v } = p; const clave = claveDe(d); const pedido = d.fecha ?? '';
  const url = String(v.archivo ?? '').replace(/\.mp4$/, '.json');
  if (!url.startsWith('https://raw.githubusercontent.com/Shicodiez/tokentapas/videos/')) return { id: v.id, clave, pedido, fallos: ['no se encuentra el guion con el que se hizo este vídeo'] };
  const res = await pedir(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) return { id: v.id, clave, pedido, fallos: [`no se ha podido leer el guion anterior (${res.status})`] };
  const viejo = (await res.json()).guion;
  if (!viejo?.frases?.length) return { id: v.id, clave, pedido, fallos: ['el guion anterior está vacío'] };
  const tema = (await todosLosTemas(raiz, viejo.fecha).catch(() => [])).find((t) => t.titulo === viejo.truco);
  const truco = { ia: viejo.ia, nombra: viejo.nombra, solo: viejo.solo === true, ...(tema && { permite: tema.permite }) };
  const antes = Object.fromEntries(viejo.frases.map((f) => [f.id, f.texto]));
  const pedidas = Object.fromEntries(FRASES.map((k) => [k, String(d.frases?.[k] ?? antes[k] ?? '')]));
  const fallos = fallosFrases(pedidas, truco);
  if (fallos.length) return { id: v.id, clave, pedido, fallos };
  const g = ordenar({ ...pedidas, cartones: viejo.cartones, icono: viejo.icono, coge: viejo.coge });
  const guion = {
    ...viejo,
    frases: viejo.frases.map((f) => (FRASES.includes(f.id) ? { ...f, texto: g[f.id] } : f)),
    cartones: g.cartones, icono: g.icono, coge: g.coge,
    textos: v.textos, alt: v.alt,   // los textos de las redes, como estén ahora (con los cambios de Sergio, si los hay)
    rehecho: { clave, pedido: d.fecha ?? '', vez: (viejo.rehecho?.vez ?? 0) + 1 },
  };
  return { id: v.id, clave, pedido, guion };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [que, salida] = process.argv.slice(2); const raiz = process.cwd();
  if (que === 'textos') {
    const { cambios, hechos } = await aplicarTextos({ raiz });
    console.log(hechos.length ? hechos.join('\n') : 'No hay textos nuevos de La cocina.');
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `cambios=${cambios ? 'si' : 'no'}\n`);
  } else if (que === 'guion') {
    const p = await prepararRehacer({ raiz });
    if (!p) { console.log('No hay ningún vídeo que rehacer.'); process.exitCode = 4; }
    else if (p.fallos) { await apuntarRehecho(raiz, p.id, { clave: p.clave, pedido: p.pedido, estado: 'fallo', fallos: p.fallos }); console.log(`NO se rehace «${p.id}»: ${p.fallos.join('; ')}`); process.exitCode = 2; }
    else { await escribirJson(salida, p.guion); console.log(`Se rehace «${p.id}» con el guion de Sergio.`); }
  } else throw new Error('Uso: textos | guion <guion.json>');
}
