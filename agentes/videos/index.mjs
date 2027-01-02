// Lleva las cuentas de los vídeos del camarero.
//   node agentes/videos/index.mjs decidir            -> escribe cuantos=N en GITHUB_OUTPUT
//   node agentes/videos/index.mjs guardar <carpeta> <url del vídeo>
//   node agentes/videos/index.mjs fallo <carpeta> <motivo>
//   node agentes/videos/index.mjs fallo-rehacer <carpeta> <motivo>   (un vídeo que Sergio pidió rehacer con su guion: el original se queda como estaba)
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerJson, escribirJson, existe, hoyMadrid, fechaHoraMadrid, sumarDias } from '../comun/util.mjs';
import { decisionesVideos } from '../redes/cola.mjs';
import { apuntarRehecho, pendienteRehacer, ultimas, claveDe } from './editar.mjs';
import { comprobar as bluesky } from '../redes/lib/bluesky.mjs';
import { comprobar as youtube } from '../redes/lib/youtube.mjs';
import { comprobar as instagram } from '../redes/lib/instagram.mjs';
import { comprobar as threads } from '../redes/lib/threads.mjs';
import { comprobar as pinterest } from '../redes/lib/pinterest.mjs';
import { comprobar as tiktok } from '../redes/lib/tiktok.mjs';
const REDES = { bluesky, youtube, instagram, threads, pinterest, tiktok };
const REGISTRO = 'agentes/registro/videos.json';
const abrir = async (raiz) => ({ agente: 'videos', hechos: [], fallos: {}, ...(await leerJson(path.join(raiz, REGISTRO), {})) });
const cerrar = (raiz, r, estado, resumen) => escribirJson(path.join(raiz, REGISTRO), Object.assign(r, { fecha: fechaHoraMadrid(), fecha_dia: hoyMadrid(), estado, resumen }));

const MAX_ESPERA = 10;
// Vídeos que Sergio todavía no ha mirado, y los que tienen su Vale y no han salido: su archivo no se puede borrar.
export async function sinAcabar(raiz) {
  const d = decisionesVideos(await leerJson(path.join(raiz, 'control/decisiones.json'), []));
  const fuera = new Set((await leerJson(path.join(raiz, 'agentes/registro/redes.json'), {})).publicados?.map((p) => p.video) ?? []);
  return (await leerJson(path.join(raiz, 'agentes/redes/videos.json'), [])).map((v) => v.id).filter((id) => !fuera.has(id) && d.get(id)?.orden !== 'no');
}

export async function decidir({ raiz, evento, hoy = hoyMadrid() }) {
  if (await existe(path.join(raiz, 'agentes/PARADA'))) return { cuantos: 0, motivo: 'Freno echado.' };
  const orden = await leerJson(path.join(raiz, 'agentes/videos/orden.json'), {});
  if (evento === 'push' && orden.accion === 'rehacer') {
    // Los que Sergio ha pedido rehacer en La cocina con su guion, todos los que esperen (hasta tres por pasada)
    const decisiones = await leerJson(path.join(raiz, 'control/decisiones.json'), []); const reg = (await abrir(raiz)).rehechos ?? {};
    const n = (await pendienteRehacer(raiz)) ? [...ultimas(decisiones, 'rehacer')].filter(([id, d]) => reg[id]?.clave !== claveDe(d)).length : 0;
    return n ? { cuantos: Math.min(3, n), rehacer: 'si', motivo: 'Rehacer con el guion de Sergio.' } : { cuantos: 0, motivo: 'No hay nada que rehacer.' };
  }
  if (evento === 'push') return orden.accion === 'hacer' ? { cuantos: Math.min(3, Math.max(1, orden.cuantos ?? 1)), truco: orden.truco ?? '', motivo: 'Orden a mano.' } : { cuantos: 0, motivo: 'Sin orden.' };
  if (evento === 'workflow_dispatch') return { cuantos: 1, truco: process.env.VIDEO_TEMA ?? '', motivo: 'Lanzado a mano.' };
  const { dias = [] } = await leerJson(path.join(raiz, 'agentes/videos/config.json'), {});
  const dia = new Date(`${hoy}T12:00:00Z`).getUTCDay() || 7;
  const r = await abrir(raiz);
  const repesca = r.estado === 'fallo' && r.fecha_dia === sumarDias(hoy, -1);   // ayer tocaba y no salió
  if (!dias.includes(dia) && !repesca) return { cuantos: 0, motivo: 'Hoy no toca vídeo.' };
  if (r.hechos.some((h) => h.fecha === hoy)) return { cuantos: 0, motivo: 'El de hoy ya está hecho.' };
  if ((await sinAcabar(raiz)).length >= MAX_ESPERA) return { cuantos: 0, motivo: `Ya hay ${MAX_ESPERA} vídeos esperando en La cocina.` };
  return { cuantos: 1, motivo: 'Toca vídeo.' };
}

// Los guiones aprobados que no se han podido hacer (lib/escritos.mjs): La cocina dice por qué. Se guardan los 20 últimos.
const apuntarMal = (r, g) => { if (g?.escritos_mal) r.escritos_mal = Object.fromEntries(Object.entries({ ...(r.escritos_mal ?? {}), ...g.escritos_mal }).slice(-20)); };

export async function guardar({ raiz, carpeta, url }) {
  const g = await leerJson(path.join(carpeta, 'guion.json')); const inf = await leerJson(path.join(carpeta, 'informe.json'), {});
  const { publicar_solo: solo = false } = await leerJson(path.join(raiz, 'agentes/videos/config.json'), {});
  const r = await abrir(raiz); const lista = await leerJson(path.join(raiz, 'agentes/redes/videos.json'), []);
  // Solo se aprueba sin Sergio si él lo ha activado y todos los controles, también el de Gemini, han dicho que sí.
  // Un vídeo rehecho con el guion de Sergio no pasa por Gemini: vuelve siempre a La cocina para su Vale.
  const aprobado = !g.rehecho && solo === true && inf.bien === true && Boolean(inf.ojo) && !inf.ojo.error;
  const v = { id: g.id, aprobado, grabado: fechaHoraMadrid(), truco: g.truco, archivo: url, ...(g.instagram && { archivos: { instagram: url.replace(/\.mp4$/, '-ig.mp4') } }), ...(g.salio?.fecha && { salio: g.salio.fecha, hasta: sumarDias(g.salio.fecha, 1) }), ancho: 1080, alto: 1920, idioma: 'es', alt: g.alt, textos: g.textos };
  const malos = Object.entries(REDES).flatMap(([n, c]) => c({ ...v, bytes: Math.round((inf.mb ?? 1) * 1e6) }).map((f) => `${n}: ${f}`));
  if (malos.length) throw new Error(`Los textos no valen. ${malos.join('; ')}`);
  await escribirJson(path.join(raiz, 'agentes/redes/videos.json'), [...lista.filter((x) => x.id !== g.id), v].slice(-30));
  const { id, fecha, truco, tipo, ia, nombra, pagina, cliente, tercero, gag, decorado, invita, nota, ritmo, solo: uno, escrito } = g;
  const antes = r.hechos.find((h) => h.id === id);
  r.hechos = [...r.hechos.filter((h) => h.id !== id), { id, fecha, truco, tipo, ia, nombra, pagina, cliente, tercero, gag, decorado, invita, nota, ...(ritmo && { ritmo }), ...(uno && { solo: true }), ...(escrito && { escrito }), aprobado, video: url, dur: inf.dur, ojo: g.rehecho ? antes?.ojo : inf.ojo, guion: Object.fromEntries(g.frases.map((f) => [f.id, f.texto])), ...(g.rehecho && { rehecho: g.rehecho.vez, original: antes?.original ?? antes?.guion }) }];   // «original»: lo que escribió Gemini, para que el guionista aprenda de lo que cambió Sergio
  if (g.rehecho) {   // no toca el estado del agente: eso es del vídeo del día
    await escribirJson(path.join(raiz, REGISTRO), r);
    await apuntarRehecho(raiz, id, { clave: g.rehecho.clave, pedido: g.rehecho.pedido, estado: 'ok', dur: inf.dur, video: url });
    return { id, aprobado: false };
  }
  delete r.fallos[truco]; apuntarMal(r, g);
  await cerrar(raiz, r, 'ok', `Vídeo hecho: «${truco}» (${inf.dur} s). ${aprobado ? 'Se publica solo.' : 'Espera el Vale de Sergio en La cocina.'}`);
  if (aprobado) await escribirJson(path.join(raiz, 'agentes/redes/orden.json'), { accion: 'publicar', video: id });
  return { id, aprobado };
}

export async function falloRehacer({ raiz, carpeta, motivo }) {
  const g = await leerJson(path.join(carpeta, 'guion.json'), null); const inf = await leerJson(path.join(carpeta, 'informe.json'), null);
  if (!g?.rehecho) return;   // si no llegó a haber guion, editar.mjs ya lo ha apuntado
  await apuntarRehecho(raiz, g.id, { clave: g.rehecho.clave, pedido: g.rehecho.pedido, estado: 'fallo', fallos: [motivo, ...(inf?.fallos ?? [])].filter(Boolean).slice(0, 8) });
}

export async function fallo({ raiz, carpeta, motivo }) {
  const r = await abrir(raiz); const g = await leerJson(path.join(carpeta, 'guion.json'), null); const inf = await leerJson(path.join(carpeta, 'informe.json'), null);
  // Si lo que falla es Gemini (saturado o sin cupo), el tema no tiene la culpa.
  if (g?.truco && !/Gemini no contesta/.test(motivo)) r.fallos[g.truco] = (r.fallos[g.truco] ?? 0) + 1;
  apuntarMal(r, g);
  await cerrar(raiz, r, 'fallo', `${motivo}${g?.truco ? ` Tema: «${g.truco}».` : ''}${inf?.fallos?.length ? ` ${inf.fallos.join('; ')}` : ''}`.slice(0, 900));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [que, carpeta, dato] = process.argv.slice(2); const raiz = process.cwd(); const salida = (o) => (process.env.GITHUB_OUTPUT ? appendFile(process.env.GITHUB_OUTPUT, Object.entries(o).map(([k, v]) => `${k}=${v}\n`).join('')) : null);
  if (que === 'decidir') { const d = await decidir({ raiz, evento: process.env.GITHUB_EVENT_NAME }); console.log(d.motivo); await salida({ cuantos: d.cuantos, truco: d.truco ?? '', rehacer: d.rehacer ?? 'no' }); }
  else if (que === 'guardar') { const d = await guardar({ raiz, carpeta, url: dato }); console.log(JSON.stringify(d)); if (d.aprobado) await salida({ publicar: 'si' }); }
  else if (que === 'pendientes') console.log((await sinAcabar(raiz)).join('\n'));
  else if (que === 'fallo') await fallo({ raiz, carpeta, motivo: dato });
  else if (que === 'fallo-rehacer') await falloRehacer({ raiz, carpeta, motivo: dato });
  else throw new Error('Uso: decidir | guardar | pendientes | fallo | fallo-rehacer');
}
