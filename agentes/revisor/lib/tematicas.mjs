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
  dominio,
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

function esWikidata(url) {
  return /^https?:\/\/www\.wikidata\.org\/wiki\/Q\d+$/.test(String(url ?? '').trim());
}

function esFichaWikidata(herramienta) {
  const qid = String(herramienta?.wikidata ?? '').trim();
  return /^Q\d+$/.test(qid) && String(herramienta?.fuente ?? '').trim() === `https://www.wikidata.org/wiki/${qid}`;
}

function fuenteOficialValida(herramienta) {
  const fuente = String(herramienta?.fuente ?? '').trim();
  if (!/^https?:\/\//i.test(fuente)) return false;
  if (esWikidata(fuente)) return /^Q\d+$/.test(String(herramienta?.wikidata ?? ''));
  try {
    return !herramienta?.url || new URL(fuente).hostname === new URL(herramienta.url).hostname;
  } catch {
    return false;
  }
}

// Reparte los errores de la lista: los que llevan «tema[i]: …» se quedan en su
// herramienta y los demás (número de temáticas, slugs, duplicados…) bloquean
// solo lo que tocan. Los duplicados se asignan al dominio repetido.
export function repartirErroresLista(errores, propuesta) {
  const porDominio = new Map();
  const globales = [];
  for (const error of Array.isArray(errores) ? errores : []) {
    const texto = String(error ?? '');
    const conIndice = texto.match(/^([a-z0-9-]+)\[(\d+)\]:\s*(.+)$/);
    if (conIndice) {
      const tema = (Array.isArray(propuesta) ? propuesta : []).find((t) => String(t?.slug) === conIndice[1]);
      const herramienta = tema?.herramientas?.[Number(conIndice[2])];
      const d = dominio(herramienta?.url);
      if (d) {
        if (!porDominio.has(d)) porDominio.set(d, []);
        porDominio.get(d).push(conIndice[3]);
        continue;
      }
    }
    const repetida = texto.match(/^la herramienta (\S+) está repetida/);
    if (repetida) {
      const d = repetida[1];
      if (!porDominio.has(d)) porDominio.set(d, []);
      porDominio.get(d).push(texto);
      continue;
    }
    globales.push(texto);
  }
  return { porDominio, globales };
}

function conMotivos(veredicto, motivos) {
  const nuevos = (Array.isArray(motivos) ? motivos : []).filter(Boolean);
  if (nuevos.length === 0) return veredicto;
  veredicto.estado = 'rechazado';
  veredicto.motivos = [...new Set([...veredicto.motivos, ...nuevos])];
  return veredicto;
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
    return { ...anterior, saltado: true, hash: huella };
  }
  if (
    anterior?.hash === huella &&
    ['rechazado', 'parcial'].includes(anterior?.estado) &&
    anterior?.fecha_dia === hoy
  ) {
    return { ...anterior, saltado: true, hash: huella };
  }

  const actual = (await leerJson(rutaActual, null)) ?? [];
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

  const cambios = cambiosEntre(actual, propuesta);
  comprobacion.altas = cambios.altas.length;
  comprobacion.bajas = cambios.bajas.length;
  comprobacion.cambios = cambios.cambios.length;
  comprobacion.actualizaciones = cambios.actualizaciones.length;

  const erroresLista = validarListaTematicas(propuesta, { actual });
  const { porDominio: erroresPorDominio, globales: erroresGlobales } =
    repartirErroresLista(erroresLista, propuesta);
  const erroresDe = (d) => [
    ...erroresGlobales.map((e) => `la lista no es válida: ${e}`),
    ...(erroresPorDominio.get(d) ?? []),
  ];

  const detalleAltas = Array.isArray(detalle.altas) ? detalle.altas : [];
  const detalleBajas = Array.isArray(detalle.bajas) ? detalle.bajas : [];
  const detalleCambios = Array.isArray(detalle.cambios) ? detalle.cambios : [];
  const detalleActualizaciones = Array.isArray(detalle.actualizaciones) ? detalle.actualizaciones : [];
  const actualizacionesDetalle = new Set(detalleActualizaciones.map((a) => a?.dominio).filter(Boolean));

  const dominiosDetalleAltas = new Set(detalleAltas.map((a) => a?.dominio).filter(Boolean));
  const bajasDetalle = new Map(detalleBajas.map((b) => [b?.dominio, b]));
  const cambiosDetalle = new Set(detalleCambios.map((c) => c?.dominio).filter(Boolean));
  const cambiosDetalleInfo = new Map(detalleCambios.map((c) => [c?.dominio, c]));
  const temas = propuesta.map((t) => ({ slug: t.slug, nombre: t.nombre }));
  const aprobacion = await cargarAprobacion(raiz);

  const veredictos = { altas: [], bajas: [], cambios: [], actualizaciones: [] };
  let altasAprobadas = 0;

  for (const alta of cambios.altas) {
    const v = { dominio: alta.dominio, tema: alta.tema, estado: 'aprobado', motivos: [] };
    conMotivos(v, erroresDe(alta.dominio));
    if (!dominiosDetalleAltas.has(alta.dominio)) {
      conMotivos(v, [`el alta de ${alta.dominio} no viene explicada en el detalle`]);
    }
    if (v.estado === 'aprobado') {
      const r = validarHerramienta(
        { ...alta.herramienta, tema: alta.tema },
        { temas, exigirCita: true, esNueva: true },
      );
      conMotivos(v, r.errores);
    }
    if (v.estado === 'aprobado') {
      if (esFichaWikidata(alta.herramienta)) {
        // Ficha de Wikidata: no se abre la web de la herramienta. La fuente ya
        // se ha comprobado en validarHerramienta (página de Wikidata correcta).
        comprobacion.fichas_wikidata += 1;
      } else if (altaAprobadaPorSergio({ alta, ...aprobacion })) {
        // Sin Wikidata, pero revisada a mano por Claude (frase y cita) y con el
        // «Vale» de Sergio en La cocina. Tiene que coincidir al pie de la letra.
        comprobacion.aprobadas_sergio += 1;
      } else if (!puedeAbrirWeb) {
        conMotivos(v, ['no se puede comprobar su web oficial; la revisa Claude a mano']);
      } else {
        const abierto = await abrirWeb(alta.herramienta.fuente, pedirImpl);
        if (!abierto.ok) {
          conMotivos(v, [`no se ha podido abrir su web oficial (${abierto.motivo})`]);
        } else if (pareceListaDeEspera(abierto.texto)) {
          conMotivos(v, ['la página habla de lista de espera']);
        } else {
          const citas = validarCitaWeb(alta.herramienta.cita, { texto: abierto.texto });
          if (citas.length > 0) conMotivos(v, citas);
          else comprobacion.citas_comprobadas += 1;
          if (copiaDeFuente(alta.herramienta.frase, abierto.texto)) {
            conMotivos(v, ['la frase copia un trozo de la página; hay que escribirla con otras palabras']);
          }
        }
      }
    }
    if (v.estado === 'aprobado') {
      if (altasAprobadas >= MAX_ALTAS_DIA) {
        conMotivos(v, [`hay más de ${MAX_ALTAS_DIA} altas al día`]);
      } else {
        altasAprobadas += 1;
      }
    }
    veredictos.altas.push(v);
  }

  for (const baja of cambios.bajas) {
    const v = { dominio: baja.dominio, tema: baja.tema, estado: 'aprobado', motivos: [] };
    conMotivos(v, erroresDe(baja.dominio));
    const info = bajasDetalle.get(baja.dominio);
    if (!info) {
      conMotivos(v, [`desaparece ${baja.dominio} sin aviso de baja en el detalle`]);
    } else {
      const fallos = Number(info.fallos ?? 0);
      const fechas = new Set(Array.isArray(info.fechas) ? info.fechas : []);
      if (fallos < 2 || fechas.size < 2) {
        conMotivos(v, ['la baja no tiene dos comprobaciones seguidas en días distintos']);
      }
    }
    veredictos.bajas.push(v);
  }

  for (const actualizacion of cambios.actualizaciones) {
    const v = { dominio: actualizacion.dominio, tema: actualizacion.tema, estado: 'aprobado', motivos: [] };
    conMotivos(v, erroresDe(actualizacion.dominio));
    if (!actualizacionesDetalle.has(actualizacion.dominio)) {
      conMotivos(v, ['la puesta al día no viene explicada en el detalle']);
    }
    if (camposComparables(actualizacion.antes) !== camposComparables(actualizacion.despues)) {
      conMotivos(v, ['la puesta al día cambia algo más que la fecha de comprobación']);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(actualizacion.despues.comprobado ?? ''))) {
      conMotivos(v, ['la fecha de comprobación no es válida']);
    }
    veredictos.actualizaciones.push(v);
  }

  for (const cambio of cambios.cambios) {
    const antes = cambio.antes ?? {};
    const h = cambio.despues ?? {};
    const v = {
      dominio: cambio.dominio,
      tema_anterior: cambio.tema_anterior,
      tema: cambio.tema,
      estado: 'aprobado',
      motivos: [],
    };
    conMotivos(v, erroresDe(cambio.dominio));
    const fraseCambia = antes.frase !== h.frase;

    if (antes.revisado_a_mano) {
      conMotivos(v, ['la herramienta está revisada a mano; solo se puede poner al día comprobado']);
    }

    // Nunca se borran datos buenos: una cita que ya estaba o una fuente
    // oficial válida no se sustituyen sin más.
    if (antes.cita && !h.cita) {
      conMotivos(v, ['el cambio quita una cita literal que ya estaba']);
    }
    if (
      fuenteOficialValida(antes) &&
      !esWikidata(antes.fuente) &&
      esWikidata(h.fuente) &&
      h.fuente !== antes.fuente
    ) {
      conMotivos(v, ['el cambio sustituye la fuente oficial por Wikidata; solo hay que añadir wikidata']);
    }

    // Wikidata lo edita cualquiera: un nombre nuevo solo se acepta si el
    // Despensero lo vio igual dos días seguidos. El detalle trae las fechas.
    if (v.estado === 'aprobado' && String(antes.nombre ?? '') !== String(h.nombre ?? '')) {
      const info = cambiosDetalleInfo.get(cambio.dominio);
      const cn = info?.cambio_nombre;
      const fechas = Array.isArray(cn?.fechas) ? cn.fechas : [];
      const ordenadas = [...new Set(fechas)].sort();
      const dosDiasSeguidos = ordenadas.length >= 2 && diasEntre(ordenadas[0], ordenadas[1]) === 1;
      if (
        !cn ||
        cn.de !== antes.nombre ||
        cn.a !== h.nombre ||
        !dosDiasSeguidos
      ) {
        conMotivos(v, ['el cambio de nombre de Wikidata no se ha repetido dos días seguidos']);
      }
    }

    if (v.estado === 'aprobado') {
      const r = validarHerramienta(
        { ...h, tema: cambio.tema },
        { temas, exigirCita: true, esNueva: false, leniente: !fraseCambia },
      );
      conMotivos(v, r.errores);
    }

    const soloAnnadeWikidata =
      Boolean(h.wikidata) &&
      !antes.wikidata &&
      !fraseCambia &&
      String(antes.fuente ?? '') === String(h.fuente ?? '') &&
      String(antes.cita ?? '') === String(h.cita ?? '');

    if (v.estado === 'aprobado') {
      if (!cambiosDetalle.has(cambio.dominio) && fraseCambia) {
        conMotivos(v, ['el cambio no viene explicado en el detalle']);
      } else if (esFichaWikidata(h) || soloAnnadeWikidata) {
        // Ficha de Wikidata, o solo se añade `wikidata` sin tocar frase,
        // fuente ni cita: no hace falta abrir la web.
        comprobacion.fichas_wikidata += 1;
      } else if (!puedeAbrirWeb) {
        conMotivos(v, ['cambio sin fuente de Wikidata; la revisa Claude a mano']);
      } else if (!h.cita) {
        conMotivos(v, ['un cambio necesita cita nueva de qué hace']);
      } else {
        const abierto = await abrirWeb(h.fuente, pedirImpl);
        if (!abierto.ok) {
          conMotivos(v, [`no se ha podido abrir su web oficial (${abierto.motivo})`]);
        } else {
          const citas = validarCitaWeb(h.cita, { texto: abierto.texto });
          if (citas.length > 0) conMotivos(v, citas);
          else comprobacion.citas_comprobadas += 1;
          if (copiaDeFuente(h.frase, abierto.texto)) {
            conMotivos(v, ['la frase copia un trozo de la página; hay que escribirla con otras palabras']);
          }
        }
      }
    }
    veredictos.cambios.push(v);
  }

  const todos = [
    ...veredictos.altas,
    ...veredictos.bajas,
    ...veredictos.cambios,
    ...veredictos.actualizaciones,
  ];
  const aprobadas = {
    altas: veredictos.altas.filter((v) => v.estado === 'aprobado').map((v) => v.dominio),
    bajas: veredictos.bajas.filter((v) => v.estado === 'aprobado').map((v) => v.dominio),
    cambios: veredictos.cambios.filter((v) => v.estado === 'aprobado').map((v) => v.dominio),
    actualizaciones: veredictos.actualizaciones.filter((v) => v.estado === 'aprobado').map((v) => v.dominio),
  };
  const totalAprobadas = todos.filter((v) => v.estado === 'aprobado').length;
  const totalRechazadas = todos.filter((v) => v.estado === 'rechazado').length;
  comprobacion.aprobadas = totalAprobadas;
  comprobacion.rechazadas = totalRechazadas;

  const motivos = [...new Set([
    ...erroresGlobales,
    ...todos.flatMap((v) => v.motivos.map((m) => `${v.dominio}: ${m}`)),
  ])];
  const estado = totalRechazadas === 0 && erroresGlobales.length === 0
    ? 'aprobado'
    : totalAprobadas === 0
      ? 'rechazado'
      : 'parcial';

  // «Ojo» si hay altas rechazadas dos días seguidos.
  const altasRechazadasHoy = veredictos.altas.filter((v) => v.estado === 'rechazado').length;
  const fechasPrevias = Array.isArray(anterior?.altas_rechazadas_fechas)
    ? anterior.altas_rechazadas_fechas
    : [];
  const altasRechazadasFechas = altasRechazadasHoy > 0
    ? [...new Set([...fechasPrevias, hoy])].slice(-10).sort()
    : [];
  let diasAltasRechazadas = 0;
  if (altasRechazadasFechas.length > 0) {
    diasAltasRechazadas = 1;
    for (let i = altasRechazadasFechas.length - 1; i > 0; i -= 1) {
      if (diasEntre(altasRechazadasFechas[i - 1], altasRechazadasFechas[i]) === 1) diasAltasRechazadas += 1;
      else break;
    }
  }

  const revision = {
    agente: 'revisor',
    version: 2,
    archivo: 'tematicas.json',
    hash: huella,
    revisado: new Date().toISOString(),
    fecha_dia: hoy,
    estado,
    motivos,
    comprobacion,
    veredictos,
    aprobadas,
    altas_rechazadas_fechas: altasRechazadasFechas,
    dias_altas_rechazadas: diasAltasRechazadas,
    titulo: 'Por temática',
    fuente: null,
  };
  await escribirJson(rutaEstado, revision);
  return { ...revision, saltado: false, cambios };
}

export function contarVeredictos(resultado) {
  const v = resultado?.veredictos;
  if (!v) return { aprobadas: 0, rechazadas: 0 };
  const todos = [
    ...(Array.isArray(v.altas) ? v.altas : []),
    ...(Array.isArray(v.bajas) ? v.bajas : []),
    ...(Array.isArray(v.cambios) ? v.cambios : []),
    ...(Array.isArray(v.actualizaciones) ? v.actualizaciones : []),
  ];
  return {
    aprobadas: todos.filter((x) => x?.estado === 'aprobado').length,
    rechazadas: todos.filter((x) => x?.estado === 'rechazado').length,
  };
}

export function avisosDeTematicas(resultado, fecha) {
  if (!resultado || resultado.estado === 'sin-propuesta') return [];
  const avisos = [];
  if (resultado.estado === 'aprobado' || resultado.estado === 'parcial') {
    const cuenta = contarVeredictos(resultado);
    const resumen = `${cuenta.aprobadas} ${cuenta.aprobadas === 1 ? 'herramienta aprobada' : 'herramientas aprobadas'} y ${cuenta.rechazadas} ${cuenta.rechazadas === 1 ? 'rechazada' : 'rechazadas'}`;
    avisos.push({
      fecha,
      nivel: 'info',
      texto: resultado.estado === 'aprobado'
        ? `Revisor: aprobada la propuesta de «Por temática» (${resumen}; ${resultado.comprobacion?.altas ?? 0} altas, ${resultado.comprobacion?.cambios ?? 0} cambios, ${resultado.comprobacion?.bajas ?? 0} bajas, ${resultado.comprobacion?.actualizaciones ?? 0} fechas al día).`
        : `Revisor: aprobada en parte la propuesta de «Por temática» (${resumen}). Lo rechazado se queda como estaba.`,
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
