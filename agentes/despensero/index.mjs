import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { esDespertador } from '../comun/marcas.mjs';
import {
  diasEntre,
  escribirJson,
  esFecha,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  mezclarAvisos,
} from '../comun/util.mjs';
import { comprobarWikidata } from './lib/comprobar.mjs';
import { descubrir, motivoDescarte } from './lib/candidatas.mjs';
import {
  aprobadasPorSergio,
  cargarAprobacion,
  dominiosYaRevisados,
  herramientaDeEntrada,
} from './lib/aprobadas.mjs';
import {
  altasDelDia,
  anadirAviso,
  debeRetirarCerrada,
  estaRetirada,
  marcarRetirada,
  marcarRevisionManual,
  motivoSaltarPasada,
  normalizarEstado,
  registrarAlta,
  registrarCerrada,
  registrarOk,
  resetearCierre,
  resolverNombre,
} from './lib/estado.mjs';
import { proponerHerramienta } from './lib/propuesta.mjs';
import {
  camposComparables,
  cambiosEntre,
  dominio,
  erroresTematicasConNombre,
  fusionarHerramientaPublicada,
  herramientasPorDominio,
  ponerHerramienta,
  quitarHerramienta,
  validarHerramienta,
  validarListaTematicas,
} from './lib/tematicas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const FICHERO_TEMATICAS = path.join(RAIZ, 'data', 'tematicas.json');
const FICHERO_FUENTES = path.join(AQUI, 'fuentes.json');
const FICHERO_ESTADO = path.join(RAIZ, 'agentes', 'despensero', 'estado', 'estado.json');
const FICHERO_PROPUESTA = path.join(RAIZ, 'agentes', 'borradores', 'tematicas.json');
const FICHERO_DETALLE = path.join(RAIZ, 'agentes', 'borradores', 'tematicas-detalle.json');
const FICHERO_REGISTRO = path.join(RAIZ, 'agentes', 'registro', 'despensero.json');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_CANDIDATAS = path.join(RAIZ, 'control', 'despensero-candidatas.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');

const TEMAS_BASE = [
  { slug: 'imagen', nombre: 'Imagen', emoji: '🎨', herramientas: [] },
  { slug: 'video', nombre: 'Vídeo', emoji: '🎬', herramientas: [] },
  { slug: 'musica', nombre: 'Música', emoji: '🎵', herramientas: [] },
  { slug: 'voz', nombre: 'Voz y audio', emoji: '🎙️', herramientas: [] },
  { slug: 'programacion', nombre: 'Programación', emoji: '💻', herramientas: [] },
  { slug: 'presentaciones', nombre: 'Presentaciones y documentos', emoji: '📊', herramientas: [] },
  { slug: 'busqueda', nombre: 'Búsqueda e investigación', emoji: '🔎', herramientas: [] },
  { slug: 'otras', nombre: 'Para una cosa concreta', emoji: '🧩', herramientas: [] },
];

const PRESUPUESTO_MS = 20 * 60 * 1000;

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

function normalizarLista(crudo) {
  const lista = Array.isArray(crudo) && crudo.length === 8 ? crudo : TEMAS_BASE;
  return lista.map((t) => ({
    slug: t.slug,
    nombre: t.nombre,
    emoji: t.emoji,
    herramientas: Array.isArray(t.herramientas) ? t.herramientas.map((h) => ({ ...h })) : [],
  }));
}

function catalogoPorHost(fuentes) {
  const mapa = new Map();
  for (const o of fuentes?.oficiales ?? []) {
    const d = dominio(o.url);
    if (d) mapa.set(d, o);
  }
  return mapa;
}

function urlOficial(herramienta, catalogo) {
  if (herramienta?.url) return herramienta.url;
  if (catalogo?.url) return catalogo.url;
  return herramienta?.fuente;
}

function coincideSolo(item, solo) {
  if (!solo) return true;
  const s = String(solo).toLowerCase();
  return (
    String(item.nombre ?? '').toLowerCase().includes(s) ||
    String(item.url ?? '').toLowerCase().includes(s) ||
    String(item.dominio ?? '').toLowerCase().includes(s)
  );
}

function resumenDe({ comprobadas, altas, bajas, cambios, actualizaciones, propuestas, avisos }) {
  const partes = [];
  if (comprobadas > 0) partes.push(`${comprobadas} ${comprobadas === 1 ? 'herramienta' : 'herramientas'} revisada${comprobadas === 1 ? '' : 's'} en Wikidata`);
  if (altas > 0) partes.push(`${altas} ${altas === 1 ? 'alta' : 'altas'}`);
  if (bajas > 0) partes.push(`${bajas} ${bajas === 1 ? 'baja' : 'bajas'}`);
  if (cambios > 0) partes.push(`${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}`);
  if (actualizaciones > 0) partes.push(`${actualizaciones} ${actualizaciones === 1 ? 'fecha puesta al día' : 'fechas puestas al día'}`);
  if (propuestas > 0) partes.push(`${propuestas} ${propuestas === 1 ? 'propuesta para Claude' : 'propuestas para Claude'}`);
  if (partes.length === 0) {
    return avisos > 0
      ? `No ha podido comprobar nada hoy: ${avisos} ${avisos === 1 ? 'aviso' : 'avisos'}.`
      : 'No había nada que comprobar hoy.';
  }
  const aviso = avisos > 0 ? ` ${avisos} ${avisos === 1 ? 'aviso' : 'avisos'}.` : '';
  const sinCambiosDeFondo = altas === 0 && bajas === 0 && cambios === 0;
  const inicio = comprobadas > 0 && sinCambiosDeFondo ? 'Ha comprobado' : 'Ha dejado';
  return `${inicio} ${partes.join(', ')}.${aviso}`;
}

function erroresDeHerramienta(herramienta, tema, temas) {
  return validarHerramienta(
    { ...herramienta, tema },
    { temas, exigirCita: false, esNueva: true },
  ).errores;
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
    id: 'despensero',
    nombre: 'Despensero',
    que: 'Rellena y mantiene «Por temática»: busca herramientas nuevas, consulta Wikidata (datos CC0) para saber qué hacen y deja la propuesta al Revisor. Máximo 3 altas al día.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: (() => {
      const ahora = new Date();
      const objetivo = new Date(`${ahora.toISOString().slice(0, 10)}T06:40:00Z`);
      if (objetivo <= ahora) objetivo.setUTCDate(objetivo.getUTCDate() + 1);
      return fechaHoraMadrid(objetivo);
    })(),
    resumen,
  };
  const indice = lista.findIndex((x) => x?.id === 'despensero');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }
  await escribirJson(FICHERO_CONTROL, lista);
}

async function guardarCandidatas(propuestas, hoy, tematicas, { fuentes = {}, yaRevisados = new Set() } = {}) {
  const lista = Array.isArray(propuestas) ? propuestas : [];
  const actual = await leerJson(FICHERO_CANDIDATAS, null);
  if (lista.length === 0 && !actual) return 0;
  const previas = Array.isArray(actual?.candidatas) ? actual.candidatas : [];
  const mapa = new Map(previas.map((p) => [String(p.url ?? p.nombre ?? '').toLowerCase(), p]));
  const yaEnWeb = herramientasPorDominio(tematicas);

  for (const p of lista) {
    const clave = String(p.url ?? p.nombre ?? '').toLowerCase();
    const d = dominio(p.url);
    if (d && yaEnWeb.has(d)) continue;
    if (d && yaRevisados.has(d)) continue;
    const esPrensa = /art[ií]culo de prensa/i.test(String(p.motivo ?? ''));
    mapa.set(clave, {
      nombre: p.nombre ?? null,
      titulo: p.titulo ?? null,
      url: p.url ?? null,
      dominio: d,
      fuente: p.fuente ?? null,
      motivo: p.motivo ?? 'sin Wikidata: revisión a mano de Claude',
      rutas_sugeridas: d && !esPrensa ? ['/'] : [],
      visto: hoy,
    });
  }

  const vigentes = [];
  for (const c of mapa.values()) {
    const d = c.dominio ?? dominio(c.url);
    if (d && yaEnWeb.has(d)) continue;
    // Lo que Claude ya revisó o Sergio ya decidió no vuelve a la lista.
    if (d && yaRevisados.has(d)) continue;
    // Las noticias de compañías y lo que no habla de IA tampoco (limpia
    // también las propuestas viejas guardadas antes de este filtro).
    if (motivoDescarte({ titulo: c.titulo ?? c.nombre, url: c.url }, fuentes)) continue;
    vigentes.push(c);
  }
  const candidatas = vigentes.slice(-100);
  await escribirJson(FICHERO_CANDIDATAS, {
    version: 1,
    actualizado: fechaHoraMadrid(),
    nota: 'Propuestas del Despensero para que Claude revise a mano. Se busca qué hace cada herramienta en Wikidata (CC0); la web de la herramienta no se abre nunca.',
    candidatas,
  });
  return candidatas.length;
}

function construirCola({ actual, fuentes, estado, candidatos, hoy, diasRevision, maxAltas, altasHoy }) {
  const catalogo = catalogoPorHost(fuentes);
  const yaEnWeb = herramientasPorDominio(actual);
  const reintentarDias = Math.max(1, Number(fuentes?.presupuesto?.reintentar_dias ?? 7));
  const cola = [];
  const vistos = new Set();

  const puedeReintentar = (d) => {
    const e = estado.herramientas[d];
    if (!e?.ultima_comprobacion) return true;
    // Estado de la etapa antigua (cuando se abrían webs): se vuelve a mirar
    // una vez con Wikidata sin arrastrar los enfriamientos de entonces.
    if (e.metodo !== 'wikidata') return true;
    const dias = diasEntre(e.ultima_comprobacion, hoy);
    if (e.revision_manual === true) {
      // Sin ficha en Wikidata: no se toca, se vuelve a mirar al ciclo normal.
      return dias === null || dias >= diasRevision;
    }
    if (!e.ultimo_error) return true;
    const ultimo = e.fallos?.[e.fallos.length - 1];
    const espera = ultimo?.definitivo ? 1 : reintentarDias;
    return dias === null || dias >= espera;
  };

  const empujar = (item, { cooldown = false } = {}) => {
    const d = dominio(item.url);
    if (!d || vistos.has(d)) return;
    if (cooldown && !puedeReintentar(d)) return;
    vistos.add(d);
    cola.push({ ...item, dominio: d });
  };

  for (const tema of actual) {
    for (const h of tema.herramientas ?? []) {
      const d = dominio(h.url);
      if (!d) continue;
      const cat = catalogo.get(d) ?? null;
      const base = {
        nombre: h.nombre,
        url: h.url,
        pagina_url: urlOficial(h, cat),
        tema: tema.slug,
        titulo: h.nombre,
        existente: h,
        catalogo: cat,
      };
      const pendienteCierre =
        estado.herramientas[d]?.ultimo_estado_cierre === 'cerrada' &&
        Number(estado.herramientas[d]?.racha_cerrada ?? 0) < 2;
      // Una herramienta revisada a mano no necesita Wikidata: no se reabre
      // todos los días por eso. Se mira al ciclo normal o si le falta algo.
      const faltaWikidata = !h.wikidata && !h.revisado_a_mano;
      if (faltaWikidata || !h.comprobado || !h.fuente || pendienteCierre) {
        empujar({ ...base, tipo: h.wikidata ? 'revisar' : 'rellenar' }, { cooldown: true });
        continue;
      }
      const dias = diasEntre(h.comprobado, hoy);
      if (dias !== null && dias >= diasRevision) {
        empujar({ ...base, tipo: 'revisar' }, { cooldown: true });
      }
    }
  }

  if (altasHoy < maxAltas) {
    // Semillas: las herramientas que ya conoce la lista oficial (las 19 que
    // puso Claude y las que se vayan aprobando). Si ya están en la web, no se
    // repiten; si faltan, entran por turnos (máximo 3 al día).
    for (const o of fuentes.oficiales ?? []) {
      const d = dominio(o.url);
      if (!d || yaEnWeb.has(d) || estaRetirada(estado, d)) continue;
      empujar(
        {
          nombre: o.nombre,
          url: o.url,
          pagina_url: o.url,
          tema: o.tema ?? null,
          titulo: o.nombre,
          origen: 'lista-oficial',
          catalogo: o,
          tipo: 'alta',
        },
        { cooldown: true },
      );
    }

    for (const c of candidatos) {
      const d = dominio(c.url);
      if (!d || yaEnWeb.has(d) || estaRetirada(estado, d)) continue;
      empujar(
        {
          nombre: c.nombre,
          url: c.url,
          pagina_url: c.url,
          tema: c.tema ?? null,
          titulo: c.titulo,
          fuente: c.fuente,
          origen: c.origen,
          catalogo: (fuentes.oficiales ?? []).find((o) => dominio(o.url) === d) ?? null,
          tipo: 'alta',
        },
        { cooldown: true },
      );
    }
  }

  const orden = { rellenar: 0, revisar: 1, alta: 2 };
  cola.sort((a, b) => {
    const t = (orden[a.tipo] ?? 9) - (orden[b.tipo] ?? 9);
    if (t !== 0) return t;
    const fa = a.existente?.comprobado ?? '0000-00-00';
    const fb = b.existente?.comprobado ?? '0000-00-00';
    return String(fa).localeCompare(String(fb));
  });
  return cola;
}

async function main() {
  const arranque = Date.now();

  if (await existe(FICHERO_PARADA)) {
    console.log('[despensero] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const hoyEnv = String(process.env.DESPENSERO_HOY ?? '').trim();
  const hoy = esFecha(hoyEnv) ? hoyEnv : hoyMadrid();
  const solo = (process.env.DESPENSERO_SOLO ?? '').trim();
  const despertador = esDespertador(process.env.TOKENTAPAS_ORIGEN);
  const horaMadrid = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(new Date()),
  );
  const motivoSalto = motivoSaltarPasada({
    evento: process.env.GITHUB_EVENT_NAME,
    despertador,
    solo,
    horaMadrid,
    hoy,
    previo: await leerJson(FICHERO_REGISTRO, null),
  });
  if (motivoSalto === 'hora') {
    console.log(`[despensero] Son las ${horaMadrid}:xx en Madrid; todavía no toca (07:40). La pasada de las 05:40 UTC es solo para el horario de verano.`);
    return 0;
  }
  if (motivoSalto === 'repetida') {
    console.log(`[despensero] Ya se hizo la pasada programada de hoy (${hoy}). La hora de respaldo no hace nada.`);
    return 0;
  }
  const sinAltas = process.env.DESPENSERO_SIN_ALTAS === '1';
  const fuentes = (await leerJson(FICHERO_FUENTES, null)) ?? {};
  const actual = normalizarLista(await leerJson(FICHERO_TEMATICAS, null));
  const estado = normalizarEstado(await leerJson(FICHERO_ESTADO, null));
  const diasRevision = Number(fuentes?.presupuesto?.dias_revision ?? 30);
  const maxAltas = Math.max(0, Math.min(3, Number(process.env.DESPENSERO_MAX_ALTAS ?? fuentes?.presupuesto?.max_altas ?? 3)));
  const maxComprobaciones = Math.max(1, Math.min(20, Number(process.env.DESPENSERO_MAX_COMPROBACIONES ?? fuentes?.presupuesto?.max_comprobaciones ?? 10)));
  const altasPrevias = Math.max(
    altasDelDia(estado, hoy).length,
    actual.reduce((n, t) => n + (t.herramientas ?? []).filter((h) => h.alta === hoy).length, 0),
  );

  const registro = {
    agente: 'despensero',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: solo
      ? `manual (${solo})`
      : process.env.GITHUB_EVENT_NAME === 'schedule' || despertador
        ? 'programado'
        : process.env.GITHUB_ACTIONS
          ? 'manual'
          : 'local',
    descubrimiento: { candidatos: 0, propuestas: 0, descartes: 0, fuentes: [] },
    comprobaciones: [],
    altas: [],
    bajas: [],
    cambios: [],
    actualizaciones: [],
    descartes: [],
    avisos: [],
    propuesta: { escrita: false, archivo: null, motivo: null },
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
  };

  let propuestasControl = [];
  let candidatos = [];
  if (!solo && process.env.DESPENSERO_BUSCAR !== '0') {
    const descubierto = await descubrir({
      fuentes,
      hoy,
      limite: Number(fuentes?.presupuesto?.max_candidatas ?? 12),
    });
    candidatos = descubierto.candidatos;
    propuestasControl = descubierto.propuestas;
    registro.descubrimiento = {
      candidatos: candidatos.length,
      propuestas: propuestasControl.length,
      descartes: descubierto.descartes.length,
      fuentes: (fuentes?.descubrimiento?.rss ?? []).map((f) => f.url),
    };
    for (const d of descubierto.descartes.slice(0, 20)) {
      registro.descartes.push({ nombre: d.nombre, url: d.url, motivo: d.motivo });
    }
  }

  const cola = construirCola({
    actual,
    fuentes,
    estado,
    candidatos,
    hoy,
    diasRevision,
    maxAltas,
    altasHoy: altasPrevias,
  }).filter((i) => coincideSolo(i, solo));

  const pendientes = cola.slice(0, maxComprobaciones);
  let propuesta = clonar(actual);
  let altasHoy = altasPrevias;
  let comprobadas = 0;
  const bajas = [];
  // Las altas no se apuntan en estado.json hasta que la propuesta se escribe.
  const altasPendientes = [];

  // Primero, las herramientas que Claude revisó a mano y Sergio aprobó con
  // «Vale» en La cocina. Van tal cual las dejó Claude y cuentan para el
  // máximo de 3 altas al día; las que no quepan entran otro día.
  const aprobacion = await cargarAprobacion(RAIZ);
  const yaRevisados = dominiosYaRevisados(aprobacion);
  for (const e of aprobadasPorSergio(aprobacion)) {
    if (!coincideSolo(e, solo)) continue;
    if (herramientasPorDominio(propuesta).has(e.dominio)) continue;
    if (estaRetirada(estado, e.dominio)) continue;
    if (sinAltas || altasHoy >= maxAltas) {
      registro.avisos.push(`${e.nombre}: aprobada por Sergio; entra otro día (máximo de altas).`);
      continue;
    }
    const herramienta = herramientaDeEntrada(e, hoy);
    const erroresHerramienta = erroresDeHerramienta(herramienta, e.tema, actual);
    if (erroresHerramienta.length > 0) {
      registro.avisos.push(`${e.nombre}: ${erroresHerramienta.join('; ')}; no entra hasta que se corrija.`);
      continue;
    }
    const antes = propuesta;
    propuesta = ponerHerramienta(propuesta, e.tema, herramienta);
    if (propuesta === antes) {
      registro.avisos.push(`${e.nombre}: la temática «${e.tema}» no existe; no se puede dar de alta.`);
      continue;
    }
    altasHoy += 1;
    altasPendientes.push({ dominio: e.dominio, nombre: e.nombre, tema: e.tema, fecha: hoy });
    registro.altas.push({ ...herramienta, dominio: e.dominio, tema: e.tema, cambio_nombre: null, aprobada_por: 'sergio' });
  }

  if (pendientes.length > 0 && !process.env.DEEPSEEK_API_KEY) {
    registro.avisos.push('Falta DEEPSEEK_API_KEY: no se puede comprobar ni proponer nada.');
    registro.estado = 'fallo';
  }

  for (const item of pendientes) {
    if (Date.now() - arranque > PRESUPUESTO_MS) {
      registro.avisos.push('Se ha acabado el tiempo; el resto queda para la próxima pasada.');
      break;
    }
    if (!process.env.DEEPSEEK_API_KEY) break;
    if (item.tipo === 'alta' && (sinAltas || altasHoy >= maxAltas)) continue;

    const candidato = {
      nombre: item.nombre,
      titulo: item.titulo,
      url: item.url,
      pagina_url: item.url,
      tema: item.tema ?? null,
    };

    const wiki = await comprobarWikidata({ nombre: item.nombre, url: item.url, dominio: item.dominio });
    if (!wiki.ok) {
      const motivo = wiki.motivo ?? 'Wikidata no ha dado una ficha';
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: false, motivo });
      // Cualquier pasada que no sea «cerrada» rompe la racha de cierres.
      if (item.tipo !== 'alta') resetearCierre(estado, item.dominio);

      if (wiki.bloqueada) {
        registro.estado = 'fallo';
        registro.avisos.push(`Wikidata está bloqueada: ${motivo}`);
        anadirAviso(estado, { nivel: 'ojo', texto: `Despensero: Wikidata está bloqueada (${motivo}).` });
        continue;
      }
      if (wiki.transitorio) {
        registro.avisos.push(`${item.nombre}: ${motivo}. Se deja para otro día.`);
        continue;
      }

      // Sin ficha (o sin una web que coincida): no hay alta.
      if (item.tipo === 'alta') {
        const motivoClaude = 'sin Wikidata: revisión a mano de Claude';
        propuestasControl.push({
          nombre: item.nombre,
          titulo: item.titulo,
          url: item.url,
          fuente: item.fuente,
          motivo: motivoClaude,
        });
        registro.descartes.push({ nombre: item.nombre, url: item.url, motivo: motivoClaude });
      } else {
        const nuevo = marcarRevisionManual(estado, {
          dominio: item.dominio,
          nombre: item.nombre,
          url: item.url,
          tema: item.tema,
          fuente: item.url,
          fecha: hoy,
          motivo,
        });
        if (nuevo) {
          const texto = `${item.nombre} no está en Wikidata: la revisa Claude a mano.`;
          anadirAviso(estado, { nivel: 'ojo', texto });
          registro.avisos.push(texto);
        }
      }
      continue;
    }

    // Lo revisado a mano manda: como mucho se pone al día `comprobado`. No se
    // llama a DeepSeek ni se toca nombre, frase, cita, fuente, url, tema ni se
    // retira por lo que diga Wikidata.
    if (item.tipo !== 'alta' && item.existente?.revisado_a_mano) {
      registrarOk(estado, {
        dominio: item.dominio,
        nombre: item.existente.nombre ?? item.nombre,
        url: item.url,
        tema: item.tema,
        fuente: wiki.fuente,
        fecha: hoy,
      });
      comprobadas += 1;
      const nueva = fusionarHerramientaPublicada(item.existente, {}, { hoy });
      propuesta = ponerHerramienta(propuesta, item.tema, nueva);
      registro.comprobaciones.push({
        ...candidato,
        tipo: item.tipo,
        ok: true,
        motivo: 'revisada a mano: solo se pone al día la fecha de comprobación',
      });
      continue;
    }

    // Hay ficha en Wikidata: la comprobación cuenta. Nunca se retira por no
    // encontrarla, por un 429 ni porque la API no responda.
    if (wiki.cerrada) {
      const e = registrarCerrada(estado, {
        dominio: item.dominio,
        nombre: item.nombre,
        url: item.url,
        tema: item.tema,
        fuente: wiki.fuente,
        fecha: hoy,
      });
      comprobadas += 1;
      if (item.tipo !== 'alta' && debeRetirarCerrada(estado, item.dominio)) {
        propuesta = quitarHerramienta(propuesta, item.url);
        marcarRetirada(estado, item.dominio);
        const baja = {
          dominio: item.dominio,
          nombre: item.nombre,
          tema: item.tema,
          motivo: 'Wikidata la marca como cerrada o descontinuada (P576/P2669)',
          fallos: e.racha_cerrada,
          fechas: e.cerrada_fechas.slice(-2),
        };
        bajas.push(baja);
        registro.bajas.push(baja);
        anadirAviso(estado, {
          nivel: 'ojo',
          texto: `Despensero: se retira ${item.nombre} porque Wikidata la marca como cerrada dos pasadas seguidas.`,
        });
      } else {
        registro.avisos.push(`${item.nombre}: Wikidata la marca como cerrada; si se repite en otra pasada, se retira.`);
      }
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: true, motivo: 'Wikidata la marca como cerrada' });
      continue;
    }

    // Un cambio de nombre de Wikidata no se aplica hasta que se repita al día
    // siguiente. Las altas nuevas no pasan por aquí: no hay nombre anterior.
    const decisionNombre = item.tipo === 'alta'
      ? { nombre: wiki.nombre ?? item.nombre, cambio: false, confirmado: false, fechas: [] }
      : resolverNombre(estado, {
          dominio: item.dominio,
          nombreActual: item.existente?.nombre ?? item.nombre,
          nombreWikidata: wiki.nombre,
          fecha: hoy,
        });
    const wikiParaFicha = decisionNombre.nombre === wiki.nombre
      ? wiki
      : { ...wiki, nombre: decisionNombre.nombre };

    registrarOk(estado, {
      dominio: item.dominio,
      nombre: decisionNombre.confirmado ? decisionNombre.nombre : item.nombre,
      url: item.url,
      tema: item.tema,
      fuente: wiki.fuente,
      fecha: hoy,
    });
    comprobadas += 1;

    if (!wiki.descripcion) {
      const motivo = 'Wikidata no trae una descripción para saber qué hace: revisión a mano de Claude';
      if (item.tipo === 'alta') {
        propuestasControl.push({
          nombre: item.nombre,
          titulo: item.titulo,
          url: item.url,
          fuente: item.fuente,
          motivo,
        });
        registro.descartes.push({ nombre: item.nombre, url: item.url, motivo });
      } else {
        const nuevo = marcarRevisionManual(estado, {
          dominio: item.dominio,
          nombre: item.nombre,
          url: item.url,
          tema: item.tema,
          fuente: wiki.fuente,
          fecha: hoy,
          motivo,
        });
        if (nuevo) {
          const texto = `${item.nombre} no tiene una descripción clara en Wikidata: la revisa Claude a mano.`;
          anadirAviso(estado, { nivel: 'ojo', texto });
          registro.avisos.push(texto);
        }
      }
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: false, motivo });
      continue;
    }

    const resultado = await proponerHerramienta({
      candidato,
      wikidata: wikiParaFicha,
      temas: actual.map((t) => ({ slug: t.slug, nombre: t.nombre })),
      hoy,
      existente: item.existente ?? null,
    });

    if (!resultado.ok) {
      const motivo = resultado.motivo ?? (resultado.errores ?? []).join('; ');
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: false, motivo: motivo || 'sin propuesta' });
      if (resultado.descartado) {
        registro.descartes.push({ nombre: item.nombre, url: item.url, motivo });
        const motivoClaude = `sin confirmar en Wikidata: ${motivo || 'revisión a mano de Claude'}`;
        if (item.tipo === 'alta') {
          propuestasControl.push({
            nombre: item.nombre,
            titulo: item.titulo,
            url: item.url,
            fuente: item.fuente,
            motivo: motivoClaude,
          });
        } else {
          const nuevo = marcarRevisionManual(estado, {
            dominio: item.dominio,
            nombre: item.nombre,
            url: item.url,
            tema: item.tema,
            fuente: wiki.fuente,
            fecha: hoy,
            motivo: motivoClaude,
          });
          if (nuevo) {
            const texto = `${item.nombre} no se puede confirmar con Wikidata: la revisa Claude a mano.`;
            anadirAviso(estado, { nivel: 'ojo', texto });
            registro.avisos.push(texto);
          }
        }
      } else {
        registro.avisos.push(`${item.nombre}: ${motivo || 'DeepSeek no ha respondido'}`);
      }
      continue;
    }

    if (item.tipo === 'alta') {
      if (sinAltas || altasHoy >= maxAltas) {
        registro.avisos.push(`${item.nombre}: queda para otro día (máximo de altas).`);
        continue;
      }
      if (herramientasPorDominio(propuesta).has(item.dominio)) continue;
      const erroresHerramienta = erroresDeHerramienta(resultado.herramienta, resultado.tema, actual);
      if (erroresHerramienta.length > 0) {
        const nombre = resultado.herramienta?.nombre ?? item.nombre;
        registro.avisos.push(`${nombre}: ${erroresHerramienta.join('; ')}; no entra hasta que se corrija.`);
        continue;
      }
      altasHoy += 1;
      altasPendientes.push({
        dominio: item.dominio,
        nombre: resultado.herramienta.nombre,
        tema: resultado.tema,
        fecha: hoy,
      });
      propuesta = ponerHerramienta(propuesta, resultado.tema, resultado.herramienta);
      registro.altas.push({
        ...resultado.herramienta,
        dominio: item.dominio,
        tema: resultado.tema,
        cambio_nombre: resultado.cambio_nombre ?? null,
      });
    } else {
      // Nunca se quitan datos buenos: la frase y la fuente publicadas se
      // conservan si ya eran válidas, y una cita que ya estaba no se borra.
      const nueva = fusionarHerramientaPublicada(item.existente, resultado.herramienta, { hoy });
      propuesta = ponerHerramienta(propuesta, resultado.tema ?? item.tema, nueva);
      const cambioNombre = resultado.cambio_nombre
        ? { ...resultado.cambio_nombre, fechas: decisionNombre.fechas ?? [] }
        : null;
      const cambioDeFondo =
        item.existente &&
        (camposComparables(item.existente) !== camposComparables(nueva) || cambioNombre);
      if (cambioDeFondo) {
        registro.cambios.push({
          dominio: item.dominio,
          nombre: nueva.nombre,
          nombre_antes: item.existente.nombre,
          cambio_nombre: cambioNombre,
          antes: item.existente.frase,
          despues: nueva.frase,
          cita: nueva.cita,
          fuente: nueva.fuente,
          wikidata: nueva.wikidata,
        });
      }
    }
    registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: true, motivo: null });
  }

  const cambios = cambiosEntre(actual, propuesta);
  // Las fichas que solo cambian de fuente (de la web oficial a Wikidata) no
  // han cambiado de frase ni de nombre, pero sí son un cambio para el Revisor.
  for (const c of cambios.cambios) {
    if (registro.cambios.some((x) => x.dominio === c.dominio)) continue;
    registro.cambios.push({
      dominio: c.dominio,
      nombre: c.despues.nombre,
      nombre_antes: c.antes.nombre ?? null,
      cambio_nombre: null,
      antes: c.antes.frase,
      despues: c.despues.frase,
      cita: c.despues.cita ?? null,
      fuente: c.despues.fuente ?? null,
      wikidata: c.despues.wikidata ?? null,
      ficha_wikidata: true,
    });
  }
  registro.actualizaciones = cambios.actualizaciones.map((a) => ({
    dominio: a.dominio,
    nombre: a.despues.nombre,
    comprobado: a.despues.comprobado,
  }));
  const errores = erroresTematicasConNombre(validarListaTematicas(propuesta, { actual }), propuesta);
  if (errores.length > 0) {
    registro.propuesta = { escrita: false, archivo: null, motivo: errores.slice(0, 6).join('; ') };
    registro.avisos.push(`La propuesta no es válida: ${errores.slice(0, 4).join('; ')}`);
    registro.estado = 'fallo';
  } else if (
    cambios.altas.length + cambios.bajas.length + cambios.cambios.length + cambios.actualizaciones.length >
    0
  ) {
    await escribirJson(FICHERO_PROPUESTA, propuesta);
    for (const alta of altasPendientes) registrarAlta(estado, alta);
    await escribirJson(FICHERO_DETALLE, {
      version: 1,
      fecha: hoy,
      actualizado: fechaHoraMadrid(),
      altas: cambios.altas.map((a) => {
        const info = registro.altas.find((x) => x.dominio === a.dominio) ?? null;
        return {
          dominio: a.dominio,
          tema: a.tema,
          nombre: a.herramienta.nombre,
          fuente: a.herramienta.fuente ?? a.herramienta.url ?? null,
          wikidata: a.herramienta.wikidata ?? null,
          cita: a.herramienta.cita ?? null,
          cambio_nombre: info?.cambio_nombre ?? null,
          aprobada_por: info?.aprobada_por ?? null,
          alta: a.herramienta.alta ?? hoy,
          fecha: hoy,
        };
      }),
      bajas,
      cambios: cambios.cambios.map((c) => {
        const info = registro.cambios.find((x) => x.dominio === c.dominio) ?? null;
        return {
          dominio: c.dominio,
          tema_anterior: c.tema_anterior,
          tema: c.tema,
          antes: c.antes.frase,
          despues: c.despues.frase,
          fuente: c.despues.fuente ?? c.despues.url ?? null,
          wikidata: c.despues.wikidata ?? null,
          cita: c.despues.cita ?? null,
          nombre_antes: info?.nombre_antes ?? null,
          cambio_nombre: info?.cambio_nombre ?? null,
        };
      }),
      actualizaciones: cambios.actualizaciones.map((a) => ({
        dominio: a.dominio,
        tema: a.tema,
        comprobado: a.despues.comprobado ?? null,
      })),
      comprobaciones: registro.comprobaciones.length,
      avisos: registro.avisos.slice(-20),
    });
    registro.propuesta = { escrita: true, archivo: 'agentes/borradores/tematicas.json', motivo: null };
  } else {
    registro.propuesta = { escrita: false, archivo: null, motivo: 'no ha cambiado nada' };
  }

  for (const tema of propuesta) {
    const n = Array.isArray(tema.herramientas) ? tema.herramientas.length : 0;
    if (n > 15) {
      const texto = `Despensero: la temática «${tema.nombre}» pasa de 15 herramientas (${n}). Claude tiene que adaptar la página.`;
      if (!estado.avisos.some((a) => a.texto === texto)) {
        anadirAviso(estado, { nivel: 'ojo', texto });
      }
      if (!registro.avisos.includes(texto)) registro.avisos.push(texto);
    }
  }

  const guardadas = await guardarCandidatas(propuestasControl, hoy, actual, { fuentes, yaRevisados });
  if (guardadas > 0) {
    registro.avisos.push(`${guardadas} propuestas para Claude en control/despensero-candidatas.json.`);
  }

  estado.actualizado = fechaHoraMadrid();
  await escribirJson(FICHERO_ESTADO, estado);

  registro.resumen = resumenDe({
    comprobadas,
    altas: registro.altas.length,
    bajas: registro.bajas.length,
    cambios: cambios.cambios.length,
    actualizaciones: registro.actualizaciones.length,
    propuestas: guardadas,
    avisos: registro.avisos.length,
  });
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
  await escribirJson(FICHERO_REGISTRO, registro);
  await actualizarControl(
    registro.resumen,
    registro.estado,
    estado.avisos.slice(-10).map((a) => ({
      fecha: a.fecha ?? fechaHoraMadrid(),
      nivel: a.nivel ?? 'ojo',
      texto: a.texto,
      slug: null,
      tipo: 'tematicas',
      confirmado: false,
      fuente: null,
      cita: null,
    })),
  );

  console.log(`[despensero] ${registro.resumen} (${registro.duracion_seg} s)`);
  for (const aviso of registro.avisos.slice(-8)) console.log(`  aviso: ${aviso}`);
  return registro.estado === 'ok' ? 0 : 1;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[despensero] Error grave:', error);
    process.exitCode = 1;
  });
