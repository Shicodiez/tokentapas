// El Publicador parte de data/tematicas.json tal como está y aplica solo lo
// que el Revisor aprobó, herramienta por herramienta. Lo rechazado se queda
// como estaba en la web.

import {
  cambiosEntre,
  herramientasPorDominio,
  ponerHerramienta,
  quitarHerramienta,
  validarListaTematicas,
} from '../../despensero/lib/tematicas.mjs';

const TIPOS = ['altas', 'bajas', 'cambios', 'actualizaciones'];

export function aprobadasDe(revision) {
  const crudo = revision?.aprobadas;
  if (!crudo || typeof crudo !== 'object') return null;
  const salida = {};
  for (const tipo of TIPOS) {
    salida[tipo] = new Set(Array.isArray(crudo[tipo]) ? crudo[tipo] : []);
  }
  return salida;
}

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

function fusionarHerramienta(actual, propuesta) {
  // La propuesta es la fuente de los campos que cambian, pero lo que ya estaba
  // publicado y no aparece en ella (por ejemplo `revisado_a_mano`) se conserva.
  return { ...(actual ?? {}), ...(propuesta ?? {}) };
}

// Devuelve una lista nueva de temáticas. Si la revisión no trae `aprobadas`
// (formato antiguo) y estaba aprobada entera, se aplica toda la propuesta,
// como antes.
export function aplicarAprobadas({ actual, propuesta, revision } = {}) {
  const base = Array.isArray(actual) ? clonar(actual) : [];
  if (!Array.isArray(propuesta)) return base;

  const aprobadas = aprobadasDe(revision);
  const todoAprobado = aprobadas === null && revision?.estado === 'aprobado';
  if (!todoAprobado && !aprobadas) return base;

  const permitida = (tipo, dominio) => todoAprobado || aprobadas?.[tipo]?.has(dominio);
  const cambios = cambiosEntre(base, propuesta);
  let salida = base;

  for (const cambio of cambios.cambios) {
    if (!permitida('cambios', cambio.dominio)) continue;
    const anterior = herramientasPorDominio(salida).get(cambio.dominio)?.herramienta ?? null;
    const nueva = fusionarHerramienta(anterior, cambio.despues);
    salida = ponerHerramienta(salida, cambio.tema, nueva);
  }

  for (const actualizacion of cambios.actualizaciones) {
    if (!permitida('actualizaciones', actualizacion.dominio)) continue;
    // Una puesta al día solo cambia la fecha de comprobación: no se toca nada
    // más de lo que ya está publicado.
    const antes = actualizacion.antes ?? {};
    const nueva = {
      ...antes,
      comprobado: actualizacion.despues?.comprobado ?? antes.comprobado,
    };
    salida = ponerHerramienta(salida, actualizacion.tema, nueva);
  }

  for (const alta of cambios.altas) {
    if (!permitida('altas', alta.dominio)) continue;
    salida = ponerHerramienta(salida, alta.tema, alta.herramienta);
  }

  for (const baja of cambios.bajas) {
    if (!permitida('bajas', baja.dominio)) continue;
    salida = quitarHerramienta(salida, baja.dominio);
  }

  return salida;
}

// Comprueba que el resultado es una lista válida y que cada cosa aprobada se
// ha aplicado de verdad. Si falta algo, el Publicador no debe escribir ni
// borrar la propuesta.
export function comprobarAplicacion({ actual, propuesta, revision, resultado } = {}) {
  const errores = validarListaTematicas(resultado, { actual });
  const aprobadas = aprobadasDe(revision);
  if (!aprobadas) return [...new Set(errores)];

  const mapa = herramientasPorDominio(resultado);
  const cambios = cambiosEntre(actual, propuesta);
  const temaEsperado = new Map();
  for (const a of cambios.altas) temaEsperado.set(a.dominio, a.tema);
  for (const c of cambios.cambios) temaEsperado.set(c.dominio, c.tema);
  for (const u of cambios.actualizaciones) temaEsperado.set(u.dominio, u.tema);

  for (const tipo of ['altas', 'cambios', 'actualizaciones']) {
    for (const d of aprobadas[tipo]) {
      const aplicada = mapa.get(d);
      if (!aplicada) {
        errores.push(`no se ha aplicado ${tipo}: ${d}`);
      } else if (temaEsperado.has(d) && aplicada.tema !== temaEsperado.get(d)) {
        errores.push(`${d} no está en la temática esperada`);
      }
    }
  }
  for (const d of aprobadas.bajas) {
    if (mapa.has(d)) errores.push(`no se ha aplicado la baja: ${d}`);
  }
  return [...new Set(errores)];
}
