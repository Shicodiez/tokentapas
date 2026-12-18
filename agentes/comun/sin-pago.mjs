// Filtro común «sin precios» (regla de Sergio del 18 dic 2026, que sustituye
// a «sin nada de pago» del 4 dic).
// SÍ se puede decir: que una IA tiene plan gratis («gratis», «plan gratuito»,
// «free»), sus límites, y que tiene plan de pago («de pago», «pagando»,
// «suscripción») SIN decir cuánto cuesta.
// NO se puede: cifras de dinero, monedas, precios, «cuánto cuesta», tarifas,
// ofertas, descuentos, pruebas gratis, enlaces a precios ni NOMBRES de planes
// de pago («Plus», «Pro», «ChatGPT Go»…; decisión de Claude, 18 dic: solo
// «tiene plan de pago»). Este módulo dice si un texto incumple eso para que
// el Revisor lo rechace.
//
// Es código puro, sin red, para poder probarlo en agentes/pruebas/.

import { normalizarTexto } from './util.mjs';

// Solo las monedas que no tienen otro sentido. «Pesos» (los pesos de un modelo),
// «reales» (datos reales), «libras» y «francos» solo cuentan junto a una cifra
// (eso lo mira CIFRA_DINERO). Arreglo de Claude al revisar, 4 dic 2026.
const MONEDAS =
  /(?:\b(?:USD|EUR|GBP|JPY|CNY|RMB|INR|CAD|AUD|MXN|BRL|ARS|CLP|COP|PEN|CHF|SEK|NOK|DKK)\b|[$€£¥₹]|\b(?:d[oó]lar(?:es)?|euros?|yenes?|yuanes?|rupias?)\b)/i;

const CIFRA_DINERO =
  /(?:\d+(?:[.,]\d+)?\s*(?:[$€£¥₹]|\b(?:USD|EUR|GBP|JPY|CNY|RMB|INR|CAD|AUD|MXN|BRL|ARS|CLP|COP|PEN|CHF|SEK|NOK|DKK)\b|\bd[oó]lar(?:es)?\b|\beuros?\b|\blibras?\b|\byenes?\b|\byuanes?\b|\brupias?\b|\bfrancos?\b|\breales?\b|\bpesos?\b)|[$€£¥₹]\s*\d)/i;

// «Gratis», «de pago», «pagando» y «suscripción» ya NO cuentan (18 dic 2026).
// Sí cuenta todo lo que habla de cuánto cuesta o empuja a comprar.
const PALABRAS_DINERO =
  /\b(?:precio|precios|pricing|price|prices|cost|costs|coste|costes|cuesta|cuestan|costar|cu[aá]nto\s+vale|cu[aá]nto\s+cuesta|tarifa|tarifas|fee|fees|facturaci[oó]n|billing|descuento|descuentos|discount|discounts|promo|promoci[oó]n|promociones|promotion|promotions|rebaja|rebajas|prueba\s+gratis|prueba\s+gratuita|free\s+trial|trial|suscr[ií]bete|suscribirse|subscribe|mensualidad|mensualidades)\b/i;

// «Plan» solo cuenta cuando habla de un plan de producto: «plan Pro»,
// «planes Plus», «Pro plan», «suscripción Premium». Así no se marca «planta»,
// «plan de estudios» ni «programa».
// «Free» ya no está: «plan free» / «free plan» es el plan gratis (18 dic).
const NOMBRES_PLAN = 'plus|pro|max|go|team|teams|premium|ultra|business|enterprise|starter|basic|standard|advanced|supergrok|heavy';
const PLAN_CON_NOMBRE = new RegExp(
  `\\b(?:plan|planes|tier|tiers|nivel|niveles|suscripci[oó]n|subscription)\\s*(?:de\\s+|del\\s+|the\\s+)?(?:${NOMBRES_PLAN})\\b|\\b(?:${NOMBRES_PLAN})\\s*(?:plan|planes|tier|subscription|suscripci[oó]n)\\b`,
  'i',
);

// Nombres de plan pegados a una de las 10 IAs: «ChatGPT Plus», «Claude Pro».
const IA_CON_PLAN = new RegExp(
  `\\b(?:chatgpt|claude|gemini|copilot|grok|deepseek|mistral(?:\\s+vibe)?|meta\\s+ai|qwen|kimi)\\s+(?:${NOMBRES_PLAN})\\b`,
  'i',
);

// Planes de pago con nombre propio que no llevan «plan» delante (18 dic 2026).
const PLAN_MARCA =
  /\b(?:supergrok|google\s+one\s+ai|google\s+ai\s+(?:plus|pro|ultra)|microsoft\s+365\s+(?:personal|family|familia|premium)|le\s+chat\s+(?:pro|team|enterprise)|kimi\s+(?:moderato|allegretto|allegro|vivace))\b/i;

const OFERTA = /\b(?:oferta|ofertas|descuento|descuentos|rebaja|rebajas|promoci[oó]n|promociones|promo)\b/i;
// «Oferta de empleo/trabajo» no es dinero. Se quita ESA frase antes de buscar
// «oferta», en vez de perdonar todo el texto: si no, un «ofertas de trabajo»
// en el prompt dejaba pasar un «una oferta» suelto en otra frase (fallo del
// 14 dic 2026: el Revisor aprobó y el Vigilante, que mira campo a campo, lo marcó).
const OFERTA_EMPLEO = /\bofertas?\s+de\s+(?:empleo|trabajo)\b/gi;
const INGLES_OFERTA = /\b(?:on\s+sale|for\s+sale|sale\s+price|special\s+offer|limited\s+offer|deal\s+on|deals?\s+on)\b/i;

function coincidencia(texto, re) {
  const m = String(texto ?? '').match(re);
  return m ? m[0].replace(/\s+/g, ' ').trim() : null;
}

// Devuelve la lista de motivos por los que un texto no puede ir a la web.
// Cada motivo lleva un tipo corto y el trozo que lo ha disparado.
export function motivosDePago(texto) {
  const original = String(texto ?? '');
  if (!original.trim()) return [];
  const motivos = [];
  const visto = new Set();

  const anadir = (tipo, trozo) => {
    if (!trozo) return;
    const clave = `${tipo}|${normalizarTexto(trozo)}`;
    if (visto.has(clave)) return;
    visto.add(clave);
    motivos.push({ tipo, texto: trozo });
  };

  const moneda = coincidencia(original, MONEDAS);
  if (moneda) anadir('moneda', moneda);

  const cifra = coincidencia(original, CIFRA_DINERO);
  if (cifra) anadir('importe', cifra);

  const palabra = coincidencia(original, PALABRAS_DINERO);
  if (palabra) anadir('dinero', palabra);

  const plan =
    coincidencia(original, PLAN_CON_NOMBRE) ??
    coincidencia(original, IA_CON_PLAN) ??
    coincidencia(original, PLAN_MARCA);
  if (plan) anadir('plan', plan);

  const oferta = coincidencia(original.replace(OFERTA_EMPLEO, ' '), OFERTA);
  if (oferta) anadir('oferta', oferta);

  const ofertaInglesa = coincidencia(original, INGLES_OFERTA);
  if (ofertaInglesa) anadir('oferta', ofertaInglesa);

  // «Free» suelto ya no se marca (18 dic 2026): es «gratis» en inglés.

  return motivos;
}

export function hablaDePago(texto) {
  return motivosDePago(texto).length > 0;
}

export function textoAptoParaWeb(texto) {
  const motivos = motivosDePago(texto);
  return { ok: motivos.length === 0, motivos };
}

// Revisa un objeto con varios textos: { titulo, resumen, texto, ... }.
// Devuelve los campos que incumplen el filtro.
export function camposConPago(objeto, campos = null) {
  const salida = [];
  if (!objeto || typeof objeto !== 'object') return salida;
  const lista = Array.isArray(campos) ? campos : Object.keys(objeto);
  for (const campo of lista) {
    const valor = objeto[campo];
    if (typeof valor !== 'string') continue;
    const motivos = motivosDePago(valor);
    if (motivos.length > 0) salida.push({ campo, motivos });
  }
  return salida;
}

export const TIPOS_PAGO = ['moneda', 'importe', 'dinero', 'plan', 'oferta'];

export const CLAVES_PAGO_DATOS = [
  'pagando',
  'precios',
  'precio_mes',
  'ofertas',
  'historico_precios',
];

// Devuelve las rutas de los campos viejos de pago que aún queden dentro de un
// archivo de data/. La web ya no los lee; si aparecen, el Vigilante avisa.
export function clavesDePagoEnDatos(valor, ruta = '') {
  const encontradas = [];
  const visitar = (nodo, partes) => {
    if (Array.isArray(nodo)) {
      nodo.forEach((hijo, indice) => visitar(hijo, [...partes, indice]));
      return;
    }
    if (!nodo || typeof nodo !== 'object') return;
    for (const [clave, hijo] of Object.entries(nodo)) {
      const camino = [...partes, clave];
      const esModeloDePago = clave === 'pago' && partes[partes.length - 1] === 'modelos';
      if (CLAVES_PAGO_DATOS.includes(clave) || esModeloDePago) {
        encontradas.push(camino.join('.'));
      }
      visitar(hijo, camino);
    }
  };
  visitar(valor, ruta ? [ruta] : []);
  return encontradas;
}
