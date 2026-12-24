// Guionista (bloque 5, 16 dic 2026): escribe como mucho una guía a fondo por
// semana (miércoles; si falla, jueves y viernes) a partir del dossier de la
// casa y la ayuda oficial de Google. Todo se comprueba con código y una
// segunda opinión antes de publicar.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  borrar,
  diasEntre,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  mezclarAvisos,
  sumarDias,
} from '../comun/util.mjs';
import { preguntarDeepSeek } from '../explorador/lib/deepseek.mjs';
import { pedir } from '../comun/red.mjs';
import { compilarParaDossier, construirDossier } from './lib/dossier.mjs';
import {
  MIN_PALABRAS_GUIA,
  SISTEMA_GUIONISTA,
  cargarCorpusPropio,
  construirUsuarioGuionista,
  guiaModelo,
  reescribirCopias,
  segundaOpinionGuionista,
  validarGuiaGenerada,
} from './lib/generar.mjs';
import { crearContextoGuias } from '../comun/guia-fondo-validacion.mjs';
import { ultimaGuiaDelGuionista } from '../comun/guias-guionista.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ ? path.resolve(process.env.TOKENTAPAS_RAIZ) : path.resolve(AQUI, '..', '..');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const MAX_TEMAS_POR_PASADA = 3;
// Cada intento corrige el anterior; los controles son los mismos en todos.
const MAX_INTENTOS = 4;
// Arreglos de frases calcadas por intento, sin volver a escribir la guía entera.
const MAX_ARREGLOS = 3;
const DIAS_GUIA_RECIENTE = 6;

export function diaSemana(fecha) {
  const d = new Date(`${fecha}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.getUTCDay();
}

export function diaPermitido(fecha) {
  return [3, 4, 5].includes(diaSemana(fecha));
}

// Solo cuentan las suyas: las guías que publica Claude no le quitan el turno.
export async function guiaMasReciente({ raiz, hoy }) {
  const doc = await leerJson(path.join(raiz, 'agentes', 'guionista', 'temas.json'), null);
  return ultimaGuiaDelGuionista(doc?.temas, hoy);
}

export async function hayGuiaReciente({ raiz, hoy, dias = DIAS_GUIA_RECIENTE } = {}) {
  const reciente = await guiaMasReciente({ raiz, hoy });
  if (!reciente) return null;
  const diferencia = diasEntre(reciente.fecha, hoy);
  if (diferencia === null || diferencia < 0 || diferencia > dias) return null;
  return { ...reciente, dias: diferencia };
}

function normalizarTemas(crudo) {
  if (!crudo || typeof crudo !== 'object') return { temas: [] };
  return {
    ...crudo,
    temas: Array.isArray(crudo.temas) ? crudo.temas : [],
  };
}

async function actualizarControl({ raiz, hoy, estado, resumen, avisos = [] }) {
  const ruta = path.join(raiz, 'control', 'agentes.json');
  let lista = await leerJson(ruta, null);
  if (!Array.isArray(lista)) lista = [];
  const fila = {
    id: 'guionista',
    nombre: 'Guionista',
    que: 'Escribe una guía a fondo cada semana a partir del dossier de la casa y la ayuda oficial, y solo la publica si pasa todos los controles.',
    estado: estado === 'fallo' ? 'fallo' : 'ok',
    ultima: fechaHoraMadrid(),
    proxima: `${sumarDias(hoy, 1)}T07:00`,
    resumen,
  };
  const indice = lista.findIndex((x) => x?.id === 'guionista');
  if (indice === -1) {
    if (avisos.length > 0) fila.avisos = mezclarAvisos([], avisos);
    lista.push(fila);
  } else {
    if (avisos.length > 0) fila.avisos = mezclarAvisos(lista[indice]?.avisos ?? [], avisos);
    lista[indice] = { ...lista[indice], ...fila };
  }
  await escribirJson(ruta, lista);
}

function avisoControl(texto, nivel = 'ojo', tipo = 'guionista') {
  return {
    fecha: fechaHoraMadrid(),
    nivel,
    texto,
    slug: null,
    tipo,
    confirmado: false,
    fuente: null,
    cita: null,
  };
}

export async function procesarGuionista({
  raiz = RAIZ,
  hoy = hoyMadrid(),
  forzar = false,
  preguntar = preguntarDeepSeek,
  pedirImpl = pedir,
  compilar = compilarParaDossier,
  verificarBuild = compilarParaDossier,
  construir = construirDossier,
  log = console.log,
} = {}) {
  const inicio = Date.now();
  const rutaTemas = path.join(raiz, 'agentes', 'guionista', 'temas.json');
  const ficheroRegistro = path.join(raiz, 'agentes', 'registro', 'guionista.json');
  const ficheroParada = path.join(raiz, 'agentes', 'PARADA');

  const registro = {
    agente: 'guionista',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: forzar ? 'forzado' : 'programado',
    estado: 'ok',
    resumen: '',
    intentos: [],
    descartados: [],
    publicada: null,
    avisos: [],
    duracion_seg: 0,
  };
  const avisosControl = [];

  const guardar = async () => {
    registro.duracion_seg = Math.round((Date.now() - inicio) / 1000);
    await escribirJson(ficheroRegistro, registro);
  };

  if (await existe(ficheroParada)) {
    registro.resumen = 'Existe agentes/PARADA. No se hace nada.';
    await guardar();
    log(`[guionista] ${registro.resumen}`);
    return { estado: 'ok', parada: true, registro, avisos: [] };
  }

  if (!forzar && !diaPermitido(hoy)) {
    registro.resumen = 'Hoy no es miércoles, jueves ni viernes: no se hace nada.';
    log(`[guionista] ${registro.resumen}`);
    return { estado: 'ok', saltado: true, registro, avisos: [] };
  }

  if (!forzar) {
    const reciente = await hayGuiaReciente({ raiz, hoy });
    if (reciente) {
      registro.resumen = `Ya hay una guía suya publicada hace ${reciente.dias} ${reciente.dias === 1 ? 'día' : 'días'} («${reciente.titulo}»): no se publica otra esta semana.`;
      await guardar();
      await actualizarControl({ raiz, hoy, estado: 'ok', resumen: registro.resumen });
      log(`[guionista] ${registro.resumen}`);
      return { estado: 'ok', saltado: true, motivo: 'guia-reciente', registro, avisos: [] };
    }
  }

  log('[guionista] Compilando la web para el dossier (sin imágenes)...');
  const buildDossier = await compilar({ raiz, timeoutMs: 600000 });
  if (!buildDossier?.ok) {
    registro.estado = 'fallo';
    registro.resumen = `La web no compila para preparar el dossier: ${(buildDossier?.salida || buildDossier?.error || 'error desconocido').slice(-300)}`;
    avisosControl.push(avisoControl(`Guionista: ${registro.resumen}`, 'ojo', 'build'));
    await guardar();
    await actualizarControl({ raiz, hoy, estado: 'fallo', resumen: registro.resumen, avisos: avisosControl });
    log(`[guionista] ${registro.resumen}`);
    return { estado: 'fallo', registro, avisos: avisosControl };
  }

  const doc = normalizarTemas(await leerJson(rutaTemas, null));
  if (doc.temas.length === 0) {
    registro.resumen = 'No hay temas en agentes/guionista/temas.json.';
    await guardar();
    await actualizarControl({ raiz, hoy, estado: 'ok', resumen: registro.resumen });
    log(`[guionista] ${registro.resumen}`);
    return { estado: 'ok', registro, avisos: [] };
  }

  // Un tema que no sale no puede atascar la cola: los que ya han fallado van
  // detrás de los que aún no se han intentado (a igualdad, manda el orden de Claude).
  const pendientes = doc.temas
    .filter((t) => (t?.estado ?? 'pendiente') === 'pendiente')
    .sort((a, b) => (Number(a?.fallos) || 0) - (Number(b?.fallos) || 0));
  if (pendientes.length === 0) {
    registro.resumen = 'No hay temas pendientes para escribir una guía.';
    await guardar();
    await actualizarControl({ raiz, hoy, estado: 'ok', resumen: registro.resumen });
    log(`[guionista] ${registro.resumen}`);
    return { estado: 'ok', registro, avisos: [] };
  }

  const contexto = crearContextoGuias(raiz);
  const temaConListas = (tema) => ({
    ...tema,
    tareas_disponibles: [...contexto.tareas].sort(),
    clases_disponibles: [...contexto.clases].sort(),
    trucos_disponibles: [...contexto.trucos].sort(),
  });

  let publicada = null;
  let temasTocados = false;

  for (const tema of pendientes.slice(0, MAX_TEMAS_POR_PASADA)) {
    if (publicada) break;
    const preparadoTema = temaConListas(tema);
    log(`[guionista] Tema: ${tema.slug}`);

    const dossier = await construir({
      raiz,
      tema: preparadoTema,
      distDir: path.join(raiz, 'dist'),
      pedirImpl,
    });

    if (!dossier?.ok) {
      const motivo = `el dossier no da para una guía honrada: ${dossier?.motivo ?? 'está vacío'}`;
      tema.estado = 'descartado';
      tema.motivo_descarte = motivo;
      temasTocados = true;
      registro.descartados.push({ slug: tema.slug, motivo });
      log(`  descartado: ${motivo}`);
      continue;
    }
    if (!dossier.comprobado) {
      const motivo = 'el dossier no trae fecha de comprobado (no se pone la fecha de hoy por defecto)';
      tema.estado = 'descartado';
      tema.motivo_descarte = motivo;
      temasTocados = true;
      registro.descartados.push({ slug: tema.slug, motivo });
      log(`  descartado: ${motivo}`);
      continue;
    }

    let preparada = null;
    let descartadoPorIA = null;
    let ultimosErrores = [];
    let falloApi = false;
    let respuestaPrevia = null;

    for (let intento = 1; intento <= MAX_INTENTOS; intento += 1) {
      let salida;
      try {
        const respuesta = await preguntar({
          sistema: SISTEMA_GUIONISTA,
          usuario: construirUsuarioGuionista({
            tema: preparadoTema,
            dossier,
            hoy,
            modelo: guiaModelo(raiz, tema.slug),
            anterior: respuestaPrevia,
            feedback: ultimosErrores,
          }),
          maxTokens: 7000,
        });
        salida = respuesta?.json ?? respuesta;
      } catch (error) {
        ultimosErrores = [`DeepSeek ha fallado: ${error.message}`];
        falloApi = true;
        registro.intentos.push({ slug: tema.slug, intento, ok: false, errores: ultimosErrores });
        continue;
      }
      falloApi = false;
      if (salida?.descartar) {
        descartadoPorIA = String(salida.motivo ?? 'la IA ha preferido no escribir la guía').slice(0, 300);
        break;
      }
      const validar = (candidata) => validarGuiaGenerada({
        salida: candidata,
        tema: preparadoTema,
        dossier,
        hoy,
        raiz,
        contexto,
      });
      let validado = validar(salida);
      let arreglos = 0;
      while (validado.soloCopias && arreglos < MAX_ARREGLOS) {
        arreglos += 1;
        let arreglada = null;
        try {
          arreglada = await reescribirCopias({ salida, copias: validado.copias, preguntar });
        } catch (error) {
          log(`  arreglo ${arreglos}: ${error.message}`);
        }
        if (!arreglada) continue;
        salida = arreglada;
        validado = validar(salida);
      }
      if (arreglos > 0) log(`  frases calcadas: ${arreglos} arreglos, ${validado.ok ? 'resuelto' : 'sin resolver'}`);
      respuestaPrevia = salida;
      if (!validado.ok) {
        ultimosErrores = validado.errores ?? [validado.motivo ?? 'la guía no es válida'];
        registro.intentos.push({ slug: tema.slug, intento, ok: false, errores: ultimosErrores });
        log(`  intento ${intento} rechazado: ${ultimosErrores.slice(0, 3).join('; ')}`);
        continue;
      }
      const opinion = await segundaOpinionGuionista({ guia: validado.guia, dossier, preguntar });
      if (!opinion.ok) {
        ultimosErrores = [
          `segunda opinión: ${opinion.motivo ?? 'la guía no se sostiene'}`,
          ...(opinion.problemas ?? []),
        ];
        registro.intentos.push({ slug: tema.slug, intento, ok: false, errores: ultimosErrores });
        log(`  intento ${intento} tumbado por la segunda opinión: ${ultimosErrores[0]}`);
        continue;
      }
      preparada = { ...validado, opinion };
      registro.intentos.push({ slug: tema.slug, intento, ok: true, arreglos, palabras: validado.palabras, parecido: validado.parecido });
      break;
    }

    if (descartadoPorIA) {
      tema.estado = 'descartado';
      tema.motivo_descarte = descartadoPorIA;
      temasTocados = true;
      registro.descartados.push({ slug: tema.slug, motivo: descartadoPorIA });
      log(`  descartado: ${descartadoPorIA}`);
      continue;
    }

    if (!preparada) {
      const motivo = ultimosErrores.slice(0, 4).join('; ') || (falloApi ? 'fallo de DeepSeek' : 'sin guía válida');
      registro.estado = falloApi ? 'fallo' : 'ok';
      if (!falloApi) {
        tema.fallos = (Number(tema.fallos) || 0) + 1;
        temasTocados = true;
      }
      registro.avisos.push(`No se ha publicado la guía de «${tema.titulo ?? tema.tema ?? tema.slug}»: ${motivo}`);
      avisosControl.push(
        avisoControl(
          `Guionista: no se ha publicado la guía de «${tema.titulo ?? tema.tema ?? tema.slug}» tras ${MAX_INTENTOS} intentos (${motivo}).`,
          'ojo',
          falloApi ? 'fuente' : 'guionista',
        ),
      );
      if (temasTocados) {
        await escribirJson(rutaTemas, doc);
      }
      registro.resumen = `No se ha publicado ninguna guía: ${motivo}`;
      await guardar();
      await actualizarControl({ raiz, hoy, estado: registro.estado, resumen: registro.resumen, avisos: avisosControl });
      log(`[guionista] ${registro.resumen}`);
      return { estado: registro.estado, registro, avisos: avisosControl, publicada: null };
    }

    // Publicar: primero el archivo, luego build y comprobación de la página.
    const rutaGuia = path.join(raiz, 'data', 'guias-fondo', `${tema.slug}.json`);
    const existia = fs.existsSync(rutaGuia);
    const anterior = existia ? await leerJson(rutaGuia, null) : null;
    await escribirJson(rutaGuia, preparada.guia);

    log(`[guionista] Comprobando que la web compila con «${tema.slug}»...`);
    const buildGuia = await verificarBuild({ raiz, timeoutMs: 600000 });
    const htmlExiste = fs.existsSync(path.join(raiz, 'dist', 'guias', tema.slug, 'index.html'));
    if (!buildGuia?.ok || !htmlExiste) {
      if (existia && anterior) await escribirJson(rutaGuia, anterior);
      else await borrar(rutaGuia);
      const motivo = !buildGuia?.ok
        ? `la web no compila con la guía (${(buildGuia?.salida || buildGuia?.error || 'error desconocido').slice(-250)})`
        : `no se ha generado dist/guias/${tema.slug}/index.html`;
      registro.estado = 'fallo';
      registro.avisos.push(`Se retira la guía «${tema.slug}»: ${motivo}`);
      avisosControl.push(avisoControl(`Guionista: se retira la guía «${tema.slug}»: ${motivo}`, 'ojo', 'build'));
      if (temasTocados) {
        await escribirJson(rutaTemas, doc);
      }
      registro.resumen = `No se ha publicado la guía de «${tema.titulo ?? tema.tema ?? tema.slug}»: ${motivo}`;
      await guardar();
      await actualizarControl({ raiz, hoy, estado: 'fallo', resumen: registro.resumen, avisos: avisosControl });
      log(`[guionista] ${registro.resumen}`);
      return { estado: 'fallo', registro, avisos: avisosControl, publicada: null };
    }

    const respaldo = {
      slug: tema.slug,
      tema: tema.titulo ?? tema.tema ?? null,
      fecha: hoy,
      comprobado: dossier.comprobado,
      palabras: preparada.palabras,
      parecido: preparada.parecido,
      fuentes: preparada.guia.fuentes,
      respaldo: preparada.respaldo,
      segunda_opinion: preparada.opinion,
    };
    await escribirJson(
      path.join(raiz, 'agentes', 'registro', `guionista-respaldo-${tema.slug}.json`),
      respaldo,
    );

    tema.estado = 'publicada';
    tema.fecha_publicada = hoy;
    tema.motivo_descarte = null;
    temasTocados = true;
    await escribirJson(rutaTemas, doc);

    publicada = {
      slug: tema.slug,
      titulo: preparada.guia.titulo,
      palabras: preparada.palabras,
      parecido: preparada.parecido,
    };
    registro.publicada = publicada;
    log(`[guionista] Guía publicada: «${preparada.guia.titulo}» (${preparada.palabras} palabras).`);
    break;
  }

  if (temasTocados && !publicada) {
    await escribirJson(rutaTemas, doc);
  }

  if (publicada) {
    registro.resumen = `Guía publicada: «${publicada.titulo}» (${publicada.palabras} palabras).`;
  } else {
    const motivos = registro.descartados.map((d) => `${d.slug}: ${d.motivo}`).join('; ');
    registro.resumen = motivos
      ? `No se ha publicado guía; temas descartados: ${registro.descartados.length} (${registro.descartados.map((d) => d.slug).join(', ')}).`
      : 'No se ha publicado ninguna guía en esta pasada.';
    registro.avisos.push(...registro.descartados.map((d) => `${d.slug}: ${d.motivo}`));
  }

  await guardar();
  await actualizarControl({
    raiz,
    hoy,
    estado: registro.estado,
    resumen: registro.resumen,
    avisos: avisosControl,
  });
  log(`[guionista] ${registro.resumen}`);
  return { estado: registro.estado, registro, avisos: avisosControl, publicada };
}

async function main() {
  const hoy = String(process.env.GUIONISTA_HOY ?? '').trim() || hoyMadrid();
  const forzar = process.env.GUIONISTA_FORZAR === '1';
  const resultado = await procesarGuionista({ raiz: RAIZ, hoy, forzar });
  return resultado.estado === 'fallo' ? 1 : 0;
}

const esCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esCli) {
  main()
    .then((codigo) => {
      process.exitCode = codigo;
    })
    .catch((error) => {
      console.error('[guionista] Error grave:', error);
      process.exitCode = 1;
    });
}

export { MIN_PALABRAS_GUIA, cargarCorpusPropio };
