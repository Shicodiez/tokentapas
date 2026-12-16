// Google Search Console (bloque 5, 16 dic 2026). Solo lectura, con fetch y un
// token OAuth de corta duración que llega por variable de entorno.
// Nunca guarda búsquedas con posibles datos personales ni lugares.

import fs from 'node:fs';
import path from 'node:path';
import { paisMencionado } from '../../comun/paises.mjs';
import { sumarDias } from '../../comun/util.mjs';

export const SITIO_SEARCH_CONSOLE = 'sc-domain:tokentapas.com';
export const ENDPOINT_BASE = 'https://www.googleapis.com/webmasters/v3/sites';
export const DIAS_RETRASO_GOOGLE = 3;
export const IDIOMAS_POR_DEFECTO = ['en', 'pt', 'fr', 'de', 'it', 'id', 'tr', 'nl', 'pl', 'ro', 'sv'];

const MARCAS_IA = new Set(
  [
    'openai', 'chatgpt', 'gpt', 'gemini', 'claude', 'deepseek', 'grok', 'copilot', 'mistral', 'llama',
    'qwen', 'kimi', 'meta', 'google', 'microsoft', 'apple', 'whatsapp', 'android', 'iphone', 'windows',
    'chrome', 'excel', 'word', 'powerpoint', 'notion', 'canva', 'figma', 'adobe', 'perplexity', 'sora',
    'ia', 'ai', 'api', 'pdf', 'prompt', 'prompts', 'deepseek', 'spacexsi', 'xai', 'live', 'vibe',
  ].map((x) => x.toLowerCase()),
);

const NOMBRES = new Set(
  [
    'juan', 'jose', 'maria', 'antonio', 'manuel', 'francisco', 'luis', 'carmen', 'ana', 'laura',
    'lucia', 'marta', 'carlos', 'javier', 'miguel', 'angel', 'david', 'sergio', 'pedro', 'pablo',
    'raquel', 'cristina', 'elena', 'rosa', 'isabel', 'alberto', 'fernando', 'rafael', 'diego', 'adrian',
    'alvaro', 'andres', 'alejandro', 'victor', 'ruben', 'oscar', 'ivan', 'jorge', 'eduardo', 'roberto',
    'teresa', 'beatriz', 'paula', 'silvia', 'natalia', 'patricia', 'monica', 'sonia', 'irene', 'clara',
    'sara', 'noelia', 'alicia', 'susana', 'yolanda', 'mercedes', 'rocio', 'miriam', 'veronica', 'lorena',
  ].map((x) => x.toLowerCase()),
);

const APELLIDOS = new Set(
  [
    'garcia', 'rodriguez', 'gonzalez', 'fernandez', 'lopez', 'martinez', 'sanchez', 'perez', 'gomez',
    'martin', 'jimenez', 'ruiz', 'hernandez', 'diaz', 'moreno', 'munoz', 'alvarez', 'romero', 'alonso',
    'gutierrez', 'navarro', 'torres', 'dominguez', 'vazquez', 'ramos', 'gil', 'ramirez', 'serrano',
    'blanco', 'molina', 'morales', 'suarez', 'ortega', 'castillo', 'delgado', 'ortiz', 'marin', 'sanz',
    'nunez', 'iglesias', 'medina', 'garrido', 'cortes', 'castillo', 'santos', 'lozano', 'guerrero',
    'cano', 'prieto', 'mendez', 'cruz', 'calvo', 'gallego', 'vidal', 'leon', 'herrera', 'marquez',
    'pena', 'flores', 'cabrera', 'campos', 'vega', 'fuentes', 'carrasco', 'diego', 'reyes', 'caballero',
  ].map((x) => x.toLowerCase()),
);

function normalizarPalabra(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function idiomasDeProyecto(raiz) {
  try {
    const lista = JSON.parse(fs.readFileSync(path.join(raiz, 'src', 'idiomas', 'lista.json'), 'utf8'));
    const codigos = lista.map((x) => x.codigo).filter(Boolean);
    return codigos.length ? codigos : IDIOMAS_POR_DEFECTO;
  } catch {
    return IDIOMAS_POR_DEFECTO;
  }
}

export function motivoConsultaPrivada(consulta) {
  const original = String(consulta ?? '').trim();
  if (!original) return 'vacía';
  const texto = original.toLowerCase();
  const sinAcentos = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(texto)) return 'correo';
  const digitos = texto.replace(/\D/g, '');
  if (digitos.length >= 9 && (!/[a-z]{4,}/.test(sinAcentos) || /\+\d[\d\s().-]{7,}/.test(texto))) {
    return 'teléfono';
  }

  const palabrasOriginal = original.split(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/).filter(Boolean);
  const palabras = palabrasOriginal.map(normalizarPalabra);
  const marcas = palabras.some((p) => MARCAS_IA.has(p));
  if (!marcas) {
    const mayusculas = palabrasOriginal.filter((p) => /^[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+$/.test(p));
    if (mayusculas.length >= 2) return 'nombre con apellidos';
    if (palabras.some((p) => NOMBRES.has(p)) && palabras.some((p) => APELLIDOS.has(p))) {
      return 'nombre con apellidos';
    }
  }
  const lugar = paisMencionado(original);
  if (lugar) return `lugar (${lugar})`;
  const lugarNorm = paisMencionado(sinAcentos);
  if (lugarNorm) return `lugar (${lugarNorm})`;
  return null;
}

export function filtrarConsultas(rows, { max = 200 } = {}) {
  const consultas = [];
  let quitadas = 0;
  const vistos = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const consulta = String(row?.keys?.[0] ?? '').trim();
    if (!consulta) continue;
    if (motivoConsultaPrivada(consulta)) {
      quitadas += 1;
      continue;
    }
    const clave = normalizarPalabra(consulta);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    consultas.push({
      consulta,
      clics: Number(row?.clicks ?? 0),
      impresiones: Number(row?.impressions ?? 0),
      ctr: Number(row?.ctr ?? 0),
      posicion: Number(row?.position ?? 0),
    });
  }
  consultas.sort((a, b) => b.impresiones - a.impresiones || b.clics - a.clics || a.consulta.localeCompare(b.consulta));
  return { consultas: consultas.slice(0, max), quitadas, consultas_sin_recortar: consultas.length };
}

function rutaDeUrl(url, sitio) {
  try {
    if (/^https?:\/\//i.test(url)) return new URL(url).pathname || '/';
  } catch {
    /* sigue */
  }
  const s = String(url ?? '/');
  const dominio = String(sitio ?? '').replace(/^sc-domain:/, '');
  const i = s.indexOf(dominio);
  if (i !== -1) return s.slice(i + dominio.length) || '/';
  return s.startsWith('/') ? s : `/${s}`;
}

export function carpetaIdioma(url, idiomas = IDIOMAS_POR_DEFECTO, sitio = SITIO_SEARCH_CONSOLE) {
  const ruta = rutaDeUrl(url, sitio);
  const primero = ruta.split('/').filter(Boolean)[0] ?? '';
  return idiomas.includes(primero) ? primero : 'es';
}

function paginasDeFilas(rows, { sitio, idiomas } = {}) {
  const paginas = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const url = String(row?.keys?.[0] ?? '').trim();
    if (!url) continue;
    const ruta = rutaDeUrl(url, sitio);
    paginas.push({
      url,
      ruta,
      idioma: carpetaIdioma(url, idiomas, sitio),
      clics: Number(row?.clicks ?? 0),
      impresiones: Number(row?.impressions ?? 0),
      ctr: Number(row?.ctr ?? 0),
      posicion: Number(row?.position ?? 0),
    });
  }
  paginas.sort((a, b) => b.impresiones - a.impresiones || b.clics - a.clics || a.ruta.localeCompare(b.ruta));
  return paginas;
}

function totalDeFilas(rows) {
  let clics = 0;
  let impresiones = 0;
  let posicionPonderada = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    const c = Number(row?.clicks ?? 0);
    const i = Number(row?.impressions ?? 0);
    clics += c;
    impresiones += i;
    posicionPonderada += Number(row?.position ?? 0) * i;
  }
  return {
    clics,
    impresiones,
    ctr: impresiones > 0 ? clics / impresiones : 0,
    posicion: impresiones > 0 ? posicionPonderada / impresiones : 0,
  };
}

function porIdiomaDePaginas(paginas, idiomas = IDIOMAS_POR_DEFECTO) {
  const salida = {};
  for (const codigo of ['es', ...idiomas.filter((x) => x !== 'es')]) {
    salida[codigo] = { clics: 0, impresiones: 0 };
  }
  for (const p of paginas) {
    const codigo = p.idioma || 'es';
    if (!salida[codigo]) salida[codigo] = { clics: 0, impresiones: 0 };
    salida[codigo].clics += p.clics;
    salida[codigo].impresiones += p.impresiones;
  }
  for (const valor of Object.values(salida)) {
    valor.ctr = valor.impresiones > 0 ? valor.clics / valor.impresiones : 0;
  }
  return salida;
}

async function pedirRango({ token, sitio, desde, hasta, dimensiones, fetchImpl, filasMax = 25000 }) {
  const url = `${ENDPOINT_BASE}/${encodeURIComponent(sitio)}/searchAnalytics/query`;
  let respuesta;
  try {
    respuesta = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        startDate: desde,
        endDate: hasta,
        dimensions: dimensiones,
        rowLimit: filasMax,
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch (error) {
    return { ok: false, estado: 'sin-datos', motivo: `no se ha podido llamar a Search Console: ${error.message}` };
  }
  if (respuesta.status === 401 || respuesta.status === 403) {
    return { ok: false, estado: 'sin-acceso', status: respuesta.status, motivo: `Search Console ha respondido ${respuesta.status}` };
  }
  if (!respuesta.ok) {
    let detalle = '';
    try {
      detalle = (await respuesta.text()).slice(0, 200);
    } catch {
      /* nada */
    }
    return { ok: false, estado: 'sin-datos', status: respuesta.status, motivo: `Search Console ha respondido ${respuesta.status}: ${detalle}` };
  }
  let json;
  try {
    json = await respuesta.json();
  } catch {
    return { ok: false, estado: 'sin-datos', motivo: 'Search Console no ha devuelto JSON' };
  }
  return { ok: true, rows: Array.isArray(json?.rows) ? json.rows : [] };
}

// Consulta un rango de fechas cualquiera (el Analista usa 28 días y la hoja mensual un mes).
export async function obtenerRangoSearchConsole({
  token,
  sitio = SITIO_SEARCH_CONSOLE,
  desde,
  hasta,
  idiomas = IDIOMAS_POR_DEFECTO,
  fetchImpl = fetch,
  maxConsultas = 200,
} = {}) {
  const clave = String(token ?? '').trim();
  if (!clave) return { estado: 'sin-acceso', motivo: 'falta el token de Search Console' };
  if (!desde || !hasta) return { estado: 'sin-datos', motivo: 'faltan las fechas' };

  const consultasRes = await pedirRango({ token: clave, sitio, desde, hasta, dimensiones: ['query'], fetchImpl });
  if (!consultasRes.ok) return { estado: consultasRes.estado, motivo: consultasRes.motivo };
  const paginasRes = await pedirRango({ token: clave, sitio, desde, hasta, dimensiones: ['page'], fetchImpl });
  if (!paginasRes.ok) return { estado: paginasRes.estado, motivo: paginasRes.motivo };

  const hayDatos = consultasRes.rows.length > 0 || paginasRes.rows.length > 0;
  if (!hayDatos) return { estado: 'sin-datos' };

  const { consultas, quitadas } = filtrarConsultas(consultasRes.rows, { max: maxConsultas });
  const paginas = paginasDeFilas(paginasRes.rows, { sitio, idiomas });
  return {
    estado: 'ok',
    sitio,
    actual: { desde, hasta },
    total: totalDeFilas(paginasRes.rows),
    consultas,
    paginas,
    por_idioma: porIdiomaDePaginas(paginas, idiomas),
    consultas_quitadas: quitadas,
  };
}

export async function obtenerSearchConsole28({
  token,
  sitio = SITIO_SEARCH_CONSOLE,
  hoy,
  idiomas = IDIOMAS_POR_DEFECTO,
  fetchImpl = fetch,
  maxConsultas = 200,
} = {}) {
  const clave = String(token ?? '').trim();
  if (!clave) return { estado: 'sin-acceso' };
  // Google tarda 2 o 3 días en tener los datos completos: contar hasta ayer
  // haría parecer siempre que bajamos.
  const hasta = sumarDias(hoy, -DIAS_RETRASO_GOOGLE);
  const desde = sumarDias(hasta, -27);
  const anteriorHasta = sumarDias(desde, -1);
  const anteriorDesde = sumarDias(anteriorHasta, -27);

  const actual = await obtenerRangoSearchConsole({ token: clave, sitio, desde, hasta, idiomas, fetchImpl, maxConsultas });
  if (actual.estado !== 'ok') return { estado: actual.estado };
  const anterior = await obtenerRangoSearchConsole({
    token: clave,
    sitio,
    desde: anteriorDesde,
    hasta: anteriorHasta,
    idiomas,
    fetchImpl,
    maxConsultas,
  });
  if (anterior.estado !== 'ok') {
    return {
      ...actual,
      estado: 'ok',
      anterior: { estado: anterior.estado },
      consultas_anterior: null,
      paginas_anterior: null,
    };
  }
  return {
    ...actual,
    estado: 'ok',
    periodo: { desde, hasta, anterior_desde: anteriorDesde, anterior_hasta: anteriorHasta },
    total_anterior: anterior.total,
    consultas_anterior: anterior.consultas,
    paginas_anterior: anterior.paginas,
    por_idioma_anterior: anterior.por_idioma,
  };
}

export async function obtenerSearchConsoleMes({
  token,
  sitio = SITIO_SEARCH_CONSOLE,
  desde,
  hasta,
  idiomas = IDIOMAS_POR_DEFECTO,
  fetchImpl = fetch,
  maxConsultas = 200,
} = {}) {
  return obtenerRangoSearchConsole({ token, sitio, desde, hasta, idiomas, fetchImpl, maxConsultas });
}
