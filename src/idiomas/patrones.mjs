// Frases que escribe el código de los agentes siempre con la misma forma (resumen de cada guía:
// agentes/redactor/lib/guias.mjs, resumenDe). Cambian a diario, pero se traducen aquí sin IA.
// Si un día cambia la forma o aparece un ranking nuevo, devuelve null y ese recuadro no sale hasta traducirse.
const RANKINGS = {
  'charlar de todo': ['general chat', 'conversa geral'], 'escribir en español': ['writing in Spanish', 'escrever em espanhol'], 'escribir en inglés': ['writing in English', 'escrever em inglês'],
  'escribir en francés': ['writing in French', 'escrever em francês'], 'escribir en alemán': ['writing in German', 'escrever em alemão'], 'escribir en chino': ['writing in Chinese', 'escrever em chinês'],
  'escribir en japonés': ['writing in Japanese', 'escrever em japonês'], 'otros idiomas': ['other languages', 'outros idiomas'], 'seguir instrucciones': ['following instructions', 'seguir instruções'],
  'escribir historias': ['writing stories', 'escrever histórias'], 'matemáticas': ['math', 'matemática'], 'preguntas de expertos': ['expert questions', 'perguntas de especialistas'], programar: ['coding', 'programar'],
  'programar para empresas': ['coding for companies', 'programar para empresas'], 'escribir textos': ['writing', 'escrever textos'], 'ciencia y sociedad': ['science and society', 'ciência e sociedade'],
  'negocios y números': ['business and numbers', 'negócios e números'], 'papeles y leyes': ['paperwork and law', 'documentos e leis'], salud: ['health', 'saúde'], 'ocio y deportes': ['leisure and sports', 'lazer e esportes'],
  'crear webs y apps': ['building websites and apps', 'criar sites e apps'], 'leer documentos': ['reading documents', 'ler documentos'], 'entender imágenes': ['understanding images', 'entender imagens'],
  'buscar en internet': ['searching the internet', 'buscar na internet'], 'comprobar datos': ['checking facts', 'conferir dados'], 'crear imágenes': ['creating images', 'criar imagens'], 'retocar fotos': ['editing photos', 'editar fotos'],
  'crear vídeo': ['creating video', 'criar vídeo'], 'crear vídeo desde una foto': ['creating video from a photo', 'criar vídeo a partir de uma foto'], 'retocar vídeo': ['editing video', 'editar vídeo'],
};
const IDIOMAS = {
  en: {
    i: 0, con: 'with', y: 'and', puesto: (n, r) => `number ${n}${r ? ` for ${r}` : ''}`,
    uno: (t, app, p, e) => `For ${t}, the best right now is ${app}, ${p}${e ? ' in Epoch AI’s tests' : ''}.`,
    siguen: (l) => ` Next come ${l}.`, votos: ' The numbers come from LMArena’s public votes. They’re not a test of ours.', epoch: ' The numbers come from Epoch AI’s public tests. They’re not a test of ours.',
  },
  pt: {
    i: 1, con: 'com', y: 'e', puesto: (n, r) => `na posição ${n}${r ? ` de ${r}` : ''}`,
    uno: (t, app, p, e) => `Para ${t}, o que melhor funciona agora é ${app}, ${p}${e ? ' segundo os testes da Epoch AI' : ''}.`,
    siguen: (l) => ` Depois vêm ${l}.`, votos: ' Os números vêm dos votos públicos do LMArena. Não são um teste nosso.', epoch: ' Os números vêm dos testes públicos da Epoch AI. Não são um teste nosso.',
  },
};
// Para los demás idiomas la frase se arma con estas piezas, que traduce el agente (sin declinar nada: valen para cualquier idioma).
const PIEZAS = {
  uno: '<1/>: la IA que mejor va ahora es <2/>.', siguen: 'Después van <1/>.', app: '<1/> con <2/>', puesto: 'puesto {n1}', puestoEn: 'puesto {n1} en «<1/>»',
  votos: 'Los números vienen de los votos públicos de LMArena. No son una prueba nuestra.', epoch: 'Los números vienen de los exámenes públicos de Epoch AI. No son una prueba nuestra.',
};
export const textosDePatrones = (codigo) => (IDIOMAS[codigo] ? [] : [...Object.values(PIEZAS), ...Object.keys(RANKINGS)]);

const P = '(en el puesto \\{n\\d+\\}(?: de [^,.]+?)?)( según los exámenes de Epoch AI)?';
const INICIOS = [
  new RegExp(`^Para (.+?), hoy manda (.+?) con (.+?), ${P}\\.(.*)$`),
  new RegExp(`^Si lo que buscas es (.+?), (\\S+(?: \\S+)?) con (.+?) va por delante: ${P}\\.(.*)$`),
  new RegExp(`^En (.+), (\\S+(?: \\S+)?) con (.+?) se lleva el primer puesto: ${P}\\.(.*)$`),
  new RegExp(`^Para (.+?), lo que mejor funciona ahora es (.+?) con (.+?), ${P}\\.(.*)$`),
];

export const esPatron = (es) => INICIOS.some((r) => r.test(es));
function generico(m, tarea, propio) {
  const t = tarea(m[1]);
  const pieza = Object.fromEntries(Object.entries(PIEZAS).map(([k, v]) => [k, propio(v)]));
  if (!t || Object.values(pieza).some((v) => !v)) return null;
  const pon = (txt, ...xs) => txt.replace(/<(\d)\/>/g, (_, i) => xs[i - 1]);
  let falla = false;
  const puesto = (p) => {
    const x = p.match(/^en el puesto \{(n\d+)\}(?: de (.+))?$/);
    const r = x?.[2] ? propio(x[2]) : '';
    if (!x || r === null) { falla = true; return ''; }
    return pon(r ? pieza.puestoEn : pieza.puesto, r).replace('{n1}', `{${x[1]}}`);
  };
  const app = (a, b, p) => `${pon(pieza.app, a, b)} (${puesto(p)})`;
  let s = pon(pieza.uno, t.charAt(0).toUpperCase() + t.slice(1), app(m[2], m[3], m[4]));
  let resto = m[6];
  const sig = resto.match(/^ Le siguen (.+?)\. (?=Los números)/);
  if (sig) {
    const apps = siguientes(sig[1]);
    if (!apps.length) return null;
    s += ` ${pon(pieza.siguen, apps.map((a) => app(a[1], a[2], a[3])).join(', '))}`;
    resto = ' ' + resto.slice(sig[0].length);
  }
  const cola = Object.entries({ votos: pieza.votos, epoch: pieza.epoch }).find(([k]) => resto.trim() === PIEZAS[k]);
  return cola && !falla ? `${s} ${cola[1]}` : null;
}
const siguientes = (t) => [...t.matchAll(/(?:^| y )(.+?) con (.+?), (en el puesto \{n\d+\}(?: de [^,]+?)?)(?= y \S+(?: \S+)? con |$)/g)];

/**
 * @param {(titulo: string) => string|null} tarea traduce el título de una tarea, escrito todo en minúsculas
 * @param {(es: string) => string|null} propio traducción de una frase suelta en la memoria del idioma
 */
export function porPatron(es, codigo, tarea, propio) {
  const m = INICIOS.map((r) => es.match(r)).find(Boolean);
  if (!m) return null;
  const L = IDIOMAS[codigo];
  if (!L) return generico(m, tarea, propio);
  let falla = false;
  const puesto = (t) => {
    const x = t.match(/^en el puesto (\{n\d+\})(?: de (.+))?$/);
    if (!x || (x[2] && !RANKINGS[x[2]])) { falla = true; return ''; }
    return L.puesto(x[1], x[2] ? RANKINGS[x[2]][L.i] : null);
  };
  const t = tarea(m[1]);
  if (!t) return null;
  let s = L.uno(t, `${m[2]} ${L.con} ${m[3]}`, puesto(m[4]), !!m[5]);
  let resto = m[6];
  const sig = resto.match(/^ Le siguen (.+?)\. (?=Los números)/);
  if (sig) {
    const apps = siguientes(sig[1]).map((a) => `${a[1]} ${L.con} ${a[2]}, ${puesto(a[3])}`);
    if (!apps.length) return null;
    s += L.siguen(apps.join(`${codigo === 'en' ? ',' : ''} ${L.y} `));
    resto = ' ' + resto.slice(sig[0].length);
  }
  if (/^ Los números vienen de los votos públicos de LMArena\. No son una prueba nuestra\.$/.test(resto)) s += L.votos;
  else if (/^ Los números vienen de los exámenes públicos de Epoch AI\. No son una prueba nuestra\.$/.test(resto)) s += L.epoch;
  else return null;
  return falla ? null : s;
}
