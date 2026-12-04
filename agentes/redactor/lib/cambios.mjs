// Cambios detectados por los robots en las fichas. Desde el 4 dic 2026 solo
// se publican cambios de privacidad: la web no muestra precios, planes ni
// ofertas, así que no se detectan.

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
  return {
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

function urlsDeFicha(ficha, ia, cfg) {
  const url = ficha?.privacidad?.fuente;
  return url && esURLDeNovedad(url, ia, cfg) ? [url.trim()] : [];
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
    const urlsTodas = [...new Set([...urlsDeFicha(actual, ia, cfg), ...urlsDeFicha(anterior, ia, cfg)])];

    const privacidadAntes = limpiar(anterior?.privacidad?.resumen, 500);
    const privacidadDespues = limpiar(actual?.privacidad?.resumen, 500);
    const puntosAntes = JSON.stringify(anterior?.privacidad?.puntos ?? []);
    const puntosDespues = JSON.stringify(actual?.privacidad?.puntos ?? []);
    if (
      privacidadAntes &&
      privacidadDespues &&
      (normalizarTexto(privacidadAntes) !== normalizarTexto(privacidadDespues) || puntosAntes !== puntosDespues) &&
      citasNuevas.privacidad &&
      urlsTodas.length > 0
    ) {
      candidatos.push(
        candidato({
          ia,
          tipo: 'privacidad',
          titulo: `${ia.nombre}: cambia su política de privacidad`,
          urls: urlsTodas,
          textoFuente: textoCitas(citasNuevas, [
            { etiqueta: 'Privacidad', cita: citasNuevas.privacidad, url: urlsTodas[0] },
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
    } else if (citasViejas?.privacidad && urlsTodas.length === 0) {
      avisos.push(`${ia.nombre}: hay cambios de privacidad, pero ninguna fuente oficial válida para citarlos.`);
    }
  }

  return { candidatos, avisos };
}

export async function cargarCitasDeBandeja(dirBandeja, slug) {
  const bandeja = await leerJson(`${dirBandeja}/${slug}.json`, null);
  return bandeja ? citasDeBandeja(bandeja) : {};
}
