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

export const SISTEMA_REDACTOR = `Eres el Redactor de TokenTapas, una web que cuenta en castellano sencillo lo que cuestan las IAs y sus novedades. Escribes para gente que no sabe de tecnología.

TU TRABAJO
- Escribe UNA novedad sobre una IA usando solo los DATOS y el TEXTO DE LA FUENTE que te doy.
- 3-6 párrafos cortos, de 2 a 4 frases cada uno. Nada de listas, títulos, enlaces ni imágenes dentro del texto.
- Usa tus propias palabras. No copies frases de la fuente.
- Céntrate en el cambio. No expliques para qué sirve la IA ni qué funciones tiene, salvo que aparezcan en las citas.
- Evita la jerga técnica. Si necesitas una sigla o un término técnico (GPU, VPC, API, latencia, parámetros), explícalo en pocas palabras o usa una expresión sencilla. No uses siglas sin explicarlas.
- No afirmes que no ha pasado algo ("no hay otros cambios", "no se ha anunciado nada más") si no aparece en la fuente.
- No uses la palabra "España".
- No inventes nada: ni cifras, ni fechas, ni nombres de planes, ni funciones, ni condiciones. Si un dato no está en los DATOS o en el TEXTO DE LA FUENTE, no lo escribas.
- Los precios se escriben tal cual, con su moneda (por ejemplo, "20 USD", "18 €" o "9,99 £"). No conviertas monedas ni sumes impuestos. Escribe los precios con cifras, no con letras.
- No calcules nada. No escribas diferencias ("2 €"), porcentajes ("10 %") ni totales que no aparezcan literalmente en las citas. Si un precio pasa de 18 € a 20 €, di solo los dos precios; no la diferencia.
- No uses cifras que no sean datos de la fuente (por ejemplo, no escribas "las 10 IAs" ni "3 cosas").
- Si no hay información suficiente para una novedad honesta, responde {"descartar": true, "motivo": "..."}.

CITAS
- Devuelve una lista de citas literales de la fuente que respalden cada dato importante (precio, plan, fecha, oferta, cambio de privacidad, nombre del modelo...).
- Cada cita debe ser un trozo EXACTO del TEXTO DE LA FUENTE que te doy, copiado palabra por palabra, de 12 a 240 caracteres, sin puntos suspensivos.
- No pongas las citas dentro del texto de la novedad. Van solo en el JSON.
- Cada cifra, fecha y nombre de plan que aparezca en el título, el resumen o el texto debe estar respaldado por alguna cita.
- Si no puedes citar un dato, no lo escribas.
- En "dato" explica en pocas palabras qué respalda la cita. Si la cita no menciona el nombre del plan, escribe el nombre del plan en "dato".

FORMATO DE RESPUESTA (solo JSON, sin markdown)
{
  "titulo": "Título corto y claro, sin exagerar",
  "resumen": "Una o dos frases para la portada.",
  "tipo": "sube-precio|baja-precio|cambio-planes|oferta|gratis|funcion-nueva|modelo-nuevo|privacidad|otra",
  "parrafos": ["Párrafo 1", "Párrafo 2", "Párrafo 3"],
  "citas": [
    {"dato": "Qué dato respalda", "fuente": "https://...", "cita": "texto literal"}
  ]
}`;

export function construirUsuario(candidato, hoy, feedback = []) {
  const urls = [...new Set(candidato.urls ?? [])];
  const texto = String(candidato.textoFuente ?? '').slice(0, 16000);
  const contexto = String(candidato.contexto ?? '').slice(0, 3000);
  const datos = JSON.stringify(candidato.datos ?? {}, null, 2).slice(0, 5000);

  const partes = [
    `IA: ${candidato.nombre} (${candidato.empresa})`,
    `Fecha de hoy: ${hoy}`,
    `Tipo sugerido: ${candidato.tipo}`,
    `Origen: ${candidato.origen === 'robot' ? 'cambio detectado por los robots en la ficha' : candidato.origen === 'github' ? 'lanzamiento oficial en GitHub' : candidato.origen === 'rss' ? 'RSS/Atom oficial de la compañía' : 'fuente oficial'}`,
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

function parrafosDe(salida) {
  let lista = [];
  if (Array.isArray(salida?.parrafos)) lista = salida.parrafos;
  else if (typeof salida?.parrafos === 'string') lista = salida.parrafos.split(/\n{2,}/);
  else if (typeof salida?.texto === 'string') lista = salida.texto.split(/\n{2,}/);
  return lista.map(limpiarParrafo).filter(Boolean);
}

const TOKENS_MONEDA = [
  ['CAD', /(?:CA\s?\$|\bCAD\b)/gi],
  ['AUD', /(?:A\s?\$|\bAUD\b)/gi],
  ['MXN', /(?:MX\s?\$|\bMXN\b)/gi],
  ['BRL', /(?:R\s?\$|\bBRL\b)/gi],
  ['ARS', /\bARS\b/gi],
  ['CLP', /\bCLP\b/gi],
  ['COP', /\bCOP\b/gi],
  ['PEN', /(?:S\/\.?|\bPEN\b)/gi],
  ['USD', /(?:\bUSD\b|\bUS\s?\$|\bd[oó]lar(?:es)?\b|\bdollars?\b|(?<![A-Za-z])\$)/gi],
  ['EUR', /(?:\bEUR\b|€|\beuros?\b)/gi],
  ['GBP', /(?:\bGBP\b|£|\bpounds?\b|\blibras?\b)/gi],
  ['JPY', /(?:\bJPY\b|¥|\byen\b)/gi],
  ['CNY', /(?:\bCNY\b|\bRMB\b|\byuan\b)/gi],
  ['INR', /(?:\bINR\b|₹|\brupees?\b)/gi],
  ['CHF', /(?:\bCHF\b|\bfrancos?\b)/gi],
  ['SEK', /\bSEK\b/gi],
  ['NOK', /\bNOK\b/gi],
  ['DKK', /\bDKK\b/gi],
];

function monedas(texto) {
  const set = new Set();
  for (const [code, re] of TOKENS_MONEDA) {
    re.lastIndex = 0;
    if (re.test(String(texto ?? ''))) set.add(code);
  }
  return set;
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

function nombresDePlanes(candidato) {
  const nombres = new Set();
  const datos = candidato?.datos ?? {};
  for (const cambio of Array.isArray(datos.cambios) ? datos.cambios : []) {
    if (cambio?.plan) nombres.add(cambio.plan);
  }
  for (const plan of Array.isArray(datos.anadidos) ? datos.anadidos : []) {
    if (plan?.plan) nombres.add(plan.plan);
  }
  for (const plan of Array.isArray(datos.quitados) ? datos.quitados : []) {
    if (plan?.plan) nombres.add(plan.plan);
  }
  return [...nombres];
}

export function validarSalida({ salida, candidato, hoy }) {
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

  if (tituloBruto.length < 12) errores.push('el título es demasiado corto');
  if (tituloBruto.length > 120) errores.push('el título tiene más de 120 caracteres');
  if (resumenBruto.length < 20) errores.push('el resumen es demasiado corto');
  if (resumenBruto.length > 300) errores.push('el resumen tiene más de 300 caracteres');
  if (!esTipoValido(tipo)) errores.push(`el tipo "${tipo}" no es uno de los 9 permitidos`);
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

  const parrafos = parrafosDe(salida);
  if (parrafos.length < 3) errores.push(`hay ${parrafos.length} párrafos; hacen falta entre 3 y 6`);
  if (parrafos.length > 6) errores.push(`hay ${parrafos.length} párrafos; hacen falta entre 3 y 6`);
  for (const [i, parrafo] of parrafos.entries()) {
    if (parrafo.length < 40) errores.push(`el párrafo ${i + 1} es demasiado corto`);
    if (parrafo.length > 900) errores.push(`el párrafo ${i + 1} es demasiado largo`);
    if (/^\s*[-*+]\s/m.test(parrafo)) errores.push(`el párrafo ${i + 1} parece una lista`);
  }

  const texto = parrafos.join('\n\n');
  const completo = `${tituloBruto}\n${resumenBruto}\n${texto}`;

  if (texto.length < 350) errores.push('el texto es demasiado corto para una novedad');
  if (texto.length > 5000) errores.push('el texto es demasiado largo');
  if (/\bEspaña\b/i.test(completo)) errores.push('no se puede usar la palabra "España"');
  if (/(?:https?:\/\/|www\.)/i.test(completo)) errores.push('el texto no puede llevar enlaces');
  if (/!\[|<img\b/i.test(completo)) errores.push('el texto no puede llevar imágenes');
  if (/^\s*#{1,6}\s/m.test(completo)) errores.push('el texto no puede llevar títulos de markdown');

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
  const numerosTexto = numeros(completo);
  const numerosCitas = numeros(textoCitas);
  const faltanNumeros = [...numerosTexto].filter((n) => !numerosCitas.has(n));
  if (faltanNumeros.length > 0) {
    errores.push(`estas cifras del texto no están en las citas: ${faltanNumeros.slice(0, 8).join(', ')}`);
  }

  const monedasTexto = monedas(completo);
  const monedasCitas = monedas(textoCitas);
  const faltanMonedas = [...monedasTexto].filter((m) => !monedasCitas.has(m));
  if (faltanMonedas.length > 0) {
    errores.push(`estas monedas del texto no están en las citas: ${faltanMonedas.join(', ')}`);
  }
  if (
    /\b(precio|precios|cuesta|cuestan|plan|planes|suscripción|suscripcion|mensual|al mes)\b/i.test(completo) &&
    monedasTexto.size === 0 &&
    monedasCitas.size > 0
  ) {
    errores.push('se habla de precios o planes, pero falta la moneda');
  }

  const negaciones = /\b(la única|el único|no hay otros|no hay otras|no se ha anunciado|ningún otro|ninguna otra|nada más)\b/i;
  if (negaciones.test(texto) && !negaciones.test(textoCitas)) {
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

  for (const plan of nombresDePlanes(candidato)) {
    if (!normalizarTexto(completo).includes(normalizarTexto(plan))) continue;
    const respaldado = citas.some((c) => {
      const juntas = normalizarTexto(`${c.dato} ${c.cita}`);
      return juntas.includes(normalizarTexto(plan));
    });
    if (!respaldado) errores.push(`el plan "${plan}" aparece en el texto, pero ninguna cita lo respalda`);
  }

  if (errores.length > 0) return { ok: false, errores };

  return {
    ok: true,
    titulo: tituloBruto,
    resumen: resumenBruto,
    tipo,
    parrafos,
    texto,
    citas,
    comprobacion: {
      citas_verificadas: citas.length,
      cifras_en_citas: true,
      monedas_en_citas: true,
      sin_copias: true,
      parrafos: parrafos.length,
    },
  };
}

export async function redactarNovedad({ candidato, hoy, maxIntentos = 2 }) {
  let feedback = [];

  for (let intento = 1; intento <= maxIntentos; intento += 1) {
    let salida;
    try {
      const respuesta = await preguntarDeepSeek({
        sistema: SISTEMA_REDACTOR,
        usuario: construirUsuario(candidato, hoy, feedback),
        maxTokens: 2600,
      });
      salida = respuesta.json;
    } catch (error) {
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

    const validado = validarSalida({ salida, candidato, hoy });
    if (validado.ok) return validado;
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

export async function escribirBorrador({ candidato, resultado, hoy, dir }) {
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
    `fecha: ${JSON.stringify(hoy)}`,
    `resumen: ${JSON.stringify(resultado.resumen)}`,
    `ia: ${JSON.stringify(candidato.slug)}`,
    `tipo: ${JSON.stringify(resultado.tipo)}`,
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
    datos_comprobados: candidato.datos ?? null,
  };

  const rutaMd = path.join(dir, `${base}.md`);
  const rutaJson = path.join(dir, `${base}.json`);
  await mkdir(dir, { recursive: true });
  await writeFile(rutaMd, frontmatter, 'utf8');
  await writeFile(rutaJson, `${JSON.stringify(citasJson, null, 2)}\n`, 'utf8');

  return { archivo: `${base}.md`, archivoCitas: `${base}.json`, rutaMd, rutaJson, citasJson };
}
