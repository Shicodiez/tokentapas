import { estable } from '../../comun/util.mjs';

export function coreDeResultado(resultado) {
  const apps = {};
  for (const fila of resultado?.gratis ?? []) {
    if (!fila?.slug) continue;
    apps[fila.slug] = apps[fila.slug] ?? {};
    apps[fila.slug].gratis = {
      posicion: fila.posicion ?? null,
      nota: fila.nota ?? null,
      modelo: fila.modelo ?? null,
    };
  }
  for (const fila of resultado?.pagando ?? []) {
    if (!fila?.slug) continue;
    apps[fila.slug] = apps[fila.slug] ?? {};
    apps[fila.slug].pagando = {
      posicion: fila.posicion ?? null,
      nota: fila.nota ?? null,
      modelo: fila.modelo ?? null,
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
