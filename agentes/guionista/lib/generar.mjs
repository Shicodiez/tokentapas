// Redacción y control de las guías a fondo del Guionista (bloque 5).
// Todo se comprueba con código antes de publicar: extensión, filtros de
// siempre, fechas, fuentes del dossier, respaldo literal, cifras, menús,
// puestos/nombres de modelos, parecido con lo nuestro, copias del dossier,
// filtro de seguridad y segunda opinión (que puede tumbar, nunca aprobar sola).

import fs from 'node:fs';
import path from 'node:path';
import {
  crearContextoGuias,
  textoVisibleGuia,
  textosDeGuia,
  validarGuiaFondo,
} from '../../comun/guia-fondo-validacion.mjs';
import { parecidoCon } from '../../comun/calidad.mjs';
import { secuenciaCopiada } from '../../comun/lo-que-se-cuece.mjs';
import { motivosPeligrosos } from '../../comun/piezas-peligrosas.mjs';
import { normalizarTexto } from '../../comun/util.mjs';
import { validarTituloGoogle } from '../../comun/titulo-google.mjs';
import { htmlATexto } from './dossier.mjs';

export const MIN_PALABRAS_GUIA = 650;
export const MAX_PALABRAS_GUIA = 950;
export const SIMILITUD_MAXIMA_GUIA = 0.4;
// El mismo corte para quien escribe y para quien revisa: si el revisor viera
// menos dossier, tumbaría datos que sí están.
const MAX_LETRAS_DOSSIER = 60000;

export const SISTEMA_GUIONISTA = `Eres el Guionista de TokenTapas. Escribes una guía a fondo en castellano sencillo para gente que no sabe de tecnología, usando SOLO el DOSSIER que te doy (páginas de la casa y ayuda oficial de Google).

TU TRABAJO
- Contesta a lo que busca la gente (campo «buscan») mejor que nadie, desde cero y sin paja.
- Extensión: entre 650 y 950 palabras en total; apunta a 750-900 para no quedarte corto. Cuenta las palabras antes de responder. Ni una menos ni una más.
- Presupuesto de palabras OBLIGATORIO (sin paja, todo con datos del DOSSIER): la "respuesta" tiene que tener 70-90 palabras (mínimo 70, no una frase corta). Incluye 2 o 3 bloques con "parrafos" (200-300 palabras entre todos), cada uno con su propio asunto y con párrafos de 25-50 palabras: nada de muros de texto. Además: 4 tarjetas con t y d de 15-25 palabras; 4 o 5 pasos de 20-30 palabras; 3 o 4 prompts de 15-25 palabras; 4 o 5 avisos de 15-25 palabras; 4 o 5 preguntas con respuestas de 20-35 palabras. Suma todo antes de enviar: si no llega a 750 palabras, amplía los párrafos y las respuestas con más detalle del DOSSIER.
- Usa solo datos del DOSSIER. No inventes funciones, menús, límites, edades, fechas, cifras, precios ni ejemplos que no estén en el DOSSIER.
- En "respaldo" van solo datos que el DOSSIER dice. Que algo NO aparezca no se respalda con una cita: no lo metas ahí.
- Si el DOSSIER no contesta a la pregunta principal de «buscan», o no da para una guía honrada y útil, responde {"descartar": true, "motivo": "explicación breve"}.
- En las dudas rápidas, pregunta solo lo que el DOSSIER contesta. Si la respuesta la deduces tú, cambia la pregunta.
- Nada de países, regiones, continentes ni ciudades.
- Nada de precios, cifras de dinero, ofertas, descuentos, pruebas gratis ni nombres de planes de pago (Plus, Pro, Max, Go…). Tampoco digas «gratis», «de pago», «pagar», «planes» ni «suscripción»: lo que da gratis cada IA y sus límites lo cuenta su ficha, y una guía con esas palabras NO se publica (23 dic 2026). Si hace falta, di «los límites los tienes en su ficha» y enlázala.
- Nada de muletillas de IA ni frases hechas (prohibido empezar con «Además,», «En resumen», «Se trata de», etc.). Escribe con tus palabras; NO copies ninguna frase literal del DOSSIER, ni siquiera una secuencia de 8 palabras seguidas (aunque cambies solo una palabra), ni listas de nombres de servicios o herramientas: reescribe todo desde cero como si se lo contaras a un amigo. Si el DOSSIER enumera varios servicios, herramientas o funciones, NO los enumeres todos: di «varias herramientas» y como mucho nombra dos. Las únicas citas literales del DOSSIER van en el campo "respaldo", nunca en el texto de la guía.
- Nada de puestos, posiciones ni nombres de modelos en el texto (cambian cada día). No menciones rankings ni números de puesto. Si el tema lleva bloque de puestos, incluye un bloque con "especial": "puestos" y déjalo sin nombres ni números de puesto: el código ya pone los puestos y el modelo que toque.
- No nombres modelos ni versiones concretas. Habla de la IA por su nombre normal.
- Usa el símbolo «→» SOLO para rutas de menús que aparezcan tal cual en el DOSSIER, y como mucho dos o tres pasos cortos. Nunca uses «→» para explicar consecuencias ni pasos («→ inicia sesión» no vale). Si dudas, escribe las opciones con comas, sin flecha. Si escribes una ruta de menú, cópiala exactamente como está en el DOSSIER y no pongas después de la flecha palabras que no sean la siguiente opción del menú.
- No incluyas cifras que no sean imprescindibles. Si una cifra no sale tal cual en el DOSSIER, no la escribas.

CÓMO TIENE QUE SONAR
- Como la GUÍA MODELO que te doy: habla de tú, frases cortas, un punto de gracia y consejos que se puedan usar hoy. Copia su forma y su tono; nunca sus frases, sus ejemplos ni sus datos.
- Los rótulos y títulos de los bloques los inventas tú para ESTE tema. Nada de «Qué es y cómo funciona» en una guía que no va de qué es algo.
- Haz caso a la «Nota para esta guía»: si pide un bloque propio, ese bloque tiene que estar.
- No digas lo mismo en dos sitios: las dudas rápidas contestan cosas que no están ya arriba.
- No te contradigas: si algo se está retirando o es de prueba, no lo enseñes como si fuera lo recomendable, o avísalo ahí mismo.
- Conserva el matiz de cada límite («de golpe», «a la vez», «en vista previa», «según la cuenta»). Sin el matiz, el dato es falso.
- Si una frase no ayuda a contestar lo que busca la gente, fuera.

FORMATO DE LA GUÍA (solo JSON; en los textos puedes usar **negrita** y enlaces internos de la casa como [ficha](/ia/mistral/), solo a páginas del DOSSIER)
{
  "descartar": false,
  "titulo": "Título claro para la página",
  "titulo_google": "Título para Google de 15 a 65 letras, sin prometer de más y distinto del título de la fuente",
  "descripcion": "Descripción de 70 a 160 letras para Google",
  "respuesta": "Respuesta directa de 2 a 4 frases al principio de la guía",
  "bloques": [
    {"rotulo": "…", "titulo": "Título propio de este tema", "parrafos": ["…", "…"]},
    {"rotulo": "Para qué sirve", "titulo": "Qué puedes hacer con …", "tarjetas": [{"t": "…", "d": "…"}]},
    {"rotulo": "Manos a la obra", "titulo": "Cómo empezar, paso a paso", "pasos": ["Paso 1", "Paso 2", "Paso 3"]},
    {"rotulo": "Para copiar", "titulo": "Tres cosas para pedirle hoy mismo", "prompts": ["…", "…", "…"]},
    {"rotulo": "Que no te pille", "titulo": "Ojo con esto", "oliva": true, "puntos": ["…", "…", "…"]},
    {"rotulo": "Lo que más se pregunta", "titulo": "Dudas rápidas", "preguntas": [{"p": "…", "r": "…"}, {"p": "…", "r": "…"}, {"p": "…", "r": "…"}]}
  ],
  "fuentes": [{"nombre": "Nombre oficial", "url": "https://..."}],
  "tareas": ["slug-de-tarea"],
  "clases": ["slug-de-clase"],
  "trucos": ["slug-de-truco"],
  "respaldo": [
    {"afirmacion": "Qué dice la guía sobre una IA (función, menú, límite, edad o fecha)", "cita": "Trozo literal del DOSSIER que lo respalda"}
  ]
}

REGLAS DE LOS BLOQUES
- Hacen falta al menos: un bloque con pasos, uno con ejemplos para copiar ("prompts"), uno de avisos cuyo título diga «Ojo…» o «…no te dice», y uno con al menos 3 preguntas y respuestas.
- Si el tema lleva bloque de puestos, mete un bloque con "especial": "puestos"; si no, no lo metas.
- Cada afirmación sobre una IA (funciones, menús, límites, edades, fechas) tiene que tener su entrada en "respaldo" con una cita literal copiada del DOSSIER, de al menos 12 letras y sin puntos suspensivos.
- Todas las cifras de la guía tienen que estar en el DOSSIER.
- En "fuentes" pon solo enlaces oficiales de la lista de ENLACES OFICIALES DISPONIBLES. No inventes URLs.
- "tareas", "clases" y "trucos" son opcionales: usa solo slugs que existan en las listas disponibles; si no estás seguro, déjalos vacíos.
- Los ejemplos para copiar tienen que ser tuyos, distintos de los de las otras guías de la casa.

SEGURIDAD
- Rechaza cualquier guía que anime a ejecutar órdenes o código que dé una IA sin revisarlos, a darle contraseñas, claves, dinero o control total, o a saltarse normas o filtros.`;

export const SISTEMA_SEGUNDA_OPINION_GUIONISTA = `Eres un editor exigente de TokenTapas y tu trabajo es tumbar guías malas, nunca aprobarlas por tu cuenta. Te doy una guía ya cortada por el control de código y el DOSSIER del que ha salido.

Busca errores de verdad:
- afirmaciones sobre funciones, menús, límites, edades o fechas que no estén sostenidas por el DOSSIER;
- datos inventados, cifras que no están, promesas exageradas o títulos que venden más de lo que hay;
- relleno, paja, frases de IA, explicaciones confusas para alguien que empieza;
- dudas rápidas cuya respuesta se ha deducido y no está en el DOSSIER (por ejemplo, «no funciona sin conexión» si el DOSSIER no habla de eso). Míralas una a una;
- límites o datos a los que les falta un matiz del DOSSIER («de golpe», «a la vez», «en vista previa», «según la cuenta»);
- bloques que se contradicen entre sí (por ejemplo, enseñar a usar algo que otro bloque dice que se retira) o que repiten lo mismo;
- frases que no tienen que ver con lo que busca la gente;
- copias literales del DOSSIER o ejemplos poco útiles;
- cualquier consejo peligroso (ejecutar sin revisar órdenes de una IA, dar contraseñas o claves, saltarse normas o filtros).

Lo que NO es motivo para tumbarla:
- el bloque con "especial": "puestos": es correcto que no lleve datos. Los puestos los pone el código de la web desde los rankings públicos y se actualizan solos cada mañana;
- que deje fuera cosas del DOSSIER: una guía corta elige. Un matiz solo importa si la guía da ese dato y, sin el matiz, quien lo lee entiende algo falso;
- que un aviso esté en otro bloque de la guía: léela entera antes de decidir;
- el gusto: frases que tú escribirías de otra forma.
En "problemas" pon solo fallos que justifiquen tumbarla, con la frase exacta de la guía. Si no hay ninguno, rechazar es false y "problemas" va vacío.

Responde solo JSON, sin markdown:
{"rechazar": true|false, "motivo": "explicación breve en castellano", "problemas": ["problema concreto", "..."]}`;

export function temaLlevaPuestos(tema) {
  return tema?.especial === 'puestos' || tema?.con_puestos === true || tema?.puestos === true;
}

// Una guía escrita por Claude, para que el Guionista copie la forma y el tono.
export function guiaModelo(raiz, excluirSlug = null) {
  for (const slug of ['que-es-qwen', 'que-es-grok', 'que-es-copilot']) {
    if (slug === excluirSlug) continue;
    try {
      const { titulo, titulo_google, descripcion, respuesta, bloques } = JSON.parse(
        fs.readFileSync(path.join(raiz, 'data', 'guias-fondo', `${slug}.json`), 'utf8'),
      );
      return { titulo, titulo_google, descripcion, respuesta, bloques };
    } catch {
      /* no está: se prueba la siguiente */
    }
  }
  return null;
}

export function construirUsuarioGuionista({ tema, dossier, hoy, modelo = null, anterior = null, feedback = [] }) {
  const fuentes = (dossier?.enlaces_oficiales ?? []).slice(0, 40);
  const llevaPuestos = temaLlevaPuestos(tema);
  const partes = [
    `Fecha de hoy: ${hoy}`,
    `Tema: ${tema?.titulo ?? tema?.tema ?? tema?.slug ?? ''}`,
    `Slug: ${tema?.slug ?? ''}`,
    `IA: ${tema?.ia ?? '(ninguna en concreto)'}`,
    `Buscan: ${Array.isArray(tema?.buscan) ? tema.buscan.join(' | ') : ''}`,
    `Nota para esta guía: ${String(tema?.nota ?? '').trim() || '(ninguna)'}`,
    `Fecha de comprobado del dossier (va en la guía): ${dossier?.comprobado ?? '(sin fecha)'}`,
    ...(llevaPuestos ? ['Este tema lleva bloque de puestos: incluye un bloque con "especial": "puestos" sin nombres ni números de puesto.'] : ['Este tema NO lleva bloque de puestos.']),
    '',
    'ENLACES OFICIALES DISPONIBLES (solo estos valen en "fuentes"):',
    ...fuentes.map((u) => `- ${u}`),
    '',
    `TAREAS SUGERIDAS PARA ESTE TEMA: ${(tema?.tareas ?? []).join(', ') || '(ninguna en concreto)'}`,
    `CLASES SUGERIDAS PARA ESTE TEMA: ${(tema?.clases ?? []).join(', ') || '(ninguna en concreto)'}`,
    `TAREAS DISPONIBLES: ${(tema?.tareas_disponibles ?? []).join(', ')}`,
    `CLASES DISPONIBLES: ${(tema?.clases_disponibles ?? []).join(', ')}`,
    `TRUCOS DISPONIBLES: ${(tema?.trucos_disponibles ?? []).slice(0, 80).join(', ')}`,
    '',
    ...(modelo ? ['GUÍA MODELO (solo para la forma y el tono; NO es fuente de datos ni de citas):', JSON.stringify(modelo), ''] : []),
    'DOSSIER (única fuente de datos y citas):',
    String(dossier?.texto ?? '').slice(0, MAX_LETRAS_DOSSIER),
    '',
    'Devuelve ahora el JSON de la guía.',
  ];
  if (feedback.length > 0) {
    if (anterior) {
      partes.push('', 'TU RESPUESTA ANTERIOR (devuélvela CORREGIDA; si repites lo mismo se volverá a rechazar. Lo que no falla puede quedarse igual):', JSON.stringify(anterior));
    }
    partes.push('', 'CORRIGE ESTOS PROBLEMAS DE LA RESPUESTA ANTERIOR:');
    for (const error of feedback.slice(0, 12)) partes.push(`- ${error}`);
  }
  return partes.join('\n');
}

export function construirUsuarioSegundaOpinion({ guia, dossier }) {
  return [
    'GUÍA ESCRITA:',
    JSON.stringify(
      {
        titulo: guia.titulo,
        titulo_google: guia.titulo_google,
        descripcion: guia.descripcion,
        respuesta: guia.respuesta,
        bloques: guia.bloques,
        fuentes: guia.fuentes,
      },
      null,
      2,
    ),
    '',
    'DOSSIER (única fuente válida):',
    String(dossier?.texto ?? '').slice(0, MAX_LETRAS_DOSSIER),
    '',
    'Devuelve ahora el JSON con tu decisión.',
  ].join('\n');
}

function numeroNormalizado(bruto) {
  let s = String(bruto ?? '').trim();
  if (!s) return null;
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(4)));
}

export function numerosDeTexto(texto) {
  const set = new Set();
  const re = /\d+(?:[.,]\d+)*/g;
  let m;
  while ((m = re.exec(String(texto ?? ''))) !== null) {
    const n = numeroNormalizado(m[0]);
    if (n !== null) set.add(n);
  }
  return set;
}

function limpiarCita(cita) {
  return String(cita ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[«"“”']+|[»"“”']+$/g, '')
    .trim();
}

function limpiarSegmentoMenu(segmento) {
  let t = String(segmento ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[«"“”'(\[]+|[»"“”')\].,;:]+$/g, '');
  const relleno = new Set([
    'entra', 'abre', 've', 'vas', 'a', 'en', 'el', 'la', 'los', 'las', 'un', 'una',
    'pulsa', 'toca', 'selecciona', 'escribe', 'busca', 'luego', 'despues', 'y', 'o',
    'dentro', 'desde', 'hasta', 'menu', 'opcion', 'ruta',
  ]);
  let palabras = normalizarTexto(t).split(' ').filter(Boolean);
  while (palabras.length > 1 && relleno.has(palabras[0])) palabras = palabras.slice(1);
  return palabras.join(' ');
}

export function cadenasDeMenu(textos) {
  const cadenas = [];
  const flecha = /→|->|›/g;
  for (const texto of textos) {
    const t = String(texto ?? '');
    let m;
    flecha.lastIndex = 0;
    const posiciones = [];
    while ((m = flecha.exec(t)) !== null) posiciones.push({ inicio: m.index, fin: m.index + m[0].length, texto: m[0] });
    for (let i = 0; i < posiciones.length; i += 1) {
      const pos = posiciones[i];
      const corteAntes = Math.max(
        t.lastIndexOf('.', pos.inicio - 1),
        t.lastIndexOf(',', pos.inicio - 1),
        t.lastIndexOf(';', pos.inicio - 1),
        t.lastIndexOf(':', pos.inicio - 1),
        t.lastIndexOf('!', pos.inicio - 1),
        t.lastIndexOf('?', pos.inicio - 1),
        t.lastIndexOf('\n', pos.inicio - 1),
        i > 0 ? posiciones[i - 1].fin - 1 : -1,
      );
      const corteDespues = (() => {
        const resto = t.slice(pos.fin);
        const siguienteFlecha = resto.search(/→|->|›/);
        const siguienteSigno = resto.search(/[.,;:!?\n]/);
        const cortes = [siguienteFlecha, siguienteSigno].filter((x) => x !== -1);
        return cortes.length ? pos.fin + Math.min(...cortes) : t.length;
      })();
      const antes = t.slice(corteAntes + 1, pos.inicio);
      const despues = t.slice(pos.fin, corteDespues);
      cadenas.push({ fragmento: `${antes.slice(-60)}${pos.texto}${despues.slice(0, 80)}`, antes, despues });
    }
  }
  return cadenas;
}

function contieneFrase(textoNorm, frase) {
  if (!frase) return false;
  return ` ${textoNorm} `.includes(` ${frase} `);
}

function textosDesdeJson(valor, salida = []) {
  if (valor === null || valor === undefined) return salida;
  if (typeof valor === 'string') {
    if (valor.trim()) salida.push(valor);
    return salida;
  }
  if (Array.isArray(valor)) {
    for (const x of valor) textosDesdeJson(x, salida);
    return salida;
  }
  if (typeof valor === 'object') {
    for (const v of Object.values(valor)) textosDesdeJson(v, salida);
  }
  return salida;
}

export function cargarCorpusPropio({ raiz, excluirSlug = null } = {}) {
  const corpus = [];
  const leerJson = (ruta, def) => {
    try {
      return JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      return def;
    }
  };
  const dirGuias = path.join(raiz, 'data', 'guias-fondo');
  try {
    for (const f of fs.readdirSync(dirGuias).filter((x) => x.endsWith('.json'))) {
      const g = leerJson(path.join(dirGuias, f), null);
      if (!g || g.slug === excluirSlug) continue;
      corpus.push({ nombre: `guía ${g.slug}`, texto: textoVisibleGuia(g) });
    }
  } catch {
    /* sin guías */
  }
  const dirGuiasTareas = path.join(raiz, 'data', 'guias');
  try {
    for (const f of fs.readdirSync(dirGuiasTareas).filter((x) => x.endsWith('.json'))) {
      const g = leerJson(path.join(dirGuiasTareas, f), null);
      if (!g) continue;
      corpus.push({ nombre: `guía de tarea ${g.tarea ?? f}`, texto: textosDesdeJson(g).join('\n') });
    }
  } catch {
    /* sin guías de tarea */
  }
  const dirIas = path.join(raiz, 'data', 'ias');
  try {
    for (const f of fs.readdirSync(dirIas).filter((x) => x.endsWith('.json'))) {
      const ia = leerJson(path.join(dirIas, f), null);
      if (!ia) continue;
      corpus.push({ nombre: `ficha ${ia.slug ?? f}`, texto: textosDesdeJson(ia).join('\n') });
    }
  } catch {
    /* sin fichas */
  }
  const trucos = leerJson(path.join(raiz, 'data', 'trucos.json'), []);
  if (Array.isArray(trucos)) {
    for (const t of trucos) {
      corpus.push({
        nombre: `truco ${t?.titulo ?? ''}`,
        texto: textosDesdeJson({
          titulo: t?.titulo,
          texto: t?.texto,
          para_que_te_sirve: t?.para_que_te_sirve,
          pasos: t?.pasos,
          necesitas: t?.necesitas,
          ojo_con: t?.ojo_con,
        }).join('\n'),
      });
    }
  }
  const dirEscuela = path.join(raiz, 'src', 'pages', 'escuela');
  try {
    for (const f of fs.readdirSync(dirEscuela).filter((x) => x.endsWith('.astro'))) {
      const crudo = fs.readFileSync(path.join(dirEscuela, f), 'utf8');
      const texto = htmlATexto(crudo.replace(/---[\s\S]*?---/, ' '));
      if (texto.length > 100) corpus.push({ nombre: `clase ${f.replace(/\.astro$/, '')}`, texto });
    }
  } catch {
    /* sin clases */
  }
  return corpus;
}

export function nombresDeModelos(raiz) {
  const nombres = new Set();
  const dirIas = path.join(raiz, 'data', 'ias');
  let ficheros = [];
  try {
    ficheros = fs.readdirSync(dirIas).filter((f) => f.endsWith('.json'));
  } catch {
    ficheros = [];
  }
  for (const f of ficheros) {
    try {
      const ia = JSON.parse(fs.readFileSync(path.join(dirIas, f), 'utf8'));
      for (const m of Array.isArray(ia?.modelos?.mejor) ? ia.modelos.mejor : []) {
        const nombre = normalizarTexto(m?.nombre ?? '');
        if (nombre && nombre.length >= 4) nombres.add(nombre);
      }
    } catch {
      /* ficha ilegible */
    }
  }
  return [...nombres];
}

export function evaluarRespaldo({ respaldo, dossier }) {
  const errores = [];
  const material = normalizarTexto(dossier?.texto ?? '');
  if (!Array.isArray(respaldo) || respaldo.length === 0) {
    return ['falta el respaldo con citas literales del dossier'];
  }
  respaldo.forEach((item, i) => {
    const afirmacion = String(item?.afirmacion ?? '').trim();
    const cita = limpiarCita(item?.cita);
    if (!afirmacion || afirmacion.length < 8) errores.push(`respaldo[${i}]: falta la afirmación sobre la IA`);
    if (!cita || cita.length < 12) {
      errores.push(`respaldo[${i}]: la cita es demasiado corta o falta`);
      return;
    }
    if (/\.{3}|…/.test(cita)) errores.push(`respaldo[${i}]: la cita lleva puntos suspensivos`);
    const citaNorm = normalizarTexto(cita);
    if (!citaNorm || !material.includes(citaNorm)) {
      errores.push(`respaldo[${i}]: la cita no aparece literalmente en el dossier («${cita.slice(0, 70)}»)`);
    }
  });
  return errores;
}

export function validarGuiaGenerada({
  salida,
  tema,
  dossier,
  hoy,
  raiz,
  contexto = null,
  corpus = null,
  minPalabras = MIN_PALABRAS_GUIA,
  maxPalabras = MAX_PALABRAS_GUIA,
}) {
  if (!salida || typeof salida !== 'object') return { ok: false, errores: ['la respuesta no es un objeto JSON'] };
  if (salida.descartar) {
    return {
      ok: false,
      descartado: true,
      motivo: String(salida.motivo ?? 'el dossier no da para una guía honrada').slice(0, 300),
    };
  }
  const errores = [];
  const ctx = contexto ?? crearContextoGuias(raiz);
  const bloques = Array.isArray(salida.bloques) ? salida.bloques : [];
  const llevaPuestos = temaLlevaPuestos(tema);
  if (bloques.some((b) => b?.especial === 'puestos') && !llevaPuestos) {
    errores.push('el tema no lleva bloque de puestos y la guía lo incluye');
  }
  if (llevaPuestos && !bloques.some((b) => b?.especial === 'puestos')) {
    errores.push('el tema lleva bloque de puestos y falta el bloque «especial: puestos»');
  }
  for (const b of bloques) {
    if (b?.especial && b.especial !== 'puestos') {
      errores.push(`bloque especial no permitido: «${b.especial}»`);
    }
  }
  if (typeof salida.respuesta !== 'string' || salida.respuesta.trim().length < 80) {
    errores.push('la respuesta inicial es demasiado corta (mínimo 80 letras)');
  }
  if (typeof salida.titulo !== 'string' || salida.titulo.trim().length < 10) {
    errores.push('el título es demasiado corto');
  }
  if (!dossier?.comprobado) {
    errores.push('el dossier no trae fecha de comprobado (no se pone la fecha de hoy por defecto)');
  } else if (dossier.comprobado > hoy) {
    errores.push('la fecha de comprobado del dossier es futura');
  }
  const tg = validarTituloGoogle(salida.titulo_google);
  if (!tg.ok) errores.push(`título de Google: ${tg.errores.join('; ')}`);

  const fuentes = Array.isArray(salida.fuentes)
    ? salida.fuentes
        .map((f) => ({
          nombre: String(f?.nombre ?? '').trim(),
          url: String(f?.url ?? '').trim(),
        }))
        .filter((f) => f.nombre || f.url)
    : [];
  const normUrl = (u) => String(u ?? '').trim().replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
  const oficiales = new Set((dossier?.enlaces_oficiales ?? []).map(normUrl));
  if (fuentes.length === 0) errores.push('faltan las fuentes');
  for (const f of fuentes) {
    if (!f.nombre) errores.push('una fuente no tiene nombre');
    if (!/^https:\/\//i.test(f.url)) {
      errores.push(`la fuente ${f.url || '(vacía)'} no es un enlace https`);
    } else if (!oficiales.has(normUrl(f.url))) {
      errores.push(`la fuente ${f.url} no es un enlace oficial que esté en el dossier`);
    }
  }

  const guia = {
    slug: String(tema?.slug ?? ''),
    ia: tema?.ia ?? null,
    publicado: hoy,
    comprobado: dossier?.comprobado ?? null,
    titulo: String(salida.titulo ?? '').trim(),
    titulo_google: String(salida.titulo_google ?? '').trim(),
    descripcion: String(salida.descripcion ?? '').trim(),
    respuesta: String(salida.respuesta ?? '').trim(),
    bloques,
    fuentes,
    tareas: Array.isArray(salida.tareas) ? salida.tareas.map(String) : [],
    clases: Array.isArray(salida.clases) ? salida.clases.map(String) : [],
    trucos: Array.isArray(salida.trucos) ? salida.trucos.map(String) : [],
  };

  const base = validarGuiaFondo(guia, { contexto: ctx, minPalabras, maxPalabras });
  errores.push(...base.fallos);
  if (base.palabras < minPalabras) {
    errores.push(
      `faltan ${minPalabras - base.palabras} palabras (tiene ${base.palabras}, mínimo ${minPalabras}): no devuelvas el mismo texto. AÑADE dos preguntas nuevas con respuestas de 30 palabras y un párrafo nuevo de 40-50 palabras, con datos del dossier que aún no salgan en la guía.`,
    );
  }
  if (maxPalabras !== null && base.palabras > maxPalabras) {
    errores.push(`sobran ${base.palabras - maxPalabras} palabras (tiene ${base.palabras}, máximo ${maxPalabras}).`);
  }

  const respaldoErrores = evaluarRespaldo({ respaldo: salida.respaldo, dossier });
  errores.push(...respaldoErrores);

  const textos = textosDeGuia(guia);
  const visible = textos.join('\n');
  const dossierNorm = normalizarTexto(dossier?.texto ?? '');

  const permitidos = numerosDeTexto(dossier?.texto ?? '');
  const usados = numerosDeTexto(`${visible}\n${fuentes.map((f) => f.nombre).join('\n')}`);
  const fuera = [...usados].filter((n) => !permitidos.has(n));
  if (fuera.length > 0) errores.push(`cifras que no están en el dossier: ${fuera.slice(0, 8).join(', ')}`);

  for (const cadena of cadenasDeMenu(textos)) {
    let falla = false;
    const antesBruto = String(cadena.antes ?? '').trim();
    if (antesBruto && !/[+>]$/.test(antesBruto)) {
      const palabras = normalizarTexto(antesBruto).split(' ').filter(Boolean);
      const sufijos = [];
      for (let n = 1; n <= Math.min(4, palabras.length); n += 1) sufijos.push(palabras.slice(-n).join(' '));
      if (sufijos.length > 0 && !sufijos.some((x) => contieneFrase(dossierNorm, x))) falla = true;
    }
    const despuesPalabras = normalizarTexto(cadena.despues ?? '').split(' ').filter(Boolean);
    if (!falla && despuesPalabras.length > 0) {
      const prefijos = [];
      for (let n = 1; n <= Math.min(4, despuesPalabras.length); n += 1) prefijos.push(despuesPalabras.slice(0, n).join(' '));
      if (!prefijos.some((x) => contieneFrase(dossierNorm, x))) falla = true;
    }
    if (falla) {
      errores.push(`menú que no está en el dossier: «${String(cadena.fragmento).trim().slice(0, 100)}»`);
    }
  }

  const visibleNorm = normalizarTexto(visible);
  if (/\b(?:puesto|posici[oó]n|puestos)\s*(?:n[uú]mero\s*)?\d{1,3}\b/i.test(visible)) {
    errores.push('la guía escribe un número de puesto; los puestos van en el bloque especial, no en el texto');
  }
  if (/\b\d{1,3}[.º°]\s*(?:puesto|posici[oó]n)\b/i.test(visible)) {
    errores.push('la guía escribe un puesto con número; los puestos van en el bloque especial');
  }
  for (const nombre of nombresDeModelos(raiz)) {
    if (nombre.length >= 6 && visibleNorm.includes(nombre)) {
      errores.push(`la guía nombra un modelo concreto («${nombre}»); los nombres de modelos no van en el texto`);
      break;
    }
  }

  // De la ayuda de las compañías, ni 8 palabras seguidas. De nuestras propias
  // páginas solo se evita el copia y pega (14): repetir «revisa lo que propone
  // antes de aprobarlo» no es copiar a nadie, y el parecido ya se mide aparte.
  const erroresAntesDeCopias = errores.length;
  const copias = [];
  const ayudaAjena = (dossier?.ayuda_google ?? []).map((x) => x?.texto ?? '').join('\n');
  for (const [fuente, largo, dueno] of [
    [ayudaAjena, 8, 'la ayuda oficial'],
    [dossier?.texto ?? '', 14, 'el dossier'],
  ]) {
    // Todas de una vez y con el trozo de la guía tal cual, para que se pueda corregir.
    const copiados = fuente ? textos.filter((x) => secuenciaCopiada(fuente, x, largo)) : [];
    for (const x of copiados.slice(0, 6)) {
      copias.push({ texto: x, secuencia: secuenciaCopiada(fuente, x, largo) });
      errores.push(
        `copia una secuencia de ${largo} palabras de ${dueno} («${secuenciaCopiada(fuente, x, largo)}»). Está en este trozo de tu guía: «${x.slice(0, 300)}». Cuéntalo de otra manera, en frases cortas y otro orden, o quita ese detalle.`,
      );
    }
  }

  const erroresDeCopia = errores.length - erroresAntesDeCopias;

  const peligros = motivosPeligrosos(visible);
  if (peligros.length > 0) errores.push(`texto peligroso: ${peligros.join('; ')}`);

  const textosOtros = corpus ?? cargarCorpusPropio({ raiz, excluirSlug: guia.slug });
  let peor = { nombre: null, ratio: 0 };
  for (const otro of textosOtros) {
    if (!otro?.texto) continue;
    const ratio = parecidoCon(visible, otro.texto);
    if (ratio > peor.ratio) peor = { nombre: otro.nombre, ratio };
  }
  if (peor.ratio > SIMILITUD_MAXIMA_GUIA) {
    errores.push(`se parece demasiado a ${peor.nombre} (${Math.round(peor.ratio * 100)} %, máximo 40 %)`);
  }

  if (errores.length > 0) return { ok: false, errores: [...new Set(errores)], copias, soloCopias: erroresDeCopia > 0 && errores.length === erroresDeCopia, guia, palabras: base.palabras };
  return {
    ok: true,
    guia,
    palabras: base.palabras,
    respaldo: salida.respaldo,
    parecido: peor,
  };
}

export async function segundaOpinionGuionista({ guia, dossier, preguntar }) {
  let respuesta;
  try {
    respuesta = await preguntar({
      sistema: SISTEMA_SEGUNDA_OPINION_GUIONISTA,
      usuario: construirUsuarioSegundaOpinion({ guia, dossier }),
      maxTokens: 900,
    });
  } catch (error) {
    return { ok: false, disponible: false, motivo: `la segunda opinión ha fallado: ${error.message}` };
  }
  const salida = respuesta?.json ?? respuesta;
  if (!salida || typeof salida !== 'object' || typeof salida.rechazar !== 'boolean') {
    return { ok: false, disponible: false, motivo: 'la segunda opinión no ha dado una decisión clara' };
  }
  const problemas = Array.isArray(salida.problemas)
    ? salida.problemas.map((p) => String(p ?? '').trim()).filter(Boolean)
    : [];
  const rechaza = salida.rechazar === true || problemas.length > 0;
  return {
    ok: !rechaza,
    disponible: true,
    rechaza,
    motivo: String(salida.motivo ?? '').trim() || (problemas[0] ?? (rechaza ? 'la guía no se sostiene' : null)),
    problemas,
  };
}

// Con la guía entera y el dossier delante, la IA devuelve una y otra vez la misma
// frase calcada (DeepSeek, 24 dic 2026: cuatro veces). Aquí ve solo esa frase.
export const SISTEMA_REESCRIBIR = `Reescribes frases sueltas de una guía en castellano sencillo, hablando de tú. Te doy cada frase y el trozo que está calcado de otro sitio.
- Cuenta EXACTAMENTE lo mismo: no añadas, quites ni exageres ningún dato, matiz ni negación.
- Cambia la construcción: otro orden, otros verbos, frases partidas. No puede quedar ningún grupo de 6 palabras seguidas del trozo calcado.
- Largo parecido. Conserva tal cual las **negritas**, los enlaces [texto](/ruta/), los nombres propios y las cifras.
- Nada de precios, planes, países ni nombres de modelos.
Responde solo JSON, con las frases en el mismo orden: {"frases": ["…"]}`;

function cambiarTextos(valor, cambios) {
  if (typeof valor === 'string') return cambios.get(valor.trim()) ?? valor;
  if (Array.isArray(valor)) return valor.map((x) => cambiarTextos(x, cambios));
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, cambiarTextos(v, cambios)]));
  }
  return valor;
}

// Devuelve la salida con esas frases cambiadas, o null si no ha podido. El respaldo no se toca: son citas literales.
export async function reescribirCopias({ salida, copias, preguntar, temperatura = 0.7 }) {
  const unicas = [...new Map((copias ?? []).map((c) => [c.texto, c])).values()];
  if (unicas.length === 0) return null;
  const respuesta = await preguntar({
    sistema: SISTEMA_REESCRIBIR,
    usuario: JSON.stringify({ frases: unicas.map((c) => ({ frase: c.texto, calcado: c.secuencia })) }, null, 2),
    maxTokens: 2000,
    temperatura,
  });
  const frases = (respuesta?.json ?? respuesta)?.frases;
  if (!Array.isArray(frases) || frases.length !== unicas.length) return null;
  if (frases.some((f) => typeof f !== 'string' || !f.trim())) return null;
  const cambios = new Map(unicas.map((c, i) => [c.texto.trim(), frases[i].trim()]));
  const { respaldo, fuentes, ...resto } = salida;
  const nueva = { ...cambiarTextos(resto, cambios), fuentes, respaldo };
  return JSON.stringify(nueva) === JSON.stringify(salida) ? null : nueva;
}
