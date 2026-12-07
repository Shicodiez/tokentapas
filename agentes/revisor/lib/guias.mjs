import { esFecha, normalizar, normalizarTexto } from '../../comun/util.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { APPS_POR_GUIA, esFormatoNuevo, rankingDe } from '../../comun/guias.mjs';

function mismoNumero(a, b, tolerancia = 0.011) {
  if (a === null || a === undefined || b === null || b === undefined) return a === b;
  return Math.abs(Number(a) - Number(b)) <= tolerancia;
}

function appsIguales(guia, resultado) {
  const lista = rankingDe(guia);
  const esperado = rankingDe(resultado).slice(0, APPS_POR_GUIA);
  const motivos = [];

  if (lista.length !== esperado.length) {
    motivos.push(`el ranking tiene ${lista.length} apps y el resultado ${esperado.length}`);
    return motivos;
  }

  for (let i = 0; i < lista.length; i += 1) {
    const a = lista[i];
    const b = esperado[i];
    if (a?.slug !== b?.slug) {
      motivos.push(`ranking[${i}]: la app no coincide (${a?.slug} / ${b?.slug})`);
      continue;
    }
    if (String(a?.modelo ?? '') !== String(b?.modelo ?? '')) {
      motivos.push(`ranking[${i}]: el modelo no coincide (${a?.modelo} / ${b?.modelo})`);
    }
    if (Number(a?.posicion) !== Number(b?.posicion)) {
      motivos.push(`ranking[${i}]: la posición no coincide (${a?.posicion} / ${b?.posicion})`);
    }
    if (!mismoNumero(a?.nota, b?.nota, 0.011)) {
      motivos.push(`ranking[${i}]: la nota no coincide (${a?.nota} / ${b?.nota})`);
    }
  }
  return motivos;
}

export function revisarGuia({ guia, resultado, hoy }) {
  const motivos = [];
  const comprobacion = {
    formato: false,
    numeros_del_codigo: false,
    sin_pago: false,
    sin_espana: false,
    sin_enlaces: false,
    fuentes: false,
  };

  if (!guia || typeof guia !== 'object') {
    return { estado: 'rechazado', motivos: ['la guía no es un objeto JSON'], comprobacion };
  }

  if (!esFormatoNuevo(guia)) {
    motivos.push('la guía está en el formato viejo (sin ranking o con gratis)');
  }

  if (typeof guia.tarea !== 'string' || !guia.tarea.trim()) motivos.push('falta la tarea');
  if (typeof guia.titulo !== 'string' || guia.titulo.trim().length < 8) motivos.push('el título es demasiado corto');
  if (!esFecha(guia.fecha)) motivos.push('falta la fecha AAAA-MM-DD');
  else if (guia.fecha > hoy) motivos.push('la fecha es futura');
  if (typeof guia.resumen !== 'string' || guia.resumen.trim().length < 40) motivos.push('el resumen es demasiado corto');
  if (!Array.isArray(guia.por_que) || guia.por_que.length < 2) motivos.push('faltan las explicaciones');
  if (!Array.isArray(guia.fuentes) || guia.fuentes.length === 0) motivos.push('faltan las fuentes');

  const texto = [
    guia.titulo,
    guia.resumen,
    ...(Array.isArray(guia.por_que) ? guia.por_que : []),
    ...(guia.que_sabe_hacer && typeof guia.que_sabe_hacer === 'object'
      ? Object.values(guia.que_sabe_hacer).flat()
      : []),
  ]
    .filter((x) => typeof x === 'string')
    .join('\n');

  const pagos = motivosDePago(texto);
  comprobacion.sin_pago = pagos.length === 0;
  if (pagos.length > 0) {
    motivos.push(`habla de pago: ${pagos.slice(0, 3).map((p) => `«${p.texto}»`).join(', ')}`);
  }
  if (/\bEspaña\b/i.test(texto)) motivos.push('no se puede usar la palabra "España"');
  if (/(?:https?:\/\/|www\.)/i.test(texto)) motivos.push('el texto no puede llevar enlaces');
  comprobacion.sin_espana = !/\bEspaña\b/i.test(texto);
  comprobacion.sin_enlaces = !/(?:https?:\/\/|www\.)/i.test(texto);

  if (!resultado) {
    motivos.push('no hay resultado de esa tarea en data/resultados');
  } else {
    if (guia.tarea !== resultado.tarea) motivos.push('la tarea no coincide con el resultado');
    motivos.push(...appsIguales(guia, resultado));
    comprobacion.numeros_del_codigo = motivos.length === 0;

    const licencias = (Array.isArray(guia.fuentes) ? guia.fuentes : []).map((f) => normalizarTexto(f?.licencia ?? ''));
    if (!licencias.some((l) => l.includes('cc by 4 0'))) {
      motivos.push('las fuentes no citan la licencia CC BY 4.0 de LMArena');
    }
    comprobacion.fuentes = !motivos.some((m) => m.includes('licencia CC BY'));
  }

  comprobacion.formato = !motivos.some((m) =>
    /falta|demasiado corto|faltan|fecha|título|resumen|explicaciones|fuentes/.test(m),
  );

  return { estado: motivos.length === 0 ? 'aprobado' : 'rechazado', motivos, comprobacion };
}
