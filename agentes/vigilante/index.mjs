import { avisosGoogle } from './lib/google.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  corto,
  diasEntre,
  escribirJson,
  esFecha,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  leerTexto,
  listarJson,
  listarMd,
  normalizarTexto,
} from './lib/comun.mjs';
import { motivosDePago } from '../comun/sin-pago.mjs';
import { motivosPeligrosos } from '../comun/piezas-peligrosas.mjs';
import { comparativasViejas, crearContextoGuias, DIAS_COMPARATIVA, validarGuiaFondo } from '../comun/guia-fondo-validacion.mjs';
import { avisosDeCamposDePago, listarJsonRecursivo, rankingParado } from './lib/datos.mjs';
import { avisosSerieOpenrouter, RUTA_SERIE } from '../comun/serie-openrouter.mjs';
import { avisosAnalistaSeo, pasarGuardianes } from './lib/guardianes.mjs';
import { avisosPaquetes } from './lib/paquetes.mjs';
import { avisoGuionistaSinPublicar, ultimaGuiaDelGuionista } from '../comun/guias-guionista.mjs';
import { avisoIdeas } from '../ideas/index.mjs';
import { avisosPlanGratis } from './lib/plan-gratis.mjs';
import { avisosModelosApp } from './lib/modelos-app.mjs';
import { avisosDePasosPublicador } from './lib/publicador.mjs';
import { contarCalidadSemana } from '../comun/calidad-archivo.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_REGISTRO = path.join(RAIZ, 'agentes', 'registro');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');
const DIR_NOVEDADES = path.join(RAIZ, 'data', 'novedades');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_VIGILANTE = path.join(RAIZ, 'control', 'vigilante.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_TRUCOS = path.join(RAIZ, 'data', 'trucos.json');
const FICHERO_REVISOR_TEMATICAS = path.join(RAIZ, 'agentes', 'revisor', 'estado', 'tematicas.json');
const DIR_ESTADO = path.join(RAIZ, 'agentes', 'vigilante', 'estado');
const FICHERO_AVISOS_ESTADO = path.join(DIR_ESTADO, 'avisos.json');
const FICHERO_REGISTRO = path.join(DIR_REGISTRO, 'vigilante.json');
const FICHERO_TEMAS_GUIONISTA = path.join(RAIZ, 'agentes', 'guionista', 'temas.json');
const FICHERO_MENSUAL = path.join(RAIZ, 'control', 'mensual.json');
const FICHERO_OTRA_IA = path.join(RAIZ, 'data', 'otra-ia.json');
const DIR_GUIAS_FONDO = path.join(RAIZ, 'data', 'guias-fondo');

const DIARIOS = [
  { id: 'explorador', nombre: 'Explorador' },
  { id: 'verificador', nombre: 'Verificador' },
  { id: 'archivista', nombre: 'Archivista' },
  { id: 'redactor', nombre: 'Redactor' },
  { id: 'revisor', nombre: 'Revisor' },
  { id: 'publicador', nombre: 'Publicador' },
];

const TIPOS_GRAVES = new Set(['fallo', 'build', 'freno', 'instrucciones', 'pago']);

function aviso(nivel, texto, agente, tipo, clave = null) {
  return { nivel, texto: corto(texto, 240), agente, tipo, ...(clave ? { clave } : {}) };
}

async function leerGuiasFondo() {
  const guias = [];
  for (const fichero of await listarJson(DIR_GUIAS_FONDO)) {
    const guia = await leerJson(path.join(DIR_GUIAS_FONDO, fichero), null);
    if (guia && typeof guia === 'object') guias.push({ fichero, guia });
  }
  return guias;
}

async function leerTemasGuionista() {
  const doc = await leerJson(FICHERO_TEMAS_GUIONISTA, null);
  if (!doc || !Array.isArray(doc.temas)) return null;
  return doc.temas;
}

function fechasComprobadoDe(valor, etiqueta, salida) {
  if (valor === null || valor === undefined) return;
  if (Array.isArray(valor)) {
    valor.forEach((v, i) => fechasComprobadoDe(v, `${etiqueta}[${i}]`, salida));
    return;
  }
  if (typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      if (k === 'comprobado' && esFecha(v)) salida.push({ etiqueta, fecha: v });
      else if (v && typeof v === 'object') fechasComprobadoDe(v, `${etiqueta}${etiqueta ? '.' : ''}${k}`, salida);
    }
  }
}

async function avisosPeligrososPublicados() {
  const avisosPeligrosos = [];
  const revisar = (origen, titulo, valor) => {
    const motivos = motivosPeligrosos(valor);
    if (motivos.length === 0) return;
    avisosPeligrosos.push(
      aviso(
        'ojo',
        `La pieza publicada «${titulo ?? 'sin título'}» (${origen}) cae en el filtro de seguridad: ${motivos.join('; ')}.`,
        'vigilante',
        'peligrosa',
        `peligrosa:${origen}:${titulo ?? ''}`,
      ),
    );
  };
  const trucosRaw = await leerJson(FICHERO_TRUCOS, []);
  const trucos = Array.isArray(trucosRaw) ? trucosRaw : Array.isArray(trucosRaw?.trucos) ? trucosRaw.trucos : [];
  for (const t of trucos) revisar('data/trucos.json', t?.titulo ?? t?.id, t);
  for (const [origen, ruta] of [
    ['trucos-gente.json', path.join(RAIZ, 'data', 'trucos-gente.json')],
    ['montajes.json', path.join(RAIZ, 'data', 'montajes.json')],
    ['complementos.json', path.join(RAIZ, 'data', 'complementos.json')],
  ]) {
    const lista = await leerJson(ruta, []);
    for (const item of Array.isArray(lista) ? lista : []) {
      revisar(origen, item?.titulo ?? item?.nombre, item);
    }
  }
  for (const fichero of await listarMd(DIR_NOVEDADES)) {
    const texto = await leerTexto(path.join(DIR_NOVEDADES, fichero));
    if (texto) revisar(`novedad ${fichero}`, fichero, texto);
  }
  for (const { fichero, guia } of await leerGuiasFondo()) {
    revisar(`guía ${fichero}`, guia?.slug ?? fichero, guia);
  }
  for (const fichero of await listarJson(path.join(RAIZ, 'data', 'guias'))) {
    const guia = await leerJson(path.join(RAIZ, 'data', 'guias', fichero), null);
    if (guia) revisar(`guía de tarea ${fichero}`, guia?.titulo ?? guia?.tarea ?? fichero, guia);
  }
  return avisosPeligrosos;
}

function fechaDeAviso(aviso) {
  return typeof aviso?.fecha === 'string' ? aviso.fecha.slice(0, 10) : null;
}

async function ultimaNovedad() {
  let ultima = null;
  for (const fichero of await listarMd(DIR_NOVEDADES)) {
    const crudo = await leerTexto(path.join(DIR_NOVEDADES, fichero));
    const m = String(crudo ?? '').match(/^fecha:\s*"?(\d{4}-\d{2}-\d{2})"?\s*$/m);
    if (m && esFecha(m[1]) && (!ultima || m[1] > ultima)) ultima = m[1];
  }
  return ultima;
}

async function ultimoTruco() {
  const trucos = await leerJson(FICHERO_TRUCOS, []);
  if (!Array.isArray(trucos)) return null;
  let ultima = null;
  for (const t of trucos) {
    if (esFecha(t?.fecha) && (!ultima || t.fecha > ultima)) ultima = t.fecha;
  }
  return ultima;
}

async function ultimaFechaDe(fichero) {
  const datos = await leerJson(fichero, []);
  if (!Array.isArray(datos)) return null;
  let ultima = null;
  for (const item of datos) {
    if (esFecha(item?.fecha) && (!ultima || item.fecha > ultima)) ultima = item.fecha;
  }
  return ultima;
}

async function textosDeWeb() {
  const textos = [];
  const anadir = (origen, campo, valor) => {
    if (typeof valor !== 'string' || !valor.trim()) return;
    textos.push({ origen, campo, valor });
  };
  const anadirLista = (origen, campo, lista) => {
    for (const [i, valor] of (Array.isArray(lista) ? lista : []).entries()) {
      anadir(origen, `${campo}[${i}]`, typeof valor === 'string' ? valor : valor?.texto);
    }
  };

  for (const fichero of await listarJson(path.join(RAIZ, 'data', 'ias'))) {
    const ia = await leerJson(path.join(RAIZ, 'data', 'ias', fichero), null);
    if (!ia?.slug) continue;
    anadir(`ficha de ${ia.slug}`, 'descripcion', ia.descripcion);
    anadir(`ficha de ${ia.slug}`, 'privacidad.resumen', ia.privacidad?.resumen);
    anadirLista(`ficha de ${ia.slug}`, 'privacidad.puntos', ia.privacidad?.puntos);
    anadirLista(`ficha de ${ia.slug}`, 'especialidades.puntos', ia.especialidades?.puntos);
  }

  const tematicas = await leerJson(path.join(RAIZ, 'data', 'tematicas.json'), []);
  for (const tema of Array.isArray(tematicas) ? tematicas : []) {
    for (const h of tema?.herramientas ?? []) {
      anadir(`temática ${tema.slug}`, 'frase', h?.frase);
      anadir(`temática ${tema.slug}`, 'cita', h?.cita);
    }
  }

  for (const fichero of await listarJson(path.join(RAIZ, 'data', 'guias'))) {
    const guia = await leerJson(path.join(RAIZ, 'data', 'guias', fichero), null);
    if (!guia) continue;
    anadir(`guía ${guia.tarea}`, 'resumen', guia?.resumen);
    anadirLista(`guía ${guia.tarea}`, 'por_que', guia?.por_que);
    for (const [slug, lista] of Object.entries(guia?.que_sabe_hacer ?? {})) {
      anadirLista(`guía ${guia.tarea}`, `que_sabe_hacer.${slug}`, lista);
    }
  }

  for (const fichero of await listarMd(path.join(RAIZ, 'data', 'novedades'))) {
    const crudo = await leerTexto(path.join(RAIZ, 'data', 'novedades', fichero));
    if (!crudo) continue;
    const sinUrls = crudo.replace(/https?:\/\/\S+/gi, ' ');
    anadir(`novedad ${fichero}`, 'texto', sinUrls);
  }

  const tapa = await leerJson(path.join(RAIZ, 'data', 'tapa-del-dia.json'), null);
  if (tapa) {
    anadir('tapa', 'titulo', tapa.titulo);
    anadir('tapa', 'texto', tapa.texto);
  }

  const trucos = await leerJson(FICHERO_TRUCOS, null);
  for (const truco of Array.isArray(trucos?.trucos) ? trucos.trucos : []) {
    anadir(`truco ${truco.id}`, 'titulo', truco.titulo);
    anadir(`truco ${truco.id}`, 'texto', truco.texto);
    anadir(`truco ${truco.id}`, 'cita', truco.cita);
  }

  const gente = await leerJson(path.join(RAIZ, 'data', 'trucos-gente.json'), []);
  for (const truco of Array.isArray(gente) ? gente : []) {
    anadir(`truco de la gente ${truco.titulo}`, 'titulo', truco.titulo);
    anadir(`truco de la gente ${truco.titulo}`, 'para_que', truco.para_que);
    anadir(`truco de la gente ${truco.titulo}`, 'como_usarlo', truco.como_usarlo);
  }

  const montajes = await leerJson(path.join(RAIZ, 'data', 'montajes.json'), []);
  for (const montaje of Array.isArray(montajes) ? montajes : []) {
    anadir(`montaje ${montaje.titulo}`, 'titulo', montaje.titulo);
    anadir(`montaje ${montaje.titulo}`, 'que_es', montaje.que_es);
    anadir(`montaje ${montaje.titulo}`, 'por_que_mola', montaje.por_que_mola);
    anadir(`montaje ${montaje.titulo}`, 'idea_para_ti', montaje.idea_para_ti);
  }

  const complementos = await leerJson(path.join(RAIZ, 'data', 'complementos.json'), []);
  for (const complemento of Array.isArray(complementos) ? complementos : []) {
    anadir(`complemento ${complemento.nombre}`, 'que_hace', complemento.que_hace);
    anadir(`complemento ${complemento.nombre}`, 'para_quien', complemento.para_quien);
    anadir(`complemento ${complemento.nombre}`, 'ojo', complemento.ojo);
  }

  return textos;
}

async function main() {
  const arranque = Date.now();
  const hoy = String(process.env.VIGILANTE_HOY ?? '').trim() || hoyMadrid();
  const avisos = [];

  const parada = await existe(FICHERO_PARADA);
  if (parada) {
    avisos.push(aviso('urgente', 'El freno de emergencia está echado: los agentes no trabajan.', 'sistema', 'freno'));
  }

  const control = await leerJson(FICHERO_CONTROL, null);
  const lista = Array.isArray(control) ? control : null;
  if (!lista) {
    avisos.push(aviso('urgente', 'No se puede leer el panel de control de los agentes.', 'sistema', 'fallo'));
  }
  const filas = new Map((lista ?? []).map((f) => [f?.id, f]));

  const registros = new Map();
  for (const id of DIARIOS.map((d) => d.id).concat('analista')) {
    registros.set(id, await leerJson(path.join(DIR_REGISTRO, `${id}.json`), null));
  }

  for (const agente of DIARIOS) {
    const fila = filas.get(agente.id);
    const registro = registros.get(agente.id);
    const fallo =
      fila?.estado === 'fallo' ||
      (registro?.fecha_dia === hoy && registro?.estado === 'fallo');
    if (fallo) {
      avisos.push(aviso('urgente', `${agente.nombre} ha fallado en su última pasada.`, agente.id, 'fallo'));
    }

    if (!parada) {
      const ultima = typeof fila?.ultima === 'string' ? fila.ultima.slice(0, 10) : null;
      if (!fila) {
        avisos.push(aviso('urgente', `${agente.nombre} no tiene ficha en el panel; puede que no haya corrido hoy.`, agente.id, 'sin-correr'));
      } else if (ultima !== hoy) {
        avisos.push(aviso('urgente', `${agente.nombre} no ha corrido hoy. Última pasada: ${ultima ?? 'desconocida'}.`, agente.id, 'sin-correr'));
      }
    }
  }

  if (!filas.has('analista')) {
    avisos.push(aviso('info', 'El Analista todavía no tiene ficha en el panel (es semanal).', 'analista', 'sin-ficha'));
  } else {
    const filaAnalista = filas.get('analista');
    const registroAnalista = registros.get('analista');
    if (
      filaAnalista?.estado === 'fallo' ||
      (registroAnalista?.fecha_dia === hoy && registroAnalista?.estado === 'fallo')
    ) {
      avisos.push(aviso('urgente', 'El Analista ha fallado en su última pasada.', 'analista', 'fallo'));
    }
  }

  if (lista) {
    const conProblemas = ['verificador', 'redactor', 'publicador', 'archivista'];
    for (const id of conProblemas) {
      const registro = registros.get(id);
      if (registro?.fecha_dia !== hoy) continue;
      const build = registro?.build ?? (id === 'redactor' ? registro?.trucos?.build : null);
      if (build?.ok === false) {
        avisos.push(aviso('urgente', `La web no compila con los datos de ${filas.get(id)?.nombre ?? id}.`, id, 'build'));
      }
    }
  }

  const revisor = registros.get('revisor');
  const intentos =
    (revisor?.fecha_dia === hoy && Number(revisor?.instrucciones) > 0) ||
    (filas.get('revisor')?.avisos ?? []).some(
      (a) => a?.tipo === 'instrucciones' && fechaDeAviso(a) === hoy,
    );
  if (intentos) {
    avisos.push(aviso('urgente', 'Alguien ha intentado dar instrucciones a la IA en un texto; se ha descartado.', 'revisor', 'instrucciones'));
  }

  const avisosHoy = [];
  for (const fila of lista ?? []) {
    if (fila?.id === 'vigilante') continue;
    for (const a of Array.isArray(fila?.avisos) ? fila.avisos : []) {
      if (fechaDeAviso(a) !== hoy) continue;
      if (a?.tipo === 'nombre' || a?.tipo === 'empresa' || a?.tipo === 'datos') {
        avisosHoy.push({ agente: fila.id, ...a });
      }
    }
  }
  for (const a of avisosHoy) {
    if (a.tipo === 'datos') {
      avisos.push(aviso('info', a.texto, a.agente, a.tipo));
    } else {
      avisos.push(aviso('info', `Cambio de ${a.tipo}: ${a.texto}`, a.agente, a.tipo));
    }
  }

  // Filtro «sin precios» (regla del 18 dic 2026, antes «sin pago» del 4 dic):
  // si algún dato que va a la web habla de precios, cifras de dinero, ofertas o
  // nombres de planes de pago, se avisa y se para el repaso. «Gratis» y «de pago» ya valen.
  for (const texto of await textosDeWeb()) {
    const pagos = motivosDePago(texto.valor);
    if (pagos.length === 0) continue;
    avisos.push(
      aviso(
        'urgente',
        `${texto.origen} (${texto.campo}): habla de precios o de un plan de pago con nombre («${pagos[0].texto}»). Hay que quitarlo antes de publicar.`,
        'vigilante',
        'pago',
      ),
    );
  }

  // Plan gratis de cada IA (18 dic 2026): que no hable de precios y que no se quede viejo.
  for (const a of avisosPlanGratis(await leerJson(path.join(RAIZ, 'data', 'plan-gratis.json'), null), hoy)) {
    avisos.push(aviso(a.nivel, a.texto, a.agente, a.tipo));
  }

  // Qué modelo toca en la app gratis de cada IA (fallo 5, 23 dic 2026): que no falte ninguna del ranking y que no se quede viejo.
  const modelosApp = await leerJson(path.join(RAIZ, 'data', 'modelos-app.json'), null);
  const rankingsApp = {};
  for (const t of Object.keys(modelosApp?.tareas ?? {})) rankingsApp[t] = (await leerJson(path.join(RAIZ, 'data', 'resultados', `${t}.json`), null))?.ranking ?? [];
  for (const a of avisosModelosApp(modelosApp, rankingsApp, hoy)) avisos.push(aviso(a.nivel, a.texto, a.agente, a.tipo));

  // Fallos ya reparados que no deben volver (23 dic 2026)
  for (const texto of avisosSerieOpenrouter(await leerJson(path.join(RAIZ, RUTA_SERIE), null), hoy)) {
    avisos.push(aviso('urgente', texto, 'verificador', 'serie-openrouter'));
  }
  for (const texto of avisosAnalistaSeo(await leerJson(path.join(RAIZ, 'control', 'analista.json'), null), hoy)) {
    avisos.push(aviso('urgente', texto, 'analista', 'seo'));
  }
  // El ranking de LMArena estuvo tres días parado sin que nadie avisara (26 dic 2026): a los dos días sin descarga buena, urgente.
  const textoParado = rankingParado(await leerJson(path.join(RAIZ, 'data', 'lmarena.json'), null), hoy);
  if (textoParado) avisos.push(aviso('urgente', textoParado, 'verificador', 'ranking-parado'));
  for (const a of avisosPaquetes([{ nombre: 'la web', carpeta: RAIZ }, { nombre: 'el Explorador', carpeta: path.join(RAIZ, 'agentes', 'explorador') }])) avisos.push(aviso(a.nivel, a.texto, 'vigilante', 'paquetes', `paquetes:${a.texto}`));
  for (const texto of pasarGuardianes()) avisos.push(aviso('urgente', texto, 'vigilante', 'guardian'));

  // Campos viejos de la transición de pago (pagando, modelos.pago, precios…)
  // que todavía queden en cualquier JSON de data/ que lee la web.
  for (const ruta of await listarJsonRecursivo(path.join(RAIZ, 'data'))) {
    const datos = await leerJson(ruta, null);
    if (!datos) continue;
    const relativa = path.relative(RAIZ, ruta).replaceAll('\\', '/');
    for (const avisoPago of avisosDeCamposDePago(datos, relativa)) {
      avisos.push(aviso(avisoPago.nivel, avisoPago.texto, avisoPago.agente, avisoPago.tipo));
    }
  }

  const publicador = registros.get('publicador');
  const publicadosHoy = publicador?.fecha_dia === hoy && Array.isArray(publicador?.publicados) ? publicador.publicados : [];
  if (publicadosHoy.length > 0) {
    const texto = publicadosHoy.length === 1
      ? 'Se ha publicado 1 novedad hoy.'
      : `Se han publicado ${publicadosHoy.length} novedades hoy.`;
    avisos.push(aviso('info', texto, 'publicador', 'novedad'));
  }

  // Cada paso del Publicador tiene que correr todos los días. Si falta uno,
  // GitHub se ha saltado los siguientes y hay que mirarlo.
  avisos.push(...(await avisosDePasosPublicador({ raiz: RAIZ, hoy })));

  const redactor = registros.get('redactor');
  const trucosHoy = redactor?.fecha_dia === hoy && Array.isArray(redactor?.trucos?.publicados) ? redactor.trucos.publicados : [];
  if (trucosHoy.length > 0) {
    avisos.push(aviso('info', `Truco del día publicado: «${trucosHoy[0].titulo ?? 'sin título'}».`, 'redactor', 'truco'));
  }

  const despensero = await leerJson(path.join(DIR_REGISTRO, 'despensero.json'), null);
  if (despensero?.fecha_dia) {
    const dias = diasEntre(despensero.fecha_dia, hoy);
    const altas = Array.isArray(despensero.altas) ? despensero.altas.length : 0;
    const bajas = Array.isArray(despensero.bajas) ? despensero.bajas.length : 0;
    const cambios = Array.isArray(despensero.cambios) ? despensero.cambios.length : 0;
    if (dias !== null && dias <= 1 && altas + bajas + cambios > 0) {
      avisos.push(aviso(
        'info',
        `Por temática: ${altas} altas, ${cambios} cambios y ${bajas} bajas.`,
        'despensero',
        'tematicas',
      ));
    }
  }
  const filaDespensero = filas.get('despensero');
  const falloDespensero =
    filaDespensero?.estado === 'fallo' ||
    (despensero?.fecha_dia === hoy && despensero?.estado === 'fallo');
  if (falloDespensero) {
    const motivo =
      despensero?.propuesta?.motivo ||
      (Array.isArray(despensero?.avisos) ? despensero.avisos.at(-1) : null) ||
      despensero?.resumen ||
      filaDespensero?.resumen ||
      'sin detalle';
    avisos.push(aviso('ojo', `Despensero: la pasada ha fallado (${motivo}).`, 'despensero', 'fallo'));
  }

  // Claves de Threads (60 días) y Pinterest (30 días): se renuevan cada lunes. La de TikTok (Buffer) dura un año y la cambia Sergio a mano.
  const clavesRedes = await leerJson(path.join(DIR_REGISTRO, 'redes-claves.json'), null);
  for (const [red, c] of Object.entries(clavesRedes?.claves ?? {})) {
    if (c?.a_mano) {
      const quedan = diasEntre(hoy, c.caduca);
      if (quedan === null || quedan <= 14) {
        avisos.push(aviso(quedan === null || quedan <= 3 ? 'urgente' : 'ojo', `La clave de ${red} caduca el ${c.caduca ?? '(sin fecha)'} y hay que cambiarla a mano: sin ella no se publica. Pídele a Claude los pasos (secreto ${c.secreto}).`, 'redes', 'clave'));
      }
      continue;
    }
    const dias = diasEntre(c?.renovada ?? c?.desde, hoy);
    if (c?.estado === 'error' || dias === null || dias > 20) {
      avisos.push(aviso('urgente', `La clave de ${red} no se está renovando (${c?.motivo ?? `lleva ${dias} días`}). Caduca: ${c?.caduca ?? 'sin saber'}.`, 'redes', 'clave'));
    }
  }

  // Vídeos del camarero (17 dic 2026): corren después de esta pasada, así que aquí se mira cómo fue la última.
  const videos = await leerJson(path.join(DIR_REGISTRO, 'videos.json'), null);
  if (!parada && videos?.fecha_dia) {
    if (videos.estado === 'fallo' && (diasEntre(videos.fecha_dia, hoy) ?? 9) <= 3) {
      avisos.push(aviso('ojo', `El último vídeo del camarero no ha salido (${videos.resumen}).`, 'videos', 'fallo'));
    } else if ((diasEntre(videos.hechos?.at(-1)?.fecha, hoy) ?? 0) > 2) {
      avisos.push(aviso('ojo', `Lleva desde el ${videos.hechos.at(-1).fecha} sin hacer ningún vídeo del camarero. Puede que no queden trucos nuevos o que haya 10 esperando tu Vale.`, 'videos', 'sin-correr'));
    }
    const redes = await leerJson(path.join(DIR_REGISTRO, 'redes.json'), null);
    if (redes?.estado === 'error') avisos.push(aviso('urgente', `El último vídeo no ha salido en todas las redes: ${redes.resumen}`, 'redes', 'fallo'));
    // El medidor de las redes (agentes/redes/medir.mjs) corre cuatro veces al día.
    const medidas = await leerJson(path.join(DIR_REGISTRO, 'redes-medidas.json'), null);
    if (medidas?.fecha && (diasEntre(medidas.fecha.slice(0, 10), hoy) ?? 9) > 2) {
      avisos.push(aviso('ojo', `Nadie mide los vídeos de las redes desde el ${medidas.fecha.slice(0, 10)}.`, 'redes', 'medir'));
    }
    for (const [red, r] of Object.entries(medidas?.redes ?? {})) {
      if (r.fallo && (!r.bien || (diasEntre(r.bien.slice(0, 10), hoy) ?? 9) > 2)) {
        avisos.push(aviso('ojo', `No se puede leer cómo van los vídeos en ${red}: ${r.fallo}`, 'redes', `medir-${red}`));
      }
    }
  }

  // Traductor (15 dic 2026): lo publicado tiene que salir en todos los idiomas.
  const traductor = await leerJson(path.join(DIR_REGISTRO, 'traductor.json'), null);
  if (!parada && traductor?.fecha_dia) {
    if (traductor.fecha_dia !== hoy) {
      avisos.push(aviso('ojo', `El Traductor no ha corrido hoy. Última pasada: ${traductor.fecha_dia}.`, 'traductor', 'sin-correr'));
    } else if (traductor.estado === 'fallo') {
      avisos.push(aviso('urgente', `El Traductor ha fallado: ${traductor.resumen}`, 'traductor', 'fallo'));
    } else {
      const atrasados = Object.values(traductor.idiomas ?? {}).filter((i) => Number(i?.quedan) > 0);
      if (atrasados.length > 0) {
        avisos.push(aviso('ojo', `Quedan textos sin traducir: ${atrasados.map((i) => `${i.nombre} ${i.quedan}`).join(', ')}.`, 'traductor', 'idiomas'));
      }
    }
  }

  const revisorIdiomas = await leerJson(path.join(DIR_REGISTRO, 'revisor-idiomas.json'), null);
  if (!parada && revisorIdiomas?.fecha_dia) {
    if (revisorIdiomas.fecha_dia !== hoy || revisorIdiomas.estado === 'fallo') {
      avisos.push(aviso('ojo', `El Revisor de idiomas no ha terminado bien hoy: lo nuevo no se le enseña a Google. Última pasada: ${revisorIdiomas.fecha}.`, 'revisor-idiomas', 'fallo'));
    } else {
      if ((revisorIdiomas.avisos ?? []).some((x) => /recargar/i.test(x))) avisos.push(aviso('urgente', 'Queda muy poco saldo en la IA que usan los agentes. Hay que recargarlo o se pararán.', 'revisor-idiomas', 'saldo'));
      const sinSello = Object.values(revisorIdiomas.idiomas ?? {}).reduce((n, i) => n + (Number(i?.quedan) || 0), 0);
      if (sinSello > 0) avisos.push(aviso('info', `${sinSello} textos traducidos no han pasado la revisión: sus páginas se ven en la web, pero no se le enseñan a Google.`, 'revisor-idiomas', 'idiomas'));
    }
  }

  const candidatas = await leerJson(path.join(RAIZ, 'control', 'despensero-candidatas.json'), null);
  if (Array.isArray(candidatas?.candidatas) && candidatas.candidatas.length > 0) {
    avisos.push(aviso(
      'info',
      `Por temática: ${candidatas.candidatas.length} propuestas esperando revisión de la lista blanca.`,
      'despensero',
      'tematicas',
    ));
  }

  const revisorTematicas = await leerJson(FICHERO_REVISOR_TEMATICAS, null);
  if (revisorTematicas?.veredictos) {
    const diasRevisor = diasEntre(revisorTematicas.fecha_dia, hoy);
    const todos = [
      ...(Array.isArray(revisorTematicas.veredictos.altas) ? revisorTematicas.veredictos.altas : []),
      ...(Array.isArray(revisorTematicas.veredictos.bajas) ? revisorTematicas.veredictos.bajas : []),
      ...(Array.isArray(revisorTematicas.veredictos.cambios) ? revisorTematicas.veredictos.cambios : []),
      ...(Array.isArray(revisorTematicas.veredictos.actualizaciones) ? revisorTematicas.veredictos.actualizaciones : []),
    ];
    if (diasRevisor !== null && diasRevisor <= 1) {
      const aprobadas = todos.filter((v) => v?.estado === 'aprobado').length;
      const rechazadas = todos.filter((v) => v?.estado === 'rechazado').length;
      avisos.push(aviso(
        'info',
        `Por temática: ${aprobadas} ${aprobadas === 1 ? 'herramienta aprobada' : 'herramientas aprobadas'} y ${rechazadas} ${rechazadas === 1 ? 'rechazada' : 'rechazadas'}.`,
        'revisor',
        'tematicas',
      ));
    }
    const fechasRechazo = new Set(
      Array.isArray(revisorTematicas.altas_rechazadas_fechas) ? revisorTematicas.altas_rechazadas_fechas : [],
    );
    const ayer = new Date(`${hoy}T00:00:00Z`);
    ayer.setUTCDate(ayer.getUTCDate() - 1);
    const ayerTexto = ayer.toISOString().slice(0, 10);
    const dosDiasSeguidos =
      (fechasRechazo.has(hoy) && fechasRechazo.has(ayerTexto)) ||
      Number(revisorTematicas.dias_altas_rechazadas ?? 0) >= 2;
    if (dosDiasSeguidos) {
      avisos.push(aviso(
        'ojo',
        'Por temática: hay altas rechazadas dos días seguidos.',
        'revisor',
        'tematicas',
      ));
    }
  }

  const ultimaNovedadFecha = await ultimaNovedad();
  const ultimoTrucoFecha = await ultimoTruco();
  const ultimaPublicacion = [ultimaNovedadFecha, ultimoTrucoFecha].filter(Boolean).sort().at(-1) ?? null;
  if (!ultimaPublicacion) {
    avisos.push(aviso('info', 'Todavía no hay ninguna novedad ni truco publicado.', 'sistema', 'sin-publicar'));
  } else {
    const dias = diasEntre(ultimaPublicacion, hoy);
    if (dias !== null && dias >= 4) {
      avisos.push(aviso('info', `Hace ${dias} días que no se publica ninguna novedad ni truco.`, 'sistema', 'sin-publicar'));
    }
  }

  // Cada sección por separado. Si aún no ha publicado nada, se cuenta desde que
  // empezó a funcionar (8 dic 2026, cuando se arregló «Trucos de la gente»).
  const INICIO_CUECE = '2026-12-08';
  const secciones = [
    ['Trucos de la gente', 'trucos-gente.json'],
    ['Lo que monta la gente', 'montajes.json'],
    ['Complementos', 'complementos.json'],
  ];
  for (const [nombre, archivo] of secciones) {
    const ultima = (await ultimaFechaDe(path.join(RAIZ, 'data', archivo))) ?? INICIO_CUECE;
    const dias = diasEntre(ultima, hoy);
    if (dias !== null && dias >= 3) {
      avisos.push(aviso(
        'urgente',
        `Hace ${dias} días que no se publica nada en «${nombre}».`,
        'sistema',
        'sin-publicar',
      ));
    }
  }

  // Filtro de calidad para Google: cuántas piezas de la última semana no se
  // indexan. Si pasa de la mitad o no queda ninguna indexable, aviso «ojo».
  const calidadSemana = await contarCalidadSemana({ raiz: RAIZ, hoy, dias: 7 });
  if (calidadSemana.total > 0) {
    if (calidadSemana.noIndexables * 2 > calidadSemana.total) {
      avisos.push(aviso(
        'ojo',
        'Más de la mitad de lo publicado esta semana no pasa el filtro de calidad.',
        'sistema',
        'calidad',
      ));
    }
    if (calidadSemana.indexables === 0) {
      avisos.push(aviso(
        'ojo',
        'Esta semana no hay ninguna pieza indexable: todo lo publicado lleva noindex.',
        'sistema',
        'calidad',
      ));
    }
  }

  // Alarma de Google (1 ene 2027)
  for (const g of avisosGoogle(await leerJson(path.join(RAIZ, 'control', 'indexacion.json'), null), hoy)) {
    avisos.push(aviso(g.nivel, g.texto, 'analista', 'google', g.clave));
  }

  // Avisos nuevos del bloque 5: guía, temas, comprobados, hoja mensual, truco.
  const guiasFondo = await leerGuiasFondo();
  const temasGuionista = await leerTemasGuionista();
  const pendientesTemas = temasGuionista
    ? temasGuionista.filter((t) => (t?.estado ?? 'pendiente') === 'pendiente').length
    : null;
  // Solo las del Guionista: las de Claude taparían que él se ha parado.
  const ultimaGuiaFecha = ultimaGuiaDelGuionista(temasGuionista, hoy)?.fecha ?? null;
  // En pausa (agentes/guionista/PAUSA, con la fecha en que se reanuda) no es un fallo; se le da una semana más para la primera guía.
  const pausa = String((await leerTexto(path.join(RAIZ, 'agentes', 'guionista', 'PAUSA')).catch(() => '')) ?? '').slice(0, 10); const enPausa = /^\d{4}-\d{2}-\d{2}$/.test(pausa) && diasEntre(pausa, hoy) < 8;
  if (ultimaGuiaFecha && pendientesTemas > 0 && !enPausa) {
    const dias = diasEntre(ultimaGuiaFecha, hoy);
    if (dias !== null && dias > 9) {
      avisos.push(
        aviso(
          'ojo',
          `Hace ${dias} días que el Guionista no publica ninguna guía y quedan ${pendientesTemas} temas pendientes.`,
          'guionista',
          'guia',
          'guionista:sin-guia',
        ),
      );
    }
  }

  const sinPublicar = avisoGuionistaSinPublicar(await leerJson(path.join(RAIZ, 'agentes', 'registro', 'guionista.json'), null), hoy);
  if (sinPublicar) avisos.push(aviso(sinPublicar.nivel, sinPublicar.texto, 'guionista', 'guia', `guionista:no-sale:${hoy}`));
  const sinIdeas = avisoIdeas(await leerJson(path.join(RAIZ, 'control', 'ideas.json'), null), hoy);
  if (sinIdeas) avisos.push(aviso('ojo', sinIdeas, 'ideas', 'ideas', `ideas:no-salen:${hoy}`));

  const viejas = comparativasViejas(guiasFondo.map((x) => x.guia), hoy);
  if (viejas.length) avisos.push(aviso('info', `Comparativas o guías prácticas sin comprobar hace más de ${DIAS_COMPARATIVA} días: ${viejas.join(', ')}. Claude tiene que volver a mirar las ayudas oficiales.`, 'vigilante', 'guia', 'guia:comparativas-viejas'));

  const contextoGuias = crearContextoGuias(RAIZ);
  for (const { guia } of guiasFondo) {
    const { fallos } = validarGuiaFondo(guia, { contexto: contextoGuias, minPalabras: 500 });
    if (fallos.length > 0) {
      avisos.push(
        aviso(
          'ojo',
          `La guía «${guia?.slug ?? 'sin slug'}» no pasa su prueba: ${fallos[0]}.`,
          'guionista',
          'guia',
          `guia:no-pasa:${guia?.slug ?? ''}`,
        ),
      );
    }
  }

  avisos.push(...(await avisosPeligrososPublicados()));

  if (pendientesTemas !== null && pendientesTemas <= 4) {
    const texto =
      pendientesTemas === 0
        ? 'No quedan temas pendientes para las guías.'
        : `Quedan ${pendientesTemas} ${pendientesTemas === 1 ? 'tema pendiente' : 'temas pendientes'} para las guías.`;
    avisos.push(aviso('info', texto, 'guionista', 'guia', `guionista:pocos-temas:${pendientesTemas}`));
  }

  const comprobados = [];
  const otraIa = await leerJson(FICHERO_OTRA_IA, null);
  if (otraIa) fechasComprobadoDe(otraIa, 'data/otra-ia.json', comprobados);
  for (const { fichero, guia } of guiasFondo) {
    fechasComprobadoDe(guia, `guía ${guia?.slug ?? fichero}`, comprobados);
  }
  const vistosComprobado = new Set();
  const comprobadosViejos = [];
  for (const item of comprobados) {
    const dias = diasEntre(item.fecha, hoy);
    if (dias === null || dias <= 60) continue;
    const clave = `${item.etiqueta}|${item.fecha}`;
    if (vistosComprobado.has(clave)) continue;
    vistosComprobado.add(clave);
    comprobadosViejos.push(`${item.etiqueta} (${item.fecha})`);
  }
  if (comprobadosViejos.length > 0) {
    avisos.push(
      aviso(
        'info',
        `Hay comprobados con más de 60 días: ${comprobadosViejos.slice(0, 6).join(', ')}${comprobadosViejos.length > 6 ? '…' : ''}.`,
        'sistema',
        'comprobado',
        `comprobado:${comprobadosViejos.join(',')}`,
      ),
    );
  }

  for (const { guia } of guiasFondo) {
    if (guia?.publicado === hoy) {
      avisos.push(
        aviso(
          'info',
          `Se ha publicado una guía: «${guia.titulo ?? guia.slug}».`,
          'guionista',
          'guia',
          `guionista:publicada:${guia.slug ?? guia.titulo ?? ''}`,
        ),
      );
    }
  }

  const docMensual = await leerJson(FICHERO_MENSUAL, null);
  if (docMensual && Array.isArray(docMensual.meses)) {
    for (const hoja of docMensual.meses) {
      const fechaGenerado = String(hoja?.generado ?? hoja?.fecha ?? '').slice(0, 10);
      if (fechaGenerado === hoy && hoja?.mes) {
        avisos.push(
          aviso('info', `Hay hoja mensual nueva: la de ${hoja.mes}.`, 'analista', 'mensual', `mensual:${hoja.mes}`),
        );
      }
    }
  }

  if (ultimoTrucoFecha) {
    const diasSinTruco = diasEntre(ultimoTrucoFecha, hoy);
    if (diasSinTruco !== null && diasSinTruco >= 3) {
      avisos.push(
        aviso(
          'info',
          `Hace ${diasSinTruco} días que no se publica ningún truco.`,
          'redactor',
          'truco',
          'redactor:sin-truco',
        ),
      );
    }
  }

  const unicos = new Map();
  for (const a of avisos) {
    const clave = a.clave ?? `${a.nivel}|${a.agente}|${a.tipo}|${a.texto}`;
    if (!unicos.has(clave)) unicos.set(clave, { ...a, clave });
  }
  const estadoPrevio = (await leerJson(FICHERO_AVISOS_ESTADO, null)) ?? {};
  const presentes = new Set();
  const nuevoEstado = {};
  const sinRepetir = [];
  const siguen = [];
  for (const a of unicos.values()) {
    const noUrgente = a.nivel !== 'urgente';
    if (noUrgente) presentes.add(a.clave);
    // El mismo día sí se repite: una segunda pasada no puede borrar los avisos
    // de la primera antes de que alguien los lea.
    if (noUrgente && estadoPrevio[a.clave] && estadoPrevio[a.clave] !== hoy) {
      if (a.nivel === 'ojo') siguen.push(a.texto);
      continue;
    }
    const { clave, ...limpio } = a;
    sinRepetir.push(limpio);
    if (noUrgente) nuevoEstado[a.clave] = hoy;
  }
  for (const clave of presentes) {
    if (estadoPrevio[clave] && !nuevoEstado[clave]) nuevoEstado[clave] = estadoPrevio[clave];
  }
  await escribirJson(FICHERO_AVISOS_ESTADO, nuevoEstado);

  const listaFinal = sinRepetir.sort((a, b) => {
    const orden = (x) => (x.nivel === 'urgente' ? 0 : x.nivel === 'ojo' ? 1 : 2);
    return orden(a) - orden(b) || String(a.agente).localeCompare(String(b.agente)) || a.texto.localeCompare(b.texto);
  });

  const urgentes = listaFinal.filter((a) => a.nivel === 'urgente');
  const ojos = listaFinal.filter((a) => a.nivel === 'ojo');
  const infos = listaFinal.filter((a) => a.nivel === 'info');
  const graves = urgentes.filter((a) => TIPOS_GRAVES.has(a.tipo));
  const estado = graves.length > 0 ? 'fallo' : urgentes.length > 0 || ojos.length > 0 ? 'atencion' : 'ok';

  let resumen;
  if (estado === 'fallo') resumen = `Hay ${urgentes.length} ${urgentes.length === 1 ? 'aviso urgente' : 'avisos urgentes'}. Hay que mirarlo.`;
  else if (estado === 'atencion') resumen = `Hay ${urgentes.length + ojos.length} ${urgentes.length + ojos.length === 1 ? 'aviso que mirar' : 'avisos que mirar'} (ninguno grave).`;
  else if (infos.length > 0) resumen = `Todo en orden. Hay ${infos.length} ${infos.length === 1 ? 'aviso informativo' : 'avisos informativos'}.`;
  else resumen = 'Todo en orden.';
  if (siguen.length > 0) {
    resumen = `${resumen.replace(/^Todo en orden\./, 'Nada nuevo.')} Sin resolver de otros días: ${siguen.length}.`;
  }

  const salida = {
    actualizado: fechaHoraMadrid(),
    fecha: hoy,
    estado,
    resumen,
    avisos: listaFinal,
    siguen_sin_resolver: siguen,
  };

  await escribirJson(FICHERO_VIGILANTE, salida);

  const ahora = new Date();
  const manana = new Date(`${ahora.toISOString().slice(0, 10)}T06:50:00Z`);
  if (manana <= ahora) manana.setUTCDate(manana.getUTCDate() + 1);
  const fila = {
    id: 'vigilante',
    nombre: 'Vigilante',
    que: 'Lee los registros de todos los agentes y escribe control/vigilante.json con los avisos urgentes e informativos, en lenguaje sencillo.',
    estado: 'ok',
    ultima: fechaHoraMadrid(),
    proxima: fechaHoraMadrid(manana),
    resumen,
    avisos: listaFinal.slice(0, 30).map((a) => ({
      fecha: salida.actualizado,
      nivel: a.nivel === 'urgente' ? 'ojo' : a.nivel === 'ojo' ? 'ojo' : 'info',
      texto: a.texto,
      slug: null,
      tipo: a.tipo,
      confirmado: true,
      fuente: null,
      cita: null,
    })),
  };
  const nuevaLista = [...(lista ?? [])];
  const indice = nuevaLista.findIndex((x) => x?.id === 'vigilante');
  if (indice === -1) nuevaLista.push(fila);
  else nuevaLista[indice] = { ...nuevaLista[indice], ...fila };
  await escribirJson(FICHERO_CONTROL, nuevaLista);

  await escribirJson(FICHERO_REGISTRO, {
    agente: 'vigilante',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    estado,
    urgentes: urgentes.length,
    informativos: infos.length,
    resumen,
    duracion_seg: Math.round((Date.now() - arranque) / 1000),
  });

  console.log(`[vigilante] ${estado}: ${resumen} (${listaFinal.length} avisos)`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[vigilante] Error grave:', error);
    process.exitCode = 1;
  });
