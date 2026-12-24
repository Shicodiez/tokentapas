// De dónde salen los vídeos: TODO el material de la web, lo de siempre y lo que va saliendo (Sergio, 17 dic 2026).
// Cada pieza se convierte en un «tema» con la misma forma que un truco: { tipo, titulo, ia, nombra, permite, fuente, pagina, fecha }.
//   nombra: IAs que la solución tiene que decir. Vacío: el consejo vale para cualquiera y no se nombra ninguna.
//   permite: otras marcas que pueden salir. fuente: lo único que el guion puede dar por cierto.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { leerJson } from '../../comun/util.mjs';
import { fuenteTruco, nombreIA, slugDe } from './reglas.mjs';
import { buscar, esUrgente } from '../../../src/lib/barra-buscar.mjs';
import { ENCARGOS } from '../../../src/lib/barra.mjs';

// peso: cuánto prisa tiene ese material por volver a salir. rotulo: primera línea de la pizarra (16 letras como mucho).
export const TIPOS = {
  truco: { peso: 2.5, rotulo: 'Truco de la casa', que: 'un truco de IA' },
  comparativa: { peso: 2, rotulo: 'Cara a cara', que: 'una diferencia entre dos IAs', regla: 'Cuenta UNA sola diferencia de la fuente, la más útil para ese cliente, y di para qué le conviene cada una. No digas cuál es mejor, quién gana ni quién va primera: eso cambia cada día.' },
  guia: { peso: 1.5, rotulo: 'De la guía', que: 'una IA o un tema de IA explicado fácil', regla: 'La fuente es larga: elige UNA sola idea, la más útil o la que menos gente sabe, y olvida el resto.' },
  novedad: { peso: 1.5, rotulo: 'Recién salido', que: 'una novedad de IA', regla: 'Cuenta qué se puede hacer ahora y para qué le sirve al cliente. Nada de «hoy», «ayer» ni fechas: el vídeo puede salir días después.' },
  tarea: { peso: 1, rotulo: 'Pídeselo así', que: 'una manera de pedirle las cosas a la IA', regla: 'Elige UN solo consejo de la fuente.' },
  privacidad: { peso: 1, rotulo: 'Ojo a tus datos', que: 'qué hace una IA con lo que le escribes y cómo controlarlo', regla: 'Elige UN solo punto, mejor uno que el cliente pueda cambiar. Sin meter miedo. Si nombras un ajuste, dilo de forma que se encuentre.' },
  escuela: { peso: 1, rotulo: 'De la escuela', que: 'un consejo para usar mejor la IA' },
  tematica: { peso: .6, rotulo: 'Herramientas', que: 'una herramienta de IA hecha solo para una cosa', regla: 'Nombra UNA sola herramienta, la que tenga el nombre más fácil de decir en voz alta, y qué hace según la fuente.' },
  // Las series (17 dic 2026, elegidas por Sergio). No entran en el turno: tienen su día en config.json («series»), y «publico» sale en cuanto hay una pregunta.
  error: { serie: true, rotulo: 'Así no', que: 'algo que no hay que hacer con una IA', regla: 'Hoy la serie es «No le pidas esto a una IA». El cliente llega DESPUÉS de meter la pata: cuenta en el gancho el estropicio, pequeño y reconocible, que le ha pasado por el error que avisa la fuente. En la solución, el camarero dice qué NO hacer y qué hacer en su lugar. El rótulo es una exclamación de aviso, como ["¡NO LE PIDAS", "ESTO!"].' },
  cunado: { serie: true, rotulo: 'El cuñado', cliente: 'cliente-02', papel: ['El cuñado', 'hombre joven, uniceja, cadena de oro; cree que lo sabe todo de inteligencia artificial, da lecciones a todo el bar y siempre mete la pata'], que: 'cómo se hace de verdad algo que el cuñado hace fatal', regla: 'Hoy el cliente es EL CUÑADO, un personaje fijo que vuelve cada semana. No trae un problema: trae una lección que nadie le ha pedido. En el gancho presume de cómo usa él la IA, y lo hace justo al revés de lo que aconseja la fuente. La pulla le baja los humos. En la repregunta no se rinde. En la solución el camarero dice cómo se hace de verdad. No aprende nunca. No digas la palabra «cuñado» más de una vez.' },
  duelo: { serie: true, rotulo: 'Duelo', final: 'duelo', que: 'un duelo entre dos IAs, con un solo asalto', regla: 'Hoy es DUELO: las dos IAs se enfrentan en UN solo asalto, el que dice la fuente. La solución cuenta qué hace cada una en eso, con las dos nombradas y con la misma mala leche para las dos. Prohibido decir cuál es mejor, quién gana o quién va primera: eso lo vota el público en los comentarios. El rótulo enfrenta a las dos o pregunta con cuál te quedas.' },
  // El abuelo de la boina, los sábados (Sergio, 24 dic 2026). Sale de data/plan-gratis.json, que solo toca Claude con la ayuda oficial delante.
  gratis: { serie: true, gratis: true, rotulo: 'Lo gratis', cliente: 'cliente-06', papel: ['El abuelo de la boina', 'hombre mayor, bigote blanco; lleva toda la vida arreglándolo todo sin gastar nada, desconfía de lo que le quieran cobrar y presume de lo bien que se apaña'], que: 'qué se puede hacer gratis con una IA y hasta dónde llega', regla: 'Hoy el cliente es EL ABUELO DE LA BOINA, un personaje fijo que vuelve cada semana y que solo quiere las cosas gratis. En el gancho cuenta algo concreto y pequeño que quiere hacer sin pagar, o cómo se ha apañado para no pagar. El camarero sufre con él. En la solución, el camarero dice QUÉ puede hacer gratis con esa IA y cuál es el límite de HOY, los dos, tal como están en la fuente: nunca «todo gratis», «siempre» ni «sin límite» si la fuente no lo dice. La gracia es lo tacaño y apañado que es, nunca su edad ni que no sepa. Se puede decir «gratis»; ni precios, ni cifras de dinero, ni nombres de planes.' },
  publico: { serie: true, rotulo: 'Tú preguntas', final: 'publico', que: 'la respuesta a una duda que ha dejado el público', regla: 'Esta duda la ha dejado alguien en los comentarios. El cliente llega con ESA duda, contada a su manera y con su personaje. La solución contesta a eso y a nada más. Si la fuente no la contesta del todo, cuenta lo más cercano que sí diga, sin inventar.' },
  cuece: { peso: .6, rotulo: 'Lo que se cuece', que: 'una idea de lo que hace la gente con la IA', regla: 'No digas nombres de proyectos ni de personas: cuenta la idea y cómo pedírsela a la inteligencia artificial.' },
};
const DIAS_NOVEDAD = 21, FRESCA = 4;
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f«»¿¡]/g, '').trim();
const limpio = (t) => String(t ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const sinHtml = (t) => limpio(String(t).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;|&gt;/g, '')).replace(/\s+([.,;:»)])/g, '$1');
const lineas = (...l) => l.flat().filter(Boolean).join('\n');
const nombresDe = (...ias) => ias.filter(Boolean).map(nombreIA).filter(Boolean);

async function carpeta(raiz, dir) {
  const ficheros = await readdir(path.join(raiz, dir)).catch(() => []);
  return (await Promise.all(ficheros.filter((f) => f.endsWith('.json')).map((f) => leerJson(path.join(raiz, dir, f), null)))).filter(Boolean);
}
const lista = async (raiz, f) => { const d = await leerJson(path.join(raiz, f), []); return Array.isArray(d) ? d : []; };

const deTruco = (t) => ({ tipo: 'truco', titulo: t.titulo, ia: t.ia, nombra: nombresDe(t.ia), fuente: fuenteTruco(t), pagina: `/trucos/${slugDe(t.titulo)}/`, fecha: t.fecha });

function deGuia(g) {
  const textos = (g.bloques ?? []).filter((b) => !b.especial && !b.prompts).flatMap((b) => [
    ...(b.parrafos ?? []), ...(b.tarjetas ?? []).map((x) => `${x.t}: ${x.d}`), ...(b.puntos ?? []), ...(b.preguntas ?? []).map((x) => `${x.p} ${x.r}`)]).map(limpio);
  const nombra = nombresDe(...(g.comparar ?? [g.ia ?? g.atasco]));
  return { tipo: g.comparar ? 'comparativa' : 'guia', titulo: g.titulo, ia: g.ia ?? g.atasco ?? null, nombra, permite: g.ia === 'meta-ai' ? ['WhatsApp', 'Instagram', 'Facebook'] : [],
    fuente: lineas(`Título: ${g.titulo}`, `En corto: ${limpio(g.respuesta)}`, textos.map((t) => `- ${t}`)), pagina: `/guias/${g.slug}/`, fecha: g.publicado };
}

function dePrivacidad(f) {
  if (!f.privacidad?.puntos?.length || !nombreIA(f.slug)) return null;
  return { tipo: 'privacidad', titulo: `Qué hace ${f.nombre} con lo que le escribes`, ia: f.slug, nombra: nombresDe(f.slug), permite: f.slug === 'meta-ai' ? ['WhatsApp', 'Instagram', 'Facebook'] : [],
    fuente: lineas(`IA: ${f.nombre}`, f.privacidad.resumen, f.privacidad.puntos.map((p) => `- ${limpio(p)}`)), pagina: `/ia/${f.slug}/`, fecha: f.privacidad.actualizado };
}

async function deNovedades(raiz, hoy) {
  const dir = path.join(raiz, 'data/novedades'); const ficheros = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.md'));
  const todas = await Promise.all(ficheros.map(async (f) => {
    const [, cabeza = '', cuerpo = ''] = (await readFile(path.join(dir, f), 'utf8')).replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
    const campo = (k) => cabeza.match(new RegExp(`^${k}:\\s*"?(.*?)"?\\s*$`, 'm'))?.[1] ?? null;
    const [titulo, fecha, ia] = [campo('titulo'), campo('fecha'), campo('ia')];
    if (!titulo || !fecha || !nombreIA(ia) || campo('indexar') === 'false' || dias(fecha, hoy) > DIAS_NOVEDAD) return null;
    const texto = limpio(cuerpo.split(/^## C[oó]mo encaja/m)[0].replace(/^#+\s*/gm, '')).slice(0, 2600);
    return { tipo: 'novedad', titulo, ia, nombra: nombresDe(ia), fuente: lineas(`Novedad de ${nombreIA(ia)}: ${titulo}`, limpio(campo('resumen')), texto), pagina: `/novedades/${f.replace(/\.md$/, '')}/`, fecha };
  }));
  return todas.filter(Boolean);
}

// Devuelve dos listas: un consejo por tarea y, para la serie «No le pidas esto a una IA», el error típico de cada una.
async function deTareas(raiz) {
  const { tareas = [] } = await leerJson(path.join(raiz, 'agentes/tareas.json'), {});
  const { consejos } = await import(pathToFileURL(path.join(raiz, 'src/data/consejos.ts')).href).catch(() => ({ consejos: {} }));
  return tareas.filter((t) => consejos[t.slug]).map((t) => { const c = consejos[t.slug];
    return { tipo: 'tarea', titulo: `Cómo pedirle a la IA: ${t.titulo.charAt(0).toLowerCase()}${t.titulo.slice(1)}`, ia: null, nombra: [], fuente: lineas(`Para: ${t.titulo}. ${t.descripcion}`, c.entrada, `Ejemplo de petición: ${c.pideloAsi}`, c.trucos.map((x) => `- ${limpio(x)}`), `Ojo: ${c.cuidado}`), pagina: `/que-ia-uso/${t.slug}/`, fecha: null }; }).concat(tareas.filter((t) => consejos[t.slug]?.cuidado && !DELICADAS.has(t.slug)).map((t) => ({ tipo: 'error', titulo: `No le pidas esto a una IA: ${t.titulo.charAt(0).toLowerCase()}${t.titulo.slice(1)}`, ia: null, nombra: [],
    fuente: lineas(`El error típico al usar la IA para ${t.titulo.toLowerCase()}: ${limpio(consejos[t.slug].cuidado)}`, `Lo que sí funciona: ${consejos[t.slug].trucos.map(limpio).join(' ')}`), pagina: `/que-ia-uso/${t.slug}/`, fecha: null })));
}

// Salud y trámites no son para hacer broma con el error de nadie
const DELICADAS = new Set(['temas-de-salud', 'papeles-y-tramites']);

// De cada clase salen varios temas: los consejos que empiezan con una frase en negrita. Así las clases nuevas entran solas.
async function deEscuela(raiz) {
  const indice = await readFile(path.join(raiz, 'src/lib/escuela.ts'), 'utf8').catch(() => '');
  const temas = [];
  for (const [, slug, clase, de] of indice.matchAll(/slug:\s*'([^']+)',\s*titulo:\s*'([^']+)',\s*lista:\s*true,\s*descripcion:\s*'([^']+)'/g)) {
    const astro = await readFile(path.join(raiz, 'src/pages/escuela', `${slug}.astro`), 'utf8').catch(() => '');
    const [, datos = '', pagina = ''] = astro.split(/^---$/m);
    const consejos = [...datos.matchAll(/const (?:trucos|errores)\b[^=]*= \[([\s\S]*?)\n\];/g)].flatMap(([, l]) => [...l.matchAll(/\{ t: '([^']+)', d: '([^']+)' \}/g)].map(([, t, d]) => [t, d]));
    for (const [, li] of pagina.matchAll(/<li>([\s\S]*?)<\/li>/g)) { const m = li.match(/^\s*<strong>([\s\S]*?)<\/strong>([\s\S]*)$/); if (m && !li.includes('{')) consejos.push([sinHtml(m[1]), sinHtml(m[2])]); }
    const fallos = new Set([...datos.matchAll(/const errores\b[^=]*= \[([\s\S]*?)\n\];/g)].flatMap(([, l]) => [...l.matchAll(/\{ t: '([^']+)'/g)].map(([, t]) => t)));
    for (const [t, d] of consejos) {
      const idea = t.replace(/[.:,]+$/, '');
      if (idea.length < 11 || idea.length > 70 || /^(desde|y|con|sin|en|para la|documentos|instrucciones|ejemplos|a veces|chat|las extensiones|antes de decidirte|no encontrado)\b/i.test(llano(idea)) || d.length < 45 || /\babajo\b|\barriba\b|\bclase\b|\(\s*\)/.test(`${t} ${d}`)) continue;
      temas.push({ tipo: 'escuela', titulo: `${idea} (La escuela: ${clase})`, ia: null, nombra: [], fuente: lineas(`Clase: ${clase}. ${de}`, `Consejo: ${t} ${d}`), pagina: `/escuela/${slug}/`, fecha: null, error: fallos.has(t) });
    }
  }
  // Mezcladas, para que no salgan seguidos todos los de la misma clase
  const turno = new Map(); const orden = temas.map((t) => { const n = turno.get(t.pagina) ?? 0; turno.set(t.pagina, n + 1); return { t, n }; });
  return orden.sort((a, b) => a.n - b.n).map((x) => x.t);
}

// El cuñado sale de los consejos de la escuela, primero de los errores típicos. `base`: el tema del que sale, para no contar lo mismo dos veces.
const delCunado = (escuela) => [...escuela].sort((a, b) => Number(b.error) - Number(a.error)).map((t) => ({ ...t, tipo: 'cunado', base: t.titulo, titulo: `El cuñado: ${t.titulo}` }));

// Lo gratis: un tema por cada límite publicado. Fuera los que están sin confirmar, los de anuncios y lo comprobado hace más de 45 días.
const deGratis = (plan, hoy) => Object.entries(plan?.ias ?? {}).filter(([ia, p]) => nombreIA(ia) && p.gratis && p.comprobado && (!hoy || dias(p.comprobado, hoy) <= 45)).flatMap(([ia, p]) => (p.limites ?? []).map(limpio)
  .filter((l) => l.length >= 30 && !/por confirmar|no publica|no dice|anuncio|plan de pago|entre sus planes|cuando llegas al l[ií]mite|depende de la demanda/i.test(l)).map((l, n) => ({ n, t: { tipo: 'gratis', titulo: `Gratis con ${nombreIA(ia)}: ${l.length > 70 ? `${l.slice(0, 70).replace(/\s+\S*$/, '')}…` : l.replace(/\.$/, '')}`, ia, nombra: nombresDe(ia), permite: ia === 'meta-ai' ? ['WhatsApp', 'Instagram', 'Facebook'] : [],
    fuente: lineas(`IA: ${nombreIA(ia)}. Se puede usar gratis.`, `El límite de HOY: ${l}`, 'Lo demás que se sabe de su uso gratis:', p.limites.map(limpio).filter((x) => x !== l).map((x) => `- ${x}`)), pagina: `/ia/${ia}/`, fecha: null } }))).sort((a, b) => a.n - b.n).map((x) => x.t);   // alternando las IAs

// Las series que ya han empezado: «series_desde» en config.json guarda el primer día de las nuevas.
export const seriesDe = ({ series = {}, series_desde: desde = {} } = {}, hoy) => Object.fromEntries(Object.entries(series).filter(([d]) => !desde[d] || hoy >= desde[d]));

// Un duelo por cada diferencia que explica la comparativa: con dos comparativas ya hay para unas cuantas semanas.
const deDuelo = (g) => (g.comparar ? (g.bloques ?? []).filter((b) => !b.especial).flatMap((b) => b.tarjetas ?? []).map((x) => ({ tipo: 'duelo', titulo: `Duelo: ${nombresDe(...g.comparar).join(' contra ')}. ${x.t}`, ia: null, nombra: nombresDe(...g.comparar),
  fuente: lineas(`El asalto de hoy: ${limpio(x.t)}. ${limpio(x.d)}`, `Para completar lo que haga falta de la otra: ${limpio(g.respuesta)}`, (g.bloques ?? []).filter((b) => !b.especial).flatMap((b) => [...(b.tarjetas ?? []).filter((y) => y !== x).map((y) => `${y.t}: ${y.d}`), ...(b.puntos ?? [])]).map((y) => `- ${limpio(y)}`)), pagina: `/guias/${g.slug}/`, fecha: g.publicado })) : []);

// Las dudas del público que Sergio apunta en La cocina (control/decisiones.json, tipo "pregunta"). No hay ninguna IA decidiendo:
// se busca en la web la página que la contesta, por sus palabras, y si no hay ninguna no se hace vídeo.
const HUECAS = new Set('como cual cuales cuando donde para porque puede puedo puedes poder quiero quieres hacer hace hago tengo tiene usar uso sirve mejor esta este esto eso algo cosa cosas desde hasta sobre entre inteligencia artificial'.split(' '));
const raices = (t) => new Set(llano(String(t)).toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').split(' ').filter((x) => x.length > 3 && !HUECAS.has(x)).map((x) => x.replace(/(es|s)$/, '').slice(0, 7)));
export function paginaDe(pregunta, temas, claves) {
  if (esUrgente(pregunta, claves)) return null;
  const p = raices(pregunta); const marcas = Object.keys(IAS_DICHAS).filter((ia) => IAS_DICHAS[ia].test(pregunta));
  const candidatos = temas.filter((t) => ['truco', 'guia', 'comparativa', 'tarea', 'escuela', 'privacidad'].includes(t.tipo) && (!marcas.length || !t.nombra.length || marcas.some((m) => t.nombra.includes(nombreIA(m)))));
  if (marcas.length && /privacidad|mis datos|esp[ií]a|entrena|guarda(n)? lo que|lee(n)? (mis|lo que)|borr\w* (mis|lo que|el historial)/i.test(pregunta)) { const s = temas.find((t) => t.tipo === 'privacidad' && t.ia === marcas[0]); if (s) return s; }
  // Una palabra que sale en pocos títulos («pódcast») señala mucho mejor que una que sale en todos («crear»)
  const enTitulos = candidatos.map((t) => raices(t.titulo)); const peso = (x) => (enTitulos.filter((r) => r.has(x)).length <= 3 ? 2 : 1);
  const nota = (t) => { const r = raices(t.titulo); return [...p].filter((x) => r.has(x)).reduce((n, x) => n + peso(x), 0) + (t.nombra.length ? (marcas.length ? .5 : -.6) : 0); };
  const [mejor] = candidatos.map((t) => ({ t, n: nota(t) })).sort((a, b) => b.n - a.n);
  if (mejor?.n >= 1.4) return mejor.t;
  const encargo = ENCARGOS.find((e) => e.id === buscar(pregunta, claves)[0]);
  return (encargo && temas.find((t) => t.tipo === 'tarea' && t.pagina === `/que-ia-uso/${encargo.tarea}/`)) || null;
}
const IAS_DICHAS = { chatgpt: /chat ?gpt/i, claude: /\bclaude\b/i, gemini: /\bgemini\b/i, copilot: /\bcopilot\b/i, grok: /\bgrok\b/i, deepseek: /deep ?seek/i, mistral: /mistral/i, 'meta-ai': /meta (ai|ia)/i, qwen: /\bqwen\b/i, kimi: /\bkimi\b/i };
// Nada que señale a una persona: ni @usuarios, ni correos, ni teléfonos, ni enlaces.
export const preguntaLimpia = (t) => { const x = String(t ?? '').replace(/\s+/g, ' ').trim(); return x.length >= 8 && x.length <= 160 && !/@|https?:|www\.|\d{6,}/i.test(x) ? x : null; };
export const tituloPregunta = (p) => `Preguntáis: ${p}`;
async function delPublico(raiz, temas) {
  const ultima = new Map();
  for (const d of await lista(raiz, 'control/decisiones.json')) if (d?.tipo === 'pregunta' && d.id) ultima.set(d.id, d);
  const claves = await leerJson(path.join(raiz, 'src/lib/barra/claves/es.json'), {});
  return [...ultima.values()].filter((d) => d.orden !== 'quitar').flatMap((d) => {
    const pregunta = preguntaLimpia(d.pregunta); const t = pregunta && paginaDe(pregunta, temas, claves);
    return t ? [{ ...t, tipo: 'publico', titulo: tituloPregunta(pregunta), fuente: lineas(`LA DUDA: ${pregunta}`, 'LO QUE DICE NUESTRA WEB:', t.fuente), fecha: String(d.fecha ?? '').slice(0, 10) }] : [];
  });
}

const deTematica = (t) => (t.herramientas?.length ? { tipo: 'tematica', titulo: `Herramientas de IA por temática: ${t.nombre}`, ia: null, nombra: [], permite: t.herramientas.map((h) => h.nombre), fuente: lineas(`Tema: ${t.nombre}`, t.herramientas.map((h) => `- ${h.nombre}: ${limpio(h.frase)}`)), pagina: '/tematicas/', fecha: null } : null);
const cuece = (titulo, fecha, ...f) => ({ tipo: 'cuece', titulo, ia: null, nombra: [], fuente: lineas(f), pagina: '/lo-que-se-cuece/', fecha });

export async function todosLosTemas(raiz, hoy) {
  const [trucos, guias, fichas, novedades, tareas, escuela, tematicas, gente, montajes, complementos, plan] = await Promise.all([
    lista(raiz, 'data/trucos.json'), carpeta(raiz, 'data/guias-fondo'), carpeta(raiz, 'data/ias'), deNovedades(raiz, hoy), deTareas(raiz), deEscuela(raiz),
    lista(raiz, 'data/tematicas.json'), lista(raiz, 'data/trucos-gente.json'), lista(raiz, 'data/montajes.json'), lista(raiz, 'data/complementos.json'), leerJson(path.join(raiz, 'data/plan-gratis.json'), {})]);
  const vale = (x) => x?.indexar !== false;   // lo que no se le enseña a Google tampoco va a las redes
  const temas = [
    ...trucos.filter((t) => t?.titulo && t.fuentes?.length && vale(t) && nombreIA(t.ia)).map(deTruco),
    ...guias.map(deGuia), ...guias.flatMap(deDuelo), ...novedades, ...tareas, ...fichas.map(dePrivacidad), ...escuela, ...delCunado(escuela), ...deGratis(plan, hoy), ...tematicas.map(deTematica),
    ...gente.filter((x) => vale(x) && x.titulo && x.prompt).map((x) => cuece(x.titulo, x.fecha, `Idea: ${x.titulo}. ${x.para_que}`, `Cómo se usa: ${limpio(x.como_usarlo)}`)),
    ...montajes.filter((x) => vale(x) && x.titulo && x.idea_para_ti).map((x) => cuece(x.titulo, x.fecha, `Lo que ha montado alguien: ${limpio(x.que_es)}`, limpio(x.por_que_mola), `Idea para ti: ${limpio(x.idea_para_ti)}`)),
    ...complementos.filter((x) => vale(x) && x.nombre && x.que_hace).map((x) => cuece(`Complemento: ${x.nombre}`, x.fecha, `Un complemento para ${x.donde}. ${limpio(x.que_hace)}`, limpio(x.para_quien), x.ojo && `Aviso: ${limpio(x.ojo)}`)),
  ].filter(Boolean);
  temas.push(...(await delPublico(raiz, temas)));
  const vistos = new Set();
  return temas.filter((t) => !vistos.has(t.titulo) && vistos.add(t.titulo));
}

// Qué toca hoy. Si es el día de una serie (config.json), su serie; si no, y hay una duda del público sin contestar, esa. Lo demás, por turnos. Nunca dos seguidos del mismo material si hay otro; una novedad reciente se cuela, porque caduca.
export function elegirTema(temas, registro, pedido = null, dichas = new Map(), hoy = null, series = {}) {
  if (pedido) { const t = temas.find((x) => slugDe(x.titulo) === slugDe(pedido)); if (!t) throw new Error(`No existe el tema «${pedido}».`); return t; }
  // Un tema con un «No» de Sergio se vuelve a intentar con otro guion; con dos, se deja.
  const noes = (t) => registro.hechos.filter((h) => h.truco === t && dichas.get(h.id)?.orden === 'no').length;
  const hechos = new Set(registro.hechos.filter((h) => dichas.get(h.id)?.orden !== 'no' || noes(h.truco) > 1).map((h) => h.truco));
  const fallos = (t) => registro.fallos?.[t.titulo] ?? 0;
  const bases = new Set([...hechos].map((h) => h.replace(/^El cuñado: /, '')));   // el cuñado y la escuela no cuentan lo mismo
  const todos = temas.filter((t) => !hechos.has(t.titulo) && !bases.has(t.base ?? t.titulo) && fallos(t) < 3);
  const dia = hoy ? String(new Date(`${hoy}T12:00:00Z`).getUTCDay() || 7) : null;
  const deSerie = todos.filter((t) => t.tipo === series[dia]);
  if (deSerie.length) return deSerie.sort((a, b) => fallos(a) - fallos(b))[0];
  const preguntas = todos.filter((t) => t.tipo === 'publico');
  if (preguntas.length) return preguntas.sort((a, b) => fallos(a) - fallos(b))[0];
  const libres = todos.filter((t) => !TIPOS[t.tipo]?.serie);
  const serie = registro.hechos.map((h) => h.tipo ?? 'truco');
  const ultimo = serie.at(-1);
  const turno = (t) => { const i = serie.lastIndexOf(t.tipo); const espera = i < 0 ? Math.max(8, serie.length) : serie.length - 1 - i; return espera * (TIPOS[t.tipo]?.peso ?? 1); };
  const fresca = (t) => t.tipo === 'novedad' && hoy && t.fecha && dias(t.fecha, hoy) <= FRESCA && !serie.slice(-3).includes('novedad');
  const repiteIA = (t) => (registro.hechos.slice(-2).some((h) => (t.ia && h.ia === t.ia) || t.nombra?.some((n) => h.nombra?.includes(n))) ? 1 : 0);
  const nota = (t) => [t.tipo === ultimo ? 1 : 0, fallos(t), fresca(t) ? 0 : 1, -turno(t), repiteIA(t)];
  return libres.map((t, i) => ({ t, i, n: nota(t) })).sort((a, b) => {
    for (let k = 0; k < a.n.length; k++) if (a.n[k] !== b.n[k]) return a.n[k] - b.n[k];
    return a.t.fecha !== b.t.fecha ? ((a.t.fecha ?? '') < (b.t.fecha ?? '') ? 1 : -1) : a.i - b.i;
  })[0]?.t ?? null;
}
