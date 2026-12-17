// Qué encargo es lo que has escrito en «Pregunta en la barra». La usan la página (en el navegador) y agentes/pruebas/barra.mjs.
// claves: { encargo: 'palabra palabra_seguida *trozo 3:fuerte' }
//   «correo»       vale cualquier palabra que empiece así (correo, correos)
//   «=ia»          solo la palabra exacta
//   «*gedicht»     vale en medio de una palabra (en alemán se pegan: Geburtstagsgedicht)
//   «carta_de»     palabras seguidas
//   «3:traduc»     cuánto pesa (si no se dice, 2)
const LETRAS = { ı: 'i', ß: 'ss', ø: 'o', ł: 'l', đ: 'd', æ: 'ae', œ: 'oe' };
export const limpiar = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ıßøłđæœ]/g, (c) => LETRAS[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const casa = (palabra, clave) => (clave[0] === '=' ? palabra === clave.slice(1) : clave[0] === '*' ? palabra.includes(clave.slice(1)) : palabra.startsWith(clave));
/** Encargos que encajan, de más a menos. @param {string} texto @param {Record<string,string>} claves @returns {string[]} */
export function buscar(texto, claves) {
  const palabras = limpiar(texto).split(' ').filter(Boolean);
  const puntos = [];
  for (const [id, lista] of Object.entries(claves)) {
    if (id[0] === '_') continue;
    let total = 0; const usadas = new Set();
    for (const cruda of lista.split(' ').filter(Boolean)) {
      const [, peso = '2', clave] = cruda.match(/^(?:(\d):)?(.+)$/);
      const trozos = clave.split('_');
      const i = palabras.findIndex((_, k) => !usadas.has(k) && trozos.every((t, j) => palabras[k + j] !== undefined && casa(palabras[k + j], t)));
      if (i < 0) continue;
      trozos.forEach((_, j) => usadas.add(i + j));
      // lo primero que se dice suele ser lo que se pide: «un correo sobre el viaje» es un correo
      total += Number(peso) * (trozos.length > 1 ? 1.3 : 1) * (1 + .6 / (1 + i * .35));
    }
    if (total) puntos.push([id, total]);
  }
  return puntos.sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
/** ¿Habla de hacerse daño? Entonces no se le da ningún texto: se le dice que hable con alguien. */
export const esUrgente = (texto, claves) => buscar(texto, { x: claves._urgente ?? '' }).length > 0;
