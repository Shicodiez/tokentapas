// Reglas comunes de las guías por tarea. El Redactor y el Revisor tienen que
// mirar exactamente el mismo número de apps del resultado (las 5 primeras).

export const APPS_POR_GUIA = 5;

export function rankingDe(resultado) {
  if (Array.isArray(resultado?.ranking)) return resultado.ranking;
  if (Array.isArray(resultado?.pagando)) return resultado.pagando;
  return [];
}

export function appsDeRanking(resultado, max = APPS_POR_GUIA) {
  return rankingDe(resultado).slice(0, max);
}

export function esFormatoNuevo(guia) {
  return Boolean(
    guia &&
      typeof guia === 'object' &&
      Array.isArray(guia.ranking) &&
      !Object.prototype.hasOwnProperty.call(guia, 'gratis'),
  );
}
