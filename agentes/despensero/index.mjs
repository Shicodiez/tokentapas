import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { comprobarDominio } from '../comun/red.mjs';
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
import { comprobarPrecio } from './lib/comprobar.mjs';
import { descubrir } from './lib/candidatas.mjs';
import {
  altasDelDia,
  anadirAviso,
  debeRetirar,
  normalizarEstado,
  registrarAlta,
  registrarFallo,
  registrarOk,
} from './lib/estado.mjs';
import { proponerHerramienta } from './lib/propuesta.mjs';
import {
  cambiosEntre,
  dominio,
  herramientasPorDominio,
  ponerHerramienta,
  quitarHerramienta,
  validarListaTematicas,
} from './lib/tematicas.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const FICHERO_TEMATICAS = path.join(RAIZ, 'data', 'tematicas.json');
const FICHERO_FUENTES = path.join(AQUI, 'fuentes.json');
const FICHERO_ESTADO = path.join(AQUI, 'estado', 'estado.json');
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

function urlDePrecios(herramienta, catalogo) {
  if (herramienta.fuente_precio) return herramienta.fuente_precio;
  if (catalogo?.precio_url) return catalogo.precio_url;
  try {
    return new URL('/pricing', herramienta.url).toString();
  } catch {
    return herramienta.url;
  }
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
  if (comprobadas > 0) partes.push(`${comprobadas} ${comprobadas === 1 ? 'herramienta comprobada' : 'herramientas comprobadas'}`);
  if (altas > 0) partes.push(`${altas} ${altas === 1 ? 'alta' : 'altas'}`);
  if (bajas > 0) partes.push(`${bajas} ${bajas === 1 ? 'baja' : 'bajas'}`);
  if (cambios > 0) partes.push(`${cambios} ${cambios === 1 ? 'cambio de etiqueta' : 'cambios de etiqueta'}`);
  if (actualizaciones > 0) partes.push(`${actualizaciones} ${actualizaciones === 1 ? 'fecha puesta al día' : 'fechas puestas al día'}`);
  if (propuestas > 0) partes.push(`${propuestas} ${propuestas === 1 ? 'propuesta para Claude' : 'propuestas para Claude'}`);
  if (partes.length === 0) return 'No había nada que comprobar hoy.';
  const aviso = avisos > 0 ? ` ${avisos} ${avisos === 1 ? 'aviso' : 'avisos'}.` : '';
  const sinCambiosDeFondo = altas === 0 && bajas === 0 && cambios === 0;
  const inicio = comprobadas > 0 && sinCambiosDeFondo ? 'Ha comprobado' : 'Ha dejado';
  return `${inicio} ${partes.join(', ')}.${aviso}`;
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
    que: 'Rellena y mantiene «Por temática»: busca herramientas nuevas, comprueba su web oficial y su página de precios, y deja la propuesta al Revisor. Máximo 3 altas al día.',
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

async function guardarCandidatas(propuestas, hoy, tematicas) {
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
    if (p.url) {
      const permiso = await comprobarDominio(p.url);
      // Si el dominio ya se puede abrir, no hace falta molestar a Claude: la
      // próxima pasada del Despensero lo comprobará solo.
      if (permiso.permitido) continue;
    }
    mapa.set(clave, {
      nombre: p.nombre ?? null,
      titulo: p.titulo ?? null,
      url: p.url ?? null,
      dominio: d,
      fuente: p.fuente ?? null,
      motivo: p.motivo ?? null,
      rutas_sugeridas:
        d && !/art[ií]culo de prensa/i.test(String(p.motivo ?? '')) ? ['/', '/pricing', '/pricing/'] : [],
      visto: hoy,
    });
  }
  const vigentes = [];
  for (const c of mapa.values()) {
    const d = c.dominio ?? dominio(c.url);
    if (d && yaEnWeb.has(d)) continue;
    if (c.url) {
      const permiso = await comprobarDominio(c.url);
      if (permiso.permitido) continue;
    }
    vigentes.push(c);
  }
  const candidatas = vigentes.slice(-100);
  await escribirJson(FICHERO_CANDIDATAS, {
    version: 1,
    actualizado: fechaHoraMadrid(),
    nota: 'Propuestas del Despensero para que Claude revise la lista blanca y la web oficial. No se ha abierto ningún enlace que no estuviera permitido.',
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
    if (!e?.ultima_comprobacion || !e?.ultimo_error) return true;
    const ultimo = e.fallos?.[e.fallos.length - 1];
    const espera = ultimo?.definitivo ? 1 : reintentarDias;
    const dias = diasEntre(e.ultima_comprobacion, hoy);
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
        precio_url: urlDePrecios(h, cat),
        tema: tema.slug,
        titulo: h.nombre,
        existente: h,
        catalogo: cat,
      };
      if (!h.cita || !h.comprobado || !h.fuente_precio) {
        empujar({ ...base, tipo: 'rellenar' }, { cooldown: true });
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
      if (!d || yaEnWeb.has(d)) continue;
      empujar(
        {
          nombre: o.nombre,
          url: o.url,
          precio_url: o.precio_url,
          tema: o.tema ?? null,
          titulo: o.nombre,
          fuente: null,
          origen: 'lista-oficial',
          catalogo: o,
          tipo: 'alta',
        },
        { cooldown: true },
      );
    }

    for (const c of candidatos) {
      const d = dominio(c.url);
      if (!d || yaEnWeb.has(d)) continue;
      empujar(
        {
          nombre: c.nombre,
          url: c.url,
          precio_url: c.precio_url,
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

  if (!String(process.env.DESPENSERO_SOLO ?? '').trim() && process.env.GITHUB_EVENT_NAME === 'schedule') {
    const horaMadrid = Number(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(new Date()),
    );
    if (horaMadrid < 7) {
      console.log(`[despensero] Son las ${horaMadrid}:xx en Madrid; todavía no toca (07:40). La pasada de las 05:40 UTC es solo para el horario de verano.`);
      return 0;
    }
    const previo = await leerJson(FICHERO_REGISTRO, null);
    if (previo?.fecha_dia === hoy && previo?.modo === 'programado' && previo?.estado === 'ok') {
      console.log(`[despensero] Ya se hizo la pasada programada de hoy (${hoy}). La hora de respaldo no hace nada.`);
      return 0;
    }
  }
  const solo = (process.env.DESPENSERO_SOLO ?? '').trim();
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
    modo: solo ? `manual (${solo})` : process.env.GITHUB_ACTIONS ? 'programado' : 'local',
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
      precio_url: item.precio_url,
      tema: item.tema ?? null,
    };
    const permiso = await comprobarDominio(item.precio_url);
    if (!permiso.permitido) {
      const motivo = `el dominio no está en la lista blanca (${permiso.motivo})`;
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: false, motivo });
      if (item.tipo === 'alta') {
        propuestasControl.push({
          nombre: item.nombre,
          titulo: item.titulo,
          url: item.url,
          fuente: item.fuente,
          motivo,
        });
      } else {
        anadirAviso(estado, { nivel: 'ojo', texto: `Despensero: ${item.nombre} no se puede comprobar: ${motivo}.` });
      }
      continue;
    }

    const comprobado = await comprobarPrecio({ url: item.precio_url });
    if (!comprobado.ok) {
      const e = registrarFallo(estado, {
        dominio: item.dominio,
        nombre: item.nombre,
        url: item.url,
        tema: item.tema,
        fuente_precio: item.precio_url,
        motivo: comprobado.motivo,
        fecha: hoy,
        definitivo: comprobado.definitivo === true,
      });
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: false, motivo: comprobado.motivo });
      registro.avisos.push(`${item.nombre}: ${comprobado.motivo}`);
      anadirAviso(estado, { nivel: 'ojo', texto: `Despensero: ${item.nombre}: ${comprobado.motivo}.` });

      if (item.tipo !== 'alta' && debeRetirar(estado, item.dominio)) {
        propuesta = quitarHerramienta(propuesta, item.url);
        bajas.push({
          dominio: item.dominio,
          nombre: item.nombre,
          tema: item.tema,
          motivo: comprobado.motivo,
          fallos: e.fallos_seguidos,
          fechas: e.fallos.filter((f) => f.definitivo).map((f) => f.fecha),
        });
        registro.bajas.push(bajas[bajas.length - 1]);
        anadirAviso(estado, {
          nivel: 'ojo',
          texto: `Despensero: se retira ${item.nombre} tras ${e.fallos_seguidos} comprobaciones seguidas sin web.`,
        });
      }
      continue;
    }

    registrarOk(estado, {
      dominio: item.dominio,
      nombre: item.nombre,
      url: item.url,
      tema: item.tema,
      fuente_precio: item.precio_url,
      fecha: hoy,
    });
    comprobadas += 1;

    const resultado = await proponerHerramienta({
      candidato,
      texto: comprobado.texto,
      temas: actual.map((t) => ({ slug: t.slug, nombre: t.nombre })),
      hoy,
      existente: item.existente ?? null,
    });

    if (!resultado.ok) {
      const motivo = resultado.motivo ?? (resultado.errores ?? []).join('; ');
      registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: false, motivo: motivo || 'sin propuesta' });
      if (resultado.descartado) {
        registro.descartes.push({ nombre: item.nombre, url: item.url, motivo });
        if (item.tipo !== 'alta') {
          anadirAviso(estado, {
            nivel: 'ojo',
            texto: `Despensero: revisar ${item.nombre}: ${motivo}. No se cambia nada.`,
          });
        }
      } else {
        registro.avisos.push(`${item.nombre}: ${motivo || 'DeepSeek no ha respondido'}`);
        if (item.tipo !== 'alta' && /chat general|suite/i.test(motivo ?? '')) {
          anadirAviso(estado, {
            nivel: 'ojo',
            texto: `Despensero: ${item.nombre} podría haber dejado de ser exclusiva. Lo revisa Claude; no se quita.`,
          });
        }
      }
      continue;
    }

    if (item.tipo === 'alta') {
      if (sinAltas || altasHoy >= maxAltas) {
        registro.avisos.push(`${item.nombre}: queda para otro día (máximo de altas).`);
        continue;
      }
      if (herramientasPorDominio(propuesta).has(item.dominio)) continue;
      altasHoy += 1;
      registrarAlta(estado, { dominio: item.dominio, nombre: resultado.herramienta.nombre, tema: resultado.tema, fecha: hoy });
      propuesta = ponerHerramienta(propuesta, resultado.tema, resultado.herramienta);
      registro.altas.push({ ...resultado.herramienta, tema: resultado.tema });
    } else {
      const nueva = {
        ...item.existente,
        ...resultado.herramienta,
        alta: item.existente?.alta ?? resultado.herramienta.alta,
        comprobado: hoy,
      };
      propuesta = ponerHerramienta(propuesta, resultado.tema ?? item.tema, nueva);
      if (item.existente && item.existente.precio !== nueva.precio) {
        registro.cambios.push({
          dominio: item.dominio,
          nombre: nueva.nombre,
          antes: item.existente.precio,
          despues: nueva.precio,
          cita: nueva.cita,
        });
      }
    }
    registro.comprobaciones.push({ ...candidato, tipo: item.tipo, ok: true, motivo: null });
  }

  const cambios = cambiosEntre(actual, propuesta);
  registro.actualizaciones = cambios.actualizaciones.map((a) => ({
    dominio: a.dominio,
    nombre: a.despues.nombre,
    comprobado: a.despues.comprobado,
  }));
  const errores = validarListaTematicas(propuesta, { actual });
  if (errores.length > 0) {
    registro.propuesta = { escrita: false, archivo: null, motivo: errores.slice(0, 6).join('; ') };
    registro.avisos.push(`La propuesta no es válida: ${errores.slice(0, 4).join('; ')}`);
    registro.estado = 'fallo';
  } else if (
    cambios.altas.length + cambios.bajas.length + cambios.cambios.length + cambios.actualizaciones.length >
    0
  ) {
    await escribirJson(FICHERO_PROPUESTA, propuesta);
    await escribirJson(FICHERO_DETALLE, {
      version: 1,
      fecha: hoy,
      actualizado: fechaHoraMadrid(),
      altas: cambios.altas.map((a) => ({
        dominio: a.dominio,
        tema: a.tema,
        nombre: a.herramienta.nombre,
        fuente_precio: a.herramienta.fuente_precio ?? null,
        cita: a.herramienta.cita ?? null,
        alta: a.herramienta.alta ?? hoy,
        fecha: hoy,
      })),
      bajas,
      cambios: cambios.cambios.map((c) => ({
        dominio: c.dominio,
        tema_anterior: c.tema_anterior,
        tema: c.tema,
        antes: c.antes.precio,
        despues: c.despues.precio,
        cita: c.despues.cita ?? null,
        fuente_precio: c.despues.fuente_precio ?? null,
      })),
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

  const guardadas = await guardarCandidatas(propuestasControl, hoy, actual);
  if (guardadas > 0) {
    registro.avisos.push(`${guardadas} propuestas para Claude en control/despensero-candidatas.json.`);
  }

  estado.actualizado = fechaHoraMadrid();
  await escribirJson(FICHERO_ESTADO, estado);

  registro.resumen = resumenDe({
    comprobadas,
    altas: registro.altas.length,
    bajas: registro.bajas.length,
    cambios: registro.cambios.length,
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
