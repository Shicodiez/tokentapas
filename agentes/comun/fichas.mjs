// Limpieza de las fichas que van a la web. Si un punto de privacidad o de
// especialidades habla de planes, gratis, pago, suscripción o precios, se
// quita la parte que habla de eso y se conserva lo útil; si no queda nada
// útil, el punto desaparece.

import { motivosDePago } from './sin-pago.mjs';
import { sinLugaresTexto } from './paises.mjs';

const VERBO_UTIL =
  /\b(?:puedes|puede|podras|podrás|se\s+puede|permite|desactivar|desactiva|controlar|controla|borrar|borra|eliminar|elimina|elegir|elige|ajustar|ajusta|configurar|configura|evitar|evita|impedir|impide|guardar|guarda|usar|usa|sirve|crear|crea|decidir|decide)\b/i;

// En las fichas, «plan» o «planes» siempre habla de planes de producto
// («en los planes de persona», «en la tabla de planes»), aunque no lleve
// nombre (Pro, Plus…). La web los esconde, así que aquí también se quitan.
// Arreglo de Claude al revisar, 7 dic 2026.
const PLAN_SUELTO = /\bplan(?:es)?\b/i;
const FRASE_PLAN =
  /(?:\b(?:en|con|para|de|del|desde)\s+)?(?:\b(?:la\s+tabla\s+de|todos\s+los|todas\s+las|cada|el|la|los|las|sus|tu|tus)\s+)?\bplan(?:es)?\b(?:\s+(?:de|para)\s+(?:persona|personas|empresa|empresas|usuario|usuarios|particulares))?/gi;

// Desde el 18 dic 2026 la web SÍ dice qué IAs tienen plan gratis y sus
// límites, pero solo desde data/plan-gratis.json (comprobado a mano por
// Claude en la ayuda oficial). Lo que diga de gratis o de pago un texto de la
// ficha sacado por un agente no está comprobado, así que aquí se sigue quitando.
const GRATIS_O_PAGO =
  /\b(?:gratis|gratuit[oa]s?|free|freemium|de\s+pago|pagando|pagar|paga|pagan|pago|pagos|paid|paywall|suscripci[oó]n|suscripciones|subscription)\b/i;

function hayPago(texto) {
  const t = String(texto ?? '');
  return motivosDePago(t).length > 0 || PLAN_SUELTO.test(t) || GRATIS_O_PAGO.test(t);
}

function escaparRe(texto) {
  return String(texto ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function palabras(texto) {
  return String(texto ?? '').trim().split(/\s+/).filter(Boolean).length;
}

function mayuscula(texto) {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}

function quitarPlanDeClausula(clausula) {
  const motivos = motivosDePago(clausula);
  const planes = motivos.filter((m) => m.tipo === 'plan');
  if (motivos.length !== planes.length) return null;
  if (planes.length === 0 && !PLAN_SUELTO.test(clausula)) return null;

  let limpia = clausula;
  for (const plan of planes) {
    const re = new RegExp(
      `(?:\\b(?:en|con|para|del|de)\\s+)?(?:\\b(?:el|la|los|las)\\s+)?${escaparRe(plan.texto)}\\b`,
      'gi',
    );
    limpia = limpia.replace(re, ' ');
  }
  limpia = limpia.replace(FRASE_PLAN, ' ');
  limpia = limpia.replace(/\s+/g, ' ').replace(/^[\s,;:.-]+|[\s,;:.-]+$/g, '').trim();
  if (!limpia || hayPago(limpia)) return null;
  if (!VERBO_UTIL.test(limpia)) return null;
  return limpia;
}

function limpiarOracion(oracion) {
  const final = (oracion.match(/[.!?]+$/) ?? [''])[0];
  const cuerpo = final ? oracion.slice(0, -final.length) : oracion;
  const clausulas = cuerpo.split(/\s*[,;:]\s*/).map((c) => c.trim()).filter(Boolean);
  const conservadas = [];

  for (const clausula of clausulas) {
    if (!hayPago(clausula)) {
      conservadas.push(clausula);
      continue;
    }
    const limpia = quitarPlanDeClausula(clausula);
    if (limpia) conservadas.push(limpia);
  }

  if (conservadas.length === 0) return '';
  const limpia = conservadas.join(', ').replace(/\s+/g, ' ').trim();
  if (palabras(limpia) < 3 || !VERBO_UTIL.test(limpia)) return '';
  return `${mayuscula(limpia)}${final}`;
}

export function limpiarTextoPago(texto) {
  const original = String(texto ?? '').trim();
  if (!original || !hayPago(original)) return original;
  const oraciones = original.match(/[^.!?\n]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const limpias = oraciones.map(limpiarOracion).filter(Boolean);
  return limpias.join(' ').replace(/\s+/g, ' ').trim();
}

export function puntosSinPago(puntos) {
  const salida = [];
  for (const punto of Array.isArray(puntos) ? puntos : []) {
    if (typeof punto === 'string') {
      const limpio = limpiarTextoPago(punto);
      if (limpio) salida.push(limpio);
      continue;
    }
    if (punto && typeof punto === 'object' && typeof punto.texto === 'string') {
      const limpio = limpiarTextoPago(punto.texto);
      if (limpio) salida.push({ ...punto, texto: limpio });
      continue;
    }
    salida.push(punto);
  }
  return salida;
}

function puntosSinLugares(puntos) {
  const salida = [];
  for (const punto of Array.isArray(puntos) ? puntos : []) {
    if (typeof punto === 'string') {
      const limpio = sinLugaresTexto(punto);
      if (limpio) salida.push(limpio);
      continue;
    }
    if (punto && typeof punto === 'object' && typeof punto.texto === 'string') {
      const limpio = sinLugaresTexto(punto.texto);
      if (limpio) salida.push({ ...punto, texto: limpio });
      continue;
    }
    salida.push(punto);
  }
  return salida;
}

export function sanearFicha(ficha) {
  if (!ficha || typeof ficha !== 'object') return ficha;
  const copia = { ...ficha };

  if (typeof copia.descripcion === 'string') {
    copia.descripcion = sinLugaresTexto(copia.descripcion) ?? '';
  }
  if (typeof copia.resumen === 'string') {
    copia.resumen = sinLugaresTexto(copia.resumen) ?? null;
  }

  if (copia.privacidad && typeof copia.privacidad === 'object') {
    copia.privacidad = { ...copia.privacidad };
    if (typeof copia.privacidad.resumen === 'string') {
      const limpio = sinLugaresTexto(limpiarTextoPago(copia.privacidad.resumen));
      copia.privacidad.resumen = limpio || null;
    }
    if (Array.isArray(copia.privacidad.puntos)) {
      copia.privacidad.puntos = puntosSinLugares(puntosSinPago(copia.privacidad.puntos));
    }
  }

  if (copia.especialidades && typeof copia.especialidades === 'object') {
    copia.especialidades = { ...copia.especialidades };
    if (Array.isArray(copia.especialidades.puntos)) {
      copia.especialidades.puntos = puntosSinLugares(puntosSinPago(copia.especialidades.puntos));
    }
  }

  return copia;
}

export const CAMPOS_PAGO_FICHA = [
  'precios',
  'precios_url',
  'plan_gratis',
  'ofertas',
  'historico_precios',
];

export function quitarCamposDePago(ficha) {
  if (!ficha || typeof ficha !== 'object') return ficha;
  const copia = { ...ficha };
  for (const campo of CAMPOS_PAGO_FICHA) delete copia[campo];
  if (copia.modelos && typeof copia.modelos === 'object') {
    copia.modelos = { ...copia.modelos };
    delete copia.modelos.pago;
    delete copia.modelos.gratis;
  }
  return copia;
}
