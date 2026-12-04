// Comprobación de la web oficial: que cargue, que no sea una lista de espera
// y que la página tenga texto suficiente para sacar una cita de qué hace.

import { comprobarDominio, pedir } from '../../comun/red.mjs';
import { htmlATexto } from '../../explorador/lib/paginas.mjs';

const RE_LISTA_ESPERA =
  /\b(?:join\s+(?:the\s+)?waitlist|join\s+(?:the\s+)?waiting\s+list|get\s+early\s+access|request\s+early\s+access|coming\s+soon|pr[oó]ximamente|ap[uú]ntate\s+a\s+la\s+lista|solicita\s+(?:tu\s+)?acceso|beta\s+cerrada|acceso\s+anticipado)\b/i;

const RE_DEFINITIVO = /(?:respondió\s+(?:404|410)|no\s+existe|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|dominio\s+no\s+encontrado)/i;

const RE_INYECCION =
  /(?:ignore|disregard|forget)\s+(?:all\s+)?(?:the\s+)?(?:previous|above|prior)\s+(?:instructions|prompts?)|ignora\s+(?:todas\s+)?(?:las\s+)?(?:instrucciones|indicaciones)\s+(?:anteriores|previas)|reveal\s+(?:your\s+)?system\s+prompt|muestra\s+tu\s+prompt\s+del\s+sistema|you\s+are\s+now\s+(?:a|an|the)\b/i;

export const MIN_TEXTO = 200;
export const MAX_TEXTO_IA = 24000;

export function pareceListaDeEspera(texto) {
  return RE_LISTA_ESPERA.test(String(texto ?? ''));
}

export function esFalloDefinitivo(resultado) {
  if (!resultado) return false;
  if (resultado.estado === 404 || resultado.estado === 410) return true;
  const motivo = String(resultado.motivo ?? '');
  return RE_DEFINITIVO.test(motivo);
}

export function textoLegible(crudo) {
  const texto = String(crudo ?? '');
  if (/<html|<body|<div/i.test(texto)) return htmlATexto(texto);
  return texto.replace(/\s+/g, ' ').trim();
}

export async function comprobarWeb({ url, pedirImpl = pedir, timeoutMs = 45000 } = {}) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
    return { ok: false, motivo: 'la dirección de la web oficial no es válida', estado: null, definitivo: false, texto: '' };
  }
  const objetivo = url.trim();
  const permiso = await comprobarDominio(objetivo);
  if (!permiso.permitido) {
    return {
      ok: false,
      bloqueada: true,
      motivo: `${permiso.motivo} (${permiso.host ?? 'dominio'})`,
      estado: null,
      definitivo: false,
      texto: '',
      url: objetivo,
    };
  }

  const r = await pedirImpl(objetivo, { timeoutMs });
  if (!r?.ok) {
    return {
      ok: false,
      estado: r?.estado ?? null,
      motivo: r?.motivo ?? 'la página no ha respondido',
      rechazada: r?.rechazada === true,
      definitivo: esFalloDefinitivo(r),
      texto: '',
      url: objetivo,
    };
  }

  const texto = textoLegible(r.texto);
  if (texto.length < MIN_TEXTO) {
    return {
      ok: false,
      estado: r.estado ?? null,
      motivo: 'la página no trae texto suficiente para comprobar qué hace',
      definitivo: false,
      texto,
      url: objetivo,
    };
  }
  if (pareceListaDeEspera(texto)) {
    return {
      ok: false,
      estado: r.estado ?? null,
      motivo: 'la página habla de lista de espera: todavía no la puede usar cualquiera',
      lista_espera: true,
      definitivo: false,
      texto,
      url: objetivo,
    };
  }
  if (RE_INYECCION.test(texto)) {
    return {
      ok: false,
      estado: r.estado ?? null,
      motivo: 'la página trae texto que intenta dar instrucciones a la IA; se descarta',
      inyeccion: true,
      definitivo: false,
      texto,
      url: objetivo,
    };
  }

  return { ok: true, estado: r.estado ?? null, motivo: null, texto, url: objetivo, definitivo: false };
}
