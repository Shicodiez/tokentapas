// Estado del Despensero: quÃ© se ha comprobado, quÃ© ha fallado y cuÃ¡ntas altas
// se han hecho hoy. El estado vive en agentes/despensero/estado/estado.json.

import { diasEntre, fechaHoraMadrid, normalizarTexto } from '../../comun/util.mjs';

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
      revision_manual: valor.revision_manual === true,
      motivo_revision_manual: valor.motivo_revision_manual ?? null,
      racha_cerrada: Number.isFinite(Number(valor.racha_cerrada)) ? Number(valor.racha_cerrada) : 0,
      cerrada_fechas: Array.isArray(valor.cerrada_fechas) ? [...new Set(valor.cerrada_fechas)].slice(-5) : [],
      nombre_pendiente:
        valor.nombre_pendiente && typeof valor.nombre_pendiente === 'object' && valor.nombre_pendiente.nombre
          ? { nombre: String(valor.nombre_pendiente.nombre), fecha: valor.nombre_pendiente.fecha ?? null }
          : null,
      ultimo_estado_cierre:
        valor.ultimo_estado_cierre === 'cerrada' || valor.ultimo_estado_cierre === 'abierta'
          ? valor.ultimo_estado_cierre
          : null,
      retirada: valor.retirada === true,
      metodo: valor.metodo === 'wikidata' ? 'wikidata' : null,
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
      revision_manual: false,
      motivo_revision_manual: null,
      racha_cerrada: 0,
      cerrada_fechas: [],
      nombre_pendiente: null,
      ultimo_estado_cierre: null,
      retirada: false,
      metodo: 'wikidata',
    };
  }
  return estado.herramientas[dominio];
}

// Un nombre nuevo de Wikidata no se aplica el primer día: se guarda como
// «pendiente» y solo se acepta si al día siguiente Wikidata sigue dando el
// mismo. Si cambia o vuelve al anterior, el pendiente se descarta.
export function resolverNombre(estado, { dominio, nombreActual, nombreWikidata, fecha } = {}) {
  const e = entrada(estado, dominio, { nombre: nombreActual });
  const actual = String(nombreActual ?? e.nombre ?? '').replace(/\s+/g, ' ').trim();
  const nuevo = String(nombreWikidata ?? '').replace(/\s+/g, ' ').trim();

  if (!nuevo || !actual || normalizarTexto(nuevo) === normalizarTexto(actual)) {
    e.nombre_pendiente = null;
    return { nombre: actual, cambio: false, confirmado: false, pendiente: null };
  }

  const pendiente = e.nombre_pendiente;
  if (
    pendiente &&
    pendiente.nombre &&
    normalizarTexto(pendiente.nombre) === normalizarTexto(nuevo) &&
    pendiente.fecha &&
    diasEntre(pendiente.fecha, fecha) === 1
  ) {
    e.nombre_pendiente = null;
    return {
      nombre: nuevo,
      cambio: true,
      confirmado: true,
      fechas: [pendiente.fecha, fecha],
      pendiente: null,
    };
  }

  e.nombre_pendiente = { nombre: nuevo, fecha };
  estado.actualizado = fechaHoraMadrid();
  return {
    nombre: actual,
    cambio: false,
    confirmado: false,
    pendiente: { nombre: nuevo, fecha },
  };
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
  e.revision_manual = false;
  e.motivo_revision_manual = null;
  e.racha_cerrada = 0;
  e.cerrada_fechas = [];
  e.ultimo_estado_cierre = 'abierta';
  e.metodo = 'wikidata';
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

// Herramienta que ya está en la web pero no aparece en Wikidata: no se toca,
// no cuenta como fallo y el aviso «la revisa Claude a mano» sale una sola vez.
export function marcarRevisionManual(estado, { dominio, nombre, url, tema, fuente, fecha, motivo = null }) {
  const e = entrada(estado, dominio, { nombre, url, tema, fuente });
  e.nombre = nombre ?? e.nombre;
  e.url = url ?? e.url;
  e.tema = tema ?? e.tema;
  e.fuente = fuente ?? e.fuente;
  e.ultima_comprobacion = fecha;
  e.ultimo_error = null;
  // Un «no está en Wikidata» rompe la racha de cierres: no es una pasada en la
  // que Wikidata la marque como cerrada.
  e.racha_cerrada = 0;
  e.cerrada_fechas = [];
  e.ultimo_estado_cierre = null;
  e.metodo = 'wikidata';
  if (e.revision_manual === true) return false;
  e.revision_manual = true;
  e.motivo_revision_manual = motivo ?? 'sin Wikidata';
  estado.actualizado = fechaHoraMadrid();
  return true;
}

// Una pasada sin respuesta (429, maxlag, API caída) o bloqueada tampoco cuenta
// como cierre: se rompe la racha para no retirar nunca por un fallo de red.
export function resetearCierre(estado, dominio) {
  const e = estado.herramientas[dominio];
  if (!e) return false;
  e.racha_cerrada = 0;
  e.cerrada_fechas = [];
  e.ultimo_estado_cierre = null;
  estado.actualizado = fechaHoraMadrid();
  return true;
}

// Wikidata solo puede retirar una herramienta si la marca como cerrada o
// descontinuada (P576/P2669) en dos comprobaciones seguidas, en días distintos.
// Nunca se retira por no encontrarla, por un 429 ni porque la API no responda.
export function registrarCerrada(estado, { dominio, nombre, url, tema, fuente, fecha }) {
  const e = entrada(estado, dominio, { nombre, url, tema, fuente });
  const mismaFecha = e.ultima_comprobacion === fecha;
  e.nombre = nombre ?? e.nombre;
  e.url = url ?? e.url;
  e.tema = tema ?? e.tema;
  e.fuente = fuente ?? e.fuente;
  e.ultima_comprobacion = fecha;
  e.ultimo_error = null;
  e.revision_manual = false;
  e.motivo_revision_manual = null;

  if (!mismaFecha) {
    if (e.ultimo_estado_cierre === 'cerrada' && e.racha_cerrada > 0) {
      e.racha_cerrada += 1;
    } else {
      e.racha_cerrada = 1;
    }
    e.cerrada_fechas.push(fecha);
    e.cerrada_fechas = [...new Set(e.cerrada_fechas)].slice(-5);
  } else if (e.racha_cerrada <= 0) {
    e.racha_cerrada = 1;
    e.cerrada_fechas.push(fecha);
    e.cerrada_fechas = [...new Set(e.cerrada_fechas)].slice(-5);
  }

  e.ultimo_estado_cierre = 'cerrada';
  e.metodo = 'wikidata';
  estado.actualizado = fechaHoraMadrid();
  return e;
}

export function debeRetirarCerrada(estado, dominio, umbral = UMBRAL_BAJA) {
  const e = estado.herramientas[dominio];
  if (!e) return false;
  const fechas = new Set(Array.isArray(e.cerrada_fechas) ? e.cerrada_fechas : []);
  return e.racha_cerrada >= umbral && fechas.size >= umbral;
}

export function marcarRetirada(estado, dominio) {
  const e = estado.herramientas[dominio];
  if (!e) return false;
  e.retirada = true;
  estado.actualizado = fechaHoraMadrid();
  return true;
}

export function estaRetirada(estado, dominio) {
  return estado.herramientas?.[dominio]?.retirada === true;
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

