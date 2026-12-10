// «Cómo encaja con lo que ya había» (9 dic 2026). El modelo solo puede usar el
// contexto de TokenTapas que prepara el código. Aquí se comprueba que cada
// frase se apoya en un dato concreto (título, guía, puesto, truco o enlace) y
// que no cuela valoraciones.

import { enlacesInternosEn } from './calidad.mjs';
import { normalizarNumero, numerosDe } from './numeros.mjs';
import { normalizarTexto } from './util.mjs';

const OPINIONES =
  /\b(la mejor|el mejor|las mejores|los mejores|la mas recomendable|el mas recomendable|lo mas recomendable|supera a|supera al|es ideal|sin duda|la opcion mas|lo mejor|la mas potente|el mas potente)\b/;

function sinBarraFinal(ruta) {
  return String(ruta ?? '').replace(/[?#].*$/, '').replace(/\/+$/, '');
}

// Conserva los enlaces internos en formato markdown; quita el resto de marcas.
export function limpiarEncaje(valor) {
  return String(valor ?? '')
    // «Título» (/ruta/) → [Título](/ruta/): el modelo a veces escribe así los enlaces.
    .replace(/[«"“]([^»"”\n]{3,160})[»"”]\s*\((\/[a-z0-9][^\s)]*)\)/gi, '[$1]($2)')
    .replace(/`{1,3}([^`]+)`{1,3}/g, '$1')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function referenciasDe(contexto) {
  if (Array.isArray(contexto?.referencias)) return contexto.referencias;
  return [
    ...(Array.isArray(contexto?.novedades) ? contexto.novedades.map((n) => n?.titulo) : []),
    ...(Array.isArray(contexto?.guias) ? contexto.guias.map((g) => g?.titulo) : []),
    ...(Array.isArray(contexto?.trucos) ? contexto.trucos.map((t) => t?.titulo) : []),
  ].filter(Boolean);
}

function apoyaEnDato(frase, { permitidos, permitidosNumeros, referencias }) {
  const enlaces = enlacesInternosEn(frase).filter((e) => permitidos.has(sinBarraFinal(e)));
  if (enlaces.length > 0) return true;

  const numeros = numerosDe(frase);
  for (const n of numeros) if (permitidosNumeros.has(n)) return true;

  const normal = normalizarTexto(frase);
  for (const referencia of referencias) {
    const ref = normalizarTexto(referencia);
    if (ref.length >= 4 && normal.includes(ref)) return true;
  }
  return false;
}

export function validarComoEncaja(texto, contexto) {
  const errores = [];
  const valor = String(texto ?? '').trim();
  if (!valor) return errores;

  const contextoVacio = !contexto || contexto.vacio === true || (!contexto.resumen && !contexto.enlaces?.length);
  if (contextoVacio) {
    errores.push('la sección «Cómo encaja» usa datos que no están en el contexto de TokenTapas');
    return errores;
  }

  if (/(?:https?:\/\/|www\.)/i.test(valor)) {
    errores.push('la sección «Cómo encaja» solo puede llevar enlaces internos de TokenTapas');
  }

  // Los enlaces van como enlace de verdad [texto](/ruta/); nada de rutas sueltas.
  const sinEnlaces = valor.replace(/\[[^\]]+\]\(\/[^)\s]+\)/g, ' ');
  if (enlacesInternosEn(sinEnlaces).length > 0) {
    errores.push('la sección «Cómo encaja» tiene rutas sueltas; los enlaces van como [texto](/ruta/)');
  }
  if (valor.length > 700) errores.push('la sección «Cómo encaja» es demasiado larga (máximo 700 caracteres)');
  if (valor.split(/(?<=[.!?])\s+/).filter((f) => f.trim()).length > 3) {
    errores.push('la sección «Cómo encaja» tiene más de 3 frases');
  }

  const permitidos = new Set((Array.isArray(contexto.enlaces) ? contexto.enlaces : []).map(sinBarraFinal));
  for (const enlace of enlacesInternosEn(valor)) {
    if (!permitidos.has(sinBarraFinal(enlace))) {
      errores.push(`la sección «Cómo encaja» enlaza a «${enlace}», que no está en el contexto de TokenTapas`);
    }
  }

  const permitidosNumeros = new Set(
    (Array.isArray(contexto.numeros) ? contexto.numeros : []).map((n) => normalizarNumero(n)).filter(Boolean),
  );
  const usados = numerosDe(valor);
  const sobran = [...usados].filter((n) => !permitidosNumeros.has(n));
  if (sobran.length > 0) {
    errores.push(
      `la sección «Cómo encaja» usa cifras que no están en el contexto de TokenTapas: ${sobran.slice(0, 6).join(', ')}`,
    );
  }

  if (OPINIONES.test(normalizarTexto(valor))) {
    errores.push('la sección «Cómo encaja» no puede llevar valoraciones; solo datos del contexto de TokenTapas');
  }

  const referencias = referenciasDe(contexto);
  const frases = valor.split(/(?<=[.!?])\s+/).map((f) => f.trim()).filter(Boolean);
  for (const frase of frases) {
    if (frase.split(/\s+/).filter(Boolean).length < 4) continue;
    if (!apoyaEnDato(frase, { permitidos, permitidosNumeros, referencias })) {
      errores.push(`la frase «${frase}» de «Cómo encaja» no se apoya en ningún dato del contexto de TokenTapas`);
    }
  }

  return errores;
}
