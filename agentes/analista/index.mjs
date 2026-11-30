import path from 'node:path';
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

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const FICHERO_ANALISTA = path.join(RAIZ, 'control', 'analista.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'analista.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');

const SITIO = (process.env.ANALISTA_SITIO ?? 'https://tokentapas.pages.dev').replace(/\/+$/, '');
const HOST = (() => {
  try {
    return new URL(SITIO).hostname;
  } catch {
    return 'tokentapas.pages.dev';
  }
})();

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
    resumen: '',
    duracion_seg: 0,
  };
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
    que: 'Cada lunes lee las visitas de Cloudflare y revisa el SEO de la web. Solo escribe propuestas para Sergio; nunca cambia nada.',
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

async function terminarSinClaves(hoy, arranque) {
  const aviso = 'Falta la clave de Cloudflare (CF_API_TOKEN y CF_ACCOUNT_ID).';
  const salida = {
    fecha: hoy,
    estado: 'sin-claves',
    aviso,
    periodo: null,
    visitas: null,
    paginas: [],
    referentes: [],
    seo: null,
    propuestas: [],
  };
  await escribirJson(FICHERO_ANALISTA, salida);

  const registro = registroBase(hoy);
  registro.estado = 'ok';
  registro.aviso = aviso;
  registro.resumen = 'No se ha podido leer Cloudflare: falta la clave de Cloudflare.';
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);

  await actualizarControl(registro.resumen, 'ok', [
    {
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto: aviso,
      slug: null,
      tipo: 'claves',
      confirmado: true,
      fuente: null,
      cita: null,
    },
  ]);

  console.log(`[analista] ${registro.resumen}`);
  return 0;
}

async function terminarConAviso({ hoy, arranque, aviso, estadoControl = 'fallo', detalle = null }) {
  const salida = {
    fecha: hoy,
    estado: estadoControl === 'ok' ? 'ok' : 'error',
    aviso,
    periodo: null,
    visitas: null,
    paginas: [],
    referentes: [],
    seo: null,
    propuestas: [],
    ...(detalle ? { detalle } : {}),
  };
  await escribirJson(FICHERO_ANALISTA, salida);

  const registro = registroBase(hoy);
  registro.estado = estadoControl;
  registro.aviso = aviso;
  registro.resumen = aviso;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);

  await actualizarControl(aviso, estadoControl, [
    {
      fecha: fechaHoraMadrid(),
      nivel: estadoControl === 'ok' ? 'info' : 'ojo',
      texto: aviso,
      slug: null,
      tipo: 'analitica',
      confirmado: true,
      fuente: null,
      cita: null,
    },
  ]);

  console.log(`[analista] ${aviso}`);
  return estadoControl === 'ok' ? 0 : 1;
}

async function main() {
  const arranque = Date.now();
  const hoy = hoyMadrid();

  if (await existe(FICHERO_PARADA)) {
    console.log('[analista] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const token = String(process.env.CF_API_TOKEN ?? '').trim();
  const account = String(process.env.CF_ACCOUNT_ID ?? '').trim();
  if (!token || !account) return terminarSinClaves(hoy, arranque);

  let siteTag = String(process.env.CF_SITE_TAG ?? '').trim();
  if (!siteTag) {
    try {
      const sitios = await listarSitios({ token, account });
      const sitio = elegirSitio(sitios, HOST);
      if (!sitio) {
        return terminarConAviso({
          hoy,
          arranque,
          aviso: `No encuentro el sitio ${HOST} en Cloudflare Web Analytics.`,
          detalle: { sitios: sitios.map((s) => s?.host ?? s?.site_tag ?? null).filter(Boolean).slice(0, 20) },
        });
      }
      siteTag = String(sitio.site_tag ?? '').trim();
      if (!siteTag) {
        return terminarConAviso({ hoy, arranque, aviso: 'El sitio de Cloudflare no tiene identificador (site tag).' });
      }
    } catch (error) {
      return terminarConAviso({ hoy, arranque, aviso: `Cloudflare no responde: ${corto(error.message, 300)}` });
    }
  }

  const hasta = sumarDias(hoy, -1);
  const desde = sumarDias(hasta, -6);
  const anteriorHasta = sumarDias(desde, -1);
  const anteriorDesde = sumarDias(anteriorHasta, -6);

  let actual;
  let anterior;
  try {
    const filasActual = await consultar({ token, account, siteTag, desde, hasta });
    const filasAnterior = await consultar({ token, account, siteTag, desde: anteriorDesde, hasta: anteriorHasta });
    actual = agregar(filasActual);
    anterior = agregar(filasAnterior);
  } catch (error) {
    return terminarConAviso({ hoy, arranque, aviso: `No se han podido leer las visitas: ${corto(error.message, 300)}` });
  }

  const diferencia = actual.visitas - anterior.visitas;
  const porcentaje = anterior.visitas > 0
    ? Math.round((diferencia / anterior.visitas) * 1000) / 10
    : null;

  let seo = null;
  try {
    seo = await revisarSeo({ base: SITIO });
  } catch (error) {
    seo = { ok: false, problemas: [`no se ha podido revisar la web publicada: ${corto(error.message, 200)}`], paginas: [], enlaces: { revisados: 0, rotos: [] }, sitemap: null, robots: null };
  }

  const datos = {
    periodo: { desde, hasta, anterior_desde: anteriorDesde, anterior_hasta: anteriorHasta },
    numero_de_propuestas: 4,
    propuestas_min: 3,
    propuestas_max: 5,
    visitas: {
      total: actual.visitas,
      anterior: anterior.visitas,
      diferencia,
      porcentaje,
      por_dia: actual.por_dia,
    },
    paginas: actual.paginas,
    referentes: actual.referentes,
    seo: seo
      ? {
          ok: seo.ok,
          problemas: seo.problemas ?? [],
          paginas_con_problemas: (seo.paginas ?? []).filter((p) => (p.problemas ?? []).length > 0).length,
          enlaces_rotos: (seo.enlaces?.rotos ?? []).length,
          sitemap: seo.sitemap ? { urls: seo.sitemap.urls, rotas: (seo.sitemap.rotas ?? []).length } : null,
          robots_ok: seo.robots?.ok ?? null,
        }
      : null,
  };

  const propuestas = await escribirPropuestas({ datos });

  const avisos = [];
  let estado = 'ok';
  let aviso = null;

  if (!propuestas.ok) {
    estado = 'fallo';
    aviso = `No se han podido escribir propuestas: ${propuestas.motivo}`;
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: aviso,
      slug: null,
      tipo: 'analitica',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  } else {
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto: `Analista semanal: ${propuestas.propuestas.length} propuestas y ${(seo?.problemas ?? []).length} avisos de SEO.`,
      slug: null,
      tipo: 'analitica',
      confirmado: true,
      fuente: null,
      cita: null,
    });
  }

  const salida = {
    fecha: hoy,
    estado,
    aviso,
    periodo: {
      desde,
      hasta,
      anterior_desde: anteriorDesde,
      anterior_hasta: anteriorHasta,
    },
    visitas: {
      total: actual.visitas,
      anterior: anterior.visitas,
      diferencia,
      porcentaje,
      por_dia: actual.por_dia,
    },
    paginas: actual.paginas,
    referentes: actual.referentes,
    seo: seo
      ? {
          ok: seo.ok,
          problemas: seo.problemas,
          paginas: seo.paginas,
          enlaces: seo.enlaces,
          sitemap: seo.sitemap,
          robots: seo.robots,
        }
      : null,
    propuestas: propuestas.propuestas,
  };

  await escribirJson(FICHERO_ANALISTA, salida);

  const resumen = estado === 'ok'
    ? `Semana del ${desde} al ${hasta}: ${actual.visitas} visitas (${diferencia >= 0 ? '+' : ''}${diferencia} respecto a la anterior). ${propuestas.propuestas.length} propuestas.`
    : `No se han podido escribir las propuestas: ${propuestas.motivo}`;

  const registro = registroBase(hoy);
  registro.estado = estado;
  registro.aviso = aviso;
  registro.propuestas = propuestas.propuestas.length;
  registro.visitas = actual.visitas;
  registro.resumen = resumen;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);

  await actualizarControl(resumen, estado, avisos);
  console.log(`[analista] ${resumen} (${registro.duracion_seg} s)`);
  return estado === 'ok' ? 0 : 1;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[analista] Error grave:', error);
    process.exitCode = 1;
  });
