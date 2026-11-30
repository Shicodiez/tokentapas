import { hostPermitido } from '../../explorador/lib/paginas.mjs';
import { limpiar, citaValida, normalizar, esURL } from './comun.mjs';

const FRASES_CAMBIO_PRODUCTO = [
  /\bis\s+now\b/i,
  /\bnow\s+(?:called|known\s+as|named)\b/i,
  /\bformerly\b/i,
  /\brenamed\b/i,
  /\brebranded\b/i,
  /\bchanged\s+(?:its|the)\s+name\b/i,
  /\bnew\s+name\b/i,
  /\bahora\s+se\s+llama\b/i,
  /\bantes\s+se\s+llamaba\b/i,
  /\bpasa\s+a\s+llamarse\b/i,
  /\bcambia(?:do)?\s+(?:de|su)\s+nombre\b/i,
  /\bya\s+no\s+se\s+llama\b/i,
];

const FRASES_CAMBIO_EMPRESA = [
  ...FRASES_CAMBIO_PRODUCTO,
  /\bacqui(?:red|res|sition)\b/i,
  /\bhas\s+bought\b/i,
  /\bbought\b/i,
  /\bjoins?\b/i,
  /\bmerged?\b/i,
  /\bmerger\b/i,
  /\bpart\s+of\b/i,
  /\bsubsidiary\s+of\b/i,
  /\bparent\s+company\b/i,
  /\badquiri[oó]\b/i,
  /\bcompra(?:do|r)?\b/i,
  /\bse\s+une\s+a\b/i,
  /\bforma\s+parte\s+de\b/i,
];

const ADQUISICION = /\b(?:acqui(?:red|res|sition)|has\s+bought|bought|takeover|merger|merged|adquiri[oó]|compra(?:do|r)?)\b/i;
const SE_UNE = /\b(?:joined|joins|merges?|merged|se\s+une|forma\s+parte\s+de|subsidiary\s+of|part\s+of)\b/i;

const GENERICAS = new Set([
  'super', 'intelligence', 'technologies', 'technology', 'company', 'corporation',
  'group', 'systems', 'solutions', 'labs', 'limited',
]);

const MODELO_O_PLAN =
  /\b(?:gpt[-\s]?\d|claude\s+(?:\d|opus|sonnet|haiku)|gemini\s+(?:\d|pro|flash|ultra|nano)|grok\s+\d|qwen\s*[\d.]|kimi\s+k?\d|deepseek[-\s]?[rv]?\d|mistral\s+(?:large|medium|small|nemo|pixtral|codestral|magistral|devstral))\b/i;
const SUFIJO_PLAN =
  /\b(?:gratis|free|plus|pro|premium|ultra|max|team|teams|enterprise|business|student|students|education|advanced|standard|basic|unlimited)$/i;

function pareceModeloOPlan(nombre) {
  return MODELO_O_PLAN.test(nombre) || SUFIJO_PLAN.test(nombre);
}

export function limpiarNombreProducto(valor) {
  let s = limpiar(valor, 80);
  if (!s) return null;
  s = s
    .replace(/\s*\((?:formerly|antes(?:\s+se\s+llamaba)?|now\s+called)[^)]*\)\s*$/i, '')
    .replace(/\s*[-–—]\s*(?:formerly|antes(?:\s+se\s+llamaba)?)\b.*$/i, '')
    .replace(/[.,;:]+$/, '')
    .trim();
  return s || null;
}

export function normalizarEmpresa(valor) {
  let s = limpiar(valor, 80);
  if (!s) return null;
  s = s
    .replace(/\s*\((?:formerly|antes(?:\s+se\s+llamaba)?)[^)]*\)\s*$/i, '')
    .replace(/\s*[-–—]\s*(?:formerly|antes(?:\s+se\s+llamaba)?)\b.*$/i, '')
    .trim();
  const sinSufijo = s
    .replace(
      /\b(?:LLC|L\.L\.C\.|Inc\.?|Incorporated|Corp\.?|Corporation|Ltd\.?|Limited|GmbH|S\.A\.|S\.A\.S\.|SAS|PBC|PLC|Co\.|OpCo)\s*$/i,
      '',
    )
    .trim();
  const limpia = (sinSufijo || s).replace(/[.,;:]+$/, '').trim();
  if (!limpia) return s;
  if (/^spacex(?:\s+super\s+intelligence)?$/i.test(limpia)) return 'SpaceX';
  return limpia;
}

export function nombresEquivalentes(a, b) {
  const na = normalizar(a);
  const nb = normalizar(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na))) return true;
  return false;
}

export function esNombreAntiguo(candidato, actual) {
  if (!actual?.antes_se_llamaba) return false;
  if (nombresEquivalentes(candidato, actual.nombre)) return false;
  const viejo = normalizar(actual.antes_se_llamaba);
  const nuevo = normalizar(candidato);
  return Boolean(viejo) && (nuevo === viejo || nuevo.includes(viejo));
}

export function nombreAnterior(actual) {
  const nombre = limpiar(actual?.nombre, 80);
  if (!nombre) return null;
  const conAlias = nombre.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (conAlias) {
    const alias = limpiar(conAlias[2], 60);
    if (alias && !/^(?:AI|Inc\.?|LLC|Corp\.?|Ltd\.?)$/i.test(alias)) return alias;
  }
  return limpiar(actual?.antes_se_llamaba, 80) ?? nombre;
}

function palabrasClave(nombre) {
  return String(nombre ?? '')
    .toLowerCase()
    .split(/[^a-z0-9áéíóúñü]+/)
    .filter((palabra) => palabra.length >= 4 && !GENERICAS.has(palabra));
}

function menciona(segmento, nombre) {
  const ns = normalizar(segmento);
  const nn = normalizar(nombre);
  if (!ns || !nn) return false;
  if (ns.includes(nn)) return true;
  return palabrasClave(nombre).some((palabra) => ns.includes(normalizar(palabra)));
}

function indiceMencion(segmento, nombre) {
  const ns = normalizar(segmento);
  const nn = normalizar(nombre);
  if (!ns) return -1;
  if (nn) {
    const pos = ns.indexOf(nn);
    if (pos !== -1) return pos;
  }
  for (const palabra of palabrasClave(nombre)) {
    const pos = ns.indexOf(normalizar(palabra));
    if (pos !== -1) return pos;
  }
  return -1;
}

function recortar(segmento, max = 240) {
  const limpio = String(segmento).replace(/\s+/g, ' ').trim();
  if (limpio.length <= max) return limpio;
  const corte = limpio.slice(0, max);
  const pos = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('; '), corte.lastIndexOf(', '));
  return (pos >= 40 ? corte.slice(0, pos + 1) : corte).trim();
}

function segmentosDe(texto) {
  const salida = [];
  const vistos = new Set();
  const agregar = (valor) => {
    const limpio = String(valor ?? '').replace(/\s+/g, ' ').trim();
    if (limpio.length < 12 || limpio.length > 320) return;
    if (vistos.has(limpio)) return;
    vistos.add(limpio);
    salida.push(limpio);
  };

  for (const linea of String(texto ?? '').split(/\n+/)) {
    agregar(linea);
    for (const frase of linea.split(/(?<=[.!?])\s+/)) agregar(frase);
  }
  return salida;
}

export function buscarEvidencia(texto, viejo, nuevo, tipo = 'producto') {
  if (!texto || !viejo || !nuevo) return null;
  const frases = tipo === 'empresa' ? FRASES_CAMBIO_EMPRESA : FRASES_CAMBIO_PRODUCTO;

  for (const segmento of segmentosDe(texto)) {
    if (!frases.some((frase) => frase.test(segmento))) continue;
    if (!menciona(segmento, viejo) || !menciona(segmento, nuevo)) continue;

    if (tipo === 'empresa') {
      const posViejo = indiceMencion(segmento, viejo);
      const posNuevo = indiceMencion(segmento, nuevo);
      if (posViejo !== -1 && posNuevo !== -1) {
        if (ADQUISICION.test(segmento) && !SE_UNE.test(segmento) && posNuevo > posViejo) continue;
        if (SE_UNE.test(segmento) && posNuevo < posViejo) continue;
      }
    }

    return { cita: recortar(segmento), frase: segmento };
  }

  return null;
}

function resultadoBase() {
  return {
    estado: 'ok',
    datos: null,
    cambios: [],
    avisos: [],
    motivos: [],
    conservar: true,
    comprobado: false,
  };
}

async function verificarProducto({ seccion, actual, hosts, abrir }) {
  const base = resultadoBase();
  const nuevo = limpiarNombreProducto(seccion?.producto);
  if (!nuevo || !actual?.nombre) {
    return { ...base, estado: 'sin-datos', motivo: 'no hay un nombre de producto nuevo que comparar' };
  }

  const viejo = limpiar(actual.nombre, 80);
  if (nombresEquivalentes(nuevo, viejo)) {
    return { ...base, estado: 'ok', motivo: null };
  }

  if (pareceModeloOPlan(nuevo)) {
    return {
      ...base,
      estado: 'posible',
      motivo: `«${nuevo}» parece un modelo o un plan, no un cambio de nombre del producto; no se cambia`,
      cambios: [{ tipo: 'nombre', antes: viejo, despues: nuevo, confirmado: false, motivo: 'modelo o plan' }],
    };
  }

  if (esNombreAntiguo(nuevo, actual)) {
    return {
      ...base,
      estado: 'posible',
      motivo: `el nombre «${nuevo}» parece el nombre antiguo; no se cambia`,
      cambios: [{ tipo: 'nombre', antes: viejo, despues: nuevo, confirmado: false, motivo: 'nombre antiguo' }],
    };
  }

  const fuente = seccion?.fuente_producto;
  const cita = limpiar(seccion?.cita_producto, 240);
  if (!esURL(fuente) || !hostPermitido(fuente, hosts)) {
    return {
      ...base,
      estado: 'posible',
      motivo: 'el nombre nuevo no viene de una fuente oficial',
      cambios: [{ tipo: 'nombre', antes: viejo, despues: nuevo, confirmado: false, fuente: fuente ?? null, cita }],
    };
  }

  const pagina = await abrir(fuente);
  if (!pagina?.ok || typeof pagina.texto !== 'string' || pagina.texto.length < 300) {
    return {
      ...base,
      estado: 'posible',
      motivo: `no se ha podido abrir la fuente del nombre (${pagina?.motivo ?? 'sin texto'})`,
      cambios: [{ tipo: 'nombre', antes: viejo, despues: nuevo, confirmado: false, fuente, cita }],
    };
  }

  const citaValidaEnPagina = citaValida(cita, pagina.texto);
  const evidencia =
    (citaValidaEnPagina ? buscarEvidencia(cita, viejo, nuevo, 'producto') : null) ??
    buscarEvidencia(pagina.texto, viejo, nuevo, 'producto');

  if (!evidencia) {
    return {
      ...base,
      estado: 'posible',
      motivo: 'hay un nombre distinto, pero la web oficial no lo confirma con una frase clara',
      cambios: [{ tipo: 'nombre', antes: viejo, despues: nuevo, confirmado: false, fuente, cita }],
    };
  }

  const antes = nombreAnterior(actual);
  return {
    ...base,
    estado: 'confirmado',
    comprobado: true,
    motivo: null,
    datos: { nombre: nuevo, antes_se_llamaba: antes },
    cambios: [{ tipo: 'nombre', antes: viejo, despues: nuevo, confirmado: true, fuente, cita: evidencia.cita }],
    evidencias: [evidencia],
  };
}

async function verificarEmpresa({ seccion, actual, hosts, abrir }) {
  const base = resultadoBase();
  const nuevo = normalizarEmpresa(seccion?.empresa);
  if (!nuevo || !actual?.empresa) {
    return { ...base, estado: 'sin-datos', motivo: 'no hay una empresa nueva que comparar' };
  }

  const viejo = limpiar(actual.empresa, 80);
  if (nombresEquivalentes(nuevo, viejo)) {
    return { ...base, estado: 'ok', motivo: null };
  }

  const fuente = seccion?.fuente_empresa;
  const cita = limpiar(seccion?.cita_empresa, 240);
  if (!esURL(fuente) || !hostPermitido(fuente, hosts)) {
    return {
      ...base,
      estado: 'posible',
      motivo: 'la empresa nueva no viene de una fuente oficial',
      cambios: [{ tipo: 'empresa', antes: viejo, despues: nuevo, confirmado: false, fuente: fuente ?? null, cita }],
    };
  }

  const pagina = await abrir(fuente);
  if (!pagina?.ok || typeof pagina.texto !== 'string' || pagina.texto.length < 300) {
    return {
      ...base,
      estado: 'posible',
      motivo: `no se ha podido abrir la fuente de la empresa (${pagina?.motivo ?? 'sin texto'})`,
      cambios: [{ tipo: 'empresa', antes: viejo, despues: nuevo, confirmado: false, fuente, cita }],
    };
  }

  const citaValidaEnPagina = citaValida(cita, pagina.texto);
  const evidencia =
    (citaValidaEnPagina ? buscarEvidencia(cita, viejo, nuevo, 'empresa') : null) ??
    buscarEvidencia(pagina.texto, viejo, nuevo, 'empresa');

  if (!evidencia) {
    return {
      ...base,
      estado: 'posible',
      motivo: 'hay una empresa distinta, pero la web oficial no confirma el cambio con una frase clara',
      cambios: [{ tipo: 'empresa', antes: viejo, despues: nuevo, confirmado: false, fuente, cita }],
    };
  }

  return {
    ...base,
    estado: 'confirmado',
    comprobado: true,
    motivo: null,
    datos: { empresa: nuevo },
    cambios: [{ tipo: 'empresa', antes: viejo, despues: nuevo, confirmado: true, fuente, cita: evidencia.cita }],
    evidencias: [evidencia],
  };
}

export async function verificarNombreOficial({ seccion, actual, hosts, abrir }) {
  if (!seccion || typeof seccion !== 'object') {
    return {
      ...resultadoBase(),
      estado: 'sin-datos',
      motivo: 'la bandeja no trae el nombre oficial',
    };
  }

  const producto = await verificarProducto({ seccion, actual, hosts, abrir });
  const empresa = await verificarEmpresa({ seccion, actual, hosts, abrir });

  const datos = { ...(producto.datos ?? {}), ...(empresa.datos ?? {}) };
  const cambios = [...producto.cambios, ...empresa.cambios];
  const avisos = [];
  const motivos = [];

  for (const cambio of cambios) {
    const tipo = cambio.tipo === 'empresa' ? 'empresa' : 'nombre';
    const etiqueta = tipo === 'empresa' ? 'empresa' : 'nombre';
    if (cambio.confirmado) {
      avisos.push(
        `Cambio de ${etiqueta} confirmado: «${cambio.antes}» pasa a «${cambio.despues}» (${cambio.fuente}).`,
      );
    } else {
      motivos.push(
        `posible cambio de ${etiqueta}, sin confirmar: «${cambio.antes}» → «${cambio.despues}»${cambio.fuente ? ` (${cambio.fuente})` : ''}${cambio.motivo ? `; ${cambio.motivo}` : ''}`,
      );
    }
  }

  for (const resultado of [producto, empresa]) {
    if (resultado.estado === 'posible' && resultado.motivo && resultado.cambios.length === 0) {
      motivos.push(`posible cambio de nombre, sin confirmar: ${resultado.motivo}`);
    }
  }

  const estados = [producto.estado, empresa.estado];
  let estado = 'ok';
  if (estados.includes('confirmado') && estados.includes('posible')) estado = 'parcial';
  else if (estados.includes('confirmado')) estado = 'confirmado';
  else if (estados.includes('posible')) estado = 'posible';

  return {
    estado,
    datos: Object.keys(datos).length > 0 ? datos : null,
    cambios,
    avisos,
    motivos,
    conservar: true,
    comprobado: producto.comprobado || empresa.comprobado,
    producto,
    empresa,
  };
}
