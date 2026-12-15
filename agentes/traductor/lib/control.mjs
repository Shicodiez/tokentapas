// Controles del Traductor, sin IA: lo que no los pasa no se publica.
import { traduccionValida, soloMarcas } from '../../../integraciones/idiomas/segmentos.mjs';

// Tandas de textos seguidos: pocas y no muy largas, para que la IA no se salte ninguno.
export function tandas(lista, max = 30, letras = 4500) {
  const salida = []; let t = [], n = 0;
  for (const x of lista) {
    if (t.length && (t.length >= max || n + x.es.length > letras)) { salida.push(t); t = []; n = 0; }
    t.push(x); n += x.es.length;
  }
  if (t.length) salida.push(t);
  return salida;
}

const ESPANOL = /(?<!\p{L})(el|los|las|una|unas|unos|del|qué|cómo|más|también|puedes|tienes|cada|pero|está|están|esto|esta|hay|sus|tus|muy|desde|hasta|cuando|donde|aquí|según|sin)(?!\p{L})/giu;
// Palabras de esa lista que existen igual en otros idiomas
const IGUALES = { pt: /^(cada|está|donde|sin|esta|una|el)$/i, it: /^(una|del|sin|sus|el|cada|tus)$/i, fr: /^(sus|tus|sin|est|el|las)$/i, ca: /^(el|una|del|cada|sense|sus|sin|unes)$/i, gl: /./, tr: /^(el|en|tus|sin)$/i, ro: /^(una|sus|cada|el)$/i, id: /^(el|las)$/i, tl: /^(los|las|el|pero)$/i };

const marcasFuera = (t) => t.replace(/<\/?\d+\/?>|\{[ndoc]\d+\}/g, ' ');
// Números escritos tal cual (no los que van como marca): GPT-5.5, 3x…
const cifras = (t) => (marcasFuera(t).replace(/[23]D\b/g, ' ').match(/\d+(?:[.,]\d+)*/g) ?? []).map((x) => x.replace(/,/g, '.')).sort().join(' ');
const enlaces = (t) => (marcasFuera(t).match(/[\w.+-]+@[\w-]+\.\w+|\b[\w-]+\.(?:com|org|ai|dev|io|net)\b/g) ?? []).sort().join(' ');

// Botones y menús que se han quedado en español: «Añadir archivos» tiene que salir en el idioma del lector (o en inglés).
const BOTON = /[áéíóúñ¿¡]|(?<!\p{L})(subir|cuadernos?|todos|todas|guardar|ajustes|detener|archivos?|nuevo|nueva|crear|ver|abrir|cerrar|borrar|datos|fuentes|aplicaciones|tareas|hoy)(?!\p{L})/iu;
const COMUNES = { pt: /^(ver|abrir|todos|todas)$/i, gl: /./, ca: /^(nova|obrir)$/i, it: /^(nuova)$/i };
function botonSinTraducir(es, tr, codigo) {
  for (const [, b] of es.matchAll(/«([^»]{2,60})»/g)) {
    const m = b.match(BOTON);
    if (!m || COMUNES[codigo]?.test(m[0])) continue;
    if (new RegExp(`[“"«„‹「『‘']\\s?${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(tr)) return b;
  }
  return null;
}

// null si está bien; si no, qué falla (se le cuenta a la IA para que lo arregle).
export function revisarTraduccion(es, tr, idioma) {
  if (!traduccionValida(es, tr)) return 'las marcas <1>, {n1}… no coinciden con el original, o hay un < o > de más';
  if (/\[object|undefined/.test(tr)) return 'texto roto';
  if (soloMarcas(es)) return null;
  if (cifras(es) !== cifras(tr)) return 'los números no coinciden con el original';
  if (enlaces(es) !== enlaces(tr)) return 'una dirección web o un correo no coincide con el original';
  if ((es.match(/\n/g) ?? []).length !== (tr.match(/\n/g) ?? []).length) return 'los saltos de línea no coinciden con el original';
  const le = marcasFuera(es).trim().length, lt = marcasFuera(tr).trim().length;
  const corto = idioma.latino === false ? 0.12 : 0.4;
  if (le > 40 && (lt < le * corto || lt > le * 2.2)) return 'la longitud no cuadra: falta o sobra texto';
  const iguales = IGUALES[idioma.codigo];
  const restos = (marcasFuera(tr).match(ESPANOL) ?? []).filter((p) => !iguales?.test(p));
  if (new Set(restos.map((x) => x.toLowerCase())).size >= 2) return `quedan palabras en español: ${[...new Set(restos)].slice(0, 4).join(', ')}`;
  const boton = botonSinTraducir(es, tr, idioma.codigo);
  if (boton) return `el botón o texto «${boton}» se ha quedado en español: ponlo en el idioma de destino`;
  if (idioma.codigo !== 'es' && es === tr && restos.length) return 'está sin traducir';
  return null;
}
export const slugValido = (s) => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 70;
