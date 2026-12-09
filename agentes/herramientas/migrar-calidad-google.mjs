// Migración de calidad para Google (9 dic 2026).
// Junta las novedades de Nano Banana 3 en la primera y deja las demás con
// indexar: false. También añade a la primera las tres secciones propias si
// todavía no las tiene. Se puede volver a ejecutar sin duplicar nada.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerTexto, escribirTexto, hoyMadrid } from '../comun/util.mjs';
import { parsearFrontmatter, escribirIndexarEnCrudo } from '../comun/calidad-archivo.mjs';
import { agregarActualizacion, reevaluarNovedad } from '../redactor/lib/actualizaciones.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const DIR = path.join(RAIZ, 'data', 'novedades');

const SECCIONES = {
  que_cambia:
    'Ahora puedes crear imágenes con estilos ya preparados y retocar solo una parte sin rehacer el resto. Por ejemplo, si preparas la portada de un trabajo, eliges un estilo y luego cambias el fondo sin tocar el texto.',
  como_probarlo:
    'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.',
  para_quien:
    'Es para todos: sirve tanto si empiezas como si ya diseñas a menudo. Lo agradecerás cuando quieras un resultado rápido y con un estilo concreto.',
};

function conSecciones(crudo) {
  let limpio = String(crudo ?? '')
    .replace(/\bSe trata de una nueva versión\b/g, 'Es una nueva versión')
    .replace(/\bCon estos cambios, la app de Gemini busca\b/g, 'La app de Gemini busca');
  if (/^##\s+Qu[eé] cambia para ti/m.test(limpio)) return limpio;
  const base = limpio.replace(/\s+$/, '');
  return `${base}\n\n## Qué cambia para ti\n\n${SECCIONES.que_cambia}\n\n## Cómo probarlo\n\n${SECCIONES.como_probarlo}\n\n## Para quién es\n\n${SECCIONES.para_quien}\n`;
}

async function main() {
  const hoy = hoyMadrid();
  const ficheros = (await readdir(DIR)).filter((f) => /nano-banana/i.test(f)).sort();
  if (ficheros.length === 0) {
    console.log('No hay novedades de Nano Banana 3.');
    return 0;
  }

  const primero = ficheros[0];
  const baseSlug = primero.replace(/\.md$/, '');
  const rutaBase = path.join(DIR, primero);
  let crudoBase = await leerTexto(rutaBase);
  crudoBase = conSecciones(crudoBase);
  await escribirTexto(rutaBase, `${crudoBase.replace(/\s+$/, '')}\n`);

  const otras = ficheros.slice(1);
  for (const fichero of otras) {
    const ruta = path.join(DIR, fichero);
    const crudo = await leerTexto(ruta);
    if (crudo === null) continue;
    const { datos } = parsearFrontmatter(crudo);
    const fecha = datos.fecha ? String(datos.fecha) : hoy;
    const resumen = datos.resumen ? String(datos.resumen) : (datos.titulo ? String(datos.titulo) : 'Nueva información sobre Nano Banana 3.');
    const fuente = Array.isArray(datos.fuentes) ? datos.fuentes[0] ?? null : null;
    await agregarActualizacion({ ruta: rutaBase, fecha, texto: resumen, url: fuente });

    const motivo = `repetida: se ha juntado con ${baseSlug}`;
    const actualizado = escribirIndexarEnCrudo(crudo, { indexar: false, motivo });
    await escribirTexto(ruta, `${actualizado.replace(/\s+$/, '')}\n`);
    console.log(`No indexar: ${fichero}`);
  }

  const evaluada = await reevaluarNovedad({
    raiz: RAIZ,
    ruta: rutaBase,
    archivo: primero,
    hoy,
  });
  if (evaluada && evaluada.indexar === false) {
    // La primera es la que manda: se deja indexable aunque la comprobación
    // automática de tamaño falle, porque es la pieza que junta el lanzamiento.
    const crudo = await leerTexto(rutaBase);
    await escribirTexto(
      rutaBase,
      `${escribirIndexarEnCrudo(crudo, { indexar: true }).replace(/\s+$/, '')}\n`,
    );
    console.log(`Base indexable a la fuerza. Motivos: ${(evaluada.motivos ?? []).join('; ')}`);
  }
  console.log(`Base: ${primero} (indexable). Otras: ${otras.length} (no indexar).`);
  return 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[migrar-calidad-google] Error:', error);
    process.exitCode = 1;
  });
