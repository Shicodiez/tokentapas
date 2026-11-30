import { readFile, writeFile, mkdir, readdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarPagina, cerrarNavegador, hostPermitido } from './lib/paginas.mjs';
import { preguntarDeepSeek } from './lib/deepseek.mjs';
import { validarSalida, validarEspecialidades, validarNombres } from './lib/validar.mjs';
import {
  SISTEMA,
  SISTEMA_ESPECIALIDADES,
  SISTEMA_NOMBRES,
  construirUsuario,
  construirUsuarioEspecialidades,
  construirUsuarioNombres,
} from './lib/prompt.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');
const DIR_BANDEJA = path.join(RAIZ, 'agentes', 'bandeja');
const DIR_REGISTRO = path.join(RAIZ, 'agentes', 'registro');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');

const SECCIONES = ['precios', 'privacidad', 'plan_gratis', 'ofertas'];
const MAX_PAGINAS = 6;
const MAX_EXTRA = 2;
const PRESUPUESTO_MS = 40 * 60 * 1000;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function existe(ruta) {
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

function hoyMadrid() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
}

function fechaHoraMadrid(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(fecha);
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`;
}

function proximaEjecucion() {
  const ahora = new Date();
  const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T05:10:00Z`);
  if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
  return fechaHoraMadrid(objetivo);
}

const CLAVES = {
  precios: [/preci/i, /pricing/i, /price/i, /planes?/i, /plans?/i, /tarifa/i, /suscrip/i, /subscri/i, /premium/i, /plus/i, /upgrade/i],
  plan_gratis: [/\bfree\b/i, /gratis/i, /gratuit/i, /kostenlos/i],
  ofertas: [/oferta/i, /offer/i, /descuento/i, /discount/i, /promo/i, /\bdeal/i, /estudiante/i, /student/i, /ahorra/i],
  privacidad: [/privacidad/i, /privacy/i, /\blegal\b/i, /\bterms\b/i, /gdpr/i, /rgpd/i, /datos/i],
};

const ENLACES_PROHIBIDOS =
  /login|signin|sign-in|signup|sign-up|register|download|careers|empleo|prensa|press|\/blog|investors|status|logout|redirect|contact|checkout|cart|pricing-calculator/i;

function puntuar(enlace, seccion) {
  if (ENLACES_PROHIBIDOS.test(enlace.url)) return 0;
  let puntos = 0;
  let ruta = '';
  try {
    ruta = new URL(enlace.url).pathname;
  } catch {
    return 0;
  }
  for (const re of CLAVES[seccion]) {
    if (re.test(enlace.texto)) puntos += 2;
    if (re.test(ruta)) puntos += 1;
  }
  if (ruta === '/' || ruta === '') puntos -= 1;
  return puntos;
}

const cache = new Map();
let ultimoAcceso = 0;

async function traer(url) {
  if (cache.has(url)) return cache.get(url);
  const desde = Date.now() - ultimoAcceso;
  if (desde < 1500) await esperar(1500 - desde);
  console.log(`  → ${url}`);
  const resultado = await cargarPagina(url);
  ultimoAcceso = Date.now();
  cache.set(url, resultado);
  return resultado;
}

function clave(url) {
  return url.replace(/\/+$/, '').toLowerCase();
}

function listaCurada(cfg, ia) {
  const vistos = new Set();
  const items = [];

  if (hostPermitido(ia.web, cfg?.hosts ?? [])) {
    vistos.add(clave(ia.web));
    items.push({ url: ia.web, seccion: 'inicio' });
  }

  for (const seccion of SECCIONES) {
    for (const url of cfg?.paginas?.[seccion] ?? []) {
      if (!hostPermitido(url, cfg.hosts)) continue;
      if (vistos.has(clave(url))) continue;
      vistos.add(clave(url));
      items.push({ url, seccion });
    }
  }

  return items.slice(0, MAX_PAGINAS);
}

async function revisarEspecialidades({ ia, cfg, hoy }) {
  const urls = (cfg?.paginas?.especialidades ?? []).filter((url) =>
    hostPermitido(url, cfg?.hosts ?? []),
  );
  const vacio = { actualizado: hoy, fuente: null, puntos: [] };

  if (urls.length === 0) {
    return {
      datos: vacio,
      pagina: null,
      fallos: [],
      avisos: ['Especialidades: no hay página oficial configurada para esta IA.'],
    };
  }

  const url = urls[0];
  const pagina = await traer(url);
  const meta = {
    url,
    ok: Boolean(pagina?.ok),
    metodo: pagina?.metodo ?? null,
    caracteres: pagina?.texto ? pagina.texto.length : 0,
    motivo: pagina?.ok ? null : pagina?.motivo ?? 'No se pudo abrir',
  };

  if (!pagina?.ok || pagina.texto.length < 300) {
    return {
      datos: { actualizado: hoy, fuente: url, puntos: [] },
      pagina: meta,
      fallos: [
        {
          tipo: 'pagina',
          url,
          motivo: pagina?.motivo ?? 'No se pudo abrir la página de especialidades',
        },
      ],
      avisos: ['Especialidades: la página no se ha podido leer.'],
    };
  }

  try {
    const { json, uso } = await preguntarDeepSeek({
      sistema: SISTEMA_ESPECIALIDADES,
      usuario: construirUsuarioEspecialidades({ ia, hoy, pagina }),
      maxTokens: 1500,
    });
    if (uso) {
      console.log(
        `  DeepSeek especialidades: ${uso.prompt_tokens ?? '?'} entrada / ${uso.completion_tokens ?? '?'} salida`,
      );
    }
    const validado = validarEspecialidades({ salida: json, pagina, hoy, fuente: url });
    return { datos: validado.especialidades, pagina: meta, fallos: [], avisos: validado.avisos };
  } catch (error) {
    return {
      datos: { actualizado: hoy, fuente: url, puntos: [] },
      pagina: meta,
      fallos: [],
      avisos: [`Especialidades: DeepSeek ha fallado: ${error.message}`],
    };
  }
}

async function revisarNombres({ ia, cfg, hoy, intentar }) {
  const hosts = cfg?.hosts ?? [];
  const configuradas = (cfg?.paginas?.nombres ?? [ia.web]).filter((url) => hostPermitido(url, hosts));
  const urls = configuradas.length > 0 ? configuradas : [ia.web];

  const paginas = [];
  for (const url of urls) {
    const pagina = await intentar(url);
    if (pagina?.ok && pagina.texto.length >= 300) paginas.push(pagina);
  }

  if (paginas.length === 0) {
    return {
      datos: null,
      fallos: [{ tipo: 'nombre', motivo: 'Nombre oficial: no se ha podido leer ninguna página oficial' }],
      avisos: ['Nombre oficial: no se ha podido leer ninguna página oficial.'],
    };
  }

  try {
    const { json, uso } = await preguntarDeepSeek({
      sistema: SISTEMA_NOMBRES,
      usuario: construirUsuarioNombres({ ia, hoy, paginas }),
      maxTokens: 900,
    });
    if (uso) {
      console.log(
        `  DeepSeek nombres: ${uso.prompt_tokens ?? '?'} entrada / ${uso.completion_tokens ?? '?'} salida`,
      );
    }
    const validado = validarNombres({ salida: json, paginas, hoy, ia });
    return {
      datos: validado.nombre_oficial,
      fallos: [],
      avisos: [...validado.avisos, ...validado.problemas],
    };
  } catch (error) {
    return {
      datos: null,
      fallos: [],
      avisos: [`Nombre oficial: DeepSeek ha fallado: ${error.message}`],
    };
  }
}

async function revisarIA(ia, cfg, hoy) {
  const fallos = [];
  const avisos = [];
  const intentadas = new Map();

  async function intentar(url) {
    if (intentadas.has(clave(url))) return intentadas.get(clave(url));
    const resultado = await traer(url);
    intentadas.set(clave(url), resultado);
    return resultado;
  }

  const curadas = listaCurada(cfg, ia);
  for (const item of curadas) await intentar(item.url);

  const nombresRes = await revisarNombres({ ia, cfg, hoy, intentar });
  fallos.push(...nombresRes.fallos);
  avisos.push(...nombresRes.avisos);

  const especialidadesRes = await revisarEspecialidades({ ia, cfg, hoy });
  fallos.push(...especialidadesRes.fallos);
  avisos.push(...especialidadesRes.avisos);

  const valida = (url) => {
    const r = intentadas.get(clave(url));
    return Boolean(r?.ok && r.texto.length >= 300);
  };

  const faltan = SECCIONES.filter((seccion) => {
    const urls = (cfg?.paginas?.[seccion] ?? []).filter((u) => hostPermitido(u, cfg?.hosts ?? []));
    return urls.length === 0 || !urls.some(valida);
  });

  if (faltan.length > 0) {
    const paginaInicio =
      [...intentadas.values()].find((r) => r.ok && r.enlaces?.length) ?? null;
    const enlaces = paginaInicio?.enlaces ?? [];
    let extras = 0;

    for (const seccion of faltan) {
      if (extras >= MAX_EXTRA) break;
      const candidatos = enlaces
        .filter((e) => hostPermitido(e.url, cfg?.hosts ?? []) && !intentadas.has(clave(e.url)))
        .map((e) => ({ ...e, puntos: puntuar(e, seccion) }))
        .filter((e) => e.puntos >= 3)
        .sort((a, b) => b.puntos - a.puntos);

      if (candidatos.length === 0) continue;
      await intentar(candidatos[0].url);
      extras += 1;
    }
  }

  const buenas = [...intentadas.values()].filter((r) => r.ok && r.texto.length >= 300);

  for (const r of intentadas.values()) {
    if (!r.ok) {
      fallos.push({ tipo: 'pagina', url: r.url, motivo: r.motivo ?? 'No se pudo abrir la página' });
    }
  }

  const paginas = [];
  const vistas = new Set();
  const porSeccion = [];

  for (const seccion of SECCIONES) {
    for (const url of cfg?.paginas?.[seccion] ?? []) {
      porSeccion.push({ url, seccion });
    }
  }
  porSeccion.push(...curadas.filter((c) => c.seccion === 'inicio'));

  for (const item of porSeccion) {
    if (paginas.length >= MAX_PAGINAS) break;
    const r = intentadas.get(clave(item.url));
    if (!r?.ok || r.texto.length < 300) continue;
    if (vistas.has(clave(r.url))) continue;
    vistas.add(clave(r.url));
    paginas.push(r);
  }

  for (const r of buenas) {
    if (paginas.length >= MAX_PAGINAS) break;
    if (vistas.has(clave(r.url))) continue;
    vistas.add(clave(r.url));
    paginas.push(r);
  }

  const metaPal = [...intentadas.values()].map((r) => ({
    url: r.url,
    ok: Boolean(r.ok),
    metodo: r.metodo ?? null,
    caracteres: r.texto ? r.texto.length : 0,
    motivo: r.ok ? null : r.motivo ?? 'No se pudo abrir',
  }));

  if (
    especialidadesRes.pagina &&
    !metaPal.some((p) => clave(p.url) === clave(especialidadesRes.pagina.url))
  ) {
    metaPal.push(especialidadesRes.pagina);
  }

  const datosVacios = {
    precios: { actualizado: hoy, fuente: null, cita: null, planes: [] },
    plan_gratis: { actualizado: hoy, fuente: null, cita: null, resumen: null, limites: [] },
    ofertas: [],
    privacidad: { actualizado: hoy, fuente: null, cita: null, resumen: null, puntos: [] },
    especialidades: especialidadesRes.datos,
    nombre_oficial: nombresRes.datos,
  };

  if (paginas.length === 0) {
    fallos.push({ tipo: 'ia', motivo: 'No se ha podido leer ninguna página oficial de esta IA' });
    return { datos: datosVacios, fallos, avisos, metaPal, estado: 'fallo' };
  }

  let validado;
  try {
    const { json, uso } = await preguntarDeepSeek({
      sistema: SISTEMA,
      usuario: construirUsuario({ ia, hoy, paginas }),
    });
    if (uso) console.log(`  DeepSeek: ${uso.prompt_tokens ?? '?'} entrada / ${uso.completion_tokens ?? '?'} salida`);
    validado = validarSalida({ salida: json, paginas, hoy });
  } catch (error) {
    fallos.push({ tipo: 'ia', motivo: `DeepSeek ha fallado: ${error.message}` });
    return { datos: datosVacios, fallos, avisos, metaPal, estado: 'fallo' };
  }

  avisos.push(...validado.avisos);
  for (const problema of validado.problemas) avisos.push(problema);

  const { precios, plan_gratis, ofertas, privacidad } = validado.datos;

  const tienePrecio = precios.planes.some((p) => typeof p.precio_mes === 'number' && p.precio_mes >= 0);
  const tieneAlgo =
    tienePrecio ||
    Boolean(plan_gratis.resumen) ||
    ofertas.length > 0 ||
    Boolean(privacidad.resumen) ||
    especialidadesRes.datos.puntos.length > 0;

  return {
    datos: {
      precios,
      plan_gratis,
      ofertas,
      privacidad,
      especialidades: especialidadesRes.datos,
      nombre_oficial: nombresRes.datos,
    },
    fallos,
    avisos,
    metaPal,
    estado: tieneAlgo ? 'ok' : 'parcial',
  };
}

const claveNombre = (valor) =>
  String(valor ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');

function nombreDistinto(oficial, actual) {
  const a = claveNombre(oficial);
  const b = claveNombre(actual);
  if (!a || !b) return false;
  return !(a === b || a.includes(b) || b.includes(a));
}

function mezclarAvisos(existentes, nuevos, max = 30) {
  const porClave = new Map();
  for (const aviso of [...(Array.isArray(existentes) ? existentes : []), ...(Array.isArray(nuevos) ? nuevos : [])]) {
    if (!aviso || typeof aviso.texto !== 'string') continue;
    const clave = `${aviso.slug ?? ''}|${aviso.tipo ?? ''}|${aviso.texto}`;
    const previo = porClave.get(clave);
    if (!previo || String(aviso.fecha ?? '') >= String(previo.fecha ?? '')) porClave.set(clave, aviso);
  }
  return [...porClave.values()]
    .sort((a, b) => String(a.fecha ?? '').localeCompare(String(b.fecha ?? '')))
    .slice(-max);
}

function avisosNombresIA(slug, ia, datos) {
  if (!datos) return [];
  const avisos = [];
  const fecha = fechaHoraMadrid();
  if (nombreDistinto(datos.producto, ia.nombre) && datos.fuente_producto) {
    avisos.push({
      fecha,
      nivel: 'info',
      texto: `El Explorador ha visto otro nombre oficial para ${ia.nombre}: «${datos.producto}». Lo comprobará el Verificador antes de cambiar nada.`,
      slug,
      tipo: 'nombre',
      confirmado: false,
      fuente: datos.fuente_producto,
      cita: datos.cita_producto ?? null,
    });
  }
  if (nombreDistinto(datos.empresa, ia.empresa) && datos.fuente_empresa) {
    avisos.push({
      fecha,
      nivel: 'info',
      texto: `El Explorador ha visto otra empresa oficial para ${ia.nombre}: «${datos.empresa}» (antes «${ia.empresa}»). Lo comprobará el Verificador.`,
      slug,
      tipo: 'empresa',
      confirmado: false,
      fuente: datos.fuente_empresa,
      cita: datos.cita_empresa ?? null,
    });
  }
  return avisos;
}

function resumenIA(entrada) {
  const partes = [];

  if (entrada.planes_con_precio > 0) {
    partes.push(
      `${entrada.planes_con_precio} ${entrada.planes_con_precio === 1 ? 'plan' : 'planes'} con precio`,
    );
  } else if (entrada.planes > 0) {
    partes.push(`${entrada.planes} ${entrada.planes === 1 ? 'plan' : 'planes'} sin precio confirmado`);
  } else {
    partes.push('sin precios claros');
  }

  partes.push(entrada.plan_gratis ? 'con plan gratis' : 'sin datos del plan gratis');
  if (entrada.ofertas > 0) partes.push(`${entrada.ofertas} ${entrada.ofertas === 1 ? 'oferta' : 'ofertas'}`);
  partes.push(entrada.privacidad ? 'privacidad revisada' : 'privacidad sin datos');
  if (entrada.especialidades > 0) {
    partes.push(
      `${entrada.especialidades} ${entrada.especialidades === 1 ? 'especialidad' : 'especialidades'}`,
    );
  }

  const frase = partes.join(', ');
  return frase.charAt(0).toUpperCase() + frase.slice(1) + '.';
}

async function actualizarControl(resumen, estado, avisosNuevos = []) {
  let lista = [];
  try {
    const crudo = JSON.parse(await readFile(FICHERO_CONTROL, 'utf8'));
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }

  const fila = {
    id: 'explorador',
    nombre: 'Explorador',
    que: 'Busca precios, plan gratis, ofertas, privacidad y para qué destaca cada IA en sus webs oficiales.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'explorador');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) {
      fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    }
    lista[indice] = { ...lista[indice], ...fila };
  }

  await mkdir(path.dirname(FICHERO_CONTROL), { recursive: true });
  await writeFile(FICHERO_CONTROL, `${JSON.stringify(lista, null, 2)}\n`, 'utf8');
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[explorador] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  if (!process.env.DEEPSEEK_API_KEY) {
    console.error('[explorador] Falta el secreto DEEPSEEK_API_KEY. No se puede trabajar.');
    return 1;
  }

  const fuentes = JSON.parse(await readFile(path.join(AQUI, 'fuentes.json'), 'utf8'));

  const ficheros = (await readdir(DIR_DATOS)).filter((f) => f.endsWith('.json'));
  const ias = [];
  for (const fichero of ficheros) {
    try {
      ias.push(JSON.parse(await readFile(path.join(DIR_DATOS, fichero), 'utf8')));
    } catch (error) {
      console.error(`[explorador] No se pudo leer data/ias/${fichero}: ${error.message}`);
    }
  }
  ias.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));

  const solo = (process.env.IA_SOLO ?? '').trim();
  const configuradas = ias.filter((i) => Object.prototype.hasOwnProperty.call(fuentes, i.slug));
  for (const ia of ias) {
    if (!Object.prototype.hasOwnProperty.call(fuentes, ia.slug)) {
      console.warn(`[explorador] ${ia.nombre} (${ia.slug}) no está en fuentes.json; se salta.`);
    }
  }
  const seleccion = solo ? configuradas.filter((i) => i.slug === solo) : configuradas;

  if (seleccion.length === 0) {
    console.error(`[explorador] No hay IAs que revisar${solo ? ` (buscabas "${solo}")` : ''}.`);
    return 1;
  }

  const hoy = hoyMadrid();
  await mkdir(DIR_BANDEJA, { recursive: true });
  await mkdir(DIR_REGISTRO, { recursive: true });

  const avisosControl = [];
  const registro = {
    agente: 'explorador',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: solo ? `manual (${solo})` : process.env.GITHUB_ACTIONS ? 'programado' : 'local',
    ias_revisadas: [],
    encontrado: [],
    fallos: [],
    avisos: [],
    resumen: '',
    duracion_seg: 0,
  };

  for (const ia of seleccion) {
    if (Date.now() - arranque > PRESUPUESTO_MS) {
      console.log(`[explorador] Se acaba el tiempo: ${ia.nombre} queda para la próxima vez.`);
      registro.fallos.push({
        slug: ia.slug,
        nombre: ia.nombre,
        tipo: 'ia',
        motivo: 'No ha dado tiempo a revisarla en esta pasada',
      });
      continue;
    }

    console.log(`[explorador] ${ia.nombre}`);
    registro.ias_revisadas.push(ia.slug);

    let resultado;
    try {
      const cfg = fuentes[ia.slug] ?? {
        hosts: [new URL(ia.web).hostname],
        paginas: {
          precios: [ia.web],
          plan_gratis: [ia.web],
          ofertas: [],
          privacidad: [ia.web],
          especialidades: [ia.web],
        },
      };
      resultado = await revisarIA(ia, cfg, hoy);
    } catch (error) {
      resultado = {
        datos: {
          precios: { actualizado: hoy, fuente: null, cita: null, planes: [] },
          plan_gratis: { actualizado: hoy, fuente: null, cita: null, resumen: null, limites: [] },
          ofertas: [],
          privacidad: { actualizado: hoy, fuente: null, cita: null, resumen: null, puntos: [] },
          especialidades: { actualizado: hoy, fuente: null, puntos: [] },
          nombre_oficial: null,
        },
        fallos: [{ tipo: 'ia', motivo: `Error inesperado: ${error.message}` }],
        avisos: [],
        metaPal: [],
        estado: 'fallo',
      };
    }

    const { datos } = resultado;
    const bandeja = {
      slug: ia.slug,
      nombre: ia.nombre,
      empresa: ia.empresa,
      web: ia.web,
      orden: ia.orden,
      descripcion: ia.descripcion,
      verificado: false,
      precios: datos.precios,
      plan_gratis: datos.plan_gratis,
      ofertas: datos.ofertas,
      privacidad: datos.privacidad,
      especialidades: datos.especialidades,
      nombre_oficial: datos.nombre_oficial ?? null,
      historico_precios: [],
      _meta: {
        agente: 'explorador',
        estado: resultado.estado,
        revisado: new Date().toISOString(),
        fecha: hoy,
        paginas: resultado.metaPal,
        avisos: resultado.avisos,
      },
    };

    await writeFile(
      path.join(DIR_BANDEJA, `${ia.slug}.json`),
      `${JSON.stringify(bandeja, null, 2)}\n`,
      'utf8',
    );

    for (const fallo of resultado.fallos) {
      registro.fallos.push({ slug: ia.slug, nombre: ia.nombre, ...fallo });
    }
    for (const aviso of resultado.avisos) {
      registro.avisos.push(`${ia.nombre}: ${aviso}`);
    }
    avisosControl.push(...avisosNombresIA(ia.slug, ia, datos.nombre_oficial));

    const planesConPrecio = datos.precios.planes
      .filter((p) => typeof p.precio_mes === 'number' && p.precio_mes >= 0);
    const entrada = {
      slug: ia.slug,
      nombre: ia.nombre,
      planes: datos.precios.planes.length,
      planes_con_precio: planesConPrecio.length,
      plan_gratis: Boolean(datos.plan_gratis.resumen),
      ofertas: datos.ofertas.length,
      privacidad: Boolean(datos.privacidad.resumen),
      especialidades: datos.especialidades.puntos.length,
      nombre_oficial: datos.nombre_oficial?.producto ?? null,
      empresa_oficial: datos.nombre_oficial?.empresa ?? null,
      estado: resultado.estado,
    };
    entrada.resumen = resumenIA(entrada);
    registro.encontrado.push(entrada);

    console.log(`  ${entrada.resumen}`);
  }

  const conDatos = registro.encontrado.filter(
    (e) => e.planes_con_precio > 0 || e.plan_gratis || e.privacidad || e.ofertas > 0,
  ).length;
  const total = registro.encontrado.length;
  const conProblemas = total - conDatos;

  registro.estado = conDatos > 0 ? 'ok' : 'fallo';
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);

  const trozos = [`Ha revisado ${total} ${total === 1 ? 'IA' : 'IAs'}: ${conDatos} con datos`];
  if (conProblemas > 0) trozos.push(`${conProblemas} con problemas`);
  registro.resumen = `${trozos.join(', ')}.`;

  await writeFile(
    path.join(DIR_REGISTRO, 'explorador.json'),
    `${JSON.stringify(registro, null, 2)}\n`,
    'utf8',
  );

  await actualizarControl(registro.resumen, registro.estado, avisosControl);

  console.log(`[explorador] ${registro.resumen} (${registro.duracion_seg} s)`);
  if (registro.fallos.length > 0) {
    console.log('[explorador] Fallos:');
    for (const fallo of registro.fallos) {
      console.log(`  - ${fallo.slug ?? '?'}: ${fallo.motivo}${fallo.url ? ` (${fallo.url})` : ''}`);
    }
  }

  return registro.estado === 'ok' ? 0 : 1;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[explorador] Error grave:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cerrarNavegador();
  });
