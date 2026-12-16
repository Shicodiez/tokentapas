// Rehacer novedades publicadas (9 dic 2026). Reescribe con el formato de
// reportaje las novedades que todavía no lo tienen, sin cambiar su fecha ni su
// slug. Vuelve a leer la fuente oficial y pasa por el Revisor y el filtro de
// calidad. Se lanza a mano y hace como máximo 3 al día.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  borrar,
  claveURL,
  contarPalabras,
  escribirJson,
  escribirTexto,
  hoyMadrid,
  leerJson,
  leerTexto,
} from '../comun/util.mjs';
import { parsearFrontmatter } from '../comun/calidad-archivo.mjs';
import { evaluarCalidad, motivoEnCastellano, seccionesDeNovedad } from '../comun/calidad.mjs';
import { separarActualizaciones } from '../comun/actualizaciones-texto.mjs';
import { redactarNovedad } from '../redactor/lib/redactar.mjs';
import { construirContextoTokenTapas } from '../redactor/lib/contexto.mjs';
import { ampliarConAyudaGoogle } from '../redactor/lib/ayuda-google.mjs';
import { revisarBorrador } from '../revisor/lib/revisar.mjs';
import { cargarPagina } from '../explorador/lib/paginas.mjs';
import { correrBuild } from '../publicador/lib/comun.mjs';
import { pedir, pedirJson } from '../comun/red.mjs';
import { parsearFeed, textoDeItem } from '../comun/rss.mjs';
import { cargarFuentes, configDe } from '../redactor/lib/fuentes.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const FICHERO_ESTADO = path.join(AQUI, 'estado', 'rehacer-novedades.json');
const MAX_DIA = 3;

export function esReportaje(crudo) {
  const { datos, cuerpo } = parsearFrontmatter(crudo);
  if (datos.formato === 'reportaje') return true;
  return /^##\s+C[oó]mo encaja con lo que ya hab[ií]a/m.test(String(cuerpo ?? ''));
}

function urlsDe(datos) {
  return Array.isArray(datos.fuentes)
    ? datos.fuentes.map(String).map((u) => u.trim()).filter(Boolean)
    : typeof datos.fuentes === 'string'
      ? datos.fuentes.split(/[,\s]+/).filter(Boolean)
      : [];
}

function repoDe(url) {
  try {
    const u = new URL(url);
    if (u.hostname.toLowerCase().replace(/^www\./, '') !== 'github.com') return null;
    const partes = u.pathname.split('/').filter(Boolean);
    if (partes.length < 2) return null;
    return `${partes[0]}/${partes[1]}`;
  } catch {
    return null;
  }
}

async function leerUnaFuente(
  url,
  { cfg, abrir, pedirFn, pedirJsonFn, parsearFeedFn, textoDeItemFn },
) {
  const repo = repoDe(url);
  if (repo) {
    const api = `https://api.github.com/repos/${repo}/releases?per_page=30`;
    const r = await pedirJsonFn(api, { timeoutMs: 45000 });
    if (r.ok && Array.isArray(r.datos)) {
      const release = r.datos.find((x) => x?.html_url && claveURL(x.html_url) === claveURL(url));
      if (release) {
        const texto = [release.name, release.body].filter(Boolean).join('\n\n').trim();
        if (texto.length >= 400) {
          return { ok: true, texto, verificacion: { tipo: 'github', url: api, enlace: release.html_url } };
        }
      }
    }
  }

  for (const feedCfg of Array.isArray(cfg?.feeds) ? cfg.feeds : []) {
    const urlFeed = typeof feedCfg === 'string' ? feedCfg : feedCfg?.url;
    if (!urlFeed) continue;
    const r = await pedirFn(urlFeed, { timeoutMs: 45000 });
    if (!r.ok || !r.texto) continue;
    let feed;
    try {
      feed = parsearFeedFn(r.texto);
    } catch {
      continue;
    }
    const item = (feed.items ?? []).find((x) => x?.enlace && claveURL(x.enlace) === claveURL(url));
    if (!item) continue;
    const texto = textoDeItemFn(item);
    if (texto.length >= 400) {
      return { ok: true, texto, verificacion: { tipo: 'rss', url: urlFeed, enlace: item.enlace } };
    }
  }

  let pagina;
  try {
    pagina = await abrir(url);
  } catch {
    pagina = null;
  }
  if (pagina?.ok && typeof pagina.texto === 'string' && pagina.texto.length >= 400) {
    return { ok: true, texto: pagina.texto, verificacion: { tipo: 'web', url, enlace: url } };
  }

  return { ok: false, motivo: 'la fuente ya no está o no da texto suficiente' };
}

export async function leerFuenteOriginal({
  datos,
  cfg,
  abrir = cargarPagina,
  pedirFn = pedir,
  pedirJsonFn = pedirJson,
  parsearFeedFn = parsearFeed,
  textoDeItemFn = textoDeItem,
}) {
  const urls = urlsDe(datos);
  if (urls.length === 0) return { ok: false, motivo: 'la novedad no tiene fuentes' };

  const textos = [];
  const noLeidas = [];
  const vistas = new Set();
  for (const url of urls) {
    const clave = claveURL(url);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    const leida = await leerUnaFuente(url, { cfg, abrir, pedirFn, pedirJsonFn, parsearFeedFn, textoDeItemFn });
    if (leida.ok) textos.push({ url, texto: leida.texto, verificacion: leida.verificacion });
    else noLeidas.push({ url, motivo: leida.motivo });
  }

  if (noLeidas.length > 0) {
    return {
      ok: false,
      motivo: `no se puede leer ${noLeidas.map((n) => n.url).join(', ')}; la pieza no se toca`,
      noLeidas,
    };
  }
  if (textos.length === 0) return { ok: false, motivo: 'ninguna fuente da texto suficiente' };

  const texto = textos
    .map((t, i) => `TEXTO DE LA FUENTE ${i + 1} (${t.url}):\n${t.texto}`)
    .join('\n\n');
  return {
    ok: true,
    textos,
    texto,
    verificacion: textos.map((t) => t.verificacion),
  };
}

export function marcarNoIndexar(crudo, motivo) {
  const texto = String(crudo ?? '');
  const m = texto.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return texto;
  let frontmatter = m[1];
  const linea = 'indexar: false';
  if (/^indexar:\s*.*$/m.test(frontmatter)) frontmatter = frontmatter.replace(/^indexar:\s*.*$/m, linea);
  else frontmatter += `\n${linea}`;
  const motivoLinea = `motivo_no_indexar: ${JSON.stringify(String(motivo ?? 'la fuente no da para 220 palabras'))}`;
  if (/^motivo_no_indexar:\s*.*$/m.test(frontmatter)) {
    frontmatter = frontmatter.replace(/^motivo_no_indexar:\s*.*$/m, motivoLinea);
  } else {
    frontmatter += `\n${motivoLinea}`;
  }
  return `${texto.slice(0, m.index)}---\n${frontmatter}\n---${texto.slice(m.index + m[0].length)}`;
}

export async function dejarNoIndexable({ ruta, crudo, motivo, deps = {} }) {
  const nuevo = marcarNoIndexar(crudo, motivo);
  const escribir = deps.escribirTexto ?? escribirTexto;
  if (nuevo !== crudo) await escribir(ruta, nuevo);
  return {
    ok: false,
    marcada_no_indexar: true,
    archivo: path.basename(ruta),
    motivo,
    palabras_antes: contarPalabras(parsearFrontmatter(crudo).cuerpo),
  };
}

export function componerNovedadRehecha({ datos, resultado, calidad, fuentes }) {
  const fecha = String(datos.fecha ?? '');
  const tituloGoogle = resultado.titulo_google ?? datos.titulo_google ?? null;
  const lineas = [
    '---',
    `titulo: ${JSON.stringify(resultado.titulo)}`,
    ...(tituloGoogle ? [`titulo_google: ${JSON.stringify(tituloGoogle)}`] : []),
    `fecha: ${JSON.stringify(fecha)}`,
    `resumen: ${JSON.stringify(resultado.resumen)}`,
    `ia: ${JSON.stringify(datos.ia)}`,
    `tipo: ${JSON.stringify(resultado.tipo ?? datos.tipo)}`,
    'formato: "reportaje"',
    `fuentes: [${[...new Set(fuentes)].map((u) => JSON.stringify(u)).join(', ')}]`,
    `indexar: ${calidad.indexar === false ? 'false' : 'true'}`,
    ...(calidad.indexar === false
      ? [`motivo_no_indexar: ${JSON.stringify(motivoEnCastellano(calidad.motivos) ?? 'no pasa el filtro de calidad')}`]
      : []),
    '---',
    '',
    resultado.texto,
    '',
  ];
  return lineas.join('\n');
}

function actualizacionesDe(crudo) {
  const { actualizaciones } = separarActualizaciones(parsearFrontmatter(crudo).cuerpo);
  return actualizaciones;
}

// Guarda una copia del original, escribe la versión nueva en su sitio (para que
// la web la lea al compilar: solo lee data/novedades/*.md) y compila. Si la
// compilación falla, se devuelve el original tal cual.
export async function escribirConBuild({ ruta, contenido, raiz, build, timeoutMs = 300000 }) {
  const original = await leerTexto(ruta);
  if (original === null) return { ok: false, motivo: 'la novedad original no existe' };
  const copia = `${ruta}.${process.pid}.${Date.now()}.bak`;
  await escribirTexto(copia, original);
  let compilacion;
  try {
    await escribirTexto(ruta, contenido);
    const compilador = build ?? (({ raiz: r, timeoutMs: t }) => correrBuild(r, t));
    compilacion = await compilador({ raiz, timeoutMs });
  } catch (error) {
    compilacion = { ok: false, error: error.message };
  }
  if (!compilacion?.ok) {
    await escribirTexto(ruta, original);
    await borrar(copia);
    return { ok: false, motivo: 'la web no compila; se deja la novedad original', build: compilacion };
  }
  await borrar(copia);
  return { ok: true, build: compilacion };
}

function borradorDe({ datos, resultado, fuentes, citasJson, contexto }) {
  const tituloGoogle = resultado.titulo_google ?? datos.titulo_google ?? null;
  const frontmatter = [
    '---',
    `titulo: ${JSON.stringify(resultado.titulo)}`,
    ...(tituloGoogle ? [`titulo_google: ${JSON.stringify(tituloGoogle)}`] : []),
    `fecha: ${JSON.stringify(datos.fecha)}`,
    `resumen: ${JSON.stringify(resultado.resumen)}`,
    `ia: ${JSON.stringify(datos.ia)}`,
    `tipo: ${JSON.stringify(resultado.tipo ?? datos.tipo)}`,
    'formato: "reportaje"',
    `fuentes: [${[...new Set(fuentes)].map((u) => JSON.stringify(u)).join(', ')}]`,
    '---',
    '',
    resultado.texto,
    '',
  ].join('\n');
  return { crudo: frontmatter, citasJson: { ...citasJson, contexto_tokentapas: contexto } };
}

export async function rehacerNovedadArchivo({ raiz = RAIZ, ruta, hoy, deps = {} }) {
  const crudo = await leerTexto(ruta);
  if (crudo === null) return { ok: false, saltado: true, motivo: 'la novedad no existe' };
  if (esReportaje(crudo)) return { ok: false, saltado: true, motivo: 'ya está en formato reportaje' };

  const { datos } = parsearFrontmatter(crudo);
  const fuentes = await cargarFuentes(path.join(raiz, 'agentes', 'redactor', 'fuentes.json'));
  const cfg = configDe(fuentes, String(datos.ia ?? ''));
  const ficha = await leerJson(path.join(raiz, 'data', 'ias', `${datos.ia}.json`), null);
  const leerFuente = deps.leerFuente ?? leerFuenteOriginal;
  const fuente = await leerFuente({ datos, cfg });
  if (!fuente?.ok) return { ok: false, saltado: true, motivo: fuente?.motivo ?? 'la fuente ya no está' };

  const palabrasFuente = contarPalabras(fuente.texto);
  if (palabrasFuente < 220) {
    const motivo = `la fuente no da para 220 palabras (tiene ${palabrasFuente}); se queda como está y no se indexa`;
    return dejarNoIndexable({ ruta, crudo, motivo, deps });
  }

  const urlsOriginales = urlsDe(datos);
  const verificaciones = Array.isArray(fuente.verificacion)
    ? fuente.verificacion
    : fuente.verificacion
      ? [fuente.verificacion]
      : [];
  let candidato = {
    slug: String(datos.ia ?? ''),
    nombre: ficha?.nombre ?? String(datos.ia ?? ''),
    empresa: ficha?.empresa ?? '',
    tipo: String(datos.tipo ?? 'otra'),
    titulo: String(datos.titulo ?? ''),
    urls: urlsOriginales,
    textoFuente: fuente.texto,
    origen: verificaciones[0]?.tipo ?? 'web',
    feed: verificaciones.find((v) => v.tipo === 'rss')?.url ?? null,
    api: verificaciones.find((v) => v.tipo === 'github')?.url ?? null,
    datos: {
      anuncio: {
        titulo: String(datos.titulo ?? ''),
        fecha: String(datos.fecha ?? ''),
        url: urlsOriginales[0] ?? null,
      },
    },
    contexto: 'Novedad publicada que se rehace con el formato de reportaje.',
  };

  const ampliar = deps.ampliarGoogle ?? ampliarConAyudaGoogle;
  try {
    const google = await ampliar({ candidato, cfg, abrir: deps.abrir ?? cargarPagina });
    candidato = google.candidato ?? candidato;
  } catch {
    /* si la ayuda falla, se sigue con la fuente principal */
  }

  const contextoDe = deps.contexto ?? construirContextoTokenTapas;
  let contexto = null;
  try {
    contexto = await contextoDe({ raiz, candidato, hoy, excluirArchivo: path.basename(ruta) });
  } catch {
    contexto = null;
  }

  const redactar = deps.redactar ?? redactarNovedad;
  const resultado = await redactar({ candidato, hoy, contextoTokenTapas: contexto });
  if (!resultado?.ok) {
    const motivo = resultado?.motivo ?? 'no se ha podido reescribir';
    // Solo si de verdad falta texto: «copia 8 palabras» es otro fallo y no
    // puede sacar la novedad de Google.
    if (/demasiado cort[ao]|faltan palabras|no llega a \d+ palabras/i.test(motivo)) {
      return dejarNoIndexable({
        ruta,
        crudo,
        motivo: `la fuente no da para 220 palabras (${motivo})`,
        deps,
      });
    }
    return {
      ok: false,
      intento: true,
      motivo,
    };
  }
  if (resultado.formatoReportaje !== true) {
    return {
      ok: false,
      intento: true,
      motivo: 'la pieza no tiene el formato completo de reportaje (falta la entradilla)',
    };
  }

  // Los bloques de actualización que ya tenía la pieza se conservan tal cual al
  // final, con las fuentes que ya estaban en el frontmatter.
  const actualizaciones = actualizacionesDe(crudo);
  const textoFinal = [String(resultado.texto ?? '').trim(), ...actualizaciones].filter(Boolean).join('\n\n');
  const resultadoFinal = {
    ...resultado,
    titulo_google: resultado.titulo_google ?? datos.titulo_google ?? null,
    texto: textoFinal,
  };

  const fuentesFinales = [...new Set([...(candidato.urls ?? []), ...urlsOriginales])];
  const verificacion = [...verificaciones];
  for (const extra of Array.isArray(candidato.fuentesAyuda) ? candidato.fuentesAyuda : []) {
    if (extra?.url) verificacion.push({ tipo: 'web', url: extra.url, enlace: extra.url });
  }
  const citasJson = {
    titulo: resultadoFinal.titulo,
    fecha: datos.fecha,
    ia: datos.ia,
    tipo: resultadoFinal.tipo ?? datos.tipo,
    fuentes: fuentesFinales,
    origen: candidato.origen,
    fuentes_verificacion: verificacion,
    citas: resultadoFinal.citas,
  };
  const borrador = borradorDe({ datos, resultado: resultadoFinal, fuentes: fuentesFinales, citasJson, contexto });

  const iasValidas = deps.iasValidas ?? (await (async () => {
    const dir = path.join(raiz, 'data', 'ias');
    const ficheros = await readdir(dir).catch(() => []);
    const slugs = [];
    for (const f of ficheros) {
      if (!f.endsWith('.json')) continue;
      const ia = await leerJson(path.join(dir, f), null);
      if (ia?.slug) slugs.push(ia.slug);
    }
    return slugs;
  })());
  const fuentesExplorador = deps.fuentesExplorador ?? (await leerJson(path.join(raiz, 'agentes', 'explorador', 'fuentes.json'), {})) ?? {};
  const fuentesRedactor = deps.fuentesRedactor ?? fuentes;
  const revisar = deps.revisar ?? revisarBorrador;
  const revision = await revisar({
    crudo: borrador.crudo,
    citasJson: borrador.citasJson,
    companionCrudo: JSON.stringify(borrador.citasJson),
    hoy,
    abrir: deps.abrir ?? cargarPagina,
    fuentesExplorador,
    fuentesRedactor,
    iasValidas,
  });
  if (revision?.estado !== 'aprobado') {
    return {
      ok: false,
      intento: true,
      motivo: `el Revisor lo ha rechazado: ${(revision?.motivos ?? []).slice(0, 3).join('; ')}`,
    };
  }

  const contextoCalidadDe = deps.leerContexto ?? (async () => {
    const { leerContextoCalidad } = await import('../comun/calidad-archivo.mjs');
    return leerContextoCalidad(raiz);
  });
  const contextoCalidad = await contextoCalidadDe();
  const archivo = path.basename(ruta);
  const evaluar = deps.evaluar ?? ((pieza, ctx) => evaluarCalidad('novedad', pieza, ctx));
  const calidad = evaluar(
    {
      titulo: resultadoFinal.titulo,
      resumen: resultadoFinal.resumen,
      texto: resultadoFinal.texto,
      secciones: seccionesDeNovedad(resultadoFinal.texto),
      archivo,
    },
    {
      hoy,
      fuenteComprobada: true,
      recientes: (contextoCalidad.recientes ?? []).filter((r) => r.archivo !== archivo),
      textosPublicados: (contextoCalidad.textosPublicados ?? []).filter((t) => t.archivo !== archivo),
      aporta: revision.segunda_opinion?.aporta,
      texto: resultadoFinal.texto,
    },
  );
  if (calidad.indexar === false) {
    const motivo = `el filtro de calidad no lo aprueba: ${motivoEnCastellano(calidad.motivos) ?? 'no llega'}`;
    if ((calidad.motivos ?? []).some((m) => /demasiado corta/i.test(String(m)))) {
      return dejarNoIndexable({ ruta, crudo, motivo, deps });
    }
    return {
      ok: false,
      intento: true,
      motivo,
    };
  }

  const nuevo = componerNovedadRehecha({ datos, resultado: resultadoFinal, calidad, fuentes: fuentesFinales });
  const escribir = deps.escribir ?? escribirConBuild;
  const escritura = await escribir({
    ruta,
    contenido: nuevo,
    raiz,
    build: deps.build,
    timeoutMs: deps.timeoutMs,
  });
  if (!escritura.ok) {
    return { ok: false, intento: true, motivo: escritura.motivo, build: escritura.build };
  }
  return {
    ok: true,
    intento: true,
    archivo,
    titulo: resultadoFinal.titulo,
    palabras_antes: contarPalabras(parsearFrontmatter(crudo).cuerpo),
    palabras_despues: contarPalabras(resultadoFinal.texto),
  };
}

async function listarNovedades(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  } catch {
    return [];
  }
}

function valorArg(args, nombre) {
  const prefijo = `--${nombre}=`;
  const encontrado = args.find((a) => a.startsWith(prefijo));
  return encontrado ? encontrado.slice(prefijo.length).trim() : null;
}

export async function procesarRehaceres({
  raiz = RAIZ,
  hoy,
  maximo = MAX_DIA,
  solo = null,
  estadoRuta = FICHERO_ESTADO,
  deps = {},
} = {}) {
  const dirNovedades = path.join(raiz, 'data', 'novedades');
  const estado = (await leerJson(estadoRuta, null)) ?? { fecha: hoy, intentos: [], rehacidas: [] };
  const delDia =
    estado.fecha === hoy && Array.isArray(estado.intentos)
      ? { fecha: hoy, intentos: estado.intentos, rehacidas: Array.isArray(estado.rehacidas) ? estado.rehacidas : [] }
      : { fecha: hoy, intentos: [], rehacidas: [] };
  const usadosHoy = delDia.intentos.length;
  const restantes = Math.max(0, maximo - usadosHoy);
  if (restantes === 0) {
    console.log(`[rehacer] Ya se han hecho ${usadosHoy} intentos hoy; no se hace ninguno más.`);
    return { intentos: 0, rehacidas: delDia.rehacidas, estado: delDia };
  }

  const listar = deps.listar ?? (() => listarNovedades(dirNovedades));
  const rehacer = deps.rehacer ?? ((args) => rehacerNovedadArchivo({ ...args, deps }));
  const ficheros = (await listar()).filter((f) => !solo || f.includes(solo)).sort();

  let intentos = 0;
  for (const fichero of ficheros) {
    if (intentos >= restantes) break;
    const ruta = path.join(dirNovedades, fichero);
    const crudo = await leerTexto(ruta);
    if (!crudo || esReportaje(crudo)) continue;

    // Se apunta el intento ANTES de llamar a la IA: si el proceso se corta,
    // el intento ya cuenta para el límite del día.
    const entrada = {
      archivo: fichero,
      fecha: new Date().toISOString(),
      estado: 'en_curso',
      ok: null,
      motivo: null,
    };
    delDia.intentos.push(entrada);
    await escribirJson(estadoRuta, delDia);
    intentos += 1;

    console.log(`[rehacer] ${fichero}`);
    let resultado;
    try {
      resultado = await rehacer({ raiz, ruta, hoy, deps });
    } catch (error) {
      resultado = { ok: false, motivo: `error: ${error.message}` };
    }
    entrada.estado = resultado.ok ? 'ok' : resultado.saltado ? 'saltado' : 'fallido';
    entrada.ok = resultado.ok === true;
    entrada.motivo = resultado.ok ? null : resultado.motivo ?? null;
    if (resultado.ok) {
      delDia.rehacidas.push({ archivo: fichero, titulo: resultado.titulo, fecha: hoy });
      console.log(`  rehecha (${resultado.palabras_antes} → ${resultado.palabras_despues} palabras)`);
    } else if (resultado.marcada_no_indexar) {
      delDia.marcadas_no_indexar = [...(delDia.marcadas_no_indexar ?? []), { archivo: fichero, motivo: resultado.motivo }];
      console.log(`  se queda como está y se marca indexar: false (${resultado.motivo})`);
    } else {
      console.log(`  se deja como está: ${resultado.motivo}`);
    }
    await escribirJson(estadoRuta, delDia);
  }

  console.log(`[rehacer] ${delDia.rehacidas.length} rehechas hoy; ${delDia.intentos.length} intentos.`);
  return { intentos, rehacidas: delDia.rehacidas, estado: delDia };
}

export async function main(args = process.argv.slice(2)) {
  const hoyArg = valorArg(args, 'hoy');
  const hoy = /^\d{4}-\d{2}-\d{2}$/.test(hoyArg ?? '') ? hoyArg : hoyMadrid();
  const maxArg = Number.parseInt(valorArg(args, 'max') ?? `${MAX_DIA}`, 10);
  const maximo = Math.max(1, Math.min(MAX_DIA, Number.isFinite(maxArg) ? maxArg : MAX_DIA));
  const solo = valorArg(args, 'solo');
  await procesarRehaceres({ raiz: RAIZ, hoy, maximo, solo });
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((codigo) => {
    process.exitCode = codigo;
  }).catch((error) => {
    console.error('[rehacer] Error grave:', error);
    process.exitCode = 1;
  });
}
