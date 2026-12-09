// El Revisor comprueba la propuesta del Despensero: estructura, cita literal
// de qué hace cada herramienta en su web oficial, temática exclusiva, máximo de
// 3 altas al día y bajas solo tras dos fallos seguidos. Nada de precios ni de
// planes.

import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { htmlATexto } from '../../explorador/lib/paginas.mjs';
import {
  camposComparables,
  cambiosEntre,
  validarCitaWeb,
  validarHerramienta,
  validarListaTematicas,
} from '../../despensero/lib/tematicas.mjs';
import { pareceListaDeEspera } from '../../despensero/lib/comprobar.mjs';
import { altaAprobadaPorSergio, cargarAprobacion } from '../../despensero/lib/aprobadas.mjs';
import { escribirJson, hash, leerJson } from './comun.mjs';
import { diasEntre, estable, normalizarTexto } from '../../comun/util.mjs';

export const MAX_ALTAS_DIA = 3;

export function hashTematicas(propuesta, detalle) {
  return hash(estable({ propuesta, detalle }));
}

function textoDe(crudo) {
  const s = String(crudo ?? '');
  return /<html|<body|<div/i.test(s) ? htmlATexto(s) : s.replace(/\s+/g, ' ').trim();
}

function copiaDeFuente(texto, fuente, minPalabras = 8) {
  const palabras = normalizarTexto(texto).split(' ').filter(Boolean);
  if (palabras.length < minPalabras) return false;
  const fuenteN = ` ${normalizarTexto(fuente)} `;
  for (let i = 0; i <= palabras.length - minPalabras; i += 1) {
    if (fuenteN.includes(` ${palabras.slice(i, i + minPalabras).join(' ')} `)) return true;
  }
  return false;
}

async function abrirWeb(url, pedirImpl) {
  const r = await pedirImpl(url, { timeoutMs: 45000 });
  if (!r?.ok) return { ok: false, motivo: r?.motivo ?? 'la página no ha respondido' };
  const texto = textoDe(r.texto);
  if (texto.length < 200) return { ok: false, motivo: 'la página no trae texto suficiente' };
  return { ok: true, texto };
}

export async function revisarTematicasArchivo({
  raiz,
  hoy,
  pedirImpl = pedir,
  permitirWeb = null,
} = {}) {
  // En producción no se abre la web de ninguna herramienta: las fichas nuevas
  // llevan Wikidata y las viejas van a revisión manual de Claude. Las pruebas
  // inyectan su propio pedirImpl y pueden seguir simulando la web antigua.
  const puedeAbrirWeb = permitirWeb === null ? pedirImpl !== pedir : permitirWeb === true;
  const rutaPropuesta = path.join(raiz, 'agentes', 'borradores', 'tematicas.json');
  const rutaDetalle = path.join(raiz, 'agentes', 'borradores', 'tematicas-detalle.json');
  const rutaEstado = path.join(raiz, 'agentes', 'revisor', 'estado', 'tematicas.json');
  const rutaActual = path.join(raiz, 'data', 'tematicas.json');

  const propuesta = await leerJson(rutaPropuesta, null);
  if (!Array.isArray(propuesta)) return { estado: 'sin-propuesta', saltado: true, motivos: [] };
  const detalle = (await leerJson(rutaDetalle, null)) ?? {};
  const huella = hashTematicas(propuesta, detalle);

  const anterior = await leerJson(rutaEstado, null);
  // Una propuesta aprobada no se vuelve a revisar. Una rechazada se reintenta
  // al día siguiente por si el rechazo fue por un fallo pasajero de red.
  if (anterior?.hash === huella && anterior?.estado === 'aprobado') {
    return { estado: anterior.estado, saltado: true, motivos: anterior.motivos ?? [], hash: huella };
  }
  if (anterior?.hash === huella && anterior?.estado === 'rechazado' && anterior?.fecha_dia === hoy) {
    return { estado: anterior.estado, saltado: true, motivos: anterior.motivos ?? [], hash: huella };
  }

  const actual = (await leerJson(rutaActual, null)) ?? [];
  const motivos = [];
  const comprobacion = {
    citas_comprobadas: 0,
    fichas_wikidata: 0,
    aprobadas_sergio: 0,
    altas: 0,
    bajas: 0,
    cambios: 0,
    actualizaciones: 0,
    max_altas_dia: MAX_ALTAS_DIA,
  };

  motivos.push(...validarListaTematicas(propuesta, { actual }));
  const cambios = cambiosEntre(actual, propuesta);
  comprobacion.altas = cambios.altas.length;
  comprobacion.bajas = cambios.bajas.length;
  comprobacion.cambios = cambios.cambios.length;
  comprobacion.actualizaciones = cambios.actualizaciones.length;

  const detalleAltas = Array.isArray(detalle.altas) ? detalle.altas : [];
  const detalleBajas = Array.isArray(detalle.bajas) ? detalle.bajas : [];
  const detalleCambios = Array.isArray(detalle.cambios) ? detalle.cambios : [];
  const detalleActualizaciones = Array.isArray(detalle.actualizaciones) ? detalle.actualizaciones : [];
  const actualizacionesDetalle = new Set(detalleActualizaciones.map((a) => a?.dominio).filter(Boolean));

  const altasHoy = detalleAltas.filter((a) => a?.alta === hoy || a?.fecha === hoy).length;
  if (altasHoy > MAX_ALTAS_DIA) {
    motivos.push(`hay ${altasHoy} altas de hoy; el máximo es ${MAX_ALTAS_DIA}`);
  }

  const dominiosDetalleAltas = new Set(detalleAltas.map((a) => a?.dominio).filter(Boolean));
  for (const alta of cambios.altas) {
    if (!dominiosDetalleAltas.has(alta.dominio)) {
      motivos.push(`el alta de ${alta.dominio} no viene explicada en el detalle`);
    }
  }

  const bajasDetalle = new Map(detalleBajas.map((b) => [b?.dominio, b]));
  for (const baja of cambios.bajas) {
    const info = bajasDetalle.get(baja.dominio);
    if (!info) {
      motivos.push(`desaparece ${baja.dominio} sin aviso de baja en el detalle`);
      continue;
    }
    const fallos = Number(info.fallos ?? 0);
    const fechas = new Set(Array.isArray(info.fechas) ? info.fechas : []);
    if (fallos < 2 || fechas.size < 2) {
      motivos.push(`la baja de ${baja.dominio} no tiene dos comprobaciones seguidas en días distintos`);
    }
  }

  const cambiosDetalle = new Set(detalleCambios.map((c) => c?.dominio).filter(Boolean));
  const cambiosDetalleInfo = new Map(detalleCambios.map((c) => [c?.dominio, c]));
  const temas = propuesta.map((t) => ({ slug: t.slug, nombre: t.nombre }));
  const aprobacion = await cargarAprobacion(raiz);

  for (const alta of cambios.altas) {
    const r = validarHerramienta({ ...alta.herramienta, tema: alta.tema }, { temas, exigirCita: true, esNueva: true });
    motivos.push(...r.errores.map((e) => `${alta.dominio}: ${e}`));
    if (r.errores.length > 0) continue;
    if (/^Q\d+$/.test(String(alta.herramienta.wikidata ?? ''))) {
      // Ficha de Wikidata: no se abre la web de la herramienta. La fuente ya
      // se ha comprobado en validarHerramienta (página de Wikidata correcta).
      comprobacion.fichas_wikidata += 1;
      continue;
    }
    if (altaAprobadaPorSergio({ alta, ...aprobacion })) {
      // Sin Wikidata, pero revisada a mano por Claude (frase y cita) y con el
      // «Vale» de Sergio en La cocina. Tiene que coincidir al pie de la letra.
      comprobacion.aprobadas_sergio += 1;
      continue;
    }
    if (!puedeAbrirWeb) {
      motivos.push(`${alta.dominio}: ficha sin Wikidata; la revisa Claude a mano`);
      continue;
    }
    const abierto = await abrirWeb(alta.herramienta.fuente, pedirImpl);
    if (!abierto.ok) {
      motivos.push(`${alta.dominio}: no se ha podido abrir su web oficial (${abierto.motivo})`);
      continue;
    }
    if (pareceListaDeEspera(abierto.texto)) {
      motivos.push(`${alta.dominio}: la página habla de lista de espera`);
      continue;
    }
    const citas = validarCitaWeb(alta.herramienta.cita, { texto: abierto.texto });
    if (citas.length > 0) motivos.push(...citas.map((e) => `${alta.dominio}: ${e}`));
    else comprobacion.citas_comprobadas += 1;
    if (copiaDeFuente(alta.herramienta.frase, abierto.texto)) {
      motivos.push(`${alta.dominio}: la frase copia un trozo de la página; hay que escribirla con otras palabras`);
    }
  }

  for (const actualizacion of cambios.actualizaciones) {
    if (!actualizacionesDetalle.has(actualizacion.dominio)) {
      motivos.push(`la puesta al día de ${actualizacion.dominio} no viene explicada en el detalle`);
    }
    if (camposComparables(actualizacion.antes) !== camposComparables(actualizacion.despues)) {
      motivos.push(`la puesta al día de ${actualizacion.dominio} cambia algo más que la fecha de comprobación`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(actualizacion.despues.comprobado ?? ''))) {
      motivos.push(`${actualizacion.dominio}: la fecha de comprobación no es válida`);
    }
  }

  for (const cambio of cambios.cambios) {
    const h = cambio.despues;
    const fraseCambia = cambio.antes?.frase !== h.frase;

    // Wikidata lo edita cualquiera: un nombre nuevo solo se acepta si el
    // Despensero lo vio igual dos días seguidos. El detalle trae las fechas.
    if (String(cambio.antes?.nombre ?? '') !== String(h?.nombre ?? '')) {
      const info = cambiosDetalleInfo.get(cambio.dominio);
      const cn = info?.cambio_nombre;
      const fechas = Array.isArray(cn?.fechas) ? cn.fechas : [];
      const ordenadas = [...new Set(fechas)].sort();
      const dosDiasSeguidos = ordenadas.length >= 2 && diasEntre(ordenadas[0], ordenadas[1]) === 1;
      if (
        !cn ||
        cn.de !== cambio.antes?.nombre ||
        cn.a !== h?.nombre ||
        !dosDiasSeguidos
      ) {
        motivos.push(`${cambio.dominio}: el cambio de nombre de Wikidata no se ha repetido dos días seguidos`);
      }
    }

    const r = validarHerramienta(
      { ...h, tema: cambio.tema },
      { temas, exigirCita: true, esNueva: false, leniente: !fraseCambia },
    );
    motivos.push(...r.errores.map((e) => `${cambio.dominio}: ${e}`));
    if (r.errores.length > 0) continue;
    if (!cambiosDetalle.has(cambio.dominio) && fraseCambia) {
      motivos.push(`el cambio de ${cambio.dominio} no viene explicado en el detalle`);
    }
    if (/^Q\d+$/.test(String(h.wikidata ?? ''))) {
      // Ficha de Wikidata: no se abre la web ni se exige cita literal.
      comprobacion.fichas_wikidata += 1;
      continue;
    }
    if (!puedeAbrirWeb) {
      motivos.push(`${cambio.dominio}: cambio sin Wikidata; la revisa Claude a mano`);
      continue;
    }
    if (!h.cita) {
      motivos.push(`${cambio.dominio}: un cambio necesita cita nueva de qué hace`);
      continue;
    }
    const abierto = await abrirWeb(h.fuente, pedirImpl);
    if (!abierto.ok) {
      motivos.push(`${cambio.dominio}: no se ha podido abrir su web oficial (${abierto.motivo})`);
      continue;
    }
    const citas = validarCitaWeb(h.cita, { texto: abierto.texto });
    if (citas.length > 0) motivos.push(...citas.map((e) => `${cambio.dominio}: ${e}`));
    else comprobacion.citas_comprobadas += 1;
    if (copiaDeFuente(h.frase, abierto.texto)) {
      motivos.push(`${cambio.dominio}: la frase copia un trozo de la página; hay que escribirla con otras palabras`);
    }
  }

  const estado = motivos.length === 0 ? 'aprobado' : 'rechazado';
  const revision = {
    agente: 'revisor',
    version: 1,
    archivo: 'tematicas.json',
    hash: huella,
    revisado: new Date().toISOString(),
    fecha_dia: hoy,
    estado,
    motivos: [...new Set(motivos)],
    comprobacion,
    titulo: 'Por temática',
    fuente: null,
  };
  await escribirJson(rutaEstado, revision);
  return { ...revision, saltado: false, cambios };
}

export function avisosDeTematicas(resultado, fecha) {
  if (!resultado || resultado.estado === 'sin-propuesta') return [];
  const avisos = [];
  if (resultado.estado === 'aprobado') {
    avisos.push({
      fecha,
      nivel: 'info',
      texto: `Revisor: aprobada la propuesta de «Por temática» (${resultado.comprobacion?.altas ?? 0} altas, ${resultado.comprobacion?.cambios ?? 0} cambios, ${resultado.comprobacion?.bajas ?? 0} bajas, ${resultado.comprobacion?.actualizaciones ?? 0} fechas al día).`,
      slug: null,
      tipo: 'tematicas',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  } else {
    avisos.push({
      fecha,
      nivel: 'ojo',
      texto: `Revisor: rechazada la propuesta de «Por temática»: ${(resultado.motivos ?? []).slice(0, 2).join('; ')}`,
      slug: null,
      tipo: 'tematicas',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  }
  return avisos;
}
