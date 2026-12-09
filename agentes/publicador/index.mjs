import { readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  correrBuild,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  leerTexto,
  mezclarAvisos,
  proximaEjecucion,
} from './lib/comun.mjs';
import { elegirTapa, leerCitas, leerFrontmatter, publicadasHoy, yaPublicado } from './lib/publicar.mjs';
import { evaluarCalidad, seccionesDeNovedad, motivoEnCastellano } from '../comun/calidad.mjs';
import {
  actualizarCalidadPendiente,
  aplicarDecisionesCalidad,
  escribirIndexarEnCrudo,
  leerContextoCalidad,
  leerNovedades,
  parsearFrontmatter,
} from '../comun/calidad-archivo.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_BORRADORES = path.join(RAIZ, 'agentes', 'borradores', 'novedades');
const DIR_REVISOR = path.join(RAIZ, 'agentes', 'revisor', 'estado');
const DIR_NOVEDADES = path.join(RAIZ, 'data', 'novedades');
const DIR_ESTADO = process.env.PUBLICADOR_ESTADO
  ? path.resolve(process.env.PUBLICADOR_ESTADO)
  : path.join(AQUI, 'estado');
const FICHERO_PUBLICADAS = path.join(DIR_ESTADO, 'publicadas.json');
const FICHERO_TAPA = path.join(RAIZ, 'data', 'tapa-del-dia.json');
const FICHERO_TAPAS_SERVIDAS = path.join(RAIZ, 'data', 'tapas-servidas.json');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'publicador.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const MAX_DIA = 3;
const MAX_INDEXABLES_DIA = 2;
const TIMEOUT_BUILD_MS = Number.parseInt(process.env.PUBLICADOR_BUILD_TIMEOUT_MS ?? '300000', 10);

const hash = (texto) => createHash('sha256').update(String(texto ?? '')).digest('hex');

async function listar(dir, extension) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith(extension)).sort();
  } catch {
    return [];
  }
}

function registroBase(hoy, modo) {
  return {
    agente: 'publicador',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo,
    aprobados: 0,
    pendientes: 0,
    omitidos: [],
    publicados: [],
    tapa: { actualizada: false, titulo: null, motivo: null },
    build: { ok: null, error: null },
    resumen: '',
    estado: 'ok',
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
    id: 'publicador',
    nombre: 'Publicador',
    que: 'Pasa a la web solo los borradores que aprueba el Revisor (sin IA), como mucho 3 al día, y actualiza la tapa del día.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(6),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'publicador');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }

  await escribirJson(FICHERO_CONTROL, lista);
}

async function existentesEnWeb() {
  const salida = [];
  for (const fichero of await listar(DIR_NOVEDADES, '.md')) {
    const crudo = await leerTexto(path.join(DIR_NOVEDADES, fichero));
    const frontmatter = leerFrontmatter(crudo);
    if (!frontmatter) continue;
    salida.push({
      base: path.basename(fichero, '.md'),
      titulo: frontmatter.titulo,
      urls: frontmatter.fuentes,
      fecha: frontmatter.fecha,
    });
  }
  return salida;
}

async function decisionCalidad(slug) {
  const decision = await leerJson(path.join(RAIZ, 'control', 'decisiones', `calidad-${slug}.json`), null);
  return decision?.decision === 'si';
}

function evaluarNovedad({ base, frontmatter, cuerpo, revision, contexto, hoy }) {
  const secciones = seccionesDeNovedad(cuerpo);
  const calidad = evaluarCalidad(
    'novedad',
    {
      titulo: frontmatter.titulo,
      resumen: frontmatter.resumen,
      texto: cuerpo,
      secciones,
      archivo: `${base}.md`,
    },
    {
      hoy,
      fuenteComprobada: revision?.estado === 'aprobado',
      recientes: contexto.recientes,
      textosPublicados: contexto.textosPublicados,
      aporta: revision?.segunda_opinion?.aporta,
      texto: cuerpo,
    },
  );
  return calidad;
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[publicador] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoy = hoyMadrid();
  const modo = process.env.GITHUB_ACTIONS ? 'programado (tras el Revisor)' : 'local';
  const registro = registroBase(hoy, modo);

  await aplicarDecisionesCalidad({ raiz: RAIZ });
  await actualizarCalidadPendiente({ raiz: RAIZ, hoy });

  const estado = (await leerJson(FICHERO_PUBLICADAS, { version: 1, publicadas: [] })) ?? { version: 1, publicadas: [] };
  if (!Array.isArray(estado.publicadas)) estado.publicadas = [];

  const existentes = await existentesEnWeb();
  for (const p of estado.publicadas) {
    if (!p) continue;
    if (!existentes.some((e) => e.base === p.archivo)) {
      existentes.push({
        base: p.archivo ? String(p.archivo).replace(/\.md$/, '') : null,
        titulo: p.titulo ?? null,
        urls: [p.fuente].filter(Boolean),
        fecha: p.fecha ?? null,
      });
    }
  }

  const aprobados = [];
  for (const fichero of await listar(DIR_REVISOR, '.json')) {
    const revision = await leerJson(path.join(DIR_REVISOR, fichero), null);
    if (revision?.estado !== 'aprobado' || !revision.archivo) continue;
    const base = String(revision.archivo).replace(/\.md$/, '');
    const rutaMd = path.join(DIR_BORRADORES, `${base}.md`);
    const rutaJson = path.join(DIR_BORRADORES, `${base}.json`);
    const crudo = await leerTexto(rutaMd);
    if (crudo === null) continue;
    const crudoJson = (await leerTexto(rutaJson)) ?? '';
    if (revision.hash && hash(`${crudo}\n${crudoJson}`) !== revision.hash) {
      registro.omitidos.push({ archivo: `${base}.md`, motivo: 'el borrador ha cambiado después de revisarse' });
      continue;
    }
    const frontmatter = leerFrontmatter(crudo);
    if (!frontmatter) continue;
    aprobados.push({ base, crudo, crudoJson, frontmatter, revision });
  }
  registro.aprobados = aprobados.length;

  aprobados.sort((a, b) => {
    return (
      String(a.frontmatter.fecha ?? '').localeCompare(String(b.frontmatter.fecha ?? '')) ||
      a.base.localeCompare(b.base)
    );
  });

  const candidatos = [];
  for (const aprobado of aprobados) {
    const motivo = yaPublicado({ base: aprobado.base, frontmatter: aprobado.frontmatter, existentes });
    if (motivo) {
      registro.omitidos.push({ archivo: `${aprobado.base}.md`, motivo });
      continue;
    }
    candidatos.push(aprobado);
  }
  registro.pendientes = candidatos.length;

  const contextoCalidad = await leerContextoCalidad(RAIZ);
  for (const candidato of candidatos) {
    const cuerpo = parsearFrontmatter(candidato.crudo).cuerpo;
    candidato.cuerpo = cuerpo;
    candidato.calidad = evaluarNovedad({
      base: candidato.base,
      frontmatter: candidato.frontmatter,
      cuerpo,
      revision: candidato.revision,
      contexto: contextoCalidad,
      hoy,
    });
  }

  if (candidatos.length === 0) {
    registro.resumen = aprobados.length === 0
      ? 'No había borradores aprobados pendientes.'
      : 'Todos los borradores aprobados ya están publicados.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[publicador] ${registro.resumen}`);
    return 0;
  }

  const yaHoy = publicadasHoy(estado, hoy);
  const disponibles = Math.max(0, MAX_DIA - yaHoy);
  if (disponibles === 0) {
    registro.resumen = `Ya hay ${yaHoy} novedades publicadas hoy; las demás quedan para mañana.`;
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[publicador] ${registro.resumen}`);
    return 0;
  }

  const elegidos = candidatos.slice(0, disponibles);
  const escritos = [];

  let indexablesHoy = (await leerNovedades(RAIZ)).filter(
    (n) => n.fecha === hoy && n.indexar !== false,
  ).length;
  for (const elegido of elegidos) {
    const forzada = await decisionCalidad(elegido.base);
    let indexar = forzada ? true : elegido.calidad.indexar;
    let motivo = indexar ? null : motivoEnCastellano(elegido.calidad.motivos);
    if (!forzada && indexar && indexablesHoy >= MAX_INDEXABLES_DIA) {
      indexar = false;
      motivo = `ya hay ${MAX_INDEXABLES_DIA} novedades indexables hoy`;
    }
    if (indexar) indexablesHoy += 1;
    elegido.crudo = escribirIndexarEnCrudo(elegido.crudo, { indexar, motivo });
    elegido.indexar = indexar;
    elegido.motivo_no_indexar = motivo;
    elegido.frontmatter.indexar = indexar;
  }

  for (const elegido of elegidos) {
    const destino = path.join(DIR_NOVEDADES, `${elegido.base}.md`);
    if (await existe(destino)) {
      registro.omitidos.push({ archivo: `${elegido.base}.md`, motivo: 'la novedad ya está en la web' });
      continue;
    }
    await escribirTexto(destino, elegido.crudo);
    escritos.push(destino);
  }

  if (escritos.length === 0) {
    registro.resumen = 'No se ha podido publicar ninguna novedad.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'ok', []);
    console.log(`[publicador] ${registro.resumen}`);
    return 0;
  }

  const tapaAntes = await leerJson(FICHERO_TAPA, null);
  const servidasAntes = await leerJson(FICHERO_TAPAS_SERVIDAS, null);
  let tapaNueva = null;
  let servidasNuevas = null;

  if (!tapaAntes || tapaAntes.fecha !== hoy) {
    const servidas = Array.isArray(servidasAntes) ? servidasAntes : [];
    const elegida = elegirTapa({
      candidatos: elegidos.filter((e) => escritos.some((ruta) => path.basename(ruta, '.md') === e.base)),
      servidas,
      hoy,
    });
    if (elegida) {
      tapaNueva = elegida;
      servidasNuevas = [...servidas];
      if (tapaAntes?.titulo) servidasNuevas.push({ fecha: tapaAntes.fecha ?? null, titulo: tapaAntes.titulo });
      servidasNuevas = servidasNuevas.slice(-200);
      await escribirJson(FICHERO_TAPA, tapaNueva);
      await escribirJson(FICHERO_TAPAS_SERVIDAS, servidasNuevas);
      registro.tapa = { actualizada: true, titulo: tapaNueva.titulo, motivo: null };
    } else {
      registro.tapa = {
        actualizada: false,
        titulo: tapaAntes?.titulo ?? null,
        motivo: 'ninguna novedad de hoy vale como tapa (solo cambios de precio o poco útiles)',
      };
    }
  } else {
    registro.tapa = { actualizada: false, titulo: tapaAntes.titulo ?? null, motivo: 'la tapa de hoy ya estaba puesta' };
  }

  const timeout = Number.isFinite(TIMEOUT_BUILD_MS) ? TIMEOUT_BUILD_MS : 300000;
  const compilacion = correrBuild(RAIZ, timeout);
  registro.build = { ok: compilacion.ok, error: compilacion.ok ? null : (compilacion.salida || compilacion.error || 'la web no compila') };

  if (!compilacion.ok) {
    for (const ruta of escritos) {
      await unlink(ruta).catch(() => {});
    }
    if (tapaNueva) {
      if (tapaAntes) await escribirJson(FICHERO_TAPA, tapaAntes);
      else await unlink(FICHERO_TAPA).catch(() => {});
      if (servidasAntes) await escribirJson(FICHERO_TAPAS_SERVIDAS, servidasAntes);
      else await unlink(FICHERO_TAPAS_SERVIDAS).catch(() => {});
    }
    registro.publicados = [];
    registro.tapa = { actualizada: false, titulo: tapaAntes?.titulo ?? null, motivo: 'no se ha publicado nada porque la web no compila' };
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con las novedades nuevas: no se ha publicado nada.';
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(FICHERO_REGISTRO, registro);
    await actualizarControl(registro.resumen, 'fallo', [
      {
        fecha: fechaHoraMadrid(),
        nivel: 'ojo',
        texto: 'Publicador: la web no compila con las novedades nuevas; no se ha publicado nada.',
        slug: null,
        tipo: 'build',
        confirmado: true,
        fuente: null,
        cita: null,
      },
    ]);
    console.log(`[publicador] ${registro.resumen}`);
    return 1;
  }

  const avisos = [];
  for (const elegido of elegidos) {
    if (!escritos.some((ruta) => path.basename(ruta, '.md') === elegido.base)) continue;
    const citas = leerCitas(elegido.crudoJson);
    const cita = citas[0] ?? null;
    const fuente = elegido.frontmatter.fuentes[0] ?? cita?.fuente ?? null;
    const entrada = {
      archivo: `${elegido.base}.md`,
      titulo: elegido.frontmatter.titulo,
      ia: elegido.frontmatter.ia,
      tipo: elegido.frontmatter.tipo,
      fecha: elegido.frontmatter.fecha,
      fecha_publicacion: hoy,
      fuente,
      indexar: elegido.indexar !== false,
      motivo_no_indexar: elegido.indexar === false ? elegido.motivo_no_indexar ?? null : null,
      cita: cita ? { dato: cita.dato ?? null, fuente: cita.fuente ?? null, cita: cita.cita ?? null } : null,
    };
    estado.publicadas.push(entrada);
    registro.publicados.push(entrada);
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto: `Publicador: publicada «${elegido.frontmatter.titulo}».`,
      slug: elegido.frontmatter.ia ?? null,
      tipo: 'novedad',
      confirmado: true,
      fuente,
      cita: cita?.cita ?? null,
    });
  }

  estado.publicadas = estado.publicadas.slice(-500);
  await escribirJson(FICHERO_PUBLICADAS, estado);
  await actualizarCalidadPendiente({ raiz: RAIZ, hoy });

  const total = registro.publicados.length;
  const restantes = Math.max(0, candidatos.length - total);
  registro.resumen = `Ha publicado ${total} ${total === 1 ? 'novedad' : 'novedades'}${registro.tapa.actualizada ? ' y ha puesto la tapa del día' : ''}.${restantes ? ` Quedan ${restantes} para otro momento.` : ''}`;
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(registro.resumen, 'ok', avisos);

  console.log(`[publicador] ${registro.resumen} (${registro.duracion_seg} s)`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[publicador] Error grave:', error);
    process.exitCode = 1;
  });
