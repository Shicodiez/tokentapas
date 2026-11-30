import { execFileSync } from 'node:child_process';
import {
  hashCorto,
  leerJson,
  limpiar,
  normalizar,
  normalizarTexto,
} from './comun.mjs';
import { esURLDeNovedad } from './fuentes.mjs';

export function citasDeBandeja(bandeja) {
  const planes = {};
  for (const plan of Array.isArray(bandeja?.precios?.planes) ? bandeja.precios.planes : []) {
    const nombre = normalizar(plan?.nombre);
    if (nombre && typeof plan?.cita === 'string' && plan.cita.trim()) planes[nombre] = plan.cita.trim();
  }
  const ofertas = {};
  for (const oferta of Array.isArray(bandeja?.ofertas) ? bandeja.ofertas : []) {
    const titulo = normalizar(oferta?.titulo);
    if (titulo && typeof oferta?.cita === 'string' && oferta.cita.trim()) ofertas[titulo] = oferta.cita.trim();
  }
  return {
    precios: {
      general: typeof bandeja?.precios?.cita === 'string' ? bandeja.precios.cita.trim() : null,
      planes,
    },
    plan_gratis: typeof bandeja?.plan_gratis?.cita === 'string' ? bandeja.plan_gratis.cita.trim() : null,
    ofertas,
    privacidad: typeof bandeja?.privacidad?.cita === 'string' ? bandeja.privacidad.cita.trim() : null,
  };
}

export function snapshotDe(actuales, citasActuales, fecha) {
  const ias = {};
  for (const [slug, datos] of actuales) {
    ias[slug] = {
      datos,
      citas: citasActuales.get(slug) ?? {},
    };
  }
  return { version: 1, fecha, ias };
}

export function leerSnapshot(crudo) {
  const anteriores = new Map();
  const citas = new Map();
  if (!crudo || typeof crudo !== 'object') return { anteriores, citas };

  if (crudo.ias && typeof crudo.ias === 'object') {
    for (const [slug, entrada] of Object.entries(crudo.ias)) {
      const datos = entrada?.datos ?? entrada;
      if (!datos || typeof datos !== 'object' || !datos.slug) continue;
      anteriores.set(slug, datos);
      citas.set(slug, entrada?.citas ?? {});
    }
    return { anteriores, citas };
  }

  for (const [slug, datos] of Object.entries(crudo)) {
    if (!datos || typeof datos !== 'object' || !datos.slug) continue;
    anteriores.set(slug, datos);
    citas.set(slug, {});
  }
  return { anteriores, citas };
}

function git(raiz, args) {
  return execFileSync('git', ['-C', raiz, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 20 * 1024 * 1024,
  }).trim();
}

export function cargarAnterioresDesdeGit({ raiz, hoy, datosRel = 'data/ias', bandejaRel = 'agentes/bandeja' }) {
  try {
    const hashes = git(raiz, ['log', '-n', '2', '--format=%H', '--', datosRel])
      .split(/\s+/)
      .filter(Boolean);
    if (hashes.length < 2) return null;

    const fechaUltimo = git(raiz, ['show', '-s', '--format=%cs', hashes[0]]);
    if (fechaUltimo !== hoy) return null;

    const ref = hashes[1];
    const ficheros = git(raiz, ['ls-tree', '--name-only', ref, `${datosRel}/`])
      .split(/\s+/)
      .filter((f) => f.endsWith('.json'));

    const anteriores = new Map();
    const citas = new Map();

    for (const fichero of ficheros) {
      const slug = fichero.split('/').pop().replace(/\.json$/, '');
      if (!/^[a-z0-9-]+$/.test(slug)) continue;
      try {
        const datos = JSON.parse(git(raiz, ['show', `${ref}:${fichero}`]));
        if (!datos || datos.slug !== slug) continue;
        anteriores.set(slug, datos);
      } catch {
        continue;
      }
      try {
        const bandeja = JSON.parse(git(raiz, ['show', `${ref}:${bandejaRel}/${slug}.json`]));
        citas.set(slug, citasDeBandeja(bandeja));
      } catch {
        citas.set(slug, {});
      }
    }

    if (anteriores.size === 0) return null;
    return { anteriores, citas, ref };
  } catch {
    return null;
  }
}

function planMapa(ficha) {
  const mapa = new Map();
  for (const plan of Array.isArray(ficha?.precios?.planes) ? ficha.precios.planes : []) {
    const clave = normalizar(plan?.nombre);
    if (clave) mapa.set(clave, plan);
  }
  return mapa;
}

function precioNumero(valor) {
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

function citaPlan(citas, nombre) {
  return citas?.precios?.planes?.[normalizar(nombre)] ?? null;
}

function urlsDeFicha(ficha, ia, cfg) {
  const urls = new Set();
  const candidatas = [
    ficha?.precios?.fuente,
    ficha?.plan_gratis?.fuente,
    ficha?.privacidad?.fuente,
  ];
  for (const oferta of Array.isArray(ficha?.ofertas) ? ficha.ofertas : []) {
    if (oferta?.fuente) candidatas.push(oferta.fuente);
  }
  for (const url of candidatas) {
    if (url && esURLDeNovedad(url, ia, cfg)) urls.add(url.trim());
  }
  return [...urls];
}

function urlsDeSeccion(ficha, seccion, ia, cfg) {
  const url =
    seccion === 'precios'
      ? ficha?.precios?.fuente
      : seccion === 'plan_gratis'
        ? ficha?.plan_gratis?.fuente
        : seccion === 'privacidad'
          ? ficha?.privacidad?.fuente
          : null;
  return url && esURLDeNovedad(url, ia, cfg) ? [url.trim()] : [];
}

function unir(...listas) {
  return [...new Set(listas.flat().filter(Boolean))];
}

function textoCitas(citas, entradas) {
  const lineas = [];
  const vistas = new Set();
  for (const entrada of entradas) {
    if (!entrada?.cita) continue;
    const cita = limpiar(entrada.cita, 300);
    if (!cita) continue;
    const clave = normalizar(cita);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    lineas.push(`- ${entrada.etiqueta}: "${cita}"${entrada.url ? ` (${entrada.url})` : ''}`);
  }
  return lineas.join('\n');
}

function candidato({ ia, tipo, titulo, urls, textoFuente, contexto, datos, clave }) {
  return {
    origen: 'robot',
    slug: ia.slug,
    nombre: ia.nombre,
    empresa: ia.empresa,
    orden: ia.orden ?? 99,
    tipo,
    fecha: null,
    titulo,
    urls,
    textoFuente,
    contexto,
    datos,
    claveDedupe: `robot:${ia.slug}:${tipo}:${clave}`,
  };
}

export function detectarCambios({
  actuales,
  anteriores,
  citasActuales,
  citasAnteriores,
  ias,
  fuentes,
  hoy,
}) {
  const candidatos = [];
  const avisos = [];

  for (const ia of ias) {
    const actual = actuales.get(ia.slug);
    const anterior = anteriores.get(ia.slug);
    if (!actual || !anterior) continue;

    const cfg = fuentes[ia.slug] ?? null;
    const citasNuevas = citasActuales.get(ia.slug) ?? {};
    const citasViejas = citasAnteriores.get(ia.slug) ?? {};
    const urlsTodas = [...new Set([
      ...urlsDeFicha(actual, ia, cfg),
      ...urlsDeFicha(anterior, ia, cfg),
    ])];
    if (urlsTodas.length === 0) {
      avisos.push(`${ia.nombre}: hay cambios, pero ninguna fuente oficial válida para citarlos.`);
      continue;
    }

    const planesActuales = planMapa(actual);
    const planesAnteriores = planMapa(anterior);

    const subidas = [];
    const bajadas = [];
    for (const [clave, planActual] of planesActuales) {
      const planAnterior = planesAnteriores.get(clave);
      if (!planAnterior) continue;
      const antes = precioNumero(planAnterior.precio_mes);
      const despues = precioNumero(planActual.precio_mes);
      if (antes === null || despues === null || antes === despues) continue;
      if ((planActual.moneda ?? null) !== (planAnterior.moneda ?? null)) continue;

      const citaAntes = citaPlan(citasViejas, planAnterior.nombre);
      const citaDespues = citaPlan(citasNuevas, planActual.nombre);
      if (!citaAntes || !citaDespues) {
        avisos.push(
          `${ia.nombre}: el plan ${planActual.nombre} cambia de ${antes} a ${despues}, pero falta una cita fiable; no se escribe.`,
        );
        continue;
      }

      const cambio = {
        plan: planActual.nombre,
        moneda: planActual.moneda ?? null,
        antes,
        despues,
        cita_antes: citaAntes,
        cita_despues: citaDespues,
      };
      if (despues > antes) subidas.push(cambio);
      else bajadas.push(cambio);
    }

    for (const [direccion, cambios, tipo, verbo] of [
      ['sube', subidas, 'sube-precio', 'sube el precio de'],
      ['baja', bajadas, 'baja-precio', 'baja el precio de'],
    ]) {
      if (cambios.length === 0) continue;
      const urlsCambioBase = unir(
        urlsDeSeccion(actual, 'precios', ia, cfg),
        urlsDeSeccion(anterior, 'precios', ia, cfg),
      );
      const urlsCambio = urlsCambioBase.length > 0 ? urlsCambioBase : urlsTodas;
      if (urlsCambio.length === 0) continue;
      const nombres = cambios.map((c) => c.plan).join(', ');
      const titulo = `${ia.nombre} ${verbo} ${nombres}`;
      const textoFuente = textoCitas(citasNuevas, [
        ...cambios.map((c) => ({
          etiqueta: `Precio nuevo del plan ${c.plan}`,
          cita: c.cita_despues,
          url: urlsCambio[0],
        })),
        ...cambios.map((c) => ({
          etiqueta: `Precio anterior del plan ${c.plan}`,
          cita: c.cita_antes,
          url: urlsCambio[0],
        })),
      ]);
      if (!textoFuente) continue;
      const contexto = [
        `Ficha de ${ia.nombre} (${ia.empresa}).`,
        `Descripción: ${actual.descripcion ?? ''}`,
        `Cambio detectado por los robots al comparar la ficha de antes y la de después del Verificador.`,
        `Tipo: ${tipo}.`,
        `Moneda: ${cambios[0].moneda ?? 'sin moneda'}.`,
        `No conviertas monedas ni sumes impuestos.`,
      ].join('\n');
      candidatos.push(
        candidato({
          ia,
          tipo,
          titulo,
          urls: urlsCambio,
          textoFuente,
          contexto,
          datos: { direccion, cambios },
          clave: hashCorto(JSON.stringify(cambios.map((c) => [c.plan, c.antes, c.despues, c.moneda]))),
        }),
      );
    }

    const anadidos = [];
    const quitados = [];
    for (const [clave, planActual] of planesActuales) {
      if (!planesAnteriores.has(clave)) {
        anadidos.push({
          plan: planActual.nombre,
          precio_mes: planActual.precio_mes ?? null,
          moneda: planActual.moneda ?? null,
          cita: citaPlan(citasNuevas, planActual.nombre),
        });
      }
    }
    for (const [clave, planAnterior] of planesAnteriores) {
      if (!planesActuales.has(clave)) {
        quitados.push({
          plan: planAnterior.nombre,
          precio_mes: planAnterior.precio_mes ?? null,
          moneda: planAnterior.moneda ?? null,
          cita: citaPlan(citasViejas, planAnterior.nombre),
        });
      }
    }

    const planesConCita = [...anadidos, ...quitados].filter((p) => p.cita);
    if (planesConCita.length > 0) {
      const urlsPlanesBase = unir(
        urlsDeSeccion(actual, 'precios', ia, cfg),
        urlsDeSeccion(anterior, 'precios', ia, cfg),
      );
      const urlsPlanes = urlsPlanesBase.length > 0 ? urlsPlanesBase : urlsTodas;
      const textoFuente = textoCitas(citasNuevas, [
        ...planesConCita.map((p) => ({
          etiqueta: `${anadidos.includes(p) ? 'Plan nuevo' : 'Plan que ya no aparece'}: ${p.plan}`,
          cita: p.cita,
          url: urlsPlanes[0],
        })),
      ]);
      if (textoFuente) {
        const tituloPartes = [];
        if (anadidos.length) tituloPartes.push(`aparece ${anadidos.map((p) => p.plan).join(', ')}`);
        if (quitados.length) tituloPartes.push(`desaparece ${quitados.map((p) => p.plan).join(', ')}`);
        candidatos.push(
          candidato({
            ia,
            tipo: 'cambio-planes',
            titulo: `${ia.nombre}: ${tituloPartes.join(' y ')}`,
            urls: urlsPlanes,
            textoFuente,
            contexto: [
              `Ficha de ${ia.nombre} (${ia.empresa}).`,
              `Cambio detectado por los robots: la lista de planes es distinta.`,
              `No inventes precios que no aparezcan en las citas.`,
            ].join('\n'),
            datos: { anadidos, quitados },
            clave: hashCorto(JSON.stringify({ anadidos, quitados })),
          }),
        );
      }
    }

    const titulosOfertasAnteriores = new Set(
      (Array.isArray(anterior.ofertas) ? anterior.ofertas : []).map((o) => normalizar(o?.titulo)),
    );
    const ofertasNuevas = (Array.isArray(actual.ofertas) ? actual.ofertas : []).filter((oferta) => {
      const clave = normalizar(oferta?.titulo);
      return clave && !titulosOfertasAnteriores.has(clave);
    });
    const ofertasConCita = ofertasNuevas
      .map((oferta) => ({
        ...oferta,
        cita: citasNuevas?.ofertas?.[normalizar(oferta?.titulo)] ?? null,
      }))
      .filter((oferta) => oferta.cita);

    if (ofertasConCita.length > 0) {
      const urlsOfertasBase = unir(
        urlsDeSeccion(actual, 'precios', ia, cfg),
        urlsDeSeccion(actual, 'plan_gratis', ia, cfg),
        ofertasConCita
          .map((oferta) => oferta.enlace)
          .filter((enlace) => enlace && esURLDeNovedad(enlace, ia, cfg)),
      );
      const urlsOfertas = urlsOfertasBase.length > 0 ? urlsOfertasBase : urlsTodas;
      const textoFuente = textoCitas(citasNuevas, [
        ...ofertasConCita.map((oferta) => ({
          etiqueta: `Oferta: ${oferta.titulo}`,
          cita: oferta.cita,
          url: oferta.enlace && esURLDeNovedad(oferta.enlace, ia, cfg) ? oferta.enlace : urlsOfertas[0],
        })),
      ]);
      if (textoFuente) {
        candidatos.push(
          candidato({
            ia,
            tipo: 'oferta',
            titulo: `${ia.nombre}: nueva oferta (${ofertasConCita.map((o) => o.titulo).join(', ')})`,
            urls: urlsOfertas,
            textoFuente,
            contexto: [
              `Ficha de ${ia.nombre} (${ia.empresa}).`,
              `Ofertas nuevas detectadas por los robots.`,
              `Copia las fechas y los precios tal cual; no inventes códigos ni condiciones.`,
            ].join('\n'),
            datos: {
              ofertas: ofertasConCita.map((o) => ({
                titulo: o.titulo,
                detalle: o.detalle,
                hasta: o.hasta ?? null,
                enlace: o.enlace ?? null,
                cita: o.cita,
              })),
            },
            clave: hashCorto(JSON.stringify(ofertasConCita.map((o) => [o.titulo, o.hasta]))),
          }),
        );
      }
    }

    const resumenGratisAntes = limpiar(anterior?.plan_gratis?.resumen, 500);
    const resumenGratisDespues = limpiar(actual?.plan_gratis?.resumen, 500);
    const limitesAntes = JSON.stringify(anterior?.plan_gratis?.limites ?? []);
    const limitesDespues = JSON.stringify(actual?.plan_gratis?.limites ?? []);
    const planGratisAnadido = anadidos.some(
      (p) => p.precio_mes === 0 || /gratis|free/i.test(p.plan ?? ''),
    );
    if (
      !planGratisAnadido &&
      resumenGratisAntes &&
      resumenGratisDespues &&
      (normalizarTexto(resumenGratisAntes) !== normalizarTexto(resumenGratisDespues) ||
        limitesAntes !== limitesDespues) &&
      citasNuevas.plan_gratis
    ) {
      const urlsGratisBase = unir(
        urlsDeSeccion(actual, 'plan_gratis', ia, cfg),
        urlsDeSeccion(anterior, 'plan_gratis', ia, cfg),
      );
      const urlsGratis = urlsGratisBase.length > 0 ? urlsGratisBase : urlsTodas;
      candidatos.push(
        candidato({
          ia,
          tipo: 'gratis',
          titulo: `${ia.nombre}: cambia lo que da gratis`,
          urls: urlsGratis,
          textoFuente: textoCitas(citasNuevas, [
            { etiqueta: 'Plan gratis', cita: citasNuevas.plan_gratis, url: urlsGratis[0] },
          ]),
          contexto: [
            `Ficha de ${ia.nombre} (${ia.empresa}).`,
            `Resumen anterior del plan gratis: ${resumenGratisAntes}`,
            `Resumen nuevo del plan gratis: ${resumenGratisDespues}`,
            `Límites anteriores: ${(anterior?.plan_gratis?.limites ?? []).join('; ')}`,
            `Límites nuevos: ${(actual?.plan_gratis?.limites ?? []).join('; ')}`,
            'No inventes límites que no estén en el contexto o en las citas.',
          ].join('\n'),
          datos: {
            antes: { resumen: resumenGratisAntes, limites: anterior?.plan_gratis?.limites ?? [] },
            despues: { resumen: resumenGratisDespues, limites: actual?.plan_gratis?.limites ?? [] },
          },
          clave: hashCorto(JSON.stringify([resumenGratisDespues, limitesDespues])),
        }),
      );
    }

    const privacidadAntes = limpiar(anterior?.privacidad?.resumen, 500);
    const privacidadDespues = limpiar(actual?.privacidad?.resumen, 500);
    const puntosAntes = JSON.stringify(anterior?.privacidad?.puntos ?? []);
    const puntosDespues = JSON.stringify(actual?.privacidad?.puntos ?? []);
    if (
      privacidadAntes &&
      privacidadDespues &&
      (normalizarTexto(privacidadAntes) !== normalizarTexto(privacidadDespues) || puntosAntes !== puntosDespues) &&
      citasNuevas.privacidad
    ) {
      const urlsPrivacidadBase = unir(
        urlsDeSeccion(actual, 'privacidad', ia, cfg),
        urlsDeSeccion(anterior, 'privacidad', ia, cfg),
      );
      const urlsPrivacidad = urlsPrivacidadBase.length > 0 ? urlsPrivacidadBase : urlsTodas;
      candidatos.push(
        candidato({
          ia,
          tipo: 'privacidad',
          titulo: `${ia.nombre}: cambia su política de privacidad`,
          urls: urlsPrivacidad,
          textoFuente: textoCitas(citasNuevas, [
            { etiqueta: 'Privacidad', cita: citasNuevas.privacidad, url: urlsPrivacidad[0] },
          ]),
          contexto: [
            `Ficha de ${ia.nombre} (${ia.empresa}).`,
            `Resumen anterior: ${privacidadAntes}`,
            `Resumen nuevo: ${privacidadDespues}`,
            `Puntos anteriores: ${(anterior?.privacidad?.puntos ?? []).join('; ')}`,
            `Puntos nuevos: ${(actual?.privacidad?.puntos ?? []).join('; ')}`,
            'No inventes detalles legales que no estén en el contexto o en las citas.',
          ].join('\n'),
          datos: {
            antes: { resumen: privacidadAntes, puntos: anterior?.privacidad?.puntos ?? [] },
            despues: { resumen: privacidadDespues, puntos: actual?.privacidad?.puntos ?? [] },
          },
          clave: hashCorto(JSON.stringify([privacidadDespues, puntosDespues])),
        }),
      );
    }
  }

  return { candidatos, avisos };
}

export async function cargarCitasDeBandeja(dirBandeja, slug) {
  const bandeja = await leerJson(`${dirBandeja}/${slug}.json`, null);
  return bandeja ? citasDeBandeja(bandeja) : {};
}
