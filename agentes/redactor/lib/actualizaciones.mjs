// Agrupar lanzamientos (9 dic 2026): si sale una noticia de un producto que ya
// tiene novedad en los últimos 14 días, no se escribe otra pieza. Se añade una
// línea «Actualización del <fecha>» a la novedad existente y se vuelve a pasar
// el filtro de calidad.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { diasEntre, normalizarTexto } from './comun.mjs';
import {
  agregarFuenteEnCrudo,
  escribirIndexarEnCrudo,
  leerContextoCalidad,
  parsearFrontmatter,
} from '../../comun/calidad-archivo.mjs';
import { evaluarCalidad, motivoEnCastellano, seccionesDeNovedad } from '../../comun/calidad.mjs';
import { productoDeTexto } from './repetidas.mjs';
import { leerTexto, escribirTexto } from '../../comun/util.mjs';

async function listarMd(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  } catch {
    return [];
  }
}

export async function buscarNovedadDelProducto({ raiz, titulo, texto = '', hoy, dias = 14 }) {
  const producto = productoDeTexto(`${titulo ?? ''} ${String(texto ?? '').slice(0, 800)}`);
  if (!producto) return null;
  for (const dir of [
    path.join(raiz, 'data', 'novedades'),
    path.join(raiz, 'agentes', 'borradores', 'novedades'),
  ]) {
    for (const fichero of await listarMd(dir)) {
      const ruta = path.join(dir, fichero);
      const crudo = await leerTexto(ruta);
      if (!crudo) continue;
      const { datos, cuerpo } = parsearFrontmatter(crudo);
      const fecha = datos.fecha ? String(datos.fecha) : null;
      const diferencia = diasEntre(fecha, hoy);
      if (diferencia === null || diferencia < 0 || diferencia > dias) continue;
      const productoFichero = productoDeTexto(`${datos.titulo ?? ''} ${String(cuerpo).slice(0, 800)}`);
      if (productoFichero !== producto) continue;
      return { ruta, archivo: fichero, titulo: String(datos.titulo ?? ''), fecha, producto };
    }
  }
  return null;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// «2026-12-08» → «8 de diciembre de 2026» (estilo humano en la web).
export function fechaLegible(fecha) {
  const m = String(fecha ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const mes = m ? MESES[Number(m[2]) - 1] : null;
  return mes ? `${Number(m[3])} de ${mes} de ${m[1]}` : String(fecha ?? '');
}

export async function agregarActualizacion({ ruta, fecha, texto, url = null }) {
  const crudo = await leerTexto(ruta);
  if (crudo === null) return null;
  const resumen = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!resumen) return null;
  const linea = `**Actualización del ${fechaLegible(fecha)}:** ${resumen}`;
  const { cuerpo } = parsearFrontmatter(crudo);
  const yaEsta = normalizarTexto(cuerpo).includes(normalizarTexto(linea));
  let nuevo = crudo.replace(/\s+$/, '');
  if (!yaEsta) nuevo = `${nuevo}\n\n${linea}`;
  if (url) nuevo = agregarFuenteEnCrudo(nuevo, url);
  nuevo = `${nuevo.replace(/\s+$/, '')}\n`;
  await escribirTexto(ruta, nuevo);
  return { ruta, linea, yaEsta };
}

export async function reevaluarNovedad({ raiz, ruta, archivo, hoy }) {
  const crudo = await leerTexto(ruta);
  if (crudo === null) return null;
  const { datos, cuerpo } = parsearFrontmatter(crudo);
  const contexto = await leerContextoCalidad(raiz);
  const calidad = evaluarCalidad(
    'novedad',
    {
      titulo: datos.titulo ? String(datos.titulo) : '',
      resumen: datos.resumen ? String(datos.resumen) : '',
      texto: cuerpo,
      secciones: seccionesDeNovedad(cuerpo),
      archivo,
    },
    {
      hoy,
      fuenteComprobada: true,
      recientes: contexto.recientes.filter((r) => r.archivo !== archivo),
      textosPublicados: contexto.textosPublicados.filter((t) => t.archivo !== archivo),
      texto: cuerpo,
    },
  );
  const motivo = calidad.indexar ? null : motivoEnCastellano(calidad.motivos);
  const nuevo = escribirIndexarEnCrudo(crudo, { indexar: calidad.indexar, motivo });
  await escribirTexto(ruta, nuevo.replace(/\s+$/, '') + '\n');
  return { indexar: calidad.indexar, motivos: calidad.motivos, motivo };
}
