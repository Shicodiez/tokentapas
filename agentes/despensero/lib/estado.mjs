// Estado del Despensero: quÃ© se ha comprobado, quÃ© ha fallado y cuÃ¡ntas altas
// se han hecho hoy. El estado vive en agentes/despensero/estado/estado.json.

import { fechaHoraMadrid } from '../../comun/util.mjs';

export const UMBRAL_BAJA = 2;

export function estadoVacio() {
  return {
    version: 1,
    actualizado: fechaHoraMadrid(),
    herramientas: {},
    altas: [],
    avisos: [],
  };
}

export function normalizarEstado(crudo) {
  const base = estadoVacio();
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return base;
  const herramientas = {};
  for (const [clave, valor] of Object.entries(crudo.herramientas ?? {})) {
    if (!valor || typeof valor !== 'object') continue;
    herramientas[clave] = {
      nombre: valor.nombre ?? null,
      url: valor.url ?? null,
      tema: valor.tema ?? null,
      fuente: valor.fuente ?? null,
      ultima_comprobacion: valor.ultima_comprobacion ?? null,
      ultimo_error: valor.ultimo_error ?? null,
      fallos_seguidos: Number.isFinite(Number(valor.fallos_seguidos)) ? Number(valor.fallos_seguidos) : 0,
      fallos: Array.isArray(valor.fallos) ? valor.fallos.slice(-5) : [],
      intentos_alta: Number.isFinite(Number(valor.intentos_alta)) ? Number(valor.intentos_alta) : 0,
      propuesta: valor.propuesta === true,
    };
  }
  return {
    version: 1,
    actualizado: crudo.actualizado ?? base.actualizado,
    herramientas,
    altas: Array.isArray(crudo.altas) ? crudo.altas.slice(-200) : [],
    avisos: Array.isArray(crudo.avisos) ? crudo.avisos.slice(-50) : [],
  };
}

function entrada(estado, dominio, datos = {}) {
  if (!estado.herramientas[dominio]) {
    estado.herramientas[dominio] = {
      nombre: datos.nombre ?? null,
      url: datos.url ?? null,
      tema: datos.tema ?? null,
      fuente: datos.fuente ?? null,
      ultima_comprobacion: null,
      ultimo_error: null,
      fallos_seguidos: 0,
      fallos: [],
      intentos_alta: 0,
      propuesta: false,
    };
  }
  return estado.herramientas[dominio];
}

export function registrarOk(estado, { dominio, nombre, url, tema, fuente, fecha }) {
  const e = entrada(estado, dominio, { nombre, url, tema, fuente });
  e.nombre = nombre ?? e.nombre;
  e.url = url ?? e.url;
  e.tema = tema ?? e.tema;
  e.fuente = fuente ?? e.fuente;
  e.ultima_comprobacion = fecha;
  e.ultimo_error = null;
  e.fallos_seguidos = 0;
  e.fallos = [];
  estado.actualizado = fechaHoraMadrid();
  return e;
}

export function registrarFallo(estado, { dominio, nombre, url, tema, fuente, motivo, fecha, definitivo = false }) {
  const e = entrada(estado, dominio, { nombre, url, tema, fuente });
  e.nombre = nombre ?? e.nombre;
  e.url = url ?? e.url;
  e.tema = tema ?? e.tema;
  e.fuente = fuente ?? e.fuente;
  e.ultima_comprobacion = fecha;
  e.ultimo_error = motivo ?? 'sin detalle';
  e.fallos.push({ fecha, motivo: e.ultimo_error, definitivo: definitivo === true });
  e.fallos = e.fallos.slice(-5);
  if (definitivo) e.fallos_seguidos += 1;
  estado.actualizado = fechaHoraMadrid();
  return e;
}

export function registrarIntentoAlta(estado, dominio) {
  const e = entrada(estado, dominio);
  e.intentos_alta += 1;
  estado.actualizado = fechaHoraMadrid();
  return e;
}

export function debeRetirar(estado, dominio, umbral = UMBRAL_BAJA) {
  const e = estado.herramientas[dominio];
  if (!e) return false;
  const fechas = new Set(e.fallos.filter((f) => f.definitivo).map((f) => f.fecha));
  return e.fallos_seguidos >= umbral && fechas.size >= umbral;
}

export function motivoSaltarPasada({ evento, despertador = false, solo = '', horaMadrid = null, hoy, previo = null }) {
  if (solo) return null;
  if (evento !== 'schedule' && despertador !== true) return null;
  if (Number.isFinite(horaMadrid) && horaMadrid < 7) return 'hora';
  if (previo?.fecha_dia === hoy && previo?.modo === 'programado' && previo?.estado === 'ok') return 'repetida';
  return null;
}

export function altasDelDia(estado, fecha) {
  return (estado.altas ?? []).filter((a) => a?.fecha === fecha);
}

export function registrarAlta(estado, { dominio, nombre, tema, fecha }) {
  estado.altas.push({ dominio, nombre, tema, fecha });
  estado.altas = estado.altas.slice(-200);
  estado.actualizado = fechaHoraMadrid();
}

export function anadirAviso(estado, aviso) {
  estado.avisos.push({ ...aviso, fecha: aviso.fecha ?? fechaHoraMadrid() });
  estado.avisos = estado.avisos.slice(-50);
  estado.actualizado = fechaHoraMadrid();
}

export function datosDeHerramienta(estado, dominio) {
  return estado.herramientas[dominio] ?? null;
}

