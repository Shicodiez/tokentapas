export const normalizar = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');

export const limpiar = (valor, max = 300) => {
  if (typeof valor !== 'string') return null;
  const s = valor.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

export const limpiarLista = (lista, maxItems = 12, maxLargo = 220) =>
  (Array.isArray(lista) ? lista : [])
    .map((x) => limpiar(x, maxLargo))
    .filter(Boolean)
    .slice(0, maxItems);

export function esFecha(valor) {
  if (typeof valor !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function aFecha(valor) {
  if (!esFecha(valor)) return null;
  return valor;
}

export function esURL(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return false;
  try {
    const url = new URL(valor.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function esMoneda(valor) {
  return typeof valor === 'string' && /^[A-Z]{3}$/.test(valor.trim());
}

export function aMoneda(valor) {
  if (typeof valor !== 'string') return null;
  const s = valor.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(s) ? s : null;
}

export function aNumero(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return valor >= 0 && valor <= 2000 ? Math.round(valor * 100) / 100 : null;
  }
  return null;
}

export function citaValida(cita, texto) {
  if (typeof cita !== 'string' || cita.trim().length < 12) return false;
  const c = normalizar(cita);
  if (c.length < 10) return false;
  return normalizar(texto).includes(c);
}

function patronNumero(n) {
  const texto = String(n);
  const [entero, decimales] = texto.split('.');
  const variantes = new Set();
  if (!decimales || Number(decimales) === 0) {
    variantes.add(entero);
    variantes.add(`${entero}[.,]0+`);
  } else {
    variantes.add(`${entero}[.,]${decimales}`);
    variantes.add(`${entero}[.,]${decimales}0*`);
  }
  if (Number(entero) >= 1000) {
    const conSeparador = (sep) => String(Number(entero)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    variantes.add(conSeparador('.'));
    variantes.add(conSeparador(','));
    variantes.add(conSeparador(' '));
  }
  return [...variantes].map((v) => `(?<![\\d.,])${v}(?![.,]\\d)(?!\\d)`).join('|');
}

function apariciones(texto, numero) {
  const re = new RegExp(patronNumero(numero), 'g');
  const salida = [];
  let m;
  while ((m = re.exec(texto)) !== null) {
    salida.push({ inicio: m.index, fin: m.index + m[0].length });
    if (salida.length > 60) break;
  }
  return salida;
}

const TOKENS_MONEDA = [
  ['CAD', /(?:CA\s?\$|\bCAD\b)/gi],
  ['AUD', /(?:A\s?\$|\bAUD\b)/gi],
  ['MXN', /(?:MX\s?\$|\bMXN\b)/gi],
  ['BRL', /(?:R\s?\$|\bBRL\b)/gi],
  ['ARS', /\bARS\b/gi],
  ['CLP', /\bCLP\b/gi],
  ['COP', /\bCOP\b/gi],
  ['PEN', /(?:S\/\.?|\bPEN\b)/gi],
  ['USD', /(?:\bUSD\b|\bUS\s?\$|\bd[oó]lar(?:es)?\b|\bdollars?\b|(?<![A-Za-z])\$)/gi],
  ['EUR', /(?:\bEUR\b|€|\beuros?\b)/gi],
  ['GBP', /(?:\bGBP\b|£|\bpounds?\b|\blibras?\b)/gi],
  ['JPY', /(?:\bJPY\b|¥|\byen\b)/gi],
  ['CNY', /(?:\bCNY\b|\bRMB\b|\byuan\b)/gi],
  ['INR', /(?:\bINR\b|₹|\brupees?\b)/gi],
  ['CHF', /(?:\bCHF\b|\bfrancos?\b)/gi],
  ['SEK', /\bSEK\b/gi],
  ['NOK', /\bNOK\b/gi],
  ['DKK', /\bDKK\b/gi],
];

function tokensMoneda(texto) {
  const tokens = [];
  for (const [code, re] of TOKENS_MONEDA) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(texto)) !== null) {
      tokens.push({ code, inicio: m.index, fin: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  return tokens;
}

function distancia(aInicio, aFin, bInicio, bFin) {
  if (aFin <= bInicio) return bInicio - aFin;
  if (bFin <= aInicio) return aInicio - bFin;
  return 0;
}

export function precioConMoneda(texto, precio, moneda) {
  const posiciones = apariciones(texto, precio);
  if (posiciones.length === 0) return false;

  const tokens = tokensMoneda(texto);

  for (const posicion of posiciones) {
    let minima = Infinity;
    const cercanas = new Set();

    for (const token of tokens) {
      const d = distancia(posicion.inicio, posicion.fin, token.inicio, token.fin);
      if (d < minima) {
        minima = d;
        cercanas.clear();
        cercanas.add(token.code);
      } else if (d === minima) {
        cercanas.add(token.code);
      }
    }

    if (minima <= 16 && cercanas.has(moneda)) return true;
  }

  return false;
}

export function hoyMadrid() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
}

export function fechaHoraMadrid(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(fecha);
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`;
}

export function proximaEjecucion() {
  const ahora = new Date();
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T05:25:00Z`);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
  return fechaHoraMadrid(objetivo);
}

export function estable(valor) {
  if (Array.isArray(valor)) return `[${valor.map(estable).join(',')}]`;
  if (valor && typeof valor === 'object') {
    return `{${Object.keys(valor)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${estable(valor[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(valor);
}
