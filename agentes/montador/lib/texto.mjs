const TAM_MINIMO = 58;

const ANCHOS = {
  ' ': 0.3,
  i: 0.26,
  l: 0.26,
  j: 0.28,
  I: 0.32,
  '.': 0.26,
  ',': 0.26,
  ';': 0.26,
  ':': 0.26,
  '!': 0.28,
  '?': 0.3,
  '|': 0.24,
  "'": 0.2,
  '´': 0.2,
  '"': 0.32,
  '«': 0.4,
  '»': 0.4,
  '(': 0.33,
  ')': 0.33,
  '-': 0.36,
  m: 0.82,
  w: 0.72,
  M: 0.8,
  W: 0.9,
  Q: 0.68,
  G: 0.68,
  O: 0.68,
  D: 0.62,
  B: 0.58,
  R: 0.6,
  A: 0.6,
  '0': 0.55,
  '1': 0.5,
  '7': 0.5,
};

function anchoChar(c) {
  if (ANCHOS[c] !== undefined) return ANCHOS[c];
  if (/[A-ZÁÉÍÓÚÑ]/.test(c)) return 0.63;
  if (/[0-9]/.test(c)) return 0.55;
  return 0.53;
}

export function anchoTexto(texto, tam) {
  let total = 0;
  for (const c of String(texto ?? '')) total += anchoChar(c);
  return total * tam;
}

export function quitarTraduccion(texto) {
  return String(texto ?? '')
    .replace(/«([^»]+)»\s*\([^)]*\)/g, '«$1»')
    .replace(/\s+/g, ' ')
    .trim();
}

export function envolver(texto, maxAncho, tam) {
  const palabras = String(texto ?? '').trim().split(/\s+/).filter(Boolean);
  const lineas = [];
  let actual = '';
  const anchoEspacio = anchoTexto(' ', tam);
  for (const palabra of palabras) {
    if (!actual) {
      actual = palabra;
      continue;
    }
    if (anchoTexto(actual, tam) + anchoEspacio + anchoTexto(palabra, tam) <= maxAncho) {
      actual += ` ${palabra}`;
    } else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

function cabe(texto, tam, maxAncho, maxAlto, interlineado) {
  const lineas = envolver(texto, maxAncho, tam);
  const alto = lineas.length * tam * interlineado;
  return alto <= maxAlto ? { lineas, tam, alto } : null;
}

export function ajustarTexto(textoOriginal, opciones = {}) {
  const {
    maxAncho = 900,
    maxAlto = 1100,
    tamMax = 96,
    tamMin = TAM_MINIMO,
    interlineado = 1.22,
    cortarFrases = true,
  } = opciones;

  const limpio = quitarTraduccion(textoOriginal);
  if (!limpio) return { texto: '', lineas: [], tam: tamMax, recortado: false };

  for (let tam = tamMax; tam >= tamMin; tam -= 2) {
    const ajuste = cabe(limpio, tam, maxAncho, maxAlto, interlineado);
    if (ajuste) return { texto: limpio, lineas: ajuste.lineas, tam, recortado: false };
  }

  if (cortarFrases) {
    const frases = limpio.split(/(?<=[.!?…])\s+/).filter(Boolean);
    for (let n = frases.length - 1; n >= 1; n -= 1) {
      const recortadoTexto = frases.slice(0, n).join(' ').trim();
      const ajuste = cabe(recortadoTexto, tamMin, maxAncho, maxAlto, interlineado);
      if (ajuste) {
        return { texto: recortadoTexto, lineas: ajuste.lineas, tam: tamMin, recortado: true };
      }
    }
  }

  const lineas = envolver(limpio, maxAncho, tamMin);
  return { texto: limpio, lineas, tam: tamMin, recortado: false };
}

export { TAM_MINIMO };
