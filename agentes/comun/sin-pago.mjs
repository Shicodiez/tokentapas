// Filtro común «sin pago» (decisión de Sergio, 4 dic 2026).
// La web no muestra NADA de pago: ni cifras, ni «gratis / de pago», ni planes,
// ni suscripciones, ni ofertas, ni enlaces a precios. Este módulo dice si un
// texto habla de dinero o de planes para que el Revisor lo rechace.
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

const PALABRAS_DINERO =
  /\b(?:precio|precios|pricing|price|prices|cost|costs|coste|costes|cuesta|cuestan|costar|tarifa|tarifas|fee|fees|gratis|gratuito|gratuita|gratuitos|gratuitas|freemium|free|pagando|pagar|paga|pagan|pagado|pagada|pago|pagos|paid|paywall|subscription|subscriptions|suscripci[oó]n|suscripciones|suscribirse|subscribe|subscriber|facturaci[oó]n|billing|descuento|descuentos|discount|discounts|promo|promoci[oó]n|promociones|promotion|promotions|rebaja|rebajas|prueba\s+gratis|free\s+trial)\b/i;

// «Plan» solo cuenta cuando habla de un plan de producto: «plan Pro»,
// «planes Plus», «Pro plan», «suscripción Premium». Así no se marca «planta»,
// «plan de estudios» ni «programa».
const NOMBRES_PLAN = 'plus|pro|max|go|team|teams|premium|ultra|business|enterprise|starter|basic|standard|advanced|free';
const PLAN_CON_NOMBRE = new RegExp(
  `\\b(?:plan|planes|tier|tiers|nivel|niveles|suscripci[oó]n|subscription)\\s*(?:de\\s+|del\\s+|the\\s+)?(?:${NOMBRES_PLAN})\\b|\\b(?:${NOMBRES_PLAN})\\s*(?:plan|planes|tier|subscription|suscripci[oó]n)\\b`,
  'i',
);

// Nombres de plan pegados a una de las 10 IAs: «ChatGPT Plus», «Claude Pro».
const IA_CON_PLAN = new RegExp(
  `\\b(?:chatgpt|claude|gemini|copilot|grok|deepseek|mistral(?:\\s+vibe)?|meta\\s+ai|qwen|kimi)\\s+(?:${NOMBRES_PLAN})\\b`,
  'i',
);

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
  const normal = normalizarTexto(original);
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

  const plan = coincidencia(original, PLAN_CON_NOMBRE) ?? coincidencia(original, IA_CON_PLAN);
  if (plan) anadir('plan', plan);

  const oferta = coincidencia(original.replace(OFERTA_EMPLEO, ' '), OFERTA);
  if (oferta) anadir('oferta', oferta);

  const ofertaInglesa = coincidencia(original, INGLES_OFERTA);
  if (ofertaInglesa) anadir('oferta', ofertaInglesa);

  // «Free» suelto en inglés es dinero; en castellano «free» casi siempre
  // aparece dentro de una marca o de un texto en inglés, así que se marca.
  const free = coincidencia(normal, /\bfree\b/);
  if (free) anadir('dinero', free);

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
  'plan_gratis',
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
