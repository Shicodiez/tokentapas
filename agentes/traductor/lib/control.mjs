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
const IGUALES = { pt: /^(cada|está|esta)$/i, it: /^(una|del|sin|sus|el|cada|tus)$/i, fr: /^(sus|tus|sin|est|el|las)$/i, ca: /^(el|una|del|cada|sense|sus|sin|unes)$/i, gl: /./, tr: /^(el|en|tus|sin)$/i, nl: /^(los|las|el)$/i, sv: /^(sin|del|el)$/i, pl: /^(las)$/i, ro: /^(una|sus|cada|el|cu)$/i, id: /^(el|las)$/i, tl: /^(los|las|el|pero)$/i };

const marcasFuera = (t) => t.replace(/<\/?\d+\/?>|\{[ndoc]\d+\}/g, ' ');
// Números escritos tal cual (no los que van como marca): GPT-5.5, 3x…
const cifras = (t) => (marcasFuera(t).replace(/[23]D\b/g, ' ').match(/\d+(?:[.,]\d+)*/g) ?? []).map((x) => x.replace(/,/g, '.')).sort().join(' ');
const enlaces = (t) => (marcasFuera(t).match(/[\w.+-]+@[\w-]+\.\w+|\b[\w-]+\.(?:com|org|ai|dev|io|net)\b/g) ?? []).sort().join(' ');

// Botones y menús que se han quedado en español: «Añadir archivos» tiene que salir en el idioma del lector (o en inglés).
const BOTON = /[áéíóúñ¿¡]|(?<!\p{L})(subir|cuadernos?|todos|todas|guardar|ajustes|detener|archivos?|nuevo|nueva|crear|ver|abrir|cerrar|borrar|datos|fuentes|aplicaciones|tareas|hoy|conectores|bibliotecas|complementos|memorias|enviar|usar|gente|siempre|directorio|actualizar|editar|deshacer|rehacer|mover|desconectar|conectar|escribir|seguir|instrucciones|permitir|retocar|acertar|personalizar)(?!\p{L})/iu;
const COMUNES = { pt: /^(ver|abrir|todos|todas|conectores|bibliotecas|complementos|enviar|usar|editar|desconectar|conectar|permitir|personalizar)$/i, gl: /./, ca: /^(nova|obrir)$/i, it: /^(nuova)$/i };
// Palabras que delatan por sí solas que algo se ha quedado en español. Se miran fuera de comillas, webs y nombres propios.
const DELATAN = new Set('el los las del una y con tus más también qué cómo aquí dónde puedes tienes hacer archivos ayuda imágenes preguntas nueva nuevo crear datos fuente fuentes números contraseñas salud subir búsqueda documentación anuncio cualquier otras otros personas cuando entre sobre desde hasta tarjeta cuenta hablar conectar instalar voz memoria escritorio cuidado clics conectores bibliotecas complementos siempre gente ojo hablemos privado seguir instrucciones cuece fondo modo'.split(' '));
const SE_PARECEN = {
  en: 'el los las del con y clics', pt: 'subir desde números conectar instalar voz entre sobre personas fontes anuncio conectores bibliotecas complementos cuidado fondo modo gente privado', fr: 'las con tus entre y clics', de: 'los', it: 'una con del memoria fondo modo gente', id: 'las memoria', tr: 'el',
  nl: 'el personas', ro: 'cu el una memoria con modo', ca: 'el del una salut instal·lar connectar entre', gl: [...DELATAN].join(' '), pl: 'y', sv: 'el personas del sin', tl: 'y las los del',
};
// Una orden de terminal se copia tal cual en todos los idiomas: no cuenta como español (2 ene 2027, los pasos de nanolize no pasaban en 11 idiomas).
const ORDEN = /:\s+((?:claude|npx|npm|uv|pip3?|git|docker|brew|curl|winget)\s.+)$/;
function sinOrden(es, tr) {
  const o = es.match(ORDEN)?.[1];
  return o && tr.includes(o) ? [es.replace(o, ' '), tr.replace(o, ' ')] : [es, tr];
}
// En portugués hay frases casi iguales que en español: si lleva palabras que solo son portuguesas, está traducida.
const SOLO_PT = /(?<!\p{L})(com|em|um|uma|do|da|dos|das|ao|não|seu|sua|você)(?!\p{L})/iu;
function espanolColado(esEntero, trEntero, codigo) {
  const [es, tr] = sinOrden(esEntero, trEntero);
  const limpio = (t) => marcasFuera(t).replace(/Agencia Española de Protección de Datos/g, ' ').replace(/[“"„«‹「『‘][^”"“»›」』’]{0,160}[”"“»›」』’]/g, ' ').replace(/[\w.+-]*[\w-]+\.[a-z]{2,}(?:\/\S*)?/gi, ' ');
  const pal = (t) => limpio(t).match(/(?<![\p{L}'’-])\p{L}+(?![\p{L}'’])/gu) ?? [];
  const parecen = new Set((SE_PARECEN[codigo] ?? '').split(' '));
  const enEs = new Set(pal(es).map((x) => x.toLowerCase()));
  const primera = pal(tr)[0];
  const malas = pal(tr).filter((x) => (x === x.toLowerCase() || x === primera || x.length > 3) && DELATAN.has(x.toLowerCase()) && !parecen.has(x.toLowerCase()) && enEs.has(x.toLowerCase()));
  if (malas.length) return `quedan palabras en español: ${[...new Set(malas)].slice(0, 5).join(', ')}`;
  const a = pal(es).filter((x) => x.length > 3 && x === x.toLowerCase()), b = new Set(pal(tr));
  if (a.length >= 5 && a.filter((x) => b.has(x)).length / a.length > (codigo === 'pt' || codigo === 'gl' ? 0.9 : 0.7)) {
    if (!(codigo === 'pt' && tr !== es && SOLO_PT.test(tr))) return 'se ha quedado en español';
  }
  return null;
}

const SIN_ANGULARES = new Set(['en', 'pt', 'de', 'id', 'tr', 'nl', 'pl', 'sv']);
// Idiomas que comparten tildes con el español
const TILDES = { pt: /./, gl: /./, ca: /./, hu: /./, cs: /./, sk: /./, is: /./, ga: /./, vi: /./ };
function botonSinTraducir(es, tr, codigo) {
  for (const [, b] of es.matchAll(/«([^»]{2,60})»/g)) {
    const m = b.match(BOTON);
    if (!m || COMUNES[codigo]?.test(m[0])) continue;
    if (new RegExp(`[“"«„‹「『‘']\\s?${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'u').test(tr)) return b;
  }
  return null;
}

// Nombres que no se pueden cambiar por otros (el 16 dic 2026 el Revisor cambió «Gemini» por «DeepSeek» en algunas correcciones).
const NOMBRES = ['ChatGPT', 'Claude', 'Gemini', 'Copilot', 'Grok', 'DeepSeek', 'Mistral', 'Vibe', 'Meta AI', 'Qwen', 'Kimi', 'OpenAI', 'Google', 'Microsoft', 'xAI', 'SpaceXSI', 'SpaceX', 'Anthropic', 'Alibaba', 'Moonshot', 'LMArena', 'Epoch AI', 'OpenRouter', 'GitHub', 'Hacker News', 'Wikidata', 'TokenTapas', 'Cloudflare', 'Gmail', 'WhatsApp', 'Instagram', 'Facebook', 'Windows', 'Word', 'Excel', 'PowerPoint', 'Python', 'NotebookLM', 'Nano Banana', 'Codex', 'Cowork', 'Canvas', 'Android', 'iPhone', 'Slack', 'Notion'];
// En estos idiomas los nombres llevan terminación («w Gmailu», «Pythona»): se admite una corta.
const DECLINAN = new Set(['pl', 'cs', 'sk', 'hr', 'hu', 'fi', 'ro', 'sv']);
const nombresDe = (t, codigo) => NOMBRES.filter((n) => new RegExp(`(?<![\\p{L}\\d])${n.replace(' ', '[ -]')}${DECLINAN.has(codigo) ? '\\p{Ll}{0,4}' : ''}(?!\\p{Ll})`, 'u').test(t));

// null si está bien; si no, qué falla (se le cuenta a la IA para que lo arregle).
export function revisarTraduccion(es, tr, idioma) {
  if (!traduccionValida(es, tr)) return 'las marcas <1>, {n1}… no coinciden con el original, o hay un < o > de más';
  if (/\[object Object|undefined/.test(tr)) return 'texto roto';
  if (/[¿¡]/.test(tr) && !['gl', 'ast'].includes(idioma.codigo)) return 'queda un signo ¿ o ¡, que solo se usa en español';
  if (/[«»]/.test(tr) && SIN_ANGULARES.has(idioma.codigo)) return 'las comillas «» no se usan en este idioma: pon las suyas';
  if (idioma.codigo === 'pl' && /\p{L}(?:łeś|łaś)(?!\p{L})/u.test(tr)) return 'el pasado en «-łeś/-łaś» obliga a decir si el lector es hombre o mujer: usa el presente o una forma impersonal';
  if (soloMarcas(es)) return null;
  const ne = nombresDe(es), nt = nombresDe(tr, idioma.codigo);
  const pierde = ne.filter((n) => !nt.includes(n)), gana = nt.filter((n) => !ne.includes(n));
  if (pierde.length || gana.length) return `los nombres no coinciden con el original:${pierde.length ? ` falta ${pierde.join(', ')}` : ''}${gana.length ? ` sobra ${gana.join(', ')}` : ''}`;
  if (cifras(es) !== cifras(tr)) return 'los números no coinciden con el original';
  if (enlaces(es) !== enlaces(tr)) return 'una dirección web o un correo no coincide con el original';
  if ((es.match(/\n/g) ?? []).length !== (tr.match(/\n/g) ?? []).length) return 'los saltos de línea no coinciden con el original';
  const le = marcasFuera(es).trim().length, lt = marcasFuera(tr).trim().length;
  const corto = idioma.latino === false ? 0.12 : 0.4;
  if (le > 40 && (lt < le * corto || lt > le * 2.2)) return 'la longitud no cuadra: falta o sobra texto';
  const iguales = IGUALES[idioma.codigo];
  const restos = (marcasFuera(tr).match(ESPANOL) ?? []).filter((p) => !iguales?.test(p));
  if (new Set(restos.map((x) => x.toLowerCase())).size >= 2) return `quedan palabras en español: ${[...new Set(restos)].slice(0, 4).join(', ')}`;
  const colado = espanolColado(es, tr, idioma.codigo);
  if (colado) return colado;
  const tildes = (marcasFuera(es).replace(/Agencia Española de Protección de Datos/g, ' ').match(/\p{L}*[áíóúñ]\p{L}*/giu) ?? []).filter((p) => p.length > 3 && !TILDES[idioma.codigo]?.test(p));
  const colada = tildes.find((p) => new RegExp(`(?<!\\p{L})${p}(?!\\p{L})`, 'iu').test(marcasFuera(tr)));
  if (colada) return `la palabra «${colada}» está escrita en español`;
  const boton = botonSinTraducir(es, tr, idioma.codigo);
  if (boton) return `el botón o texto «${boton}» se ha quedado en español: ponlo en el idioma de destino`;
  if (idioma.codigo !== 'es' && es === tr && restos.length) return 'está sin traducir';
  return null;
}
export const slugValido = (s) => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 70;
