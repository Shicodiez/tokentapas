// Lectura y escritura de las piezas para el filtro de calidad (9 dic 2026).
// Aquí vive lo que toca ficheros: indexar/motivo_no_indexar, decisiones de la
// cocina y control/calidad-pendiente.json.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  diasEntre,
  escribirJson,
  escribirTexto,
  leerJson,
  leerTexto,
  normalizarTexto,
  slugificar,
} from './util.mjs';
import { productoDeTexto } from '../redactor/lib/repetidas.mjs';

function valorYaml(bruto) {
  const t = String(bruto ?? '').trim();
  if (!t) return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t.startsWith('"') || t.startsWith('[') || t.startsWith('{')) {
    try {
      return JSON.parse(t);
    } catch {
      /* sigue */
    }
  }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1);
  return t;
}

export function parsearFrontmatter(crudo) {
  const texto = String(crudo ?? '').replace(/^\uFEFF/, '');
  const lineas = texto.split(/\r?\n/);
  if (lineas[0]?.trim() !== '---') return { datos: {}, cuerpo: texto.trim(), lineas: null, cierre: -1 };
  let cierre = -1;
  for (let i = 1; i < lineas.length; i += 1) {
    if (lineas[i].trim() === '---') {
      cierre = i;
      break;
    }
  }
  if (cierre === -1) return { datos: {}, cuerpo: texto.trim(), lineas: null, cierre: -1 };
  const datos = {};
  for (const linea of lineas.slice(1, cierre)) {
    const m = linea.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!m) continue;
    datos[m[1]] = valorYaml(m[2]);
  }
  return { datos, cuerpo: lineas.slice(cierre + 1).join('\n').trim(), lineas, cierre };
}

export function agregarFuenteEnCrudo(crudo, url) {
  if (!url) return crudo;
  const partes = parsearFrontmatter(crudo);
  if (partes.cierre === -1) return crudo;
  const fuentes = Array.isArray(partes.datos.fuentes)
    ? [...partes.datos.fuentes.map(String)]
    : typeof partes.datos.fuentes === 'string' && partes.datos.fuentes.trim()
      ? [partes.datos.fuentes.trim()]
      : [];
  if (fuentes.includes(url)) return crudo;
  fuentes.push(url);
  const lineas = String(crudo ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const nueva = `fuentes: [${fuentes.map((u) => JSON.stringify(u)).join(', ')}]`;
  const indice = lineas.findIndex((l, i) => i > 0 && i < partes.cierre && /^fuentes:/.test(l.trim()));
  if (indice === -1) lineas.splice(partes.cierre, 0, nueva);
  else lineas[indice] = nueva;
  return lineas.join('\n');
}

export function escribirIndexarEnCrudo(crudo, { indexar, motivo = null }) {  const partes = parsearFrontmatter(crudo);
  if (partes.cierre === -1) return crudo;
  const lineas = String(crudo ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const limpias = [];
  for (let i = 0; i < lineas.length; i += 1) {
    if (i === 0 || i >= partes.cierre) {
      limpias.push(lineas[i]);
      continue;
    }
    if (/^(indexar|motivo_no_indexar):/.test(lineas[i].trim())) continue;
    limpias.push(lineas[i]);
  }
  const nuevas = [`indexar: ${indexar === false ? 'false' : 'true'}`];
  if (indexar === false && motivo) nuevas.push(`motivo_no_indexar: ${JSON.stringify(String(motivo))}`);
  const cierre = limpias.findIndex((l, i) => i > 0 && l.trim() === '---');
  const salida = cierre === -1
    ? limpias
    : [...limpias.slice(0, cierre), ...nuevas, ...limpias.slice(cierre)];
  return salida.join('\n').replace(/\n{3,}$/g, '\n');
}

export async function leerNovedades(raiz) {
  const dir = path.join(raiz, 'data', 'novedades');
  let ficheros = [];
  try {
    ficheros = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  } catch {
    return [];
  }
  const salida = [];
  for (const fichero of ficheros) {
    const ruta = path.join(dir, fichero);
    const crudo = await leerTexto(ruta);
    if (!crudo) continue;
    const { datos, cuerpo } = parsearFrontmatter(crudo);
    const base = fichero.replace(/\.md$/, '');
    salida.push({
      tipo: 'novedad',
      archivo: fichero,
      slug: base,
      ruta,
      titulo: datos.titulo ? String(datos.titulo) : base,
      fecha: datos.fecha ? String(datos.fecha) : null,
      ia: datos.ia ? String(datos.ia) : null,
      tipoNovedad: datos.tipo ? String(datos.tipo) : null,
      fuentes: Array.isArray(datos.fuentes) ? datos.fuentes.map(String) : [],
      texto: cuerpo,
      indexar: datos.indexar !== false,
      motivo_no_indexar: datos.motivo_no_indexar ? String(datos.motivo_no_indexar) : null,
    });
  }
  return salida;
}

export async function leerLista(raiz, archivo, tipo) {
  const ruta = path.join(raiz, 'data', archivo);
  const datos = await leerJson(ruta, []);
  if (!Array.isArray(datos)) return [];
  return datos.map((item) => ({
    tipo,
    ruta,
    item,
    titulo: String(item?.titulo ?? item?.nombre ?? ''),
    fecha: item?.fecha ? String(item.fecha) : null,
    texto: [item?.texto, item?.descripcion, item?.que_es, item?.por_que_mola, item?.idea_para_ti, item?.que_hace, item?.para_quien, item?.ojo, item?.para_que_te_sirve, item?.ojo_con]
      .flat()
      .filter((t) => typeof t === 'string')
      .join('\n'),
    enlace: item?.enlace ?? item?.repo ?? item?.hilo_hn ?? item?.url_original ?? null,
    indexar: item?.indexar !== false,
    motivo_no_indexar: item?.motivo_no_indexar ? String(item.motivo_no_indexar) : null,
  }));
}

export async function leerTodasLasPiezas(raiz) {
  const novedades = await leerNovedades(raiz);
  const listas = [
    ...(await leerLista(raiz, 'trucos.json', 'truco')),
    ...(await leerLista(raiz, 'trucos-gente.json', 'truco-gente')),
    ...(await leerLista(raiz, 'montajes.json', 'montaje')),
    ...(await leerLista(raiz, 'complementos.json', 'complemento')),
  ];
  return [...novedades, ...listas];
}

export async function leerContextoCalidad(raiz) {
  const piezas = await leerTodasLasPiezas(raiz);
  const recientes = piezas.map((p) => ({
    archivo: p.archivo ?? null,
    fecha: p.fecha,
    titulo: p.titulo,
    producto: productoDeTexto(p.titulo),
    indexar: p.indexar,
  }));
  const textosPublicados = piezas.map((p) => ({ titulo: p.titulo, archivo: p.archivo ?? null, texto: p.texto })).filter((p) => p.texto);
  return { recientes, textosPublicados, piezas };
}

export async function escribirIndexarNovedad(ruta, { indexar, motivo = null }) {
  const crudo = await leerTexto(ruta);
  if (crudo === null) return false;
  const nuevo = escribirIndexarEnCrudo(crudo, { indexar, motivo });
  await escribirTexto(ruta, nuevo.endsWith('\n') ? nuevo : `${nuevo}\n`);
  return true;
}

export async function escribirIndexarLista(ruta, item, { indexar, motivo = null }) {
  const datos = await leerJson(ruta, []);
  if (!Array.isArray(datos)) return false;
  const indice = datos.indexOf(item);
  const clave = normalizarTexto(item?.titulo ?? item?.nombre);
  const encontrado = datos.findIndex(
    (x) =>
      x === item ||
      (clave && normalizarTexto(x?.titulo ?? x?.nombre) === clave),
  );
  const posicion = encontrado === -1 ? indice : encontrado;
  if (posicion === -1) return false;
  const actualizado = { ...datos[posicion], indexar: indexar !== false };
  if (indexar === false && motivo) actualizado.motivo_no_indexar = String(motivo);
  else delete actualizado.motivo_no_indexar;
  datos[posicion] = actualizado;
  await escribirJson(ruta, datos);
  return true;
}

export function aplicarDecisionesCalidad({ raiz }) {
  const dir = path.join(raiz, 'control', 'decisiones');
  return (async () => {
    let ficheros = [];
    try {
      ficheros = (await readdir(dir)).filter((f) => /^calidad-.+\.json$/.test(f)).sort();
    } catch {
      return [];
    }
    const aplicadas = [];
    for (const fichero of ficheros) {
      const decision = await leerJson(path.join(dir, fichero), null);
      if (!decision || decision.decision !== 'si') continue;
      const slug = fichero.replace(/^calidad-/, '').replace(/\.json$/, '');
      let tocada = false;

      const novedades = await leerNovedades(raiz);
      const novedad =
        novedades.find((n) => n.slug === slug) ??
        novedades.find((n) => slugificar(n.titulo) === slug);
      if (novedad) tocada = (await escribirIndexarNovedad(novedad.ruta, { indexar: true })) || tocada;

      for (const [archivo, tipo] of [
        ['trucos.json', 'truco'],
        ['trucos-gente.json', 'truco-gente'],
        ['montajes.json', 'montaje'],
        ['complementos.json', 'complemento'],
      ]) {
        if (tocada) break;
        const lista = await leerLista(raiz, archivo, tipo);
        const item = lista.find((p) => slugificar(p.titulo) === slug);
        if (item) tocada = (await escribirIndexarLista(path.join(raiz, 'data', archivo), item.item, { indexar: true })) || tocada;
      }

      if (!tocada && typeof decision.archivo === 'string') {
        const rutaDecision = path.join(raiz, decision.archivo);
        if (decision.archivo.endsWith('.md')) {
          tocada = await escribirIndexarNovedad(rutaDecision, { indexar: true });
        }
      }
      if (tocada) aplicadas.push({ fichero, slug });
    }
    return aplicadas;
  })();
}

export async function actualizarCalidadPendiente({ raiz, hoy, dias = 14 }) {
  const piezas = await leerTodasLasPiezas(raiz);
  const pendientes = piezas
    .filter((p) => p.indexar === false)
    .filter((p) => {
      const diferencia = diasEntre(p.fecha, hoy);
      return diferencia !== null && diferencia >= 0 && diferencia <= dias;
    })
    .map((p) => ({
      tipo: p.tipo,
      slug: p.slug ?? null,
      titulo: p.titulo,
      enlace: p.enlace ?? p.fuentes?.[0] ?? null,
      motivo: p.motivo_no_indexar ?? 'no pasa el filtro de calidad',
    }))
    .sort((a, b) => String(b.titulo).localeCompare(String(a.titulo)));

  const salida = {
    actualizado: new Date().toISOString(),
    fecha: hoy,
    total: pendientes.length,
    piezas: pendientes,
  };
  await escribirJson(path.join(raiz, 'control', 'calidad-pendiente.json'), salida);
  return salida;
}

export async function contarCalidadSemana({ raiz, hoy, dias = 7 }) {
  const piezas = await leerTodasLasPiezas(raiz);
  const semana = piezas.filter((p) => {
    const diferencia = diasEntre(p.fecha, hoy);
    return diferencia !== null && diferencia >= 0 && diferencia <= dias;
  });
  const noIndexables = semana.filter((p) => p.indexar === false).length;
  const indexables = semana.length - noIndexables;
  return { total: semana.length, indexables, noIndexables, piezas: semana };
}
