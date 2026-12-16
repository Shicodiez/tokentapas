// Hoja mensual del Analista (bloque 5, 16 dic 2026). Resume el mes anterior
// completo con los datos que existan; lo que no exista va a null y la frase lo
// dice. Nunca mide quién vuelve (eso pediría aviso de cookies).

import { leerJson, escribirJson, fechaHoraMadrid } from './comun.mjs';
import { buscarEnWeb } from './temas.mjs';
import { DIAS_RETRASO_GOOGLE } from './searchconsole.mjs';

export function formatoNumero(n) {
  return new Intl.NumberFormat('es-ES').format(Number(n ?? 0));
}

export function rangoMesAnterior(hoy) {
  const [anio, mes] = String(hoy).slice(0, 7).split('-').map(Number);
  if (!anio || !mes) throw new Error(`fecha no válida: ${hoy}`);
  const inicioActual = new Date(Date.UTC(anio, mes - 1, 1));
  const finAnterior = new Date(inicioActual.getTime() - 86400000);
  const inicioAnterior = new Date(Date.UTC(finAnterior.getUTCFullYear(), finAnterior.getUTCMonth(), 1));
  const finPrevio = new Date(inicioAnterior.getTime() - 86400000);
  const inicioPrevio = new Date(Date.UTC(finPrevio.getUTCFullYear(), finPrevio.getUTCMonth(), 1));
  const iso = (d) => d.toISOString().slice(0, 10);
  const claveMes = (d) => d.toISOString().slice(0, 7);
  return {
    mes: claveMes(finAnterior),
    desde: iso(inicioAnterior),
    hasta: iso(finAnterior),
    mes_anterior: claveMes(finPrevio),
    anterior_desde: iso(inicioPrevio),
    anterior_hasta: iso(finPrevio),
  };
}

export function ideasGuias({ searchConsole, contenidoWeb, max = 50 }) {
  if (!searchConsole || searchConsole.estado !== 'ok' || !Array.isArray(searchConsole.consultas)) return null;
  const ideas = [];
  for (const c of searchConsole.consultas) {
    if (!(c?.impresiones > 0)) continue;
    const encontrado = buscarEnWeb(c.consulta, contenidoWeb ?? [], 1);
    if (encontrado.length > 0) continue;
    ideas.push({ busqueda: c.consulta, impresiones: c.impresiones, clics: c.clics });
  }
  ideas.sort((a, b) => b.impresiones - a.impresiones || b.clics - a.clics || a.busqueda.localeCompare(b.busqueda));
  return ideas.slice(0, max);
}

function fraseVisitas(visitas) {
  if (!visitas) return 'Han subido o bajado las visitas: no se sabe, porque este mes no hay datos de visitas.';
  const { total, anterior, diferencia, porcentaje } = visitas;
  if (anterior === null || anterior === undefined) {
    return `Este mes ha habido ${formatoNumero(total)} visitas; del mes anterior no hay datos para comparar.`;
  }
  if (diferencia > 0) {
    if (porcentaje === null || porcentaje === undefined) {
      return `Han subido las visitas: ${formatoNumero(total)} este mes frente a ${formatoNumero(anterior)} el mes anterior.`;
    }
    return `Han subido las visitas un ${String(porcentaje).replace('.', ',')} %: ${formatoNumero(total)} este mes frente a ${formatoNumero(anterior)} el mes anterior.`;
  }
  if (diferencia < 0) {
    if (porcentaje === null || porcentaje === undefined) {
      return `Han bajado las visitas: ${formatoNumero(total)} este mes frente a ${formatoNumero(anterior)} el mes anterior.`;
    }
    return `Han bajado las visitas un ${String(Math.abs(porcentaje)).replace('.', ',')} %: ${formatoNumero(total)} este mes frente a ${formatoNumero(anterior)} el mes anterior.`;
  }
  return `Las visitas se han quedado igual: ${formatoNumero(total)} este mes y ${formatoNumero(anterior)} el mes anterior.`;
}

function fraseLoQueTraeGente({ visitas, paginas, searchConsole }) {
  const topPagina = Array.isArray(paginas) ? paginas[0] : null;
  if (topPagina) {
    return `Lo que más trae gente es ${topPagina.ruta}, con ${formatoNumero(topPagina.visitas)} visitas.`;
  }
  const topBusqueda = searchConsole?.estado === 'ok' ? searchConsole.consultas?.[0] : null;
  if (topBusqueda) {
    return `Lo que más trae gente es la búsqueda «${topBusqueda.consulta}», con ${formatoNumero(topBusqueda.impresiones)} impresiones en Google (este mes no hay datos de visitas).`;
  }
  return 'Lo que más trae gente es... no lo sabemos: este mes no hay datos de visitas ni de Google.';
}

function fraseYoMiraria({ ideas, searchConsole }) {
  if (Array.isArray(ideas) && ideas.length > 0) {
    const idea = ideas[0];
    return `Yo miraría «${idea.busqueda}»: tiene ${formatoNumero(idea.impresiones)} impresiones en Google y no lo contesta ninguna guía, clase ni ficha.`;
  }
  if (searchConsole?.estado === 'ok') {
    return 'Yo miraría las búsquedas que más impresiones tienen y que ya contestamos, para ver si se pueden mejorar.';
  }
  return 'Yo miraría las búsquedas con más impresiones, pero este mes no hay datos de Google.';
}

export function construirHojaMensual({
  hoy,
  cfActual = null,
  cfAnterior = null,
  searchConsole = null,
  guias = [],
  contenidoWeb = [],
  generado = null,
}) {
  const rango = rangoMesAnterior(hoy);
  const visitas = cfActual
    ? {
        total: cfActual.visitas,
        anterior: cfAnterior?.visitas ?? null,
        diferencia: cfAnterior ? cfActual.visitas - cfAnterior.visitas : null,
        porcentaje:
          cfAnterior && cfAnterior.visitas > 0
            ? Math.round(((cfActual.visitas - cfAnterior.visitas) / cfAnterior.visitas) * 1000) / 10
            : null,
      }
    : null;
  const paginas = cfActual ? (cfActual.paginas ?? []).slice(0, 10) : null;
  const origenes = cfActual ? (cfActual.referentes ?? []).slice(0, 10) : null;

  const scOk = searchConsole?.estado === 'ok';
  const ideas = scOk ? ideasGuias({ searchConsole, contenidoWeb }) : null;
  const sc = scOk
    ? {
        estado: 'ok',
        por_idioma: searchConsole.por_idioma ?? null,
        paginas:
          Array.isArray(searchConsole.paginas)
            ? searchConsole.paginas
                .slice()
                .sort((a, b) => b.impresiones - a.impresiones || b.clics - a.clics)
                .slice(0, 10)
                .map((p) => ({ url: p.url, ruta: p.ruta, clics: p.clics, impresiones: p.impresiones }))
            : null,
        busquedas:
          Array.isArray(searchConsole.consultas)
            ? searchConsole.consultas.slice(0, 20).map((c) => ({ consulta: c.consulta, clics: c.clics, impresiones: c.impresiones }))
            : null,
      }
    : {
        estado: searchConsole?.estado ?? 'sin-datos',
        por_idioma: null,
        paginas: null,
        busquedas: null,
      };

  const guiasPublicadas = (Array.isArray(guias) ? guias : [])
    .filter((g) => typeof g?.publicado === 'string' && g.publicado.startsWith(rango.mes))
    .map((g) => ({ slug: g.slug, titulo: g.titulo, publicado: g.publicado }))
    .sort((a, b) => a.publicado.localeCompare(b.publicado) || a.slug.localeCompare(b.slug));

  return {
    mes: rango.mes,
    periodo: { desde: rango.desde, hasta: rango.hasta, mes_anterior: rango.mes_anterior },
    visitas,
    paginas,
    origenes,
    search_console: sc,
    guias_publicadas: guiasPublicadas,
    ideas_guias: ideas,
    frases: [
      fraseVisitas(visitas),
      fraseLoQueTraeGente({ visitas, paginas, searchConsole }),
      fraseYoMiraria({ ideas, searchConsole }),
    ],
    generado: generado ?? fechaHoraMadrid(),
  };
}

export async function leerMensual(ruta) {
  const doc = await leerJson(ruta, null);
  if (!doc || !Array.isArray(doc.meses)) return { version: 1, actualizado: null, meses: [] };
  return doc;
}

export async function mesPendiente({ ruta, hoy }) {
  const rango = rangoMesAnterior(hoy);
  const doc = await leerMensual(ruta);
  const hojaActual = doc.meses.find((m) => m?.mes === rango.mes) ?? null;
  // Los tres primeros días del mes Google aún no tiene cerrado el anterior:
  // se espera al lunes siguiente. Y si la hoja salió sin visitas porque falló
  // la lectura, se vuelve a intentar.
  const cerrado = Number(String(hoy).slice(8, 10)) > DIAS_RETRASO_GOOGLE;
  const incompleta = Boolean(hojaActual) && hojaActual.visitas === null;
  return { ...rango, pendiente: cerrado && (!hojaActual || incompleta), hojaActual };
}

export async function guardarHojaMensual({ ruta, hoja, maxMeses = 12 }) {
  const doc = await leerMensual(ruta);
  const meses = [...doc.meses.filter((m) => m?.mes !== hoja.mes), hoja]
    .sort((a, b) => String(a.mes).localeCompare(String(b.mes)))
    .slice(-maxMeses);
  const nuevo = {
    version: 1,
    actualizado: hoja.generado ?? fechaHoraMadrid(),
    meses,
  };
  await escribirJson(ruta, nuevo);
  return nuevo;
}
