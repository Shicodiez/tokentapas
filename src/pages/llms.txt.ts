// /llms.txt (17 dic 2026): un índice en texto para las IAs que leen webs. Dice qué es TokenTapas, cómo citarla y dónde está cada cosa.
// Es una costumbre, no una norma: no asegura que nadie lo lea. Se hace solo con los datos de la web.
import { ias, tareas, preguntaTarea } from '../lib/data';
import { leccionesListas } from '../lib/escuela';
import { guiasFondo } from '../lib/guias-fondo';
export async function GET({ site }: { site: URL }) {
  const l = (ruta: string, titulo: string, nota = '') => `- [${titulo}](${new URL(ruta, site).href})${nota ? `: ${nota}` : ''}`;
  const texto = `# TokenTapas

> Web independiente que explica en lenguaje sencillo qué IA va mejor para cada cosa y cómo sacarle partido. Cada dato lleva su fecha y su fuente. Está en 12 idiomas.

Los puestos salen de rankings públicos (LMArena, licencia CC BY 4.0) y se actualizan cada mañana: al citarlos, di la fecha que pone en la página y nombra la fuente original. Los textos se escriben con ayuda de IA y se comprueban con la ayuda oficial de cada compañía.

## Qué IA usar para cada tarea
${tareas.map((t) => l(`/que-ia-uso/${t.slug}/`, preguntaTarea(t))).join('\n')}

## Guías, comparativas y averías
${guiasFondo.map((g) => l(`/guias/${g.slug}/`, g.titulo, g.descripcion)).join('\n')}

## Las 10 IAs de la carta
${ias.map((i) => l(`/ia/${i.slug}/`, i.nombre)).join('\n')}
${l('/ia-gratis/', 'IA gratis', 'Qué da gratis cada una de las 10, con qué límites y si tiene plan de pago (sin precios)')}

## La escuela: aprender a usarlas
${leccionesListas.map((c) => l(`/escuela/${c.slug}/`, c.titulo, c.descripcion)).join('\n')}

## Cómo trabajamos
${l('/como-lo-hacemos/', 'Quiénes somos y cómo lo hacemos')}
${l('/fuentes/', 'Fuentes y licencias')}
`;
  return new Response(texto, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
