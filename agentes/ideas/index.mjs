// Ideas de artículos (Sergio, 24 dic 2026): cada lunes propone 10 en La cocina. Sergio las aprueba, las aconseja o las quita.
// Escribe SOLO control/ideas.json y su registro. La cola (control/articulos.json) la escribe La cocina y la gasta Claude: este agente solo la lee.
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escribirJson, existe, fechaHoraMadrid, hoyMadrid, leerJson } from '../comun/util.mjs';
import { motivosDePago } from '../comun/sin-pago.mjs';
import { motivosPeligrosos } from '../comun/piezas-peligrosas.mjs';
import { paisMencionado } from '../comun/paises.mjs';
import { preguntarDeepSeek } from '../explorador/lib/deepseek.mjs';

const RAIZ = process.env.TOKENTAPAS_RAIZ ? path.resolve(process.env.TOKENTAPAS_RAIZ) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CUANTAS = 10;
const VUELTAS = 3;
const MAX_ANTERIORES = 300;

export const SISTEMA = `Propones ideas de artículos para TokenTapas, una web en castellano sencillo que ayuda a gente corriente a sacar partido a la IA en su día a día.

QUÉ BUSCA SERGIO, EL DUEÑO
- Guías prácticas: «Cómo hacer X con IA», «Qué IA te ayuda a X». Cosas concretas que alguien quiere hacer hoy: casa, trabajo, estudios, papeleo, negocio pequeño, redes sociales, ocio.
- Siempre se podrán seguir usando solo la parte gratis de las herramientas.
- Temas variados: como mucho 2 ideas del mismo asunto por tanda.
- Dudas concretas, no temas enormes: «Cómo analizar tu Instagram con IA» sí; «La IA en el marketing» no.

NO PROPONGAS
- Nada parecido a lo que ya hay, lo que está en la cola, lo ya propuesto o lo que Sergio ha rechazado (te doy las listas). Aprende de sus consejos y de sus motivos.
- Salud, medicinas, diagnósticos, terapia, consejos legales o de inversión, apuestas, armas, drogas, contenido sexual, espiar o engañar a alguien, hacer trampas en exámenes.
- Noticias, versiones de modelos ni nada que caduque en un mes.
- «La mejor IA para…»: no tenemos nota para eso.
- Precios, dinero, planes de pago, países, regiones ni ciudades.
- Promesas («gana seguidores», «hazte rico»).

CADA IDEA
- titulo: como lo escribiría la gente en Google, de 20 a 80 letras.
- enfoque: qué aprenderá a hacer el lector, en una o dos frases.
- porque: a quién le sirve y por qué, en una frase. No inventes cifras ni digas que se busca mucho.
- consulta: si la idea sale de una de las BÚSQUEDAS que te doy, cópiala tal cual; si no, "".

Responde solo JSON: {"ideas":[{"titulo":"…","enfoque":"…","porque":"…","consulta":""}]}`;

const VACIAS = new Set('a al ante como con cual cuales de del desde el ella en es esta este hacer hago ia ias inteligencia artificial la las lo los mas me mi mis para paso por puedo que se sin sirve su sus te tu tus un una uno usar utilizar y o gratis facil'.split(' '));
const limpio = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function palabrasClave(t) {
  return new Set(limpio(t).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !VACIAS.has(p)).map((p) => p.replace(/(es|s)$/, '')));
}
// Se parecen si comparten casi todas las palabras que importan.
export function seParecen(a, b) {
  const x = palabrasClave(a), y = palabrasClave(b);
  if (!x.size || !y.size) return limpio(a).trim() === limpio(b).trim();
  const comunes = [...x].filter((p) => y.has(p)).length;
  return comunes / Math.min(x.size, y.size) >= 0.75 && comunes / Math.max(x.size, y.size) >= 0.5;
}
export function lunesDe(dia) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const sumar = (dia, n) => { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const idDe = (titulo) => `i-${limpio(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}`;
const frase = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function falloIdea(idea, conocidos) {
  const { titulo, enfoque, porque } = idea;
  if (titulo.length < 15 || titulo.length > 95) return 'el título es muy corto o muy largo';
  if (enfoque.length < 30 || porque.length < 20) return 'le falta explicación';
  const todo = `${titulo} ${enfoque} ${porque}`;
  if (/[<>]|https?:/i.test(todo)) return 'lleva enlaces o signos raros';
  if (/\bmejor(es)? (ia|inteligencia)/i.test(titulo)) return 'dice «la mejor» sin nota que lo respalde';
  if (motivosDePago(todo).length) return 'habla de precios';
  const pais = paisMencionado(todo);
  if (pais) return `nombra un lugar (${pais})`;
  if (motivosPeligrosos(todo).length) return 'es un tema delicado';
  const igual = conocidos.find((c) => seParecen(titulo, c));
  return igual ? `se parece a «${igual}»` : null;
}

export async function reunirContexto(raiz) {
  const guias = [];
  const dir = path.join(raiz, 'data', 'guias-fondo');
  if (await existe(dir)) for (const f of (await readdir(dir)).filter((x) => x.endsWith('.json'))) {
    const g = await leerJson(path.join(dir, f), null);
    if (g?.titulo) guias.push(g.titulo);
  }
  const temas = ((await leerJson(path.join(raiz, 'agentes', 'guionista', 'temas.json'), null))?.temas ?? []).filter((t) => t.estado !== 'publicada').map((t) => t.titulo).filter(Boolean);
  const tareas = ((await leerJson(path.join(raiz, 'data', 'tareas.json'), null))?.tareas ?? []).map((t) => t.titulo ?? t.nombre).filter(Boolean);
  const leidos = await leerJson(path.join(raiz, 'control', 'articulos.json'), []);
  const articulos = Array.isArray(leidos) ? leidos : [];
  const antes = await leerJson(path.join(raiz, 'control', 'ideas.json'), null);
  const sc = (await leerJson(path.join(raiz, 'control', 'analista.json'), null))?.search_console;
  const consultas = (sc?.consultas ?? []).slice(0, 60).map((c) => ({ consulta: c.consulta, veces: c.impresiones }));
  return { guias, temas, tareas, articulos, antes, consultas };
}

export async function proponer({ contexto, semana, preguntar = preguntarDeepSeek, log = console.log }) {
  const { guias, temas, tareas, articulos, antes, consultas } = contexto;
  const anteriores = antes?.anteriores ?? [];
  const conocidos = [...guias, ...temas, ...tareas, ...articulos.map((a) => a.titulo), ...anteriores];
  const veces = new Map(consultas.map((c) => [limpio(c.consulta).trim(), c]));
  const buenas = [], descartadas = [];
  for (let v = 1; v <= VUELTAS && buenas.length < CUANTAS; v += 1) {
    const usuario = JSON.stringify({
      cuantas: CUANTAS - buenas.length + 5,
      ya_en_la_web: [...guias, ...tareas], ya_previsto: temas,
      en_la_cola_o_publicadas: articulos.filter((a) => a.estado !== 'no').map((a) => ({ titulo: a.titulo, consejo_de_sergio: a.consejo || undefined })),
      rechazadas_por_sergio: articulos.filter((a) => a.estado === 'no').slice(-40).map((a) => ({ titulo: a.titulo, motivo: a.consejo || undefined })),
      ya_propuestas: [...anteriores.slice(-120), ...buenas.map((b) => b.titulo)],
      busquedas: consultas,
    }, null, 1);
    const salida = (await preguntar({ sistema: SISTEMA, usuario, maxTokens: 3500, temperatura: 0.9 }))?.json;
    for (const x of Array.isArray(salida?.ideas) ? salida.ideas : []) {
      if (buenas.length >= CUANTAS) break;
      const idea = { titulo: frase(x?.titulo, 120), enfoque: frase(x?.enfoque, 400), porque: frase(x?.porque, 300) };
      const fallo = falloIdea(idea, [...conocidos, ...buenas.map((b) => b.titulo)]);
      if (fallo) { descartadas.push({ titulo: idea.titulo, motivo: fallo }); log(`  descartada «${idea.titulo}»: ${fallo}`); continue; }
      // La cifra la pone el código, nunca la IA.
      const b = veces.get(limpio(x?.consulta).trim());
      buenas.push({ id: idDe(idea.titulo), semana, ...idea, ...(b && x.consulta ? { busqueda: { texto: b.consulta, veces: b.veces } } : {}) });
    }
  }
  return { buenas, descartadas };
}

export async function procesar({ raiz = RAIZ, hoy = hoyMadrid(), forzar = false, preguntar, log = console.log } = {}) {
  const semana = lunesDe(hoy);
  const salida = path.join(raiz, 'control', 'ideas.json');
  const registro = path.join(raiz, 'agentes', 'registro', 'ideas.json');
  if (await existe(path.join(raiz, 'agentes', 'PARADA'))) { log('Freno echado: no se hace nada.'); return { hecho: false }; }
  const contexto = await reunirContexto(raiz);
  if (!forzar && contexto.antes?.semana === semana) { log('Las ideas de esta semana ya están.'); return { hecho: false }; }
  const ahora = fechaHoraMadrid();
  const apuntar = (estado, resumen, descartadas = []) => escribirJson(registro, { agente: 'ideas', fecha: ahora, semana, estado, resumen, descartadas });
  let r;
  try { r = await proponer({ contexto, semana, preguntar, log }); } catch (e) {
    await apuntar('fallo', `No ha podido proponer ideas: ${e.message}`.slice(0, 200));
    return { hecho: false, error: e.message };
  }
  if (!r.buenas.length) { await apuntar('fallo', 'Ninguna idea ha pasado los controles.', r.descartadas); return { hecho: false, error: 'ninguna idea' }; }
  // Las de la semana pasada sin decidir se quedan una semana más.
  const decididas = new Set(contexto.articulos.map((a) => a.id));
  const pendientes = (contexto.antes?.ideas ?? []).filter((i) => !decididas.has(i.id) && i.semana >= sumar(semana, -7) && i.semana !== semana);
  const anteriores = [...new Set([...(contexto.antes?.anteriores ?? []), ...r.buenas.map((b) => b.titulo)])].slice(-MAX_ANTERIORES);
  await escribirJson(salida, { version: 1, semana, fecha: ahora, ideas: [...r.buenas, ...pendientes], anteriores });
  const resumen = `${r.buenas.length} ideas nuevas para la semana del ${semana.split('-').reverse().slice(0, 2).join('/')}.`;
  await apuntar(r.buenas.length < CUANTAS ? 'ojo' : 'ok', resumen, r.descartadas);
  log(resumen);
  return { hecho: true, ideas: r.buenas, descartadas: r.descartadas };
}

// El Vigilante lo mira desde el martes: el lunes las ideas salen a media mañana, después de su pasada.
export function avisoIdeas(ideas, hoy) {
  if (new Date(`${hoy}T12:00:00Z`).getUTCDay() === 1 || !ideas?.semana || ideas.semana >= lunesDe(hoy)) return null;
  return 'Esta semana no han salido las 10 ideas de artículos para La cocina.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await procesar({ hoy: process.env.IDEAS_HOY || hoyMadrid(), forzar: process.env.IDEAS_FORZAR === '1' });
  if (r.error) { console.error(r.error); process.exitCode = 1; }
}
