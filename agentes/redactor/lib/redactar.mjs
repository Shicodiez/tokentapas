import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  claveURL,
  contarPalabras,
  limpiar,
  normalizar,
  normalizarTexto,
  quitarMarkdown,
  slugificar,
} from './comun.mjs';
import { esTipoValido } from './ranking.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';
import { paisMencionado } from '../../comun/paises.mjs';
import { BLOQUE_ESTILO, motivoEstilo } from '../../comun/estilo.mjs';
import { repeticionInterna } from '../../comun/calidad.mjs';
import { limpiarEncaje, validarComoEncaja } from '../../comun/encaje.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS, motivosPeligrosos } from '../../comun/piezas-peligrosas.mjs';
import { validarTituloGoogle } from '../../comun/titulo-google.mjs';

const COMO_PROBARLO_RSS =
  'Los pasos para probarlo están en el anuncio oficial, enlazado abajo. Si no lo ves aún, mira su ayuda.';
const RE_AFIRMA_NO_CONTADO =
  /\bno (?:lo )?han? (?:explicado|contado|detallado|dicho)\b|\bla fuente no detalla\b/i;

function esSoloRss(candidato) {
  const fuentesAyuda = Array.isArray(candidato?.fuentesAyuda) ? candidato.fuentesAyuda : [];
  return candidato?.origen === 'rss' && fuentesAyuda.length === 0;
}

export const SISTEMA_REDACTOR = `Eres el Redactor de TokenTapas, una web que cuenta en castellano sencillo novedades útiles de las IAs. Escribes para gente que no sabe de tecnología.

REGLA PRINCIPAL: EN LA WEB NO SALEN PRECIOS (regla del 18 dic 2026)
- SÍ puedes decir que una función se puede usar gratis, que es de pago o que tiene plan de pago, y los límites del uso gratis, pero SOLO si la fuente lo dice tal cual.
- NO hables de precios, cifras de dinero, monedas, «cuánto cuesta», tarifas, ofertas, descuentos ni pruebas gratis, y no nombres los planes de pago (Plus, Pro, Max, Go, Team, Premium, Ultra, Business...): di solo «con plan de pago».
- Si la fuente es un anuncio de precios, descártala. Si dentro hay una función nueva útil, cuéntala diciendo, si la fuente lo dice, si es gratis o de pago, sin cifras ni nombres de planes.
- Nunca escribas una cifra de dinero, ni siquiera «0 €».

TU TRABAJO
- Escribe UNA novedad en forma de REPORTAJE sobre una IA usando solo los DATOS, el TEXTO DE LA FUENTE y el CONTEXTO DE TOKENTAPAS que te doy.
- Aprovecha entero el TEXTO DE LA FUENTE (llega hasta 16.000 caracteres): no te quedes con el principio. Cuenta todo lo que la fuente explica, con detalle y ejemplos.
- Usa tus propias palabras. No copies frases de la fuente.
- Céntrate en el cambio. No expliques para qué sirve la IA ni qué funciones tiene, salvo que aparezcan en las citas.
- Evita la jerga técnica. Si necesitas una sigla o un término técnico (GPU, VPC, API, latencia, parámetros), explícalo en pocas palabras o usa una expresión sencilla. No uses siglas sin explicarlas.
- No afirmes que no ha pasado algo ("no hay otros cambios", "no se ha anunciado nada más") si no aparece en la fuente. La única excepción es la sección «Lo que no se sabe todavía», que puede decir con honradez lo que la compañía no ha contado; con un extracto RSS (sin ayuda oficial) esa sección va vacía.
- No uses la palabra "España".
- No inventes nada: ni cifras, ni fechas, ni funciones, ni condiciones. Si un dato no está en los DATOS, en el TEXTO DE LA FUENTE o en el CONTEXTO DE TOKENTAPAS, no lo escribas.
- No calcules nada. No escribas porcentajes ni totales que no aparezcan literalmente en las citas o en el CONTEXTO DE TOKENTAPAS.
- No uses cifras que no sean datos de la fuente o del CONTEXTO DE TOKENTAPAS (por ejemplo, no escribas "las 10 IAs" ni "3 cosas").
- ${BLOQUE_SEGURIDAD_PELIGROSAS}
- Si no hay información útil sin hablar de dinero o de planes, responde {"descartar": true, "motivo": "..."}.
- SOLO publicamos lo que cambia lo que una persona puede hacer con la app o la web de una de nuestras IAs (ChatGPT, Claude, Gemini, Copilot, Grok, DeepSeek, Mistral, Meta AI, Qwen o Kimi): un modelo nuevo que puedes usar, una función nueva, algo que cambia en el uso gratis o en tus datos. Responde {"descartar": true, "motivo": "no cambia el uso de la IA: ..."} si la noticia es de otro producto de la compañía (mapas, tráfico, tienda de apps, publicidad, móviles…), de empresas o negocios, de investigación, estudios o encuestas, de cifras de la compañía, de acuerdos, de infraestructura o centros de datos, o de algo que una persona no puede probar. (Decisión de Sergio, 23 dic 2026: casi todas esas piezas se quedaban fuera de Google por no aportar.)

ESTRUCTURA DEL REPORTAJE
1. «entradilla»: 1 párrafo de 2 a 4 frases. Lo más importante, contado para enganchar, sin exagerar.
2. «parrafos»: de 2 a 4 párrafos de 2 a 5 frases. Es «qué es y qué trae»: todo lo que explica la fuente, con detalle y ejemplos. Aquí va el grueso del reportaje.
3. Secciones propias con estos títulos exactos (el campo va sin el «##»).

LARGO
- Objetivo orientativo: 450-800 palabras cuando la fuente dé para ello; si la fuente es corta, escribe menos.
- Alargar con relleno está prohibido: un párrafo que no cuente nada nuevo es peor que no ponerlo. No repitas la misma idea con otras palabras.

SECCIONES PROPIAS
- «Qué cambia para ti»: qué puedes hacer ahora que antes no podías, con un ejemplo de la vida real. Al menos dos frases.
- «Cómo probarlo»: pasos sencillos para encontrarlo en la app, SOLO si la fuente oficial o la ayuda oficial lo explica. Si no lo explica, no inventes menús, botones ni rutas: escribe «La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.» Si el usuario te avisa de que el texto es solo un extracto RSS, sigue su instrucción y usa la frase que te dé. Al menos dos frases.
- «Lo que no se sabe todavía» (opcional): lo que la compañía no ha contado y un lector se preguntaría, dicho con honradez («no han dicho cuándo llega a todo el mundo»). Solo cosas que de verdad falten; no inventes dudas. Si no hay nada que decir, devuelve este campo vacío. Si el usuario te avisa de que solo tienes un extracto RSS, devuélvelo vacío: no sabemos si el anuncio completo lo cuenta.
- «Para quién es»: principiante, con experiencia o para todos, con una frase de por qué. Al menos dos frases.
- «Cómo encaja con lo que ya había»: OBLIGATORIA si el CONTEXTO DE TOKENTAPAS trae datos (vacía solo si no trae nada). Es lo que hace que la novedad aporte algo que no está en el anuncio: dile al lector en qué puesto va esa IA en la tarea relacionada y qué puede hacer gratis, con los datos y enlaces del contexto. Cuenta cómo encaja esta novedad con las novedades anteriores de esa IA, con la guía «¿Qué IA uso?» de la tarea y con los trucos de la casa. Cada frase tiene que apoyarse en un dato concreto del contexto (el título de una novedad, una guía, un puesto o un truco) o en uno de sus enlaces internos; no valen frases sueltas ni valoraciones («la mejor», «la más recomendable», «supera a»). Usa SOLO los datos y los enlaces internos que aparecen en ese contexto; no inventes enlaces, puestos ni cifras. Máximo 3 frases. Cada enlace va en formato markdown [texto](/ruta/), nunca como ruta suelta entre paréntesis. Habla solo de lo que trata de la MISMA función o tarea; no menciones novedades de otros temas solo por ser de la misma IA. Si el contexto está vacío o no trae nada relacionado, devuelve este campo vacío.
- Los enlaces internos solo pueden ir en «Cómo encaja con lo que ya había», copiados exactamente del CONTEXTO DE TOKENTAPAS. En el resto del texto no hay enlaces, listas ni imágenes.

TÍTULO PARA GOOGLE
- Devuelve además «titulo_google»: un título para Google de 15 a 65 letras, claro y sin prometer de más. Tiene que decir de qué va la novedad y ser distinto del título de la fuente.
- Los mismos filtros que el título: nada de precios, dinero, nombres de planes de pago, lugares, enlaces, markdown ni muletillas.
- Es opcional: si no te sale uno bueno, omítelo; la novedad no se pierde por esto.

CITAS
- Devuelve una lista de citas literales de la fuente que respalden cada dato importante (fecha, cambio de privacidad, nombre del modelo, función nueva...).
- Cada cita debe ser un trozo EXACTO del TEXTO DE LA FUENTE que te doy, copiado palabra por palabra, de 12 a 240 caracteres, sin puntos suspensivos.
- No pongas las citas dentro del texto de la novedad. Van solo en el JSON.
- Cada cifra, fecha y nombre que aparezca en el título, el resumen o el texto debe estar respaldado por alguna cita.
- Si no puedes citar un dato, no lo escribas.
- En "dato" explica en pocas palabras qué respalda la cita.

${BLOQUE_ESTILO}

FORMATO DE RESPUESTA (solo JSON, sin markdown)
{
  "titulo": "Título corto y claro, sin exagerar",
  "titulo_google": "Título para Google de 15 a 65 letras (opcional)",
  "resumen": "Una o dos frases para la portada.",
  "tipo": "funcion-nueva|modelo-nuevo|privacidad|otra",
  "entradilla": "Lo más importante, contado para enganchar (2-4 frases).",
  "parrafos": ["Párrafo 1", "Párrafo 2"],
  "que_cambia": "Qué cambia para ti, con un ejemplo real (al menos dos frases).",
  "como_probarlo": "Cómo probarlo o el aviso de que la compañía no lo ha explicado (al menos dos frases).",
  "lo_que_no_se_sabe": "Lo que la compañía no ha contado (vacío si no hay nada).",
  "para_quien": "Para quién es y por qué (al menos dos frases).",
  "como_encaja": "Cómo encaja con TokenTapas, solo con el contexto: puesto en la tarea, qué da gratis, novedades o trucos relacionados (vacío solo si el contexto no trae datos).",
  "citas": [
    {"dato": "Qué dato respalda", "fuente": "https://...", "cita": "texto literal"}
  ]
}`;

export function construirUsuario(candidato, hoy, feedback = [], contextoTokenTapas = null) {
  const urls = [...new Set(candidato.urls ?? [])];
  const texto = String(candidato.textoFuente ?? '').slice(0, 16000);
  const contexto = String(candidato.contexto ?? '').slice(0, 3000);
  const datos = JSON.stringify(candidato.datos ?? {}, null, 2).slice(0, 5000);
  const contextoTT = contextoTokenTapas?.vacio
    ? '(sin datos relacionados en TokenTapas)'
    : String(contextoTokenTapas?.resumen ?? '').slice(0, 4000);

  const partes = [
    `IA: ${candidato.nombre} (${candidato.empresa})`,
    `Fecha de hoy: ${hoy}`,
    `Tipo sugerido: ${candidato.tipo}`,
    'Recuerda: en la web no salen precios. Si la fuente habla de precios o planes, cuenta la función útil; puedes decir si es gratis o de pago, sin cifras ni nombres de planes.',
    `Origen: ${candidato.origen === 'robot' ? 'cambio detectado por los robots en la ficha' : candidato.origen === 'github' ? 'lanzamiento oficial en GitHub' : candidato.origen === 'rss' ? 'RSS/Atom oficial de la compañía' : 'fuente oficial'}`,
    ...(esSoloRss(candidato)
      ? [
          'Este texto es un extracto del RSS; el anuncio completo puede traer más detalles.',
          `En «Cómo probarlo», si el extracto no explica los pasos, no digas que la compañía no lo ha explicado. Escribe exactamente: «${COMO_PROBARLO_RSS}»`,
          'Devuelve «lo_que_no_se_sabe» vacío.',
          'No escribas «no ha explicado», «no ha contado», «no ha detallado», «no ha dicho» (ni en plural) ni «la fuente no detalla» en ninguna parte del texto.',
        ]
      : []),
    `Título de la fuente: ${candidato.titulo ?? ''}`,
    '',
    'FUENTES OFICIALES (usa solo estas en el campo "fuente"):',
    ...urls.map((u) => `- ${u}`),
    '',
    'DATOS COMPROBADOS:',
    datos,
    '',
    'CONTEXTO (no es una cita; sirve para entender, no lo copies):',
    contexto || '(sin contexto adicional)',
    '',
    'CONTEXTO DE TOKENTAPAS (solo para «Cómo encaja con lo que ya había»; no lo copies fuera de esa sección):',
    contextoTT,
    '',
    'TEXTO DE LA FUENTE (solo de aquí salen las citas literales):',
    texto,
    '',
    'Devuelve ahora el JSON de la novedad.',
  ];

  if (feedback.length > 0) {
    partes.push('');
    partes.push('CORRIGE ESTOS PROBLEMAS DE LA RESPUESTA ANTERIOR:');
    for (const error of feedback.slice(0, 8)) partes.push(`- ${error}`);
  }

  return partes.join('\n');
}

function limpiarParrafo(valor) {
  let t = quitarMarkdown(String(valor ?? ''));
  t = t.replace(/^\s*(?:Párrafo|Parrafo)\s*\d+\s*[:.-]\s*/i, '');
  t = t.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  t = t.replace(/\s+/g, ' ');
  return t;
}

function contarFrases(texto) {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!limpio) return 0;
  const trozos = limpio.split(/[.!?]+(?:["'”’»)]*)\s+/).map((t) => t.trim()).filter(Boolean);
  return Math.max(1, trozos.length);
}

function parrafosDe(salida) {
  let lista = [];
  if (Array.isArray(salida?.parrafos)) lista = salida.parrafos;
  else if (typeof salida?.parrafos === 'string') lista = salida.parrafos.split(/\n{2,}/);
  else if (typeof salida?.texto === 'string') lista = salida.texto.split(/\n{2,}/);
  return lista.map(limpiarParrafo).filter(Boolean);
}

function normalizarNumero(bruto) {
  let s = String(bruto ?? '').trim();
  if (!s) return null;
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(4)));
}

function numeros(texto) {
  const set = new Set();
  const re = /\d+(?:[.,]\d+)*/g;
  let m;
  while ((m = re.exec(String(texto ?? ''))) !== null) {
    const n = normalizarNumero(m[0]);
    if (n !== null) set.add(n);
  }
  return set;
}

function citaValida(cita, fuente) {
  if (typeof cita !== 'string' || cita.trim().length < 12) return false;
  const c = normalizar(cita);
  if (c.length < 10) return false;
  return normalizar(fuente).includes(c);
}

function hayCopias(texto, fuente, minPalabras = 8) {
  const palabras = normalizarTexto(texto).split(' ').filter(Boolean);
  if (palabras.length < minPalabras) return false;
  const fuenteN = ` ${normalizarTexto(fuente)} `;
  for (let i = 0; i <= palabras.length - minPalabras; i += 1) {
    const trozo = palabras.slice(i, i + minPalabras).join(' ');
    if (fuenteN.includes(` ${trozo} `)) return true;
  }
  return false;
}

export function validarSalida({ salida, candidato, hoy, contextoTokenTapas = null, permiteFormatoAntiguo = false }) {
  const errores = [];
  if (!salida || typeof salida !== 'object') {
    return { ok: false, errores: ['la respuesta no es un objeto JSON'] };
  }
  if (salida.descartar) {
    return {
      ok: false,
      descartado: true,
      errores: [limpiar(salida.motivo, 300) ?? 'la IA ha preferido no escribir la novedad'],
    };
  }

  const tituloBruto = quitarMarkdown(String(salida.titulo ?? '')).replace(/\s+/g, ' ').trim();
  const resumenBruto = quitarMarkdown(String(salida.resumen ?? '')).replace(/\s+/g, ' ').trim();
  const tipo = String(salida.tipo ?? candidato.tipo ?? '').trim();
  const tg = validarTituloGoogle(salida.titulo_google);
  const tituloGoogleErrores = [...tg.errores];
  if (tg.ok && candidato.titulo && normalizarTexto(tg.titulo) === normalizarTexto(candidato.titulo)) {
    tituloGoogleErrores.push('el título para Google es igual que el de la fuente; hay que escribirlo con otras palabras');
  }
  if (tg.ok && contarPalabras(tg.titulo) >= 5 && hayCopias(tg.titulo, candidato.textoFuente, 5)) {
    tituloGoogleErrores.push('el título para Google copia un trozo de la fuente');
  }
  const tituloGoogle = tg.ok && tituloGoogleErrores.length === 0 ? tg.titulo : null;

  if (tituloBruto.length < 12) errores.push('el título es demasiado corto');
  if (tituloBruto.length > 120) errores.push('el título tiene más de 120 caracteres');
  if (resumenBruto.length < 20) errores.push('el resumen es demasiado corto');
  if (resumenBruto.length > 300) errores.push('el resumen tiene más de 300 caracteres');
  if (!esTipoValido(tipo)) errores.push(`el tipo "${tipo}" no es uno de los 4 permitidos`);
  if (candidato.origen === 'robot' && tipo !== candidato.tipo) {
    errores.push(`para un cambio detectado por los robots el tipo debe ser "${candidato.tipo}"`);
  }
  if (candidato.origen !== 'robot' && tipo === 'otra') {
    return {
      ok: false,
      descartado: true,
      errores: ['la noticia no encaja en ninguna de las categorías claras'],
    };
  }

  const entradilla = limpiarParrafo(salida.entradilla);
  const parrafos = parrafosDe(salida);
  if (entradilla) {
    if (entradilla.length < 60) errores.push('la entradilla es demasiado corta');
    if (entradilla.length > 900) errores.push('la entradilla es demasiado larga');
    if (contarFrases(entradilla) < 2) errores.push('la entradilla necesita al menos dos frases');
  } else if (!permiteFormatoAntiguo) {
    errores.push('falta la entradilla del reportaje');
  }
  const maxParrafos = permiteFormatoAntiguo && !entradilla ? 6 : 4;
  if (parrafos.length < 2) errores.push(`hay ${parrafos.length} párrafos de cuerpo; hacen falta entre 2 y ${maxParrafos}`);
  if (parrafos.length > maxParrafos) {
    errores.push(`hay ${parrafos.length} párrafos de cuerpo; hacen falta entre 2 y ${maxParrafos}`);
  }
  for (const [i, parrafo] of parrafos.entries()) {
    if (parrafo.length < 40) errores.push(`el párrafo ${i + 1} es demasiado corto`);
    if (parrafo.length > 1400) errores.push(`el párrafo ${i + 1} es demasiado largo`);
    if (/^\s*[-*+]\s/m.test(parrafo)) errores.push(`el párrafo ${i + 1} parece una lista`);
  }

  const secciones = [
    ['que_cambia', 'Qué cambia para ti'],
    ['como_probarlo', 'Cómo probarlo'],
    ['para_quien', 'Para quién es'],
  ].map(([clave, nombre]) => ({
    clave,
    nombre,
    texto: quitarMarkdown(String(salida?.[clave] ?? '')).replace(/\s+/g, ' ').trim(),
  }));
  for (const seccion of secciones) {
    if (!seccion.texto) {
      errores.push(`falta la sección «${seccion.nombre}»`);
      continue;
    }
    if (seccion.texto.length < 60) errores.push(`la sección «${seccion.nombre}» es demasiado corta`);
    if (seccion.texto.length > 1400) errores.push(`la sección «${seccion.nombre}» es demasiado larga`);
    if (contarFrases(seccion.texto) < 2) errores.push(`la sección «${seccion.nombre}» necesita al menos dos frases`);
    if (/(?:https?:\/\/|www\.)/i.test(seccion.texto)) errores.push(`la sección «${seccion.nombre}» no puede llevar enlaces`);
  }

  const esRss = esSoloRss(candidato);
  const loQueNoSeSabe = esRss
    ? ''
    : quitarMarkdown(String(salida?.lo_que_no_se_sabe ?? '')).replace(/\s+/g, ' ').trim();
  if (loQueNoSeSabe) {
    if (loQueNoSeSabe.length < 60) errores.push('la sección «Lo que no se sabe todavía» es demasiado corta');
    if (loQueNoSeSabe.length > 1400) errores.push('la sección «Lo que no se sabe todavía» es demasiado larga');
    if (contarFrases(loQueNoSeSabe) < 2) {
      errores.push('la sección «Lo que no se sabe todavía» necesita al menos dos frases');
    }
    if (/(?:https?:\/\/|www\.)/i.test(loQueNoSeSabe)) {
      errores.push('la sección «Lo que no se sabe todavía» no puede llevar enlaces');
    }
  }

  // «Cómo encaja» es opcional: si no pasa las comprobaciones, se quita la
  // sección y la novedad sigue adelante (10 dic 2026).
  let comoEncaja = limpiarEncaje(salida?.como_encaja);
  if (comoEncaja) {
    const fallosEncaje = [...validarComoEncaja(comoEncaja, contextoTokenTapas)];
    if (comoEncaja.length < 60) fallosEncaje.push('demasiado corta');
    if (contarFrases(comoEncaja) < 2) fallosEncaje.push('necesita al menos dos frases');
    if (fallosEncaje.length > 0) comoEncaja = '';
    var encajeErrores = fallosEncaje;
  }
  const encajeFalta = Boolean(contextoTokenTapas && !contextoTokenTapas.vacio && !comoEncaja);

  const texto = [
    entradilla,
    parrafos.join('\n\n'),
    '## Qué cambia para ti',
    secciones[0].texto,
    '## Cómo probarlo',
    secciones[1].texto,
    ...(loQueNoSeSabe ? ['## Lo que no se sabe todavía', loQueNoSeSabe] : []),
    '## Para quién es',
    secciones[2].texto,
    ...(comoEncaja ? ['## Cómo encaja con lo que ya había', comoEncaja] : []),
  ]
    .filter((t) => t !== '')
    .join('\n\n');

  const completo = `${tituloBruto}\n${resumenBruto}\n${texto}`;
  if (esRss && RE_AFIRMA_NO_CONTADO.test(completo)) {
    errores.push(
      'con un extracto RSS no se puede afirmar que la compañía no ha explicado, contado o detallado algo; el anuncio completo puede decirlo',
    );
  }
  const motivoDeEstilo = motivoEstilo(completo);
  if (motivoDeEstilo) errores.push(motivoDeEstilo);

  const repeticion = repeticionInterna(texto);
  if (repeticion) {
    errores.push(`repite lo mismo para alargar (párrafos ${repeticion.primero} y ${repeticion.segundo})`);
  }

  if (texto.length < 350) errores.push('el texto es demasiado corto para una novedad');
  if (texto.length > 9000) errores.push('el texto es demasiado largo');
  const lugar = paisMencionado(completo);
  if (lugar) errores.push(`nombra un lugar («${lugar}»); la web es para todo el planeta: no se nombra ningún país, región ni ciudad. Si algo solo está en algunos sitios, di «no llega a todas partes»`);
  if (/(?:https?:\/\/|www\.)/i.test(completo)) errores.push('el texto no puede llevar enlaces');
  if (/!\[|<img\b/i.test(completo)) errores.push('el texto no puede llevar imágenes');
  if (/^#\s+|^###+\s+/m.test(completo)) errores.push('el texto no puede llevar títulos de markdown');

  const pagos = motivosDePago(completo);
  if (pagos.length > 0) {
    errores.push(
      `habla de dinero o planes (${pagos.slice(0, 3).map((p) => `«${p.texto}»`).join(', ')}); en la web no salen precios ni nombres de planes de pago`,
    );
  }
  const peligros = motivosPeligrosos(completo);
  if (peligros.length > 0) errores.push(`texto peligroso: ${peligros.join('; ')}`);

  const urls = [...new Set(candidato.urls ?? [])].map(claveURL);
  const citas = [];
  const vistas = new Set();
  for (const cita of Array.isArray(salida.citas) ? salida.citas : []) {
    const dato = limpiar(cita?.dato, 200);
    const fuente = typeof cita?.fuente === 'string' ? cita.fuente.trim() : '';
    const textoCita = typeof cita?.cita === 'string' ? cita.cita.replace(/\s+/g, ' ').trim() : '';

    if (!dato) {
      errores.push('hay una cita sin la explicación de qué dato respalda');
      continue;
    }
    if (!urls.includes(claveURL(fuente))) {
      errores.push(`la cita "${dato}" no usa una de las fuentes oficiales permitidas`);
      continue;
    }
    if (textoCita.length < 12 || textoCita.length > 300) {
      errores.push(`la cita "${dato}" no mide entre 12 y 300 caracteres`);
      continue;
    }
    if (/\.{3}|…/.test(textoCita)) {
      errores.push(`la cita "${dato}" lleva puntos suspensivos`);
      continue;
    }
    if (!citaValida(textoCita, candidato.textoFuente)) {
      errores.push(`la cita "${dato}" no aparece literalmente en el texto de la fuente`);
      continue;
    }
    const clave = normalizar(textoCita);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    citas.push({ dato, fuente, cita: textoCita });
  }

  if (citas.length === 0) errores.push('no hay ninguna cita válida');

  const textoCitas = citas.map((c) => c.cita).join('\n');
  const completoParaCifras = [
    tituloBruto,
    resumenBruto,
    entradilla,
    parrafos.join('\n\n'),
    secciones[0].texto,
    secciones[1].texto,
    loQueNoSeSabe,
    secciones[2].texto,
  ].join('\n');
  const numerosTexto = numeros(completoParaCifras);
  const numerosCitas = numeros(textoCitas);
  const faltanNumeros = [...numerosTexto].filter((n) => !numerosCitas.has(n));
  if (faltanNumeros.length > 0) {
    errores.push(`estas cifras del texto no están en las citas: ${faltanNumeros.slice(0, 8).join(', ')}`);
  }

  const textoParaNegaciones = [entradilla, parrafos.join('\n\n'), secciones[0].texto, secciones[1].texto, secciones[2].texto]
    .filter(Boolean)
    .join('\n');
  const negaciones = /\b(la única|el único|no hay otros|no hay otras|no se ha anunciado|ningún otro|ninguna otra|nada más)\b/i;
  if (negaciones.test(textoParaNegaciones) && !negaciones.test(textoCitas)) {
    errores.push('no puedes afirmar que no hay otros cambios si la fuente no lo dice');
  }

  if (hayCopias(texto, candidato.textoFuente, 8)) {
    errores.push('el texto copia un trozo de la fuente; hay que escribirlo con otras palabras');
  }
  if (hayCopias(resumenBruto, candidato.textoFuente, 6)) {
    errores.push('el resumen copia un trozo de la fuente');
  }
  if (
    candidato.titulo &&
    normalizarTexto(tituloBruto) === normalizarTexto(candidato.titulo)
  ) {
    errores.push('el título es igual que el de la fuente; hay que escribirlo con otras palabras');
  } else if (contarPalabras(tituloBruto) >= 5 && hayCopias(tituloBruto, candidato.textoFuente, 5)) {
    errores.push('el título copia un trozo de la fuente');
  }
  for (const cita of citas) {
    if (contarPalabras(cita.cita) >= 6 && normalizarTexto(texto).includes(normalizarTexto(cita.cita))) {
      errores.push('has metido una cita literal dentro del texto de la novedad');
      break;
    }
  }

  if (errores.length > 0) return { ok: false, errores };

  return {
    ok: true,
    titulo: tituloBruto,
    titulo_google: tituloGoogle,
    titulo_google_ok: Boolean(tituloGoogle),
    titulo_google_errores: tituloGoogleErrores,
    encaje_falta: encajeFalta,
    encaje_errores: encajeErrores ?? [],
    resumen: resumenBruto,
    tipo,
    entradilla,
    formatoReportaje: Boolean(entradilla),
    parrafos,
    texto,
    que_cambia: secciones[0].texto,
    como_probarlo: secciones[1].texto,
    lo_que_no_se_sabe: loQueNoSeSabe,
    para_quien: secciones[2].texto,
    como_encaja: comoEncaja,
    secciones: {
      que_cambia: secciones[0].texto,
      como_probarlo: secciones[1].texto,
      lo_que_no_se_sabe: loQueNoSeSabe,
      para_quien: secciones[2].texto,
      como_encaja: comoEncaja,
    },
    citas,
    comprobacion: {
      citas_verificadas: citas.length,
      cifras_en_citas: true,
      sin_pago: true,
      sin_copias: true,
      parrafos: parrafos.length,
      secciones_propias: true,
      formato_reportaje: Boolean(entradilla),
      repeticion_interna: false,
      como_encaja_contexto: Boolean(comoEncaja && !contextoTokenTapas?.vacio),
    },
  };
}

export async function redactarNovedad({
  candidato,
  hoy,
  maxIntentos = 2,
  contextoTokenTapas = null,
  permiteFormatoAntiguo = false,
}) {
  let feedback = [];
  let mejorSinGoogle = null;

  for (let intento = 1; intento <= maxIntentos; intento += 1) {
    let salida;
    try {
      const respuesta = await preguntarDeepSeek({
        sistema: SISTEMA_REDACTOR,
        usuario: construirUsuario(candidato, hoy, feedback, contextoTokenTapas),
        maxTokens: 3600,
      });
      salida = respuesta.json;
    } catch (error) {
      if (mejorSinGoogle) return mejorSinGoogle;
      return {
        ok: false,
        transitorio: true,
        motivo: `DeepSeek ha fallado: ${error.message}`,
      };
    }

    if (salida?.descartar) {
      return {
        ok: false,
        descartado: true,
        motivo: limpiar(salida.motivo, 300) ?? 'la IA ha preferido no escribir la novedad',
      };
    }

    const validado = validarSalida({ salida, candidato, hoy, contextoTokenTapas, permiteFormatoAntiguo });
    if (validado.ok) {
      if (validado.titulo_google_ok && !validado.encaje_falta) return validado;
      // El título para Google y «Cómo encaja» (si hay contexto) se piden una vez más; si no salen,
      // la novedad sigue adelante sin ellos. Se queda la mejor versión (la que trae «Cómo encaja»).
      if (!mejorSinGoogle || (mejorSinGoogle.encaje_falta && !validado.encaje_falta)) mejorSinGoogle = { ...validado };
      if (intento < maxIntentos) {
        feedback = [
          ...(validado.titulo_google_ok ? [] : [`falta o no vale el título para Google (${(validado.titulo_google_errores ?? ['no se ha dado']).join('; ')}). Devuelve la misma novedad con un «titulo_google» de 15 a 65 letras, claro, sin pago, planes, lugares, enlaces ni muletillas, y distinto del título de la fuente.`]),
          ...(validado.encaje_falta ? [`falta «como_encaja» y el CONTEXTO DE TOKENTAPAS trae datos${validado.encaje_errores?.length ? ` (lo que diste no valía: ${validado.encaje_errores.slice(0, 3).join('; ')})` : ''}. Escribe 2 o 3 frases que digan en qué puesto va esta IA en la tarea relacionada y qué se puede hacer gratis, usando solo los datos y los enlaces internos del contexto, copiados tal cual.`] : []),
        ];
        continue;
      }
      return mejorSinGoogle;
    }
    if (process.env.REDACTOR_DEBUG === '1') {
      console.log('  [debug] respuesta del Redactor:', JSON.stringify(salida, null, 2));
    }
    if (validado.descartado) {
      return {
        ok: false,
        descartado: true,
        motivo: (validado.errores ?? []).join('; ') || 'la noticia no encaja en ninguna categoría clara',
      };
    }
    feedback = validado.errores ?? [];
  }

  if (mejorSinGoogle) return mejorSinGoogle;
  return {
    ok: false,
    descartado: true,
    motivo: `no ha pasado la comprobación: ${feedback.slice(0, 4).join('; ')}`,
    errores: feedback,
  };
}

async function existe(ruta) {
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

export async function escribirBorrador({ candidato, resultado, hoy, dir, contextoTokenTapas = null }) {
  const baseInicial = `${hoy}-${slugificar(resultado.titulo)}`;
  let base = baseInicial;
  let n = 2;
  while (await existe(path.join(dir, `${base}.md`))) {
    base = `${baseInicial}-${n}`;
    n += 1;
  }

  const urls = [...new Set(candidato.urls ?? [])];
  const frontmatter = [
    '---',
    `titulo: ${JSON.stringify(resultado.titulo)}`,
    ...(resultado.titulo_google ? [`titulo_google: ${JSON.stringify(resultado.titulo_google)}`] : []),
    `fecha: ${JSON.stringify(hoy)}`,
    `resumen: ${JSON.stringify(resultado.resumen)}`,
    `ia: ${JSON.stringify(candidato.slug)}`,
    `tipo: ${JSON.stringify(resultado.tipo)}`,
    ...(resultado.formatoReportaje ? ['formato: "reportaje"'] : []),
    `fuentes: [${urls.map((u) => JSON.stringify(u)).join(', ')}]`,
    '---',
    '',
    resultado.texto,
    '',
  ].join('\n');

  const verificacion = [];
  if (candidato.origen === 'rss' && candidato.feed) {
    verificacion.push({ tipo: 'rss', url: candidato.feed, enlace: urls[0] ?? null });
  } else if (candidato.origen === 'github' && candidato.api) {
    verificacion.push({ tipo: 'github', url: candidato.api, enlace: urls[0] ?? null });
  } else {
    verificacion.push({ tipo: 'web', url: urls[0] ?? null, enlace: urls[0] ?? null });
  }
  for (const extra of Array.isArray(candidato.fuentesAyuda) ? candidato.fuentesAyuda : []) {
    if (!extra?.url) continue;
    verificacion.push({ tipo: 'web', url: extra.url, enlace: extra.url });
  }

  const citasJson = {
    titulo: resultado.titulo,
    fecha: hoy,
    ia: candidato.slug,
    tipo: resultado.tipo,
    fuentes: urls,
    origen: candidato.origen,
    fuentes_verificacion: verificacion,
    citas: resultado.citas,
    comprobacion: resultado.comprobacion,
    contexto_tokentapas: contextoTokenTapas ?? null,
    datos_comprobados: candidato.datos ?? null,
  };

  const rutaMd = path.join(dir, `${base}.md`);
  const rutaJson = path.join(dir, `${base}.json`);
  await mkdir(dir, { recursive: true });
  await writeFile(rutaMd, frontmatter, 'utf8');
  await writeFile(rutaJson, `${JSON.stringify(citasJson, null, 2)}\n`, 'utf8');

  return { archivo: `${base}.md`, archivoCitas: `${base}.json`, rutaMd, rutaJson, citasJson };
}
