// Título para Google (bloque 5, 16 dic 2026): 15-65 letras, sin promesas,
// sin precios (regla del 18 dic 2026), sin lugares, sin enlaces y con el mismo estilo que el título.
// Es opcional: si la IA no da uno válido en dos intentos, la pieza sigue sin él.

import { motivosDePago } from './sin-pago.mjs';
import { paisMencionado } from './paises.mjs';
import { motivoEstilo } from './estilo.mjs';

export const MIN_LETRAS_TITULO_GOOGLE = 15;
export const MAX_LETRAS_TITULO_GOOGLE = 65;

export function validarTituloGoogle(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    return { ok: false, ausente: true, titulo: null, errores: ['falta el título para Google'] };
  }
  if (typeof valor !== 'string') {
    return { ok: false, titulo: null, errores: ['el título para Google no es un texto'] };
  }
  const titulo = valor.replace(/\s+/g, ' ').trim();
  const errores = [];
  if (titulo.length < MIN_LETRAS_TITULO_GOOGLE) {
    errores.push(`tiene ${titulo.length} letras (mínimo ${MIN_LETRAS_TITULO_GOOGLE})`);
  }
  if (titulo.length > MAX_LETRAS_TITULO_GOOGLE) {
    errores.push(`tiene ${titulo.length} letras (máximo ${MAX_LETRAS_TITULO_GOOGLE})`);
  }
  if (/(?:https?:\/\/|www\.)/i.test(titulo)) errores.push('lleva un enlace');
  if (/!\[|<[a-z][^>]*>|[#*_`]/i.test(titulo)) errores.push('lleva markdown o HTML');
  const pagos = motivosDePago(titulo);
  if (pagos.length > 0) errores.push(`habla de dinero o planes («${pagos[0].texto}»)`);
  const lugar = paisMencionado(titulo);
  if (lugar) errores.push(`nombra un lugar («${lugar}»)`);
  const estilo = motivoEstilo(titulo);
  if (estilo) errores.push(estilo);
  if (errores.length > 0) return { ok: false, titulo: null, errores };
  return { ok: true, titulo, errores: [] };
}

export function lineaTituloGoogle(titulo) {
  return titulo ? `titulo_google: ${JSON.stringify(titulo)}` : null;
}
