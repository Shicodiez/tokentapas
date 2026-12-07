import path from 'node:path';
import { escribirJson, leerJson } from './util.mjs';

export const MARCAS = {
  explorador: 'explorador-ok',
  verificador: 'verificador-ok',
  cadena: 'cadena-ok',
};

export const ORIGEN_DESPERTADOR = 'despertador';

export function esDespertador(valor) {
  return String(valor ?? '').trim().toLowerCase() === ORIGEN_DESPERTADOR;
}

export async function leerMarca(raiz, nombre) {
  return leerJson(path.join(raiz, 'agentes', 'registro', `${nombre}.json`), null);
}

export async function escribirMarca(raiz, nombre, datos) {
  await escribirJson(path.join(raiz, 'agentes', 'registro', `${nombre}.json`), {
    ...datos,
    fecha_hora: new Date().toISOString(),
  });
}

export function decidir({ tipo, evento, origen = '', despertador = false, marcas = {}, hoy, horaMadrid = null }) {
  if (tipo === 'explorador') {
    const programado = evento === 'schedule' || despertador === true;
    if (!programado) {
      if (evento === 'workflow_dispatch') return { seguir: true, motivo: 'lanzamiento a mano: siempre funciona' };
      return { seguir: false, motivo: 'el Explorador solo corre por horario o a mano' };
    }
    if (Number.isFinite(horaMadrid) && horaMadrid < 6) {
      return { seguir: false, motivo: `son las ${horaMadrid}:xx en Madrid; la pasada buena es a las 06:10` };
    }
    const m = marcas.explorador;
    if (m?.fecha === hoy && m?.modo === 'programado' && m?.ejecutado === true) {
      return { seguir: false, motivo: 'la pasada programada de hoy ya se hizo' };
    }
    return { seguir: true, motivo: 'toca la pasada programada' };
  }

  if (tipo === 'verificador') {
    if (evento === 'workflow_dispatch') return { seguir: true, motivo: 'lanzamiento a mano: siempre funciona' };
    if (evento !== 'workflow_run') return { seguir: false, motivo: 'el Verificador solo arranca tras el Explorador o a mano' };
    const m = marcas.explorador;
    if (m?.fecha === hoy && m?.ejecutado === true) {
      return { seguir: true, motivo: 'el Explorador hizo una pasada real hoy' };
    }
    return { seguir: false, motivo: 'el Explorador no hizo una pasada real hoy' };
  }

  if (tipo === 'cadena') {
    if (evento === 'workflow_dispatch') return { seguir: true, motivo: 'lanzamiento a mano: siempre funciona' };
    if (evento !== 'workflow_run') return { seguir: false, motivo: 'la Cadena solo arranca tras el Verificador o a mano' };

    if (origen === 'workflow_dispatch') {
      const v = marcas.verificador;
      if (v?.fecha === hoy && v?.ok === true) {
        return { seguir: true, motivo: 'Verificador lanzado a mano y terminado bien' };
      }
      return { seguir: false, motivo: 'el Verificador lanzado a mano no terminó bien' };
    }

    const e = marcas.explorador;
    const v = marcas.verificador;
    const c = marcas.cadena;
    if (e?.fecha !== hoy || e?.ejecutado !== true) {
      return { seguir: false, motivo: 'sin pasada real del Explorador hoy' };
    }
    if (v?.fecha !== hoy || v?.ok !== true) {
      return { seguir: false, motivo: 'sin Verificador correcto hoy' };
    }
    if (c?.fecha === hoy && c?.modo !== 'manual') {
      return { seguir: false, motivo: 'la cadena completa ya se ejecutó hoy' };
    }
    return { seguir: true, motivo: 'toca la cadena completa' };
  }

  return { seguir: false, motivo: `tipo de Puerta desconocido: ${tipo}` };
}

