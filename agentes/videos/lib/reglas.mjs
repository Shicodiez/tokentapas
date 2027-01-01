// Lo que tiene que cumplir un guion antes de gastar tiempo en ponerle voz. Todo por código, sin IA.
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { paisMencionado } from '../../comun/paises.mjs';
import { muletillasEn } from '../../comun/estilo.mjs';
import { motivosPeligrosos } from '../../comun/piezas-peligrosas.mjs';
import { conPrefijo } from '../../comun/marcas-redes.mjs';

export const ICONOS = ['arroba', 'pregunta', 'aviso', 'mas', 'almohadilla', 'microfono', 'lupa', 'foto', 'libro', 'reloj', 'sobre', 'bombilla', 'tijeras', 'bocadillo', 'altavoz', 'grafico', 'carpeta', 'lapiz', 'ojo', 'enlace', 'robot', 'movil', 'mundo', 'papel', 'engranaje', 'bandera'];
export const REMATES = ['jamon', 'botella', 'microfono', 'cucarachas', 'paloma', 'apagon'];
// Cómo acaba cada vídeo: el camarero invita al test o a la barra (plan de visitas, fase 1). Se van turnando.
// «cartel»: la línea de arriba del cartel que baja; debajo va siempre tokentapas.com.
// En la voz no se dice «IA»: en «qué IA te pega» se oía «que ella te pega». Va escrito en el cartel. «corto» y «largo»: lo mismo, en los textos de las redes.
const TEST = { pagina: 'que-ia-te-pega', corto: '¿Qué IA te pega?', largo: '¿Y a ti qué IA te pega? Haz el test' };
const BARRA = { pagina: 'pregunta-en-la-barra', corto: 'Pide lo tuyo:', largo: 'Di qué necesitas y te decimos qué IA usar y qué escribirle' };
export const INVITACIONES = {
  'test-1': { ...TEST, frase: 'Haz el test en tokentapas.com.', cartel: '¿Qué IA te pega?' },
  'barra-1': { ...BARRA, frase: '¿Otro lío? Pregunta en tokentapas.com.', cartel: 'Pregunta en la barra' },
  'test-2': { ...TEST, frase: '¿Cuál te pega? Míralo en tokentapas.com.', cartel: '¿Qué IA te pega?' },
  'barra-2': { ...BARRA, frase: '¿Y lo tuyo? Pregunta en tokentapas.com.', cartel: 'Pregunta en la barra' },
};
// Finales propios de una serie (17 dic 2026): no entran en el turno, van siempre con su tipo de vídeo (TIPOS en temas.mjs).
// Con «pagina: null» se enlaza la página de la que sale el vídeo.
export const FINALES = {
  ...INVITACIONES,
  duelo: { pagina: null, corto: 'Los dos, cara a cara:', largo: 'Vota en los comentarios. Y la comparativa entera', frase: '¿Tú con cuál te quedas? Vota en los comentarios.', cartel: '¿Con cuál te quedas?' },
  didactico: { pagina: null, corto: 'Paso a paso:', largo: 'Guárdatelo para cuando te haga falta. Y lo tienes entero', frase: 'Guárdatelo para cuando te haga falta. ¿Qué quieres que te enseñemos? Dilo en los comentarios.', cartel: 'Paso a paso' },
  publico: { ...BARRA, frase: '¿Tienes otra duda? Déjala en los comentarios.', cartel: 'Deja tu duda' },
};
export const FRASES = ['gancho', 'pulla', 'repregunta', 'solucion', 'reaccion', 'remate'];
const LARGO = { gancho: [6, 15], pulla: [3, 11], repregunta: [2, 8], solucion: [11, 25], reaccion: [3, 11], remate: [2, 10] };
// Fórmula de Sergio (26 dic 2026): «solo» hay un cliente. El camarero pregunta, el cliente se retrata, consejo corto, el cliente insiste y se lleva una fresca.
// Las frases son más cortas y la IA puede ir nombrada en cualquiera.
const LARGO_SOLO = { gancho: [4, 14], pulla: [2, 11], repregunta: [2, 9], solucion: [7, 25], reaccion: [2, 11], remate: [2, 13] };
const IAS = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', copilot: 'Copilot', grok: 'Grok', deepseek: 'DeepSeek', mistral: 'Mistral', 'meta-ai': 'Meta AI', qwen: 'Qwen', kimi: 'Kimi' };
export const nombreIA = (ia) => IAS[ia] ?? null;
// IAs que tiene que decir la solución, y marcas que pueden salir en el guion (src: lib/temas.mjs)
export const debeNombrar = (t) => t.nombra ?? [nombreIA(t.ia)].filter(Boolean);
export const fuenteTruco = (t) => [`IA: ${nombreIA(t.ia)}`, `Título: ${t.titulo}`, `Qué hace: ${t.texto}`, t.para_que_te_sirve && `Para qué sirve: ${t.para_que_te_sirve}`,
  t.pasos?.length && `Pasos: ${t.pasos.map((p, i) => `${i + 1}. ${p}`).join(' ')}`, t.necesitas?.length && `Hace falta: ${t.necesitas.join(' ')}`, t.ojo_con?.length && `Límites y avisos: ${t.ojo_con.join(' ')}`].filter(Boolean).join('\n');
const AJENAS = /\b(chatgpt|openai|claude|anthropic|copilot|grok|deepseek|mistral|kimi|qwen|gemini|meta ai|apple|microsoft|amazon|facebook|instagram|whatsapp|tiktok|youtube|siri|alexa|netflix|torrente|south park)\b/gi;
const FEAS = [
  ['insulto o taco', /\b(tont[oa]s?|idiotas?|gilipollas|est[uú]pid[oa]s?|imb[eé]cil(es)?|subnormal|retrasad[oa]|mierda|co[ñn]o|joder|hostias?|cabr[oó]n|zorra|put[oa]s?|polla|cojones|maric[oó]n|gord[oa]s?)\b/i],
  ['sexo', /\b(sexo|sexual|er[oó]tic[oa]|porno|tetas?|culo)\b/i],
  ['política o religión', /\b(pol[ií]tic[oa]s?|partido pol|ministr[oa]|presidente|votar|iglesia|dios|virgen|cura)\b/i],
  ['salud o muerte', /\b(c[aá]ncer|enfermed\w*|hospital|suicid\w*|muert[oa]s?|funeral|depresi[oó]n|borrach[oa]s?|drogas?)\b/i],
  // «gratis», «de pago» y «suscripción» ya se pueden decir (regla del 18 dic 2026); cifras y monedas, no.
  ['dinero', /\b(€|euros?|d[oó]lares|cartera|precios?)\b/i],
];
// \b no entiende las letras con acento («ridículo» parecía «culo»): se busca la palabra entera de verdad
for (const x of FEAS) x[1] = new RegExp(x[1].source.replace(/\\b\(/g, '(?<![\\p{L}])(').replace(/\)\\b/g, ')(?![\\p{L}])'), 'iu');
const llano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const palabras = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean);
const grupos = (s, n = 4) => { const p = llano(s).split(' '); return new Set(p.slice(0, Math.max(0, p.length - n + 1)).map((_, i) => p.slice(i, i + n).join(' '))); };

// Arregla lo que no merece tirar un guion: cartones o iconos que no casan con lo que se dice.
export function ordenar(g) {
  const s = llano(g.solucion).split(' ');
  const sitio = (p) => s.indexOf(llano(p));
  const cartones = (Array.isArray(g.cartones) ? g.cartones : [])
    .map((c) => ({ texto: String(c?.texto ?? '').trim().toUpperCase(), palabra: String(c?.palabra ?? '').trim() }))
    .filter((c) => c.texto && c.texto.length <= 10 && sitio(c.palabra) >= 0)
    .sort((a, b) => sitio(a.palabra) - sitio(b.palabra)).slice(0, 3);
  const icono = ICONOS.includes(g.icono?.id) && sitio(g.icono.palabra) >= 0 ? { id: g.icono.id, palabra: g.icono.palabra } : null;
  const limpio = Object.fromEntries(FRASES.map((k) => [k, String(g[k] ?? '').replace(/[«»"“”*_]/g, '').replace(/\s+/g, ' ').trim().replace(/[\p{L}\p{N}]$/u, '$&.')]));
  return { ...g, ...limpio, cartones, icono, coge: g.coge === true && cartones.length > 1 };
}

export function fallosGuion(g, truco, anteriores = []) {
  const f = []; const { solo = false } = truco; const largo = solo ? LARGO_SOLO : LARGO;
  const nombra = debeNombrar(truco); const valen = new Set([...nombra, ...(truco.permite ?? [])].map(llano));
  if (valen.has('claude')) valen.add('anthropic');   // quien hace Claude (Sergio, 26 dic 2026)
  for (const k of FRASES) {
    const n = palabras(g[k]).length;
    if (!n) { f.push(`falta «${k}»`); continue; }
    const [a, b] = largo[k];
    if (n < a || n > b) f.push(`${k}: tiene ${n} palabras y van de ${a} a ${b}`);
    if (!/[.!?…]$/.test(g[k])) f.push(`${k}: no acaba en punto`);
    if (/[\d@#/\\()[\]{}<>]|https?:|\p{Extended_Pictographic}/u.test(g[k])) f.push(`${k}: escribe los números y los signos con letras`);
    for (const [que, re] of FEAS) { const m = g[k].match(re); if (m) f.push(`${k}: ${que} («${m[0]}»)`); }
    const lugar = paisMencionado(g[k]); if (lugar) f.push(`${k}: nombra un lugar (${lugar})`);
    for (const m of muletillasEn(g[k])) f.push(`${k}: muletilla de IA («${m.muestra}»)`);
    for (const [m] of g[k].matchAll(AJENAS)) if (!valen.has(llano(m))) f.push(`${k}: nombra otra marca («${m}»)`);
  }
  const total = FRASES.reduce((n, k) => n + palabras(g[k]).length, 0);
  if (total < (solo ? 26 : 38) || total > 66) f.push(`en total son ${total} palabras y van de ${solo ? 26 : 38} a 62`);
  const donde = solo ? FRASES.map((k) => g[k]).join(' ') : g.solucion;
  for (const ia of nombra) if (!llano(donde).includes(llano(ia))) f.push(`la solución no dice «${ia}»`);
  if (!nombra.length && !truco.permite?.length && !/\b(ia|inteligencia artificial)\b/.test(llano(donde))) f.push('la solución no dice «inteligencia artificial»');
  for (const m of motivosDePago(g.solucion)) f.push(`solucion: habla de pago («${m.muestra ?? m.texto ?? m}»)`);
  for (const m of motivosPeligrosos(FRASES.map((k) => g[k]))) f.push(`consejo peligroso: ${m}`);
  if (!Array.isArray(g.rotulo) || g.rotulo.length !== 2 || g.rotulo.some((l) => !String(l).trim() || [...String(l)].length > 14)) f.push('rotulo: son 2 líneas de 14 letras como mucho');
  else if (!/^[¿¡]/.test(g.rotulo[0]) || !/[?!]$/.test(g.rotulo[1])) f.push('rotulo: es una pregunta o una exclamación, con sus dos signos');
  if (!Array.isArray(g.pizarra) || g.pizarra.length !== 2 || g.pizarra.some((l) => !String(l).trim() || [...String(l)].length > 14)) f.push('pizarra: son 2 líneas de 14 letras como mucho');
  if (!truco.escrito && !g.cartones?.length && !g.icono) f.push('faltan los cartones o el icono, con palabras que salgan en la solución');
  const t = String(g.titulo ?? ''); if (t.length < 15 || t.length > 80) f.push('titulo: de 15 a 80 letras');
  const e = String(g.entradilla ?? ''); if (e.length < 40 || e.length > 170) f.push('entradilla: de 40 a 170 letras');
  const alt = String(g.alt ?? ''); if (alt.length < 80 || alt.length > 480) f.push('alt: de 80 a 480 letras');
  for (const x of [t, e, alt, ...(g.rotulo ?? []), ...(g.pizarra ?? []), ...(g.cartones ?? []).map((c) => c.texto)]) {
    if (paisMencionado(x)) f.push(`«${x.slice(0, 40)}» nombra un lugar`);
    if (motivosDePago(x).length) f.push(`«${x.slice(0, 40)}» habla de pago`);
    for (const [que, re] of FEAS) if (re.test(x)) f.push(`«${x.slice(0, 40)}»: ${que}`);
    if (/[<>]/.test(x)) f.push('no uses los signos < y >');
  }
  // que no repita chistes de vídeos anteriores
  const viejos = anteriores.flatMap((a) => ['gancho', 'pulla', 'reaccion', 'remate'].map((k) => a.guion?.[k] ?? ''));
  for (const k of ['gancho', 'pulla', 'reaccion', 'remate']) for (const v of viejos) { const b = grupos(v); const r = [...grupos(g[k])].find((x) => b.has(x)); if (r) { f.push(`${k}: repite un chiste de otro vídeo («${r}»)`); break; } }
  return [...new Set(f)];
}

// Ritmo nuevo (24 dic 2026). En Instagram la gente aguanta de 5 a 9 segundos y el truco llegaba en el 9: ahora el problema va en las primeras
// palabras y el truco, hacia el segundo 6 o 7. Solo se exige a los guiones de Gemini: lo que Sergio escribe a mano va con las reglas de siempre.
export const RITMO = { gancho: [4, 9], pulla: [3, 8], repregunta: [2, 5] };
export function fallosRitmo(g) {
  const f = [];
  for (const [k, [a, b]] of Object.entries(RITMO)) { const n = palabras(g[k]).length; if (n < a || n > b) f.push(`${k}: tiene ${n} palabras y ahora van de ${a} a ${b}, para llegar antes al truco`); }
  if (/^\W*(camarero|oye|oiga|mira|hola|buenas|perdona|jefe|colega)\b/i.test(llano(g.gancho))) f.push('gancho: empieza llamando o saludando; las primeras palabras tienen que ser el problema');
  return f;
}

export const slugDe = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

// Los textos de cada red, siempre con la misma forma que los del primer vídeo.
// Cada red lleva debajo el enlace a la página de ESE vídeo (Sergio, 17 dic 2026: «mejor en la explicación de cada vídeo que en el perfil»).
// En Instagram y TikTok no se puede pulsar, pero se ve y se puede copiar.
// Donde el enlace SÍ se pulsa (YouTube, Bluesky, Threads, Pinterest) lleva «?de=<red>» para saber qué red trae gente (Sergio, 18 dic 2026).
// En Instagram y TikTok se copia o se escribe a mano: la marca va en la dirección, /ig/… y /tt/… (fallo 6, 23 dic 2026; ver comun/marcas-redes.mjs). La etiqueta canonical de la web hace que Google no vea páginas repetidas.
export const conMarca = (url, red) => `${url}${url.includes('?') ? '&' : '?'}de=${red}`;
export function textosRedes(g, truco, invita = 'test-1') {
  const { corto, largo, ...final } = FINALES[invita]; const pagina = final.pagina ?? truco.pagina.replace(/^\/|\/$/g, ''); const web = `tokentapas.com/${pagina}`;
  const ias = debeNombrar(truco); const etiqueta = ias.map((ia) => ` #${ia.replace(/\s/g, '')}`).join('');
  const ruta = truco.pagina ?? `/trucos/${slugDe(truco.titulo)}/`; const suya = `https://tokentapas.com${ruta}`; const suyaCorta = `tokentapas.com${ruta}`;
  const mismo = `${web}/` === suyaCorta || web === suyaCorta;   // el duelo y las dudas invitan a la misma página
  const aqui = mismo ? (final.frase ? `\n\n${final.frase}` : '') : `\n\n${largo}${largo.endsWith('test') ? '' : ','} en tokentapas.com.`;
  const p = `${g.rotulo[0]} ${g.rotulo[1]}`.toLowerCase().replace(/^([¿¡]?)(\p{L})/u, (_, s, l) => s + l.toUpperCase()).replace(/\bia\b/g, 'IA').replace(/\bpdf\b/g, 'PDF');
  const e = g.entradilla.trim().replace(/[^.!?]$/, '$&.'); const hecho = 'Vídeo hecho con ayuda de IA.';
  const entero = `Entero, paso a paso: ${suyaCorta}`; const enteroDe = (red) => `Entero, paso a paso: tokentapas.com${conPrefijo(ruta, red)}`;
  // Bluesky no deja pasar de 300 letras: si no cabe, se acorta la entradilla, nunca el enlace
  const sky = (x) => `${p} 🍢\n\n${x}\n\nEntero, paso a paso: ${conMarca(suyaCorta, 'bluesky')}\n\n${hecho} #IA${ias.length > 1 ? '' : etiqueta}`;
  let ex = e; while ([...sky(ex)].length > 300 && ex.length > 20) { const corte = ex.lastIndexOf(' ', ex.length - 3); ex = `${ex.slice(0, corte > 10 ? corte : ex.length - 12).replace(/[,;:.…]+$/, '')}…`; }
  return {
    bluesky: sky(ex),
    youtube: { titulo: g.titulo.trim(), descripcion: `${e}\n\nEntero, en la web: ${conMarca(suya, 'youtube')}${mismo ? `\n\n${final.frase ?? ''}`.trimEnd() : `\n\n${largo}: ${conMarca(`https://${web}/`, 'youtube')}`}\n\nMás trucos de IA: ${conMarca('https://tokentapas.com/', 'youtube')}\n\n${hecho}\n\n#IA${etiqueta}`, etiquetas: ['IA', 'inteligencia artificial', ...ias, 'trucos de IA'] },
    instagram: `${p} 🍢\n\n${e}\n\n${enteroDe('instagram')}${aqui}\n\n${hecho}\n\n#IA #InteligenciaArtificial${etiqueta}`,
    threads: { texto: `${p} 🍢\n\n${e}\n\nEntero, paso a paso: ${conMarca(suya, 'threads')}${mismo ? '' : `\n\n${largo}: ${conMarca(`https://${web}/`, 'threads')}`}\n\n${hecho}`, tema: 'Inteligencia artificial' },
    pinterest: { titulo: g.titulo.trim(), descripcion: `${e} ${entero}. ${hecho}`, enlace: conMarca(suya, 'pinterest') },
    tiktok: `${p} 🍢\n\n${e}\n\n${enteroDe('tiktok')}${aqui}\n\n${hecho}\n\n#IA #InteligenciaArtificial${etiqueta}`,
  };
}
