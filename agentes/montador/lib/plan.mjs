import { hoyMadrid } from '../../comun/util.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { paisMencionado } from '../../comun/paises.mjs';

export const DURACION_PORTADA = 3;
export const DURACION_CIERRE = 3;
export const DURACION_PASO = 4;
export const MIN_DURACION = 20;
export const MAX_ESCENAS_PASO = 5;
export const MAX_PASOS_VISIBLES = 4;

function textosDelTruco(truco) {
  const campos = [
    truco?.titulo,
    truco?.texto,
    truco?.para_que_te_sirve,
    ...(Array.isArray(truco?.pasos) ? truco.pasos : []),
    ...(Array.isArray(truco?.necesitas) ? truco.necesitas : []),
    ...(Array.isArray(truco?.ojo_con) ? truco.ojo_con : []),
  ];
  return campos.filter((t) => typeof t === 'string' && t.trim());
}

export function motivosDeTruco(truco) {
  const avisos = [];
  for (const texto of textosDelTruco(truco)) {
    for (const motivo of motivosDePago(texto)) {
      avisos.push({ tipo: 'pago', texto: motivo.texto, campo: texto.slice(0, 80) });
    }
    const lugar = paisMencionado(texto);
    if (lugar) avisos.push({ tipo: 'lugar', texto: lugar, campo: texto.slice(0, 80) });
  }
  const vistos = new Set();
  return avisos.filter((a) => {
    const clave = `${a.tipo}|${a.texto}`;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

export function elegirTruco(trucos, fecha = null) {
  const lista = (Array.isArray(trucos) ? trucos : [])
    .filter((t) => t && typeof t.fecha === 'string' && Array.isArray(t.pasos) && t.pasos.length)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!lista.length) return null;

  const dia = fecha ?? hoyMadrid();
  const exacto = lista.find((t) => t.fecha === dia);
  if (exacto) return { truco: exacto, pedida: dia, exacta: true };

  const anteriores = lista.filter((t) => t.fecha <= dia);
  if (anteriores.length) {
    return { truco: anteriores[anteriores.length - 1], pedida: dia, exacta: false };
  }
  return { truco: lista[lista.length - 1], pedida: dia, exacta: false };
}

export function planificarEscenas(truco) {
  const pasos = Array.isArray(truco?.pasos) ? truco.pasos.filter((p) => typeof p === 'string' && p.trim()) : [];
  if (!pasos.length) return [];

  const visibles = pasos.length > MAX_ESCENAS_PASO ? pasos.slice(0, MAX_PASOS_VISIBLES) : pasos;
  const escenas = [
    { tipo: 'portada', duracion: DURACION_PORTADA, titulo: truco.titulo },
  ];
  visibles.forEach((texto, indice) => {
    escenas.push({
      tipo: 'paso',
      duracion: DURACION_PASO,
      numero: indice + 1,
      total: pasos.length,
      texto,
    });
  });
  if (pasos.length > MAX_ESCENAS_PASO) {
    escenas.push({ tipo: 'mas', duracion: DURACION_PASO, texto: 'Y unos pasos más en la web' });
  }
  escenas.push({ tipo: 'cierre', duracion: DURACION_CIERRE });

  const fijas = DURACION_PORTADA + DURACION_CIERRE;
  const actual = escenas.reduce((suma, e) => suma + e.duracion, 0);
  const pasosEnEscena = escenas.filter((e) => e.tipo === 'paso' || e.tipo === 'mas').length;
  if (actual < MIN_DURACION && pasosEnEscena > 0) {
    const duracion = Math.max(DURACION_PASO, (MIN_DURACION - fijas) / pasosEnEscena);
    for (const escena of escenas) {
      if (escena.tipo === 'paso' || escena.tipo === 'mas') escena.duracion = duracion;
    }
  }
  return escenas;
}

export function duracionTotal(escenas) {
  return escenas.reduce((suma, e) => suma + e.duracion, 0);
}
