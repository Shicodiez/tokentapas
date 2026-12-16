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
import { avisosDeCamposDePago, listarJsonRecursivo } from './lib/datos.mjs';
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
const DIR_ESTADO = path.join(AQUI, 'estado');
const FICHERO_REGISTRO = path.join(DIR_REGISTRO, 'vigilante.json');

const DIARIOS = [
  { id: 'explorador', nombre: 'Explorador' },
  { id: 'verificador', nombre: 'Verificador' },
  { id: 'archivista', nombre: 'Archivista' },
  { id: 'redactor', nombre: 'Redactor' },
  { id: 'revisor', nombre: 'Revisor' },
  { id: 'publicador', nombre: 'Publicador' },
];

const TIPOS_GRAVES = new Set(['fallo', 'build', 'freno', 'instrucciones', 'pago']);

function aviso(nivel, texto, agente, tipo) {
  return { nivel, texto: corto(texto), agente, tipo };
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
  const hoy = hoyMadrid();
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

  // Filtro «sin pago» (decisión del 4 dic 2026): si algún dato que va a la web
  // habla de dinero, planes, ofertas o «gratis», se avisa y se para el repaso.
  for (const texto of await textosDeWeb()) {
    const pagos = motivosDePago(texto.valor);
    if (pagos.length === 0) continue;
    avisos.push(
      aviso(
        'urgente',
        `${texto.origen} (${texto.campo}): habla de pago («${pagos[0].texto}»). Hay que quitarlo antes de publicar.`,
        'vigilante',
        'pago',
      ),
    );
  }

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

  const unicos = new Map();
  for (const a of avisos) {
    const clave = `${a.nivel}|${a.agente}|${a.tipo}|${a.texto}`;
    if (!unicos.has(clave)) unicos.set(clave, a);
  }
  const listaFinal = [...unicos.values()].sort((a, b) => {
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

  const salida = {
    actualizado: fechaHoraMadrid(),
    fecha: hoy,
    estado,
    resumen,
    avisos: listaFinal,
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
