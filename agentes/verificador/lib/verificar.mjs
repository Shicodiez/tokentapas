import { hostPermitido } from '../../explorador/lib/paginas.mjs';
import {
  normalizar,
  limpiar,
  limpiarLista,
  esFecha,
  aFecha,
  esURL,
  esMoneda,
  aNumero,
  aMoneda,
  citaValida,
  precioConMoneda,
} from './comun.mjs';
import { verificarNombreOficial } from './nombres.mjs';

const SECCIONES = ['precios', 'plan_gratis', 'ofertas', 'privacidad'];

const CAMPOS_PRECIOS = new Set(['actualizado', 'fuente', 'cita', 'planes']);
const CAMPOS_PLAN = new Set(['nombre', 'precio_mes', 'moneda', 'impuestos_incluidos', 'nota', 'cita']);
const CAMPOS_PLAN_GRATIS = new Set(['actualizado', 'fuente', 'cita', 'resumen', 'limites']);
const CAMPOS_PRIVACIDAD = new Set(['actualizado', 'fuente', 'cita', 'resumen', 'puntos']);
const CAMPOS_OFERTA = new Set(['titulo', 'detalle', 'hasta', 'enlace', 'afiliado', 'fuente', 'cita']);
const CAMPOS_ESPECIALIDADES = new Set(['actualizado', 'fuente', 'cita', 'puntos']);

function conservarDesconocidos(nuevo, viejo, conocidos) {
  const salida = { ...(nuevo ?? {}) };
  for (const [clave, valor] of Object.entries(viejo ?? {})) {
    if (conocidos.has(clave)) continue;
    if (!(clave in salida)) salida[clave] = valor;
  }
  return salida;
}

export const VACIO_PRECIOS = { actualizado: null, fuente: null, planes: [] };
export const VACIO_PLAN_GRATIS = { actualizado: null, fuente: null, resumen: null, limites: [] };
export const VACIO_PRIVACIDAD = { actualizado: null, fuente: null, resumen: null, puntos: [] };

function fuenteOficial(url, hosts) {
  return esURL(url) && hostPermitido(url, hosts);
}

function paginasOk(pagina) {
  return Boolean(pagina?.ok && typeof pagina.texto === 'string' && pagina.texto.length >= 300);
}

function planLimpio(plan, nombreForzado) {
  const nombre = limpiar(nombreForzado ?? plan?.nombre, 80);
  if (!nombre) return null;
  const precio = aNumero(plan?.precio_mes);
  const moneda = aMoneda(plan?.moneda);
  const impuestos = typeof plan?.impuestos_incluidos === 'boolean' ? plan.impuestos_incluidos : null;
  const nota = limpiar(plan?.nota, 220);
  return {
    nombre,
    precio_mes: precio,
    moneda,
    impuestos_incluidos: impuestos,
    ...(nota ? { nota } : {}),
  };
}

async function verificarPrecios({ seccion, hosts, hoy, abrir }) {
  const avisos = [];

  if (!seccion || typeof seccion !== 'object') {
    return { estado: 'fallo', motivo: 'no hay datos de precios en la bandeja', datos: null, confirmados: 0, fallos: 0, nulos: 0, avisos, titulosBandeja: new Set(), planesFallidos: new Set() };
  }
  if (!seccion.fuente) {
    return { estado: 'fallo', motivo: 'sin fuente de precios', datos: null, confirmados: 0, fallos: 0, nulos: 0, avisos, titulosBandeja: new Set(), planesFallidos: new Set() };
  }
  if (!fuenteOficial(seccion.fuente, hosts)) {
    return { estado: 'fallo', motivo: 'la fuente de precios no es una web oficial de esta IA', datos: null, confirmados: 0, fallos: 0, nulos: 0, avisos, titulosBandeja: new Set(), planesFallidos: new Set() };
  }

  const pagina = await abrir(seccion.fuente);
  if (!paginasOk(pagina)) {
    return { estado: 'fallo', motivo: `no se ha podido abrir la fuente de precios (${pagina?.motivo ?? 'sin texto'})`, datos: null, confirmados: 0, fallos: 0, nulos: 0, avisos, titulosBandeja: new Set(), planesFallidos: new Set() };
  }
  const citaGeneralValida = Boolean(seccion.cita) && citaValida(seccion.cita, pagina.texto);
  if (seccion.cita && !citaGeneralValida) {
    avisos.push('La cita general de precios ya no aparece literalmente; se comprueban los planes uno a uno.');
  }
  if (!Array.isArray(seccion.planes) || seccion.planes.length === 0) {
    return { estado: 'fallo', motivo: 'la sección de precios no trae planes', datos: null, confirmados: 0, fallos: 0, nulos: 0, avisos, titulosBandeja: new Set(), planesFallidos: new Set() };
  }

  const planes = [];
  const vistos = new Set();
  const titulosBandeja = new Set();
  const planesFallidos = new Set();
  let confirmados = 0;
  let fallos = 0;
  let nulos = 0;
  let citaElegida = citaGeneralValida ? seccion.cita : null;

  for (const bruto of seccion.planes.slice(0, 12)) {
    const nombre = limpiar(bruto?.nombre, 80);
    if (!nombre) {
      fallos += 1;
      avisos.push('Hay un plan sin nombre, se descarta.');
      continue;
    }
    const clave = normalizar(nombre);
    titulosBandeja.add(clave);
    if (vistos.has(clave)) continue;
    vistos.add(clave);

    let precio = aNumero(bruto?.precio_mes);
    let precioFallido = false;

    if (bruto?.precio_mes !== null && bruto?.precio_mes !== undefined && precio === null) {
      fallos += 1;
      precioFallido = true;
      avisos.push(`${nombre}: precio_mes no es un número válido, se descarta el precio.`);
    }

    const moneda = aMoneda(bruto?.moneda);
    const monedaInvalida = bruto?.moneda !== null && bruto?.moneda !== undefined && moneda === null;

    const impuestos = typeof bruto?.impuestos_incluidos === 'boolean' ? bruto.impuestos_incluidos : null;
    const nota = limpiar(bruto?.nota, 220);
    const citaPlan = typeof bruto?.cita === 'string' && citaValida(bruto.cita, pagina.texto)
      ? bruto.cita
      : null;
    if (bruto?.cita && !citaPlan) {
      avisos.push(`${nombre}: la cita corta no aparece literalmente en la página; se comprueba el precio en el texto.`);
    }
    if (citaPlan && !citaElegida) citaElegida = citaPlan;

    if (precio !== null && precio > 0) {
      if (monedaInvalida || !moneda) {
        fallos += 1;
        precioFallido = true;
        avisos.push(`${nombre}: el precio no lleva moneda válida, se descarta.`);
        precio = null;
      } else {
        const enCitaPlan = citaPlan ? precioConMoneda(citaPlan, precio, moneda) : false;
        const enCitaGeneral = citaGeneralValida ? precioConMoneda(seccion.cita, precio, moneda) : false;
        const enPagina = precioConMoneda(pagina.texto, precio, moneda);
        if (!enPagina) {
          fallos += 1;
          precioFallido = true;
          avisos.push(`${nombre}: la cifra ${precio} ${moneda} no aparece con su moneda en la fuente, se descarta.`);
          precio = null;
        } else {
          confirmados += 1;
          if (citaPlan && !enCitaPlan) {
            avisos.push(`${nombre}: la cita corta no contiene la cifra y moneda exactas; se confirma con la página.`);
          } else if (!citaPlan && !enCitaGeneral) {
            avisos.push(`${nombre}: la cifra está confirmada en la página, pero no dentro de una cita corta.`);
          }
        }
      }
    } else if (precio === 0) {
      confirmados += 1;
      if (monedaInvalida) {
        fallos += 1;
        avisos.push(`${nombre}: la moneda no es un código de 3 letras.`);
      }
    } else if (monedaInvalida) {
      fallos += 1;
      precioFallido = true;
      avisos.push(`${nombre}: la moneda no es un código de 3 letras.`);
    } else if (!precioFallido) {
      nulos += 1;
    }

    if (precioFallido) planesFallidos.add(clave);

    planes.push({
      nombre,
      precio_mes: precio,
      moneda,
      impuestos_incluidos: impuestos,
      ...(nota ? { nota } : {}),
    });
  }

  if (planes.length === 0) {
    return { estado: 'fallo', motivo: 'ningún plan de precios ha pasado la comprobación', datos: null, confirmados: 0, fallos, nulos, avisos, titulosBandeja, planesFallidos };
  }

  if (nulos > 0) {
    avisos.push(
      `${nulos} ${nulos === 1 ? 'plan no publica precio' : 'planes no publican precio'} (es normal: se muestran como «precio a consultar»).`,
    );
  }

  const datos = {
    actualizado: esFecha(seccion.actualizado) ? seccion.actualizado : hoy,
    fuente: seccion.fuente,
    ...(citaElegida ? { cita: citaElegida } : {}),
    planes,
  };

  let estado = 'ok';
  let motivo = null;
  if (fallos > 0) {
    estado = 'parcial';
    motivo = `${fallos} dato(s) de precios no han pasado la comprobación`;
  } else if (confirmados === 0) {
    estado = 'parcial';
    motivo = 'ningún precio se ha podido confirmar';
  }

  return { estado, motivo, datos, confirmados, fallos, nulos, avisos, titulosBandeja, planesFallidos };
}

async function verificarTexto({ seccion, hosts, hoy, abrir, tipo }) {
  const avisos = [];

  if (!seccion || typeof seccion !== 'object') {
    return { estado: 'fallo', motivo: `no hay datos de ${tipo} en la bandeja`, datos: null, avisos };
  }
  if (!seccion.fuente) {
    return { estado: 'fallo', motivo: `sin fuente de ${tipo}`, datos: null, avisos };
  }
  if (!fuenteOficial(seccion.fuente, hosts)) {
    return { estado: 'fallo', motivo: `la fuente de ${tipo} no es una web oficial de esta IA`, datos: null, avisos };
  }

  const pagina = await abrir(seccion.fuente);
  if (!paginasOk(pagina)) {
    return { estado: 'fallo', motivo: `no se ha podido abrir la fuente de ${tipo} (${pagina?.motivo ?? 'sin texto'})`, datos: null, avisos };
  }
  if (!citaValida(seccion.cita, pagina.texto)) {
    return { estado: 'fallo', motivo: `la cita de ${tipo} ya no aparece literalmente en la página`, datos: null, avisos };
  }

  const resumen = limpiar(seccion.resumen, 400);
  if (!resumen) {
    return { estado: 'fallo', motivo: `la sección de ${tipo} no trae resumen`, datos: null, avisos };
  }

  const lista = tipo === 'plan gratis' ? limpiarLista(seccion.limites, 12) : limpiarLista(seccion.puntos, 12);
  if (lista.length === 0) avisos.push(`${tipo}: no hay puntos concretos, solo el resumen.`);

  const datos = tipo === 'plan gratis'
    ? {
        actualizado: esFecha(seccion.actualizado) ? seccion.actualizado : hoy,
        fuente: seccion.fuente,
        resumen,
        limites: lista,
      }
    : {
        actualizado: esFecha(seccion.actualizado) ? seccion.actualizado : hoy,
        fuente: seccion.fuente,
        resumen,
        puntos: lista,
      };

  return { estado: 'ok', motivo: null, datos, avisos };
}

function claveUrl(url) {
  return String(url ?? '').trim().replace(/\/+$/, '').toLowerCase();
}

function puntosEspecialidades(seccion) {
  const lista = Array.isArray(seccion?.puntos) ? seccion.puntos : [];
  return lista
    .map((punto) => {
      if (typeof punto === 'string') return { texto: limpiar(punto, 80), cita: null };
      return {
        texto: limpiar(punto?.texto ?? punto?.punto, 80),
        cita: limpiar(punto?.cita, 240),
      };
    })
    .filter((punto) => punto.texto);
}

async function verificarEspecialidades({
  seccion,
  actual,
  hosts,
  urls,
  hoy,
  abrir,
  lecturaExplorador,
}) {
  const avisos = [];
  const vacio = {
    estado: 'fallo',
    motivo: 'no hay datos nuevos de especialidades en la bandeja',
    datos: null,
    conservar: true,
    verificadas: 0,
    fallidas: 0,
    total: 0,
    avisos,
  };

  if (!seccion || typeof seccion !== 'object') return vacio;

  let fuente = typeof seccion.fuente === 'string' && esURL(seccion.fuente)
    ? seccion.fuente.trim()
    : null;
  if (!fuente) {
    fuente = (Array.isArray(urls) ? urls : []).find((url) => fuenteOficial(url, hosts)) ?? null;
  }

  const candidatos = puntosEspecialidades(seccion);
  const total = candidatos.length;

  if (!fuente) {
    return { ...vacio, motivo: 'sin fuente de especialidades', fallidas: total, total };
  }
  if (!fuenteOficial(fuente, hosts)) {
    return {
      ...vacio,
      motivo: 'la fuente de especialidades no es una web oficial de esta IA',
      fallidas: total,
      total,
    };
  }

  const pagina = await abrir(fuente);
  if (!paginasOk(pagina)) {
    return {
      ...vacio,
      motivo: `no se ha podido abrir la página de especialidades (${pagina?.motivo ?? 'sin texto'})`,
      fallidas: total,
      total,
    };
  }

  if (candidatos.length === 0) {
    const conservar = lecturaExplorador !== true;
    return {
      ...vacio,
      motivo: conservar
        ? 'la página se ha leído pero el Explorador no trajo puntos nuevos; se mantiene lo anterior'
        : 'la página se ha leído pero no quedan puntos comprobados',
      conservar,
      total,
    };
  }

  const validos = [];
  const vistos = new Set();
  let fallidas = 0;

  for (const punto of candidatos) {
    if (!punto.cita || !citaValida(punto.cita, pagina.texto)) {
      fallidas += 1;
      avisos.push(`Especialidad «${punto.texto}»: la cita ya no aparece en la página, se quita.`);
      continue;
    }
    const clave = normalizar(punto.texto);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    validos.push(punto.texto);
    if (validos.length >= 3) break;
  }

  if (validos.length === 0) {
    return {
      estado: 'fallo',
      motivo: 'ningún punto de especialidades ha pasado la comprobación',
      datos: null,
      conservar: true,
      verificadas: 0,
      fallidas,
      total,
      avisos,
    };
  }

  const datos = conservarDesconocidos(
    {
      actualizado: esFecha(seccion.actualizado) ? seccion.actualizado : hoy,
      fuente,
      puntos: validos,
    },
    actual,
    CAMPOS_ESPECIALIDADES,
  );

  return {
    estado: fallidas > 0 ? 'parcial' : 'ok',
    motivo: fallidas > 0 ? `${fallidas} punto(s) de especialidades no han pasado la comprobación` : null,
    datos,
    conservar: false,
    verificadas: validos.length,
    fallidas,
    total,
    avisos,
  };
}

async function verificarOfertas({ ofertas, ofertasUrls, hosts, hoy, abrir }) {
  const avisos = [];
  const validas = [];
  const titulosBandeja = new Set();
  const paginasLeidas = new Set();
  let fallos = 0;
  let caducadas = 0;

  const lista = Array.isArray(ofertas) ? ofertas : [];

  for (const oferta of lista.slice(0, 12)) {
    const titulo = limpiar(oferta?.titulo, 120);
    if (!titulo) {
      fallos += 1;
      avisos.push('Hay una oferta sin título, se descarta.');
      continue;
    }
    titulosBandeja.add(normalizar(titulo));

    const hasta = aFecha(oferta?.hasta);
    if (oferta?.hasta !== null && oferta?.hasta !== undefined && hasta === null) {
      fallos += 1;
      avisos.push(`Oferta «${titulo}»: la fecha de fin no es válida, se descarta.`);
      continue;
    }
    if (hasta && hasta < hoy) {
      caducadas += 1;
      avisos.push(`Oferta «${titulo}»: ya ha caducado, se quita.`);
      continue;
    }

    let enlace = null;
    if (oferta?.enlace !== null && oferta?.enlace !== undefined) {
      if (!esURL(oferta.enlace)) {
        fallos += 1;
        avisos.push(`Oferta «${titulo}»: el enlace no es válido, se descarta.`);
        continue;
      }
      enlace = oferta.enlace.trim();
    }

    if (!fuenteOficial(oferta?.fuente, hosts)) {
      fallos += 1;
      avisos.push(`Oferta «${titulo}»: la fuente no es oficial, se descarta.`);
      continue;
    }

    const pagina = await abrir(oferta.fuente);
    if (paginasOk(pagina)) paginasLeidas.add(oferta.fuente.trim().toLowerCase());

    if (!paginasOk(pagina) || !citaValida(oferta?.cita, pagina.texto)) {
      fallos += 1;
      avisos.push(`Oferta «${titulo}»: la cita ya no aparece en la página, se descarta.`);
      continue;
    }

    validas.push({
      titulo,
      detalle: limpiar(oferta?.detalle, 300) ?? '',
      hasta,
      enlace,
      afiliado: false,
    });
  }

  if (paginasLeidas.size === 0) {
    for (const url of Array.isArray(ofertasUrls) ? ofertasUrls : []) {
      if (!fuenteOficial(url, hosts)) continue;
      const pagina = await abrir(url);
      if (paginasOk(pagina)) {
        paginasLeidas.add(url.trim().toLowerCase());
        if (validas.length === 0) {
          avisos.push('La página de ofertas se ha leído y no anuncia ninguna oferta ahora mismo.');
        }
        break;
      }
      avisos.push(`No se ha podido abrir la página de ofertas (${url}): ${pagina?.motivo ?? 'sin texto'}.`);
    }
  }

  let estado = 'ok';
  let motivo = null;
  if (fallos > 0) {
    estado = validas.length > 0 ? 'parcial' : 'fallo';
    motivo = `${fallos} oferta(s) no han pasado la comprobación`;
  }

  return {
    estado,
    motivo,
    datos: validas,
    fallos,
    caducadas,
    avisos,
    comprobado: paginasLeidas.size > 0,
    titulosBandeja,
  };
}

function describirPrecio(plan) {
  if (plan?.precio_mes === null || plan?.precio_mes === undefined) return 'sin precio publicado';
  return `${plan.precio_mes} ${plan.moneda ?? ''}`.trim();
}

function fusionarPrecios(nuevo, viejo, hoy, titulosBandeja, planesFallidos) {
  const avisos = [];

  const viejos = new Map();
  const viejosBrutos = new Map();
  for (const plan of Array.isArray(viejo?.planes) ? viejo.planes : []) {
    const limpio = planLimpio(plan);
    if (!limpio) continue;
    const clave = normalizar(limpio.nombre);
    viejos.set(clave, limpio);
    viejosBrutos.set(clave, plan);
  }

  const nuevos = new Map();
  for (const plan of Array.isArray(nuevo?.planes) ? nuevo.planes : []) {
    const limpio = planLimpio(plan);
    if (!limpio) continue;
    const clave = normalizar(limpio.nombre);
    nuevos.set(clave, conservarDesconocidos(limpio, viejosBrutos.get(clave), CAMPOS_PLAN));
  }

  for (const [clave, planViejo] of viejos) {
    const planNuevo = nuevos.get(clave);
    if (!planNuevo) {
      if (titulosBandeja?.has(clave)) {
        avisos.push(`El plan ${planViejo.nombre} no ha pasado la comprobación, se quita.`);
      } else {
        avisos.push(`El plan ${planViejo.nombre} ya no aparece en la web oficial, se quita.`);
      }
    } else if (planViejo.precio_mes !== planNuevo.precio_mes || planViejo.moneda !== planNuevo.moneda) {
      if (planNuevo.precio_mes === null && planesFallidos?.has(clave)) {
        avisos.push(
          `El plan ${planNuevo.nombre} ya no tiene un precio que hayamos podido confirmar, se deja a consultar.`,
        );
      } else {
        avisos.push(
          `El plan ${planNuevo.nombre} cambia de precio: antes ${describirPrecio(planViejo)}, ahora ${describirPrecio(planNuevo)}.`,
        );
      }
    }
  }

  for (const [clave, planNuevo] of nuevos) {
    if (!viejos.has(clave)) avisos.push(`Aparece el plan ${planNuevo.nombre}.`);
  }

  return {
    datos: conservarDesconocidos(
      {
        actualizado: esFecha(nuevo.actualizado) ? nuevo.actualizado : hoy,
        fuente: nuevo.fuente,
        planes: [...nuevos.values()],
      },
      viejo,
      CAMPOS_PRECIOS,
    ),
    avisos,
  };
}

function fusionarPlanGratis(nuevo, viejo) {
  return conservarDesconocidos(
    {
      actualizado: nuevo.actualizado,
      fuente: nuevo.fuente,
      resumen: nuevo.resumen,
      limites: Array.isArray(nuevo.limites) ? nuevo.limites : [],
    },
    viejo,
    CAMPOS_PLAN_GRATIS,
  );
}

function fusionarPrivacidad(nuevo, viejo) {
  return conservarDesconocidos(
    {
      actualizado: nuevo.actualizado,
      fuente: nuevo.fuente,
      resumen: nuevo.resumen,
      puntos: Array.isArray(nuevo.puntos) ? nuevo.puntos : [],
    },
    viejo,
    CAMPOS_PRIVACIDAD,
  );
}

function ofertasViejasLimpias(viejas, hoy) {
  const salida = [];
  for (const oferta of Array.isArray(viejas) ? viejas : []) {
    const titulo = limpiar(oferta?.titulo, 120);
    if (!titulo) continue;
    const hasta = aFecha(oferta?.hasta);
    if (hasta && hasta < hoy) continue;
    const enlace = oferta?.enlace !== null && oferta?.enlace !== undefined && esURL(oferta.enlace)
      ? oferta.enlace.trim()
      : null;
    salida.push({
      titulo,
      detalle: limpiar(oferta?.detalle, 300) ?? '',
      hasta,
      enlace,
      afiliado: false,
    });
  }
  return salida;
}

function fusionarOfertas(nuevas, viejas, hoy, comprobado, titulosBandeja) {
  const avisos = [];
  const viejasLimpias = ofertasViejasLimpias(viejas, hoy);
  const viejasBrutas = new Map();
  for (const oferta of Array.isArray(viejas) ? viejas : []) {
    const clave = normalizar(oferta?.titulo);
    if (clave && !viejasBrutas.has(clave)) viejasBrutas.set(clave, oferta);
  }
  const conservar = (lista) =>
    lista.map((oferta) =>
      conservarDesconocidos(oferta, viejasBrutas.get(normalizar(oferta.titulo)), CAMPOS_OFERTA),
    );

  if (!comprobado) {
    if (viejasLimpias.length > 0) {
      avisos.push('No se ha podido comprobar ninguna página de ofertas; se mantienen las ofertas anteriores que no han caducado.');
    }
    return { datos: conservar(viejasLimpias.slice(0, 20)), avisos };
  }

  const nuevasLimpias = (Array.isArray(nuevas) ? nuevas : []).slice(0, 20);
  const nuevasPorTitulo = new Map(nuevasLimpias.map((o) => [normalizar(o.titulo), o]));
  const viejasPorTitulo = new Map(viejasLimpias.map((o) => [normalizar(o.titulo), o]));

  for (const [clave, ofertaVieja] of viejasPorTitulo) {
    if (nuevasPorTitulo.has(clave)) continue;
    if (titulosBandeja?.has(clave)) {
      avisos.push(`La oferta «${ofertaVieja.titulo}» no ha pasado la comprobación, se quita.`);
    } else {
      avisos.push(`La oferta «${ofertaVieja.titulo}» ya no aparece en la web oficial, se quita.`);
    }
  }

  for (const [clave, ofertaNueva] of nuevasPorTitulo) {
    if (!viejasPorTitulo.has(clave)) avisos.push(`Aparece la oferta «${ofertaNueva.titulo}».`);
  }

  return { datos: conservar(nuevasLimpias), avisos };
}

function validarPlan(plan, indice) {
  const errores = [];
  if (!plan || typeof plan !== 'object') {
    return [`precios.planes[${indice}] no es un objeto`];
  }
  if (typeof plan.nombre !== 'string' || !plan.nombre.trim()) {
    errores.push(`precios.planes[${indice}].nombre no es válido`);
  }
  if (plan.precio_mes !== null) {
    if (typeof plan.precio_mes !== 'number' || !Number.isFinite(plan.precio_mes) || plan.precio_mes < 0) {
      errores.push(`precios.planes[${indice}].precio_mes debe ser número o null`);
    }
  }
  if (plan.moneda !== null && !esMoneda(plan.moneda)) {
    errores.push(`precios.planes[${indice}].moneda debe ser un código de 3 letras o null`);
  }
  if (typeof plan.precio_mes === 'number' && plan.precio_mes > 0 && !esMoneda(plan.moneda)) {
    errores.push(`precios.planes[${indice}] tiene precio pero no moneda`);
  }
  if (plan.impuestos_incluidos !== null && typeof plan.impuestos_incluidos !== 'boolean') {
    errores.push(`precios.planes[${indice}].impuestos_incluidos debe ser true, false o null`);
  }
  if (plan.nota !== undefined && plan.nota !== null && typeof plan.nota !== 'string') {
    errores.push(`precios.planes[${indice}].nota debe ser texto o null`);
  }
  return errores;
}

export function validarFormato(datos, hoy) {
  const errores = [];

  if (!datos || typeof datos !== 'object') return ['los datos no son un objeto'];
  if (typeof datos.slug !== 'string' || !datos.slug.trim()) errores.push('falta slug');
  if (typeof datos.nombre !== 'string' || !datos.nombre.trim()) errores.push('falta nombre');
  if (typeof datos.empresa !== 'string' || !datos.empresa.trim()) errores.push('falta empresa');
  if (!esURL(datos.web)) errores.push('web no es una URL válida');
  if (typeof datos.orden !== 'number' || !Number.isFinite(datos.orden)) errores.push('orden debe ser un número');
  if (typeof datos.descripcion !== 'string') errores.push('descripcion debe ser texto');
  if (!Array.isArray(datos.historico_precios)) errores.push('historico_precios debe ser una lista');
  if (typeof datos.verificado !== 'boolean') errores.push('verificado debe ser true o false');
  if (datos.antes_se_llamaba !== undefined && datos.antes_se_llamaba !== null) {
    if (typeof datos.antes_se_llamaba !== 'string' || !datos.antes_se_llamaba.trim()) {
      errores.push('antes_se_llamaba debe ser texto o null');
    } else if (normalizar(datos.antes_se_llamaba) === normalizar(datos.nombre)) {
      errores.push('antes_se_llamaba no puede ser igual que nombre');
    }
  }

  const precios = datos.precios;
  if (!precios || typeof precios !== 'object') {
    errores.push('falta precios');
  } else {
    if (precios.actualizado !== null && !esFecha(precios.actualizado)) errores.push('precios.actualizado no es una fecha AAAA-MM-DD');
    if (precios.fuente !== null && !esURL(precios.fuente)) errores.push('precios.fuente no es una URL válida');
    if (precios.fuente && !esFecha(precios.actualizado)) errores.push('precios tiene fuente pero no fecha');
    if (!Array.isArray(precios.planes)) {
      errores.push('precios.planes debe ser una lista');
    } else {
      precios.planes.forEach((plan, i) => errores.push(...validarPlan(plan, i)));
    }
  }

  const gratis = datos.plan_gratis;
  if (!gratis || typeof gratis !== 'object') {
    errores.push('falta plan_gratis');
  } else {
    if (gratis.actualizado !== null && !esFecha(gratis.actualizado)) errores.push('plan_gratis.actualizado no es una fecha AAAA-MM-DD');
    if (gratis.fuente !== null && !esURL(gratis.fuente)) errores.push('plan_gratis.fuente no es una URL válida');
    if (gratis.fuente && !esFecha(gratis.actualizado)) errores.push('plan_gratis tiene fuente pero no fecha');
    if (gratis.resumen !== null && typeof gratis.resumen !== 'string') errores.push('plan_gratis.resumen debe ser texto o null');
    if (!Array.isArray(gratis.limites)) errores.push('plan_gratis.limites debe ser una lista');
    else if (gratis.limites.some((x) => typeof x !== 'string')) errores.push('plan_gratis.limites debe contener solo textos');
  }

  const privacidad = datos.privacidad;
  if (!privacidad || typeof privacidad !== 'object') {
    errores.push('falta privacidad');
  } else {
    if (privacidad.actualizado !== null && !esFecha(privacidad.actualizado)) errores.push('privacidad.actualizado no es una fecha AAAA-MM-DD');
    if (privacidad.fuente !== null && !esURL(privacidad.fuente)) errores.push('privacidad.fuente no es una URL válida');
    if (privacidad.fuente && !esFecha(privacidad.actualizado)) errores.push('privacidad tiene fuente pero no fecha');
    if (privacidad.resumen !== null && typeof privacidad.resumen !== 'string') errores.push('privacidad.resumen debe ser texto o null');
    if (!Array.isArray(privacidad.puntos)) errores.push('privacidad.puntos debe ser una lista');
    else if (privacidad.puntos.some((x) => typeof x !== 'string')) errores.push('privacidad.puntos debe contener solo textos');
  }

  if (datos.especialidades !== undefined) {
    const esp = datos.especialidades;
    if (!esp || typeof esp !== 'object' || Array.isArray(esp)) {
      errores.push('especialidades debe ser un objeto');
    } else {
      if (esp.actualizado !== null && !esFecha(esp.actualizado)) {
        errores.push('especialidades.actualizado no es una fecha AAAA-MM-DD');
      }
      if (esp.fuente !== null && !esURL(esp.fuente)) {
        errores.push('especialidades.fuente no es una URL válida');
      }
      if (esp.fuente && !esFecha(esp.actualizado)) {
        errores.push('especialidades tiene fuente pero no fecha');
      }
      if (!Array.isArray(esp.puntos)) {
        errores.push('especialidades.puntos debe ser una lista');
      } else {
        if (esp.puntos.length > 3) {
          errores.push('especialidades.puntos no puede tener más de 3 puntos');
        }
        if (esp.puntos.some((x) => typeof x !== 'string' || !x.trim())) {
          errores.push('especialidades.puntos debe contener solo textos');
        }
      }
    }
  }

  if (!Array.isArray(datos.ofertas)) {
    errores.push('ofertas debe ser una lista');
  } else {
    datos.ofertas.forEach((oferta, i) => {
      if (!oferta || typeof oferta !== 'object') {
        errores.push(`ofertas[${i}] no es un objeto`);
        return;
      }
      if (typeof oferta.titulo !== 'string' || !oferta.titulo.trim()) errores.push(`ofertas[${i}].titulo no es válido`);
      if (oferta.detalle !== undefined && oferta.detalle !== null && typeof oferta.detalle !== 'string') errores.push(`ofertas[${i}].detalle debe ser texto`);
      if (oferta.hasta !== null && !esFecha(oferta.hasta)) errores.push(`ofertas[${i}].hasta no es una fecha AAAA-MM-DD`);
      if (oferta.hasta && hoy && oferta.hasta < hoy) errores.push(`ofertas[${i}] está caducada y debería haberse quitado`);
      if (oferta.enlace !== null && !esURL(oferta.enlace)) errores.push(`ofertas[${i}].enlace no es una URL válida`);
      if (oferta.afiliado !== false) errores.push(`ofertas[${i}].afiliado debe ser false`);
    });
  }

  return errores;
}

function construirPropuesta({ actual, bandeja, secciones, verificado, especialidades, nombres }) {
  const base = actual
    ? { ...actual }
    : {
        slug: bandeja?.slug ?? null,
        nombre: bandeja?.nombre ?? null,
        empresa: bandeja?.empresa ?? null,
        web: bandeja?.web ?? null,
        orden: bandeja?.orden ?? null,
        descripcion: bandeja?.descripcion ?? null,
        verificado: false,
        precios: VACIO_PRECIOS,
        plan_gratis: VACIO_PLAN_GRATIS,
        ofertas: [],
        privacidad: VACIO_PRIVACIDAD,
        historico_precios: [],
      };

  const propuesta = {
    ...base,
    precios: secciones.precios,
    plan_gratis: secciones.plan_gratis,
    ofertas: secciones.ofertas,
    privacidad: secciones.privacidad,
    verificado,
  };

  if (especialidades?.datos) {
    propuesta.especialidades = especialidades.datos;
  } else if (especialidades && especialidades.conservar === false) {
    delete propuesta.especialidades;
  }

  if (nombres?.datos?.nombre) {
    propuesta.nombre = nombres.datos.nombre;
    const antes = nombres.datos.antes_se_llamaba ?? propuesta.antes_se_llamaba ?? actual?.nombre;
    if (antes && antes !== nombres.datos.nombre) propuesta.antes_se_llamaba = antes;
  }
  if (nombres?.datos?.empresa) propuesta.empresa = nombres.datos.empresa;

  propuesta.slug = actual?.slug ?? propuesta.slug;
  propuesta.orden = actual?.orden ?? propuesta.orden;

  return propuesta;
}

export async function verificarBandeja({
  bandeja,
  actual,
  hosts,
  ofertasUrls,
  especialidadesUrls,
  hoy,
  abrir,
}) {
  const slug = limpiar(bandeja?.slug, 80) ?? actual?.slug ?? null;
  const nombre = bandeja?.nombre ?? actual?.nombre ?? slug;
  const avisos = [];
  const motivos = [];

  const [preciosRes, gratisRes, ofertasRes, privRes] = [
    await verificarPrecios({ seccion: bandeja?.precios, hosts, hoy, abrir }),
    await verificarTexto({ seccion: bandeja?.plan_gratis, hosts, hoy, abrir, tipo: 'plan gratis' }),
    await verificarOfertas({ ofertas: bandeja?.ofertas, ofertasUrls, hosts, hoy, abrir }),
    await verificarTexto({ seccion: bandeja?.privacidad, hosts, hoy, abrir, tipo: 'privacidad' }),
  ];

  const fuenteEspecialidades = claveUrl(bandeja?.especialidades?.fuente);
  const metaEspecialidades = (Array.isArray(bandeja?._meta?.paginas) ? bandeja._meta.paginas : []).find(
    (p) => claveUrl(p?.url) === fuenteEspecialidades,
  );
  const lecturaExplorador =
    typeof metaEspecialidades?.ok === 'boolean' ? metaEspecialidades.ok : null;

  const espRes = await verificarEspecialidades({
    seccion: bandeja?.especialidades,
    actual: actual?.especialidades,
    hosts,
    urls: especialidadesUrls,
    hoy,
    abrir,
    lecturaExplorador,
  });

  const nombresRes = await verificarNombreOficial({
    seccion: bandeja?.nombre_oficial,
    actual,
    hosts,
    abrir,
  });

  const fusionPrecios = preciosRes.datos
    ? fusionarPrecios(preciosRes.datos, actual?.precios, hoy, preciosRes.titulosBandeja, preciosRes.planesFallidos)
    : { datos: actual?.precios ?? VACIO_PRECIOS, avisos: [] };

  const fusionOfertas = fusionarOfertas(
    ofertasRes.datos,
    actual?.ofertas,
    hoy,
    ofertasRes.comprobado,
    ofertasRes.titulosBandeja,
  );

  avisos.push(
    ...preciosRes.avisos,
    ...gratisRes.avisos,
    ...ofertasRes.avisos,
    ...privRes.avisos,
    ...espRes.avisos,
    ...fusionPrecios.avisos,
    ...fusionOfertas.avisos,
    ...nombresRes.avisos,
  );

  const secciones = {
    precios: fusionPrecios.datos,
    plan_gratis: gratisRes.datos
      ? fusionarPlanGratis(gratisRes.datos, actual?.plan_gratis)
      : (actual?.plan_gratis ?? VACIO_PLAN_GRATIS),
    ofertas: fusionOfertas.datos,
    privacidad: privRes.datos
      ? fusionarPrivacidad(privRes.datos, actual?.privacidad)
      : (actual?.privacidad ?? VACIO_PRIVACIDAD),
  };

  if (preciosRes.estado === 'fallo') {
    motivos.push(`precios: ${preciosRes.motivo}`);
    if (actual?.precios?.fuente) {
      motivos.push('precios: se mantiene lo anterior porque la comprobación nueva no ha pasado');
    }
  } else if (preciosRes.estado === 'parcial') {
    motivos.push(`precios: ${preciosRes.motivo}`);
  }

  for (const [clave, res] of Object.entries({ plan_gratis: gratisRes, privacidad: privRes })) {
    if (res.estado === 'fallo') {
      motivos.push(`${clave}: ${res.motivo}`);
      if (actual?.[clave]?.fuente) {
        motivos.push(`${clave}: se mantiene lo anterior porque la comprobación nueva no ha pasado`);
      }
    } else if (res.estado === 'parcial') {
      motivos.push(`${clave}: ${res.motivo}`);
    }
  }

  if (ofertasRes.estado === 'fallo' || ofertasRes.estado === 'parcial') {
    motivos.push(`ofertas: ${ofertasRes.motivo}`);
  }
  if (!ofertasRes.comprobado && (actual?.ofertas?.length ?? 0) > 0) {
    motivos.push('ofertas: no se ha podido comprobar ninguna página; se mantienen las anteriores no caducadas');
  }

  if (espRes.estado === 'fallo' || espRes.estado === 'parcial') {
    motivos.push(`especialidades: ${espRes.motivo}`);
    if (espRes.conservar && actual?.especialidades?.fuente) {
      motivos.push('especialidades: se mantiene lo anterior porque la comprobación nueva no ha pasado');
    }
  }

  motivos.push(...nombresRes.motivos);

  const seccionOk = {
    precios: preciosRes.estado === 'ok' && preciosRes.confirmados > 0 && preciosRes.fallos === 0,
    plan_gratis: gratisRes.estado === 'ok',
    ofertas: ofertasRes.estado === 'ok',
    privacidad: privRes.estado === 'ok',
  };

  const verificado = SECCIONES.every((s) => seccionOk[s]);

  const propuesta = construirPropuesta({
    actual,
    bandeja,
    secciones,
    verificado,
    especialidades: espRes,
    nombres: nombresRes,
  });

  const erroresFormato = validarFormato(propuesta, hoy);
  if (erroresFormato.length > 0) {
    motivos.push(...erroresFormato.map((e) => `formato: ${e}`));
  }

  const hayAlgo =
    verificado ||
    Boolean(secciones.precios?.planes?.length) ||
    Boolean(secciones.plan_gratis?.resumen) ||
    Boolean(secciones.privacidad?.resumen) ||
    secciones.ofertas.length > 0 ||
    Boolean(espRes.datos?.puntos?.length) ||
    nombresRes.estado === 'confirmado';

  let estado = 'fallo';
  if (erroresFormato.length === 0 && verificado) estado = 'ok';
  else if (hayAlgo) estado = 'parcial';

  return {
    slug,
    nombre,
    estado,
    verificado: erroresFormato.length === 0 && verificado,
    secciones: {
      precios: {
        estado: preciosRes.estado,
        motivo: preciosRes.motivo,
        sin_precio_publicado: preciosRes.nulos,
        precios_fallidos: preciosRes.fallos,
      },
      plan_gratis: { estado: gratisRes.estado, motivo: gratisRes.motivo },
      ofertas: { estado: ofertasRes.estado, motivo: ofertasRes.motivo, comprobado: ofertasRes.comprobado },
      privacidad: { estado: privRes.estado, motivo: privRes.motivo },
      especialidades: {
        estado: espRes.estado,
        motivo: espRes.motivo,
        verificadas: espRes.verificadas,
        fallidas: espRes.fallidas,
        total: espRes.total,
        conservado: espRes.conservar,
      },
      nombres: {
        estado: nombresRes.estado,
        motivo: nombresRes.motivo ?? null,
        comprobado: nombresRes.comprobado,
        cambios: nombresRes.cambios,
      },
    },
    erroresFormato,
    avisos,
    motivos,
    propuesta: erroresFormato.length === 0 ? propuesta : null,
  };
}
