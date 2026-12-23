import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  corto,
  escribirJson,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  mezclarAvisos,
  proximoLunes,
  sumarDias,
} from './lib/comun.mjs';
import { agregar, consultar, elegirSitio, listarSitios } from './lib/cloudflare.mjs';
import { revisarSeo } from './lib/seo.mjs';
import { escribirPropuestas } from './lib/propuestas.mjs';
import {
  CITA_GOOGLE_TRENDS,
  URL_GOOGLE_TRENDS,
  leerResumenTendencias,
} from './lib/tendencias.mjs';
import { CITA_WIKIMEDIA, URL_WIKIMEDIA, leerWikipedia } from './lib/wikipedia.mjs';
import { combinarTemas, leerContenidoWeb } from './lib/temas.mjs';
import {
  SITIO_SEARCH_CONSOLE,
  idiomasDeProyecto,
  obtenerSearchConsole28,
  obtenerSearchConsoleMes,
} from './lib/searchconsole.mjs';
import { construirHojaMensual, guardarHojaMensual, mesPendiente } from './lib/mensual.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const FICHERO_ANALISTA = path.join(RAIZ, 'control', 'analista.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_MENSUAL = path.join(RAIZ, 'control', 'mensual.json');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'analista.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const SITIO_SC = process.env.SEARCH_CONSOLE_SITE || SITIO_SEARCH_CONSOLE;
const WIKI_CONFIG = path.join(RAIZ, 'agentes', 'analista', 'tendencias', 'wikipedia.json');

const SITIO = (process.env.ANALISTA_SITIO ?? 'https://tokentapas.com').replace(/\/+$/, '');
const HOST = (() => {
  try {
    return new URL(SITIO).hostname;
  } catch {
    return 'tokentapas.com';
  }
})();
const SIN_RED = /^(1|true|si|sí)$/i.test(String(process.env.ANALISTA_SIN_RED ?? '').trim());

function registroBase(hoy) {
  return {
    agente: 'analista',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: process.env.GITHUB_ACTIONS ? 'programado (semanal)' : 'local',
    estado: 'ok',
    aviso: null,
    propuestas: 0,
    visitas: null,
    tendencias: 0,
    resumen: '',
    duracion_seg: 0,
  };
}

function fuentes() {
  return [
    {
      nombre: 'Google Trends',
      url: URL_GOOGLE_TRENDS,
      cita: CITA_GOOGLE_TRENDS,
    },
    {
      nombre: 'Wikimedia',
      url: URL_WIKIMEDIA,
      cita: CITA_WIKIMEDIA,
      licencia: 'CC0',
    },
  ];
}

async function actualizarControl(resumen, estado, avisosNuevos = []) {
  let lista = [];
  try {
    const crudo = await leerJson(FICHERO_CONTROL, []);
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }

  const fila = {
    id: 'analista',
    nombre: 'Analista',
    que: 'Cada lunes lee las visitas, el SEO y las tendencias de IA (Google Trends y Wikipedia), y propone temas para guías y escuela. Solo escribe propuestas para Sergio; nunca cambia nada.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximoLunes(9),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'analista');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }

  await escribirJson(FICHERO_CONTROL, lista);
}

async function leerGuiasFondo() {
  try {
    const dir = path.join(RAIZ, 'data', 'guias-fondo');
    const ficheros = (await readdir(dir)).filter((f) => f.endsWith('.json'));
    const guias = [];
    for (const f of ficheros) {
      const g = await leerJson(path.join(dir, f), null);
      if (g?.slug && g?.publicado) guias.push({ slug: g.slug, titulo: g.titulo ?? '', publicado: g.publicado });
    }
    return guias;
  } catch {
    return [];
  }
}

async function leerTemas({ hoy, contenidoWeb }) {
  let tendencias;
  try {
    tendencias = await leerResumenTendencias({ raiz: RAIZ, hoy, dias: 7 });
  } catch (error) {
    tendencias = {
      ok: false,
      motivo: `Google Trends ha fallado: ${corto(error.message, 200)}`,
      terminos: [],
    };
  }

  let wikipedia;
  if (SIN_RED) {
    wikipedia = {
      ok: false,
      motivo: 'lectura de Wikipedia saltada (ANALISTA_SIN_RED)',
      temas: [],
      subidas: [],
      bajadas: [],
    };
  } else {
    const config = await leerJson(WIKI_CONFIG, null);
    if (!config) {
      wikipedia = {
        ok: false,
        motivo: 'falta agentes/analista/tendencias/wikipedia.json',
        temas: [],
        subidas: [],
        bajadas: [],
      };
    } else {
      try {
        wikipedia = await leerWikipedia({ config, hoy, log: console.log });
      } catch (error) {
        wikipedia = {
          ok: false,
          motivo: `Wikipedia ha fallado: ${corto(error.message, 200)}`,
          temas: [],
          subidas: [],
          bajadas: [],
        };
      }
    }
  }

  const temas = combinarTemas({
    tendencias: tendencias.terminos,
    wikipedia,
    contenidoWeb,
  });

  return { tendencias, wikipedia, temas };
}

async function main() {
  const arranque = Date.now();
  const hoy = hoyMadrid();

  if (await existe(FICHERO_PARADA)) {
    console.log('[analista] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const contenidoWeb = await leerContenidoWeb({ raiz: RAIZ });
  const { wikipedia, temas } = await leerTemas({ hoy, contenidoWeb });

  const token = String(process.env.CF_API_TOKEN ?? '').trim();
  const account = String(process.env.CF_ACCOUNT_ID ?? '').trim();
  const sinClaves = !token || !account;

  let cf = null;
  let cfError = null;
  let detalle = null;
  let cfSiteTag = null;

  if (!sinClaves) {
    try {
      // El 7 dic el secreto CF_SITE_TAG no era la etiqueta del sitio y salían 0 visitas
      // (Cloudflare tenía 58). Por eso SIEMPRE se mira la lista de sitios: el secreto solo
      // vale si coincide con la etiqueta (o con el token del contador) de un sitio de la cuenta.
      // El token de Cloudflare puede no tener permiso para listar sitios (403, visto el 7 dic):
      // entonces se usa el secreto CF_SITE_TAG tal cual.
      const pedido = String(process.env.CF_SITE_TAG ?? '').trim();
      let sitios = null;
      try {
        sitios = await listarSitios({ token, account });
      } catch (error) {
        if (!pedido) throw error;
        console.log(`[analista] No se puede listar sitios (${corto(error.message, 120)}); se usa CF_SITE_TAG.`);
      }
      let siteTag = pedido;
      if (sitios) {
        detalle = { sitios: sitios.map((s) => s?.host ?? s?.site_tag ?? null).filter(Boolean).slice(0, 20) };
        const porSecreto = pedido
          ? sitios.find((s) => s?.site_tag === pedido || s?.site_token === pedido)
          : null;
        // Claude (9 dic): el sitio de Web Analytics se dio de alta con tokentapas.pages.dev; tras conectar
        // el dominio se busca primero el dominio propio y, si no está, la dirección de Pages.
        const sitio = porSecreto ?? elegirSitio(sitios, HOST) ?? elegirSitio(sitios, 'tokentapas.pages.dev');
        if (!sitio) {
          throw new Error(`No encuentro el sitio ${HOST} en Cloudflare Web Analytics.`);
        }
        if (pedido && !porSecreto) {
          console.log('[analista] CF_SITE_TAG no es ningún sitio de la cuenta: se usa el sitio de la web.');
        }
        siteTag = String(sitio.site_tag ?? '').trim();
      }
      if (!siteTag) throw new Error('El sitio de Cloudflare no tiene identificador (site tag).');
      cfSiteTag = siteTag;

      const hasta = sumarDias(hoy, -1);
      const desde = sumarDias(hasta, -6);
      const anteriorHasta = sumarDias(desde, -1);
      const anteriorDesde = sumarDias(anteriorHasta, -6);

      const filasActual = await consultar({ token, account, siteTag, desde, hasta });
      const filasAnterior = await consultar({ token, account, siteTag, desde: anteriorDesde, hasta: anteriorHasta });
      const actual = agregar(filasActual);
      const anterior = agregar(filasAnterior);
      const diferencia = actual.visitas - anterior.visitas;
      const porcentaje = anterior.visitas > 0
        ? Math.round((diferencia / anterior.visitas) * 1000) / 10
        : null;

      cf = {
        periodo: { desde, hasta, anterior_desde: anteriorDesde, anterior_hasta: anteriorHasta },
        actual,
        anterior,
        diferencia,
        porcentaje,
      };
    } catch (error) {
      cfError = error.message;
    }
  }

  const tokenSC = String(process.env.SEARCH_CONSOLE_ACCESS_TOKEN ?? '').trim();
  const idiomas = idiomasDeProyecto(RAIZ);
  let sc;
  if (SIN_RED) {
    sc = { estado: 'sin-datos' };
  } else if (!tokenSC) {
    sc = { estado: 'sin-acceso' };
  } else {
    try {
      sc = await obtenerSearchConsole28({ token: tokenSC, sitio: SITIO_SC, hoy, idiomas });
    } catch (error) {
      sc = { estado: 'sin-datos', motivo: corto(error.message, 200) };
    }
  }
  if (!sc || !sc.estado) sc = { estado: 'sin-datos' };
  const searchConsolePublico = sc.estado === 'ok' ? sc : { estado: sc.estado };

  let hojaMensualNueva = null;
  try {
    const pendiente = await mesPendiente({ ruta: FICHERO_MENSUAL, hoy });
    if (pendiente.pendiente) {
      let cfMes = null;
      let cfMesAnterior = null;
      if (!sinClaves && cfSiteTag) {
        try {
          const filasMes = await consultar({
            token,
            account,
            siteTag: cfSiteTag,
            desde: pendiente.desde,
            hasta: pendiente.hasta,
          });
          const filasPrevias = await consultar({
            token,
            account,
            siteTag: cfSiteTag,
            desde: pendiente.anterior_desde,
            hasta: pendiente.anterior_hasta,
          });
          cfMes = agregar(filasMes);
          cfMesAnterior = agregar(filasPrevias);
        } catch (error) {
          console.log(`[analista] No se han podido leer las visitas del mes anterior: ${corto(error.message, 160)}`);
        }
      }
      let scMes = tokenSC && !SIN_RED ? null : { estado: tokenSC ? 'sin-datos' : 'sin-acceso' };
      if (!scMes) {
        try {
          scMes = await obtenerSearchConsoleMes({
            token: tokenSC,
            sitio: SITIO_SC,
            desde: pendiente.desde,
            hasta: pendiente.hasta,
            idiomas,
          });
        } catch (error) {
          scMes = { estado: 'sin-datos' };
          console.log(`[analista] No se ha podido leer Search Console del mes: ${corto(error.message, 160)}`);
        }
      }
      const guiasMes = await leerGuiasFondo();
      hojaMensualNueva = construirHojaMensual({
        hoy,
        cfActual: cfMes,
        cfAnterior: cfMesAnterior,
        searchConsole: scMes,
        guias: guiasMes,
        contenidoWeb,
        generado: fechaHoraMadrid(),
      });
      await guardarHojaMensual({ ruta: FICHERO_MENSUAL, hoja: hojaMensualNueva });
      console.log(`[analista] Hoja mensual de ${hojaMensualNueva.mes} guardada.`);
    }
  } catch (error) {
    console.log(`[analista] No se ha podido escribir la hoja mensual: ${corto(error.message, 200)}`);
  }

  let seo = null;
  if (!SIN_RED) {
    try {
      seo = await revisarSeo({
        base: SITIO,
        dist: path.join(RAIZ, 'dist'),
        tokenGoogle: tokenSC,
        sitioGoogle: SITIO_SC,
      });
    } catch (error) {
      seo = {
        ok: false,
        problemas: [`no se ha podido revisar la web publicada: ${corto(error.message, 200)}`],
        paginas: [],
        enlaces: { revisados: 0, rotos: [] },
        sitemap: null,
        robots: null,
      };
    }
  }

  const datos = {
    periodo: cf?.periodo ?? null,
    numero_de_propuestas: 4,
    propuestas_min: 3,
    propuestas_max: 5,
    visitas: cf
      ? {
          total: cf.actual.visitas,
          anterior: cf.anterior.visitas,
          diferencia: cf.diferencia,
          porcentaje: cf.porcentaje,
          por_dia: cf.actual.por_dia,
        }
      : null,
    paginas: cf?.actual.paginas ?? [],
    referentes: cf?.actual.referentes ?? [],
    por_red: cf?.actual.por_red ?? [],
    seo: seo
      ? {
          ok: seo.ok,
          problemas: seo.problemas ?? [],
          paginas_con_problemas: (seo.paginas ?? []).filter((p) => (p.problemas ?? []).length > 0).length,
          enlaces_rotos: (seo.enlaces?.rotos ?? []).length,
          sitemap: seo.sitemap ? { urls: seo.sitemap.urls, rotas: (seo.sitemap.rotas ?? []).length } : null,
          robots_ok: seo.robots?.ok ?? null,
          google: seo.google ?? null,
        }
      : null,
    tendencias: temas,
    wikipedia: {
      subidas: (wikipedia.subidas ?? []).slice(0, 10),
      bajadas: (wikipedia.bajadas ?? []).slice(0, 10),
    },
    search_console: searchConsolePublico,
    fuentes: fuentes().map(({ nombre, cita }) => ({ nombre, cita })),
  };

  let propuestas = { ok: true, propuestas: [], descartadas: [] };
  if (cf) {
    propuestas = await escribirPropuestas({ datos });
  }

  let estado;
  let aviso = null;
  let estadoControl = 'ok';

  if (sinClaves) {
    estado = 'sin-claves';
    aviso = 'Falta la clave de Cloudflare (CF_API_TOKEN y CF_ACCOUNT_ID).';
  } else if (cfError) {
    estado = 'error';
    aviso = `No se han podido leer las visitas: ${corto(cfError, 300)}`;
    estadoControl = 'fallo';
  } else if (!propuestas.ok) {
    estado = 'fallo';
    aviso = `No se han podido escribir propuestas: ${propuestas.motivo}`;
    estadoControl = 'fallo';
  } else {
    estado = 'ok';
  }

  const salida = {
    fecha: hoy,
    estado,
    aviso,
    periodo: cf?.periodo ?? null,
    visitas: cf
      ? {
          total: cf.actual.visitas,
          anterior: cf.anterior.visitas,
          diferencia: cf.diferencia,
          porcentaje: cf.porcentaje,
          por_dia: cf.actual.por_dia,
        }
      : null,
    paginas: cf?.actual.paginas ?? [],
    referentes: cf?.actual.referentes ?? [],
    por_red: cf?.actual.por_red ?? [],
    seo: seo
      ? {
          ok: seo.ok,
          problemas: seo.problemas,
          paginas: seo.paginas,
          enlaces: seo.enlaces,
          sitemap: seo.sitemap,
          robots: seo.robots,
          puerta: seo.puerta ?? null,
          google: seo.google ?? null,
        }
      : null,
    search_console: searchConsolePublico,
    propuestas: propuestas.propuestas,
    tendencias: temas.map((tema) => ({
      tema: tema.tema,
      dias: tema.dias,
      paises: tema.paises,
      fuente: tema.fuente,
      ...(tema.ya_en_web?.length ? { ya_en_web: tema.ya_en_web } : {}),
      ...(tema.wikipedia ? { wikipedia: tema.wikipedia } : {}),
    })),
    wikipedia: {
      ok: wikipedia.ok,
      motivo: wikipedia.motivo ?? null,
      subidas: (wikipedia.subidas ?? []).slice(0, 10),
      bajadas: (wikipedia.bajadas ?? []).slice(0, 10),
    },
    fuentes: fuentes(),
    ...(detalle ? { detalle } : {}),
  };

  await escribirJson(FICHERO_ANALISTA, salida);

  const avisos = [];
  if (sc.estado !== 'ok') {
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto:
        sc.estado === 'sin-acceso'
          ? 'Analista: Search Console ha respondido sin acceso (sin-acceso); el informe sale sin datos de Google.'
          : 'Analista: este lunes no hay datos nuevos de Search Console (sin-datos); el informe sale sin datos de Google.',
      slug: null,
      tipo: 'search_console',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  }
  if (hojaMensualNueva) {
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto: `Analista: nueva hoja mensual de ${hojaMensualNueva.mes} en control/mensual.json.`,
      slug: null,
      tipo: 'mensual',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  }
  if (estado === 'ok') {
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto: `Analista semanal: ${propuestas.propuestas.length} propuestas, ${temas.length} temas que suben y ${(seo?.problemas ?? []).length} avisos de SEO.`,
      slug: null,
      tipo: 'analitica',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  } else {
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: sinClaves ? 'info' : 'ojo',
      texto: aviso,
      slug: null,
      tipo: sinClaves ? 'claves' : 'analitica',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  }

  const resumen = estado === 'ok'
    ? `Semana del ${cf.periodo.desde} al ${cf.periodo.hasta}: ${cf.actual.visitas} visitas (${cf.diferencia >= 0 ? '+' : ''}${cf.diferencia} respecto a la anterior). ${propuestas.propuestas.length} propuestas y ${temas.length} temas que suben.`
    : aviso;

  const registro = registroBase(hoy);
  registro.estado = estadoControl;
  registro.aviso = aviso;
  registro.propuestas = propuestas.propuestas.length;
  registro.visitas = cf?.actual.visitas ?? null;
  registro.tendencias = temas.length;
  registro.search_console = sc.estado;
  registro.mensual = hojaMensualNueva?.mes ?? null;
  registro.resumen = resumen;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);

  await actualizarControl(resumen, estadoControl, avisos);
  console.log(`[analista] ${resumen} (${registro.duracion_seg} s)`);
  return estadoControl === 'ok' ? 0 : 1;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[analista] Error grave:', error);
    process.exitCode = 1;
  });
