// Validación compartida de las guías a fondo (bloque 5, 16 dic 2026).
// La usan la prueba `agentes/pruebas/guias-fondo.mjs`, el Guionista antes de
// publicar y el Vigilante para avisar si una guía publicada deja de cumplir.

import fs from 'node:fs';
import path from 'node:path';
import { motivosDePago } from './sin-pago.mjs';
import { paisMencionado } from './paises.mjs';
import { muletillasEn } from './estilo.mjs';

export const FIJAS = new Set([
  '/que-ia-uso/',
  '/tematicas/',
  '/como-lo-hacemos/',
  '/ias/',
  '/trucos/',
  '/escuela/',
  '/guias/',
  '/fuentes/',
]);

// El mismo filtro que `hablaDePago` de src/lib/data.ts: si una guía lo incumple, la web NO la enseña y nadie se entera.
// Además reparte el trabajo (fallo 4, 23 dic 2026): lo gratis lo cuenta la ficha de cada IA; la guía, qué es y para qué sirve.
export const SOLO_EN_LA_FICHA = /gratis|de pago|\bpagar\b|\bpagando\b|precio|suscrip|plan (gratis|plus|pro)|\bplanes\b|€|\$|d[oó]lar|\beuros?\b|\bbarat[oa]s?\b/i;

// Guías prácticas («cómo hacer X», 26 dic 2026): pueden decir «gratis», «de pago» y «suscripción», porque enseñan el camino gratis.
// Precios, cifras y nombres de planes siguen prohibidos. Igual que `soloGratis` de src/lib/guias-fondo.ts.
export const sinPalabrasGratis = (t) => String(t).replace(/gratis|de pago|suscripci[oó]n(es)?|sin pagar/gi, ' ');

// IAs que no salen en los rankings de LMArena: sus comparativas van sin marcador (23 dic 2026).
export const SIN_RANKING = new Set(['copilot', 'meta-ai']);

// Una comparativa dice «esta lo tiene y la otra no», y eso caduca: Gemini sacó app para Windows y seguíamos diciendo que no (23 dic 2026).
// Las guías prácticas también cuentan: prometen que algo es gratis, y eso cambia (26 dic 2026).
export const DIAS_COMPARATIVA = 35;
export function comparativasViejas(guias, hoy) {
  const limite = Date.parse(`${hoy}T00:00:00Z`) - DIAS_COMPARATIVA * 86400000;
  return guias.filter((g) => (Array.isArray(g?.comparar) || g?.practica) && !(Date.parse(`${g.comprobado}T00:00:00Z`) >= limite)).map((g) => g.slug);
}

export function textosDeGuia(g) {
  if (!g || typeof g !== 'object') return [];
  const bloques = Array.isArray(g.bloques) ? g.bloques : [];
  return [
    g.titulo,
    g.titulo_google,
    g.descripcion,
    g.respuesta,
    ...bloques.flatMap((b) => [
      b?.rotulo,
      b?.titulo,
      ...(Array.isArray(b?.parrafos) ? b.parrafos : []),
      ...(Array.isArray(b?.puntos) ? b.puntos : []),
      ...(Array.isArray(b?.pasos) ? b.pasos : []),
      ...(Array.isArray(b?.prompts) ? b.prompts : []),
      ...(Array.isArray(b?.tarjetas) ? b.tarjetas.flatMap((x) => [x?.t, x?.d]) : []),
      ...(Array.isArray(b?.preguntas) ? b.preguntas.flatMap((x) => [x?.p, x?.r]) : []),
    ]),
  ].filter((t) => typeof t === 'string');
}

export function textoVisibleGuia(g) {
  return textosDeGuia(g).join('\n');
}

export function slugDeTitulo(t) {
  return String(t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

function leerJson(ruta, porDefecto) {
  try {
    return JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return porDefecto;
  }
}

export function crearContextoGuias(raiz) {
  const dirGuias = path.join(raiz, 'data', 'guias-fondo');
  let guias = [];
  try {
    guias = fs.readdirSync(dirGuias).filter((f) => f.endsWith('.json'));
  } catch {
    guias = [];
  }
  const tareasData = leerJson(path.join(raiz, 'agentes', 'tareas.json'), { tareas: [] });
  const tareas = new Set((tareasData?.tareas ?? []).map((t) => t.slug).filter(Boolean));
  const trucosData = leerJson(path.join(raiz, 'data', 'trucos.json'), []);
  const trucos = new Set(
    (Array.isArray(trucosData) ? trucosData : []).map((t) => slugDeTitulo(t?.titulo)).filter(Boolean),
  );
  let ias = new Set();
  try {
    ias = new Set(
      fs
        .readdirSync(path.join(raiz, 'data', 'ias'))
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.replace(/\.json$/, '')),
    );
  } catch {
    ias = new Set();
  }
  let clases = new Set();
  try {
    const escuela = fs.readFileSync(path.join(raiz, 'src', 'lib', 'escuela.ts'), 'utf8');
    clases = new Set([...escuela.matchAll(/slug:\s*'([^']+)'/g)].map((m) => m[1]));
  } catch {
    clases = new Set();
  }
  const guiasSet = new Set(guias.map((g) => g.replace(/\.json$/, '')));
  const enlaceExiste = (u) => {
    const [a, b] = String(u ?? '').split('/').filter(Boolean);
    const conjunto = {
      'que-ia-uso': tareas,
      ia: ias,
      escuela: clases,
      trucos,
      guias: guiasSet,
    }[a];
    return FIJAS.has(u) || (Boolean(b) && Boolean(conjunto?.has(b)));
  };
  return { raiz, tareas, trucos, ias, clases, guias: guiasSet, enlaceExiste };
}

export function validarGuiaFondo(g, { contexto, minPalabras = 500, maxPalabras = null } = {}) {
  const fallos = [];
  const pedir = (ok, que) => {
    if (!ok) fallos.push(que);
  };
  if (!g || typeof g !== 'object') return { fallos: ['la guía no es un objeto'], palabras: 0, textos: [] };
  const ctx = contexto ?? crearContextoGuias(process.cwd());
  const textos = textosDeGuia(g);
  const palabras = textos.join(' ').split(/\s+/).filter(Boolean).length;

  pedir(typeof g.slug === 'string' && g.slug.trim().length > 0, 'falta el slug');
  pedir(typeof g.titulo_google === 'string' && g.titulo_google.length <= 65, `título de Google de ${String(g.titulo_google ?? '').length} letras (máximo 65)`);
  pedir(
    typeof g.descripcion === 'string' && g.descripcion.length >= 70 && g.descripcion.length <= 160,
    `descripción de ${String(g.descripcion ?? '').length} letras (70-160)`,
  );
  pedir(palabras >= minPalabras, `${palabras} palabras (mínimo ${minPalabras})`);
  if (maxPalabras !== null) pedir(palabras <= maxPalabras, `${palabras} palabras (máximo ${maxPalabras})`);
  const bloques = Array.isArray(g.bloques) ? g.bloques : [];
  pedir(bloques.some((b) => Array.isArray(b?.pasos) && b.pasos.length), 'no tiene ningún paso a paso');
  pedir(bloques.some((b) => Array.isArray(b?.prompts) && b.prompts.length), 'no tiene ejemplos para copiar');
  pedir(bloques.some((b) => /ojo|no te dice/i.test(String(b?.titulo ?? ''))), 'no tiene avisos');
  pedir(bloques.some((b) => Array.isArray(b?.preguntas) && b.preguntas.length >= 3), 'faltan dudas rápidas (3 o más)');
  pedir(
    Array.isArray(g.fuentes) && g.fuentes.length >= 1 && g.fuentes.every((x) => typeof x?.url === 'string' && x.url.startsWith('https://')),
    'fuentes sin https',
  );
  pedir(
    /^\d{4}-\d{2}-\d{2}$/.test(String(g.publicado ?? '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(g.comprobado ?? '')),
    'fechas mal escritas',
  );
  if (g.comparar !== undefined) {
    pedir(Array.isArray(g.comparar) && g.comparar.length === 2 && g.comparar[0] !== g.comparar[1] && g.comparar.every((x) => ctx.ias.has(x)), '«comparar» tiene que llevar dos IAs distintas de la carta');
    const sinRanking = Array.isArray(g.comparar) && g.comparar.some((x) => SIN_RANKING.has(x));
    const conMarcador = bloques.some((b) => b?.especial === 'cara-a-cara');
    if (sinRanking) pedir(!conMarcador, 'una de las dos no sale en los rankings: la comparativa va sin el bloque «cara-a-cara» (el marcador saldría vacío)');
    else pedir(conMarcador, 'la comparativa no lleva el bloque «cara-a-cara»');
  }
  if (g.atasco !== undefined) pedir(ctx.ias.has(g.atasco) && !g.ia && !g.comparar, '«atasco» tiene que ser el slug de una IA de la carta, sin `ia` ni `comparar`');
  if (g.ia) pedir(!/gratis|gratuit|l[ií]mites/i.test(`${g.titulo} ${g.titulo_google}`), 'el título pisa al de la ficha: lo gratis y sus límites van en la ficha, no en la guía');
  if (g.practica !== undefined) pedir(g.practica === true && !g.ia && !g.comparar && !g.atasco && !g.empresa_de, '«practica» es `true` y va sin `ia`, `comparar`, `atasco` ni `empresa_de`');
  for (const t of textos) {
    pedir(!SOLO_EN_LA_FICHA.test(g.practica === true ? sinPalabrasGratis(t) : t), `habla de lo gratis o de pago y la web no la enseñaría (eso va en la ficha): ${String(t).slice(0, 70)}`);
    const pagos = motivosDePago(t);
    pedir(pagos.length === 0, `habla de pago (${pagos[0]?.texto}): ${String(t).slice(0, 70)}`);
    const lugar = paisMencionado(t);
    pedir(lugar === null, `nombra un lugar (${lugar}): ${String(t).slice(0, 70)}`);
    pedir(muletillasEn(t).length === 0, `muletilla: ${String(t).slice(0, 70)}`);
    for (const [, u] of String(t).matchAll(/\]\((\/[^)]*)\)/g)) {
      pedir(ctx.enlaceExiste(u), `enlace interno que no existe: ${u}`);
    }
  }
  for (const [k, c] of [
    ['tareas', ctx.tareas],
    ['clases', ctx.clases],
    ['trucos', ctx.trucos],
  ]) {
    for (const x of Array.isArray(g[k]) ? g[k] : []) pedir(c.has(x), `${k}: «${x}» no existe`);
  }
  return { fallos, palabras, textos };
}
