import { estable } from '../../comun/util.mjs';

export function coreDeResultado(resultado) {
  const apps = {};
  const lista = Array.isArray(resultado?.ranking)
    ? resultado.ranking
    : Array.isArray(resultado?.pagando)
      ? resultado.pagando
      : [];
  for (const fila of lista) {
    if (!fila?.slug) continue;
    apps[fila.slug] = {
      ranking: {
        posicion: fila.posicion ?? null,
        nota: fila.nota ?? null,
        modelo: fila.modelo ?? null,
      },
    };
  }
  return apps;
}

export function entradaDeResultado(resultado, fecha) {
  return {
    fecha,
    tarea: resultado?.tarea ?? null,
    apps: coreDeResultado(resultado),
  };
}

export function hayCambio(anterior, nueva) {
  return estable(anterior?.apps ?? {}) !== estable(nueva?.apps ?? {});
}

export function ultimaEntrada(historico) {
  if (!Array.isArray(historico) || historico.length === 0) return null;
  return historico[historico.length - 1] ?? null;
}
