// Normalización única de cifras (9 dic 2026, arreglos del encargo). La usan el
// contexto de TokenTapas y la comprobación de «Cómo encaja» para que una cifra
// no se lea de dos formas distintas. También acepta separadores mezclados
// (1.234,5 y 1,234.5) sin perder la parte decimal.

export function normalizarNumero(bruto) {
  let s = String(bruto ?? '').trim();
  if (!s) return null;

  const tienePunto = s.includes('.');
  const tieneComa = s.includes(',');
  if (tienePunto && tieneComa) {
    const ultimoPunto = s.lastIndexOf('.');
    const ultimaComa = s.lastIndexOf(',');
    if (ultimaComa > ultimoPunto) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (tieneComa) {
    if (/^\d{1,3}(?:,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
  } else if (tienePunto && /^\d{1,3}(?:\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }

  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(4)));
}

export function numerosDe(texto) {
  const set = new Set();
  for (const m of String(texto ?? '').matchAll(/\d+(?:[.,]\d+)*/g)) {
    const n = normalizarNumero(m[0]);
    if (n !== null) set.add(n);
  }
  return set;
}

export function listaNumeros(texto) {
  return [...numerosDe(texto)];
}
