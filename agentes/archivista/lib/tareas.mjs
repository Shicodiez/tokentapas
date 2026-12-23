import { estable } from '../../comun/util.mjs';

export function coreDeResultado(resultado) {
  const apps = {};
  const lista = Array.isArray(resultado?.ranking) ? resultado.ranking : [];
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

// De qué ranking salen los puestos (23 dic 2026): la web solo compara fotos del mismo ranking.
export function categoriaDeResultado(resultado) {
  const cats = new Set((resultado?.ranking ?? []).map((f) => f?.categoria).filter(Boolean));
  return cats.size === 1 ? [...cats][0] : null;
}

export function entradaDeResultado(resultado, fecha) {
  return {
    fecha,
    tarea: resultado?.tarea ?? null,
    categoria: categoriaDeResultado(resultado),
    apps: coreDeResultado(resultado),
  };
}

export function hayCambio(anterior, nueva) {
  return (anterior?.categoria ?? null) !== (nueva?.categoria ?? null) || estable(anterior?.apps ?? {}) !== estable(nueva?.apps ?? {});
}

export function ultimaEntrada(historico) {
  if (!Array.isArray(historico) || historico.length === 0) return null;
  return historico[historico.length - 1] ?? null;
}
