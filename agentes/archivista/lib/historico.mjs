import { dinero, esFecha, normalizarTexto, estable } from './comun.mjs';

export function planesDe(ia) {
  const planes = Array.isArray(ia?.precios?.planes) ? ia.precios.planes : [];
  return planes
    .filter((p) => p && typeof p.nombre === 'string' && p.nombre.trim())
    .map((p) => ({
      nombre: p.nombre.trim(),
      precio_mes: typeof p.precio_mes === 'number' && Number.isFinite(p.precio_mes) ? Math.round(p.precio_mes * 100) / 100 : null,
      moneda: typeof p.moneda === 'string' && p.moneda.trim() ? p.moneda.trim().toUpperCase() : null,
      impuestos_incluidos: p.impuestos_incluidos === true ? true : p.impuestos_incluidos === false ? false : null,
    }));
}

function mapaDe(planes) {
  const mapa = new Map();
  for (const plan of planes ?? []) {
    mapa.set(normalizarTexto(plan.nombre), plan);
  }
  return mapa;
}

function clavePlanes(planes) {
  return estable(
    [...(planes ?? [])]
      .map((p) => ({ nombre: p.nombre, precio_mes: p.precio_mes, moneda: p.moneda, impuestos_incluidos: p.impuestos_incluidos }))
      .sort((a, b) => normalizarTexto(a.nombre).localeCompare(normalizarTexto(b.nombre))),
  );
}

export function fechaDeEntrada({ ia, ultimaFecha, hoy }) {
  const actualizado = ia?.precios?.actualizado;
  let fecha = esFecha(actualizado) ? actualizado : hoy;
  if (ultimaFecha && fecha <= ultimaFecha) fecha = hoy;
  if (ultimaFecha && fecha === ultimaFecha) fecha = hoy;
  return fecha;
}

export function compararPlanes({ ia, antes, despues }) {
  const cambios = [];
  const previos = mapaDe(antes);
  const actuales = mapaDe(despues);

  for (const [clave, plan] of actuales) {
    const viejo = previos.get(clave);
    if (!viejo) {
      cambios.push({
        tipo: 'plan-nuevo',
        texto: plan.precio_mes === null
          ? `${ia.nombre}: plan nuevo «${plan.nombre}», sin precio publicado.`
          : `${ia.nombre}: plan nuevo «${plan.nombre}» a ${dinero(plan.precio_mes, plan.moneda)}.`,
      });
      continue;
    }
    const mismoPrecio = viejo.precio_mes === plan.precio_mes && viejo.moneda === plan.moneda;
    if (!mismoPrecio) {
      if (
        typeof viejo.precio_mes === 'number' &&
        typeof plan.precio_mes === 'number' &&
        viejo.moneda &&
        plan.moneda &&
        viejo.moneda === plan.moneda
      ) {
        const sube = plan.precio_mes > viejo.precio_mes;
        cambios.push({
          tipo: sube ? 'precio-sube' : 'precio-baja',
          texto: `${ia.nombre}: el plan ${plan.nombre} ${sube ? 'sube' : 'baja'} de ${dinero(viejo.precio_mes, viejo.moneda)} a ${dinero(plan.precio_mes, plan.moneda)}.`,
        });
      } else {
        cambios.push({
          tipo: 'precio-cambia',
          texto: `${ia.nombre}: cambia el precio del plan ${plan.nombre} (antes ${dinero(viejo.precio_mes, viejo.moneda)}, ahora ${dinero(plan.precio_mes, plan.moneda)}).`,
        });
      }
    }
  }

  for (const [clave, plan] of previos) {
    if (actuales.has(clave)) continue;
    cambios.push({
      tipo: 'plan-desaparece',
      texto: `${ia.nombre}: desaparece el plan «${plan.nombre}».`,
    });
  }

  return cambios;
}

export function entradaDe(ia, fecha) {
  return {
    fecha,
    verificado: true,
    fuente: ia?.precios?.fuente ?? null,
    planes: planesDe(ia),
  };
}

export function hayCambio(entradaAnterior, entradaNueva) {
  return clavePlanes(entradaAnterior?.planes) !== clavePlanes(entradaNueva?.planes);
}

export function ultimaEntrada(historico) {
  if (!Array.isArray(historico) || historico.length === 0) return null;
  return historico[historico.length - 1] ?? null;
}
