// Qué contesta el camarero a un comentario. Sin IA: el texto de la gente no sale de aquí hacia ninguna compañía.
// Se mira de qué va el comentario, se busca en la web la página que lo contesta (igual que «Pregunta en la barra») y se elige una frase de la casa.
// Nunca da un dato por su cuenta: si hay pregunta, manda a la página. Sergio lo lee, lo cambia si quiere y da el Vale.
import { esUrgente, limpiar } from '../../../src/lib/barra-buscar.mjs';
import { hash } from '../../comun/util.mjs';
import { paginaDe } from '../../videos/lib/temas.mjs';

const FRASES = {
  pregunta: ['Marchando. Lo tienes explicado paso a paso aquí: {web}', 'Buena pregunta, y por una vez sé la respuesta. La tengo apuntada aquí: {web}', 'Eso te lo sirvo con sus pasos y todo: {web}', 'Siéntate, que esto va para largo. Entero, aquí: {web}'],
  sinpagina: ['Esa no la tengo en la carta. Me la apunto en la servilleta.', 'Me has pillado. Esa me la llevo a la cocina.', 'De eso no me queda. Apuntado para otro día.'],
  voto: ['Un voto para {ia}. Apuntado en la servilleta, que es donde se apuntan las cosas serias.', '{ia}, marchando. Van a tener que salir a la calle a resolverlo.', 'Voto para {ia}. El del periódico ha negado con la cabeza, pero ese niega siempre.'],
  gracias: ['A mandar. Aquí estamos, limpiando el mismo vaso.', 'No me des las gracias, que me acostumbro.', 'De nada. Vuelve cuando quieras, que la puerta cierra mal.', 'Se agradece. Se lo digo al palillo.'],
  risa: ['Ríete, ríete, que el de la barra no ha entendido nada.', 'Pues espera a ver el de mañana.', 'Eso mismo dijo mi cuñado, y mira cómo está.'],
  queja: ['Dime qué parte y lo reviso con la fuente delante. Si me he colado, se corrige.', 'Puede ser, aquí también se quema la tortilla. ¿Qué es lo que no te cuadra?', 'Anotado. Cuéntame qué te ha salido a ti y lo miro.'],
  otro: ['Anotado en la servilleta.', 'Eso mismo he pensado yo, pero con el palillo en la boca no se me entiende.', 'Se lo paso al de la cocina, a ver qué dice.', 'Aquí se escucha todo. Contestar, ya depende.'],
  urgente: ['Esto no es para una IA ni para un bar. Habla ahora con alguien de confianza o llama a emergencias. No tienes que pasarlo en soledad.'],
};
const IAS = { chatgpt: ['ChatGPT', /\bchat ?gpt\b/], claude: ['Claude', /\bclaude\b/], gemini: ['Gemini', /\bgemini\b/], copilot: ['Copilot', /\bcopilot\b/], grok: ['Grok', /\bgrok\b/], deepseek: ['DeepSeek', /\bdeep ?seek\b/], mistral: ['Mistral', /\bmistral\b/], 'meta-ai': ['Meta AI', /\bmeta (ai|ia)\b/], qwen: ['Qwen', /\bqwen\b/], kimi: ['Kimi', /\bkimi\b/] };
const INSULTO = /\b(gilipollas|subnormal(es)?|imbecil(es)?|hijo de|hijos de|put[oa]s?|maricon(es)?|mierda|retrasad[oa]s?|muerete|cabron(es)?|payas[oa]s?)\b/;

export const pideGilda = (t) => /(^| )gilda( |$)/.test(limpiar(t));

// Devuelve { clase, borrador, pagina }. Con borrador null no se propone nada: mejor no contestar.
export function borradorDe(c, { temas, claves, duelo = false }) {
  const t = limpiar(c.texto); const semilla = parseInt(hash(c.id, 8), 16);
  const dime = (clase, cambios = {}) => ({ clase, pagina: null, borrador: Object.entries(cambios).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), FRASES[clase][semilla % FRASES[clase].length]) });
  if (esUrgente(c.texto, claves)) return dime('urgente');
  if (INSULTO.test(t)) return { clase: 'insulto', borrador: null, pagina: null };
  if (/https?:|www\.|\bt\.me\b|\btelegram\b|\bwhatsapp \d/i.test(c.texto)) return { clase: 'publicidad', borrador: null, pagina: null };
  if (/(\bmentira\b|\bfalso\b|\bno es verdad\b|\bno funciona\b|\bno me funciona\b|\bno sale\b|\besta mal\b)/.test(t)) return dime('queja');
  const ias = Object.values(IAS).filter(([, re]) => re.test(t));
  if (duelo && ias.length === 1 && t.split(' ').length <= 8 && !c.texto.includes('?')) return dime('voto', { ia: ias[0][0] });
  if (c.texto.includes('?') || /^(como|que|cual|donde|cuando|puedo|se puede|sirve|y si)\b/.test(t)) {
    const p = paginaDe(c.texto, temas, claves);
    return p ? { ...dime('pregunta', { web: `tokentapas.com${p.pagina}` }), pagina: p.pagina } : dime('sinpagina');
  }
  if (/\b(gracias|genial|buenisim|me encanta|que bueno|util|crack|grande|top|brutal)/.test(t)) return dime('gracias');
  if (!t || /^(j[aeiou]+)+\b|\b(jaj|jej|lol|xd|risa)/.test(t)) return dime('risa');
  return dime('otro');
}
export { FRASES };
