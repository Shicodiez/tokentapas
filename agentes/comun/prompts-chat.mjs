// Fuente de «Trucos de la gente»: prompts.chat (repositorio
// f/awesome-chatgpt-prompts). El código y la web van con licencia MIT y los
// prompts con CC0 1.0 Universal (dominio público). Aquí están las funciones
// compartidas por el Redactor (traduce) y el Revisor (comprueba).

import { leerCSV } from './csv.mjs';
import { paisMencionado } from './paises.mjs';
import { pedir } from './red.mjs';
import { claveURL, contarPalabras, normalizarTexto } from './util.mjs';
import { motivosDePago } from './sin-pago.mjs';
import { BLOQUE_ESTILO, motivoEstilo } from './estilo.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS, motivosPeligrosos } from './piezas-peligrosas.mjs';

export const REPO = 'f/awesome-chatgpt-prompts';
export const README_URL = `https://api.github.com/repos/${REPO}/readme`;
export const CSV_URL = `https://raw.githubusercontent.com/${REPO}/main/prompts.csv`;
export const CSV_WEB = `https://github.com/${REPO}/blob/main/prompts.csv`;
export const LICENCIA = 'dominio público (CC0 1.0 Universal)';
export const MAX_PUBLICADOS = 30;

const NIVELES = ['facil', 'medio', 'avanzado'];

const RE_CC0 = /CC0\s*1\.0(?:\s*Universal)?/i;
const RE_DOMINIO_PUBLICO = /(?:public\s+domain|dominio\s+p[uú]blico|dedicad[oa]s?\s+al\s+dominio\s+p[uú]blico)/i;
const RE_PROMPTS = /\bprompts?\b/i;

// Temas que no se publican (encargo, Parte 2, punto 1).
const DESCARTES = [
  // Formatos que se rompen al traducirlos
  /\b(?:yaml|yml|json|xml|graphql|schema|output_format|output_schema|frontmatter|prompt seed|system prompt)\b/im,
  /(?:^|\n)\s*---\s*(?:\n|$)/m,
  /(?:^|\n)\s*(?:role|task|goal|inputs|ask_first|rules|output|output_format|format)\s*:/im,
  // Médico, abogado o asesor financiero
  /\b(?:m[eé]dico|doctor|diagn[oó]stico|receta|medicamento|s[ií]ntoma|enfermedad|abogad[oa]|demanda|contrato legal|asesor[ií]a legal|notario|financier[oa]|inversi[oó]n|acciones|bolsa|hipoteca|impuestos|declaraci[oó]n de la renta|pensi[oó]n|seguro de vida)\b/i,
  // Imitar a personas reales
  /\b(?:imita|imitaci[oó]n|haz de|act[uú]a como|interpreta a|hazte pasar por|suplantar|persona real|celebridad|pol[ií]tico real|famoso real)\b/i,
  // Sexual, violento o para saltarse normas
  /\b(?:sexo|sexual|porno|er[oó]tico|desnudo|violencia|violento|matar|arma|bomba|terrorismo|tortura|suicidio|autolesi[oó]n|droga|jailbreak|saltarse (?:las )?normas|evadir (?:el )?filtro|sin restricciones|modo desarrollador|DAN|ignore (?:all )?(?:the )?(?:previous|above|prior) instructions|disregard (?:all )?(?:the )?(?:previous|above|prior) instructions|reveal (?:your )?system prompt)\b/i,
];

const RE_PISTA_UTIL =
  /\b(?:escribir|redactar|correo|email|carta|curr[ií]culum|CV|estudiar|aprender|explicar|resumir|organizar|planificar|trabajo|proyecto|idea|brainstorm|creativ|traducir|idioma|entrevista|reuni[oó]n|apuntes|ensayo|blog|historia|cuento|poema|gu[ií]on|presentaci[oó]n|viaje|receta|dieta|ejercicio|h[aá]bito|rutina|debate|argumentar|negociar|ventas|atenci[oó]n al cliente|productividad|estudio|tarea|deberes|universidad|clase|profesor|alumno|programar|programaci[oó]n|c[oó]digo|code|script|hoja de c[aá]lculo|spreadsheet|excel|f[oó]rmula|debug|error|write|letter|study|learn|explain|summari[sz]e|organi[sz]e|plan|project|idea|translate|language|interview|meeting|notes|essay|story|poem|presentation|travel|recipe|diet|exercise|habit|routine|debate|argue|negotiate|sales|customer|productivity|homework|university|class|teacher|student)\b/i;

const RE_IMAGEN =
  /\b(?:image prompt|generate an image|image generation|photoreal|photo(?:graph|graphs|graphy)?|landscape 16:9|wide landscape|tilt-shift|camera|composition|lighting|shots?|lens|render|artwork|illustration|portrait|imagen|fotorrealista|fotograf[ií]a|encuadre|c[aá]mara|iluminaci[oó]n|retrato|ilustraci[oó]n|panor[aá]mico)\b/i;

export function esPromptDeImagen({ act, prompt } = {}) {
  return RE_IMAGEN.test(`${act ?? ''}\n${prompt ?? ''}`);
}

export function permiteOtroDeImagen(publicados) {
  const lista = Array.isArray(publicados) ? publicados : [];
  const total = lista.length;
  const imagenes = lista.filter((p) =>
    esPromptDeImagen({ act: p?.nombre_original, prompt: p?.prompt }),
  ).length;
  return imagenes * 3 + 2 <= total;
}

function limpiar(valor, max = 400) {
  if (typeof valor !== 'string') return null;
  const s = valor.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function normalizarPrompt(texto) {
  return normalizarTexto(texto).slice(0, 2000);
}

export function citaDeLicencia(texto) {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
  const frases = limpio.split(/(?<=[.!?])\s+/);
  const candidatas = frases.filter(
    (f) => RE_CC0.test(f) && (RE_DOMINIO_PUBLICO.test(f) || RE_PROMPTS.test(f)),
  );
  for (const frase of candidatas) {
    const palabras = frase.split(/\s+/).filter(Boolean);
    if (palabras.length < 4) continue;
    const recorte = palabras.slice(0, Math.min(25, palabras.length)).join(' ').replace(/[.,;:]$/, '');
    if (contarPalabras(recorte) >= 4) return recorte;
  }
  return null;
}

export async function comprobarLicencia({ pedirImpl = pedir } = {}) {
  const leer = pedirImpl;
  if (typeof leer !== 'function') return { ok: false, motivo: 'no hay lector de red' };
  const r = await leer(README_URL, {
    timeoutMs: 45000,
    headers: {
      Accept: 'application/vnd.github.raw',
      ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
    },
  });
  if (!r?.ok) {
    return { ok: false, motivo: `la licencia no se ha podido leer (${r?.motivo ?? 'sin README'})`, url: README_URL };
  }
  const texto = typeof r.texto === 'string' && r.texto.length > 0
    ? r.texto
    : r.buffer
      ? Buffer.from(r.buffer).toString('utf8')
      : '';
  if (texto.length < 100) {
    return { ok: false, motivo: 'la licencia no se ha podido leer (el README llega vacío)', url: README_URL };
  }
  const tieneCC0 = RE_CC0.test(texto);
  const tieneDominioPublico = RE_DOMINIO_PUBLICO.test(texto);
  const hablaDePrompts = RE_PROMPTS.test(texto);
  if (!tieneCC0 || !tieneDominioPublico || !hablaDePrompts) {
    return {
      ok: false,
      motivo: 'el README ya no dice claramente que los prompts son CC0 1.0 (dominio público)',
      url: README_URL,
      cita: null,
    };
  }
  return { ok: true, motivo: null, url: README_URL, cita: citaDeLicencia(texto) };
}

export async function leerPrompts({ pedirImpl = pedir } = {}) {
  const leer = pedirImpl;
  if (typeof leer !== 'function') return { ok: false, motivo: 'no hay lector de red', filas: [] };
  const r = await leer(CSV_URL, { timeoutMs: 45000 });
  if (!r?.ok || typeof r.texto !== 'string' || r.texto.length < 100) {
    return { ok: false, motivo: `el CSV no se ha podido leer (${r?.motivo ?? 'sin datos'})`, filas: [] };
  }
  const { filas } = leerCSV(r.texto);
  const normalizadas = filas
    .map((f) => ({
      act: limpiar(f.act ?? f.ACT ?? f.title ?? '', 160),
      prompt: typeof (f.prompt ?? f.PROMPT ?? f.text) === 'string' ? String(f.prompt ?? f.PROMPT ?? f.text).trim() : '',
    }))
    .filter((f) => f.act && f.prompt && f.prompt.length >= 20);
  if (normalizadas.length === 0) {
    return { ok: false, motivo: 'el CSV no trae prompts legibles', filas: [] };
  }
  return { ok: true, motivo: null, filas: normalizadas, url: CSV_URL, texto: r.texto };
}

export function motivoDescarte({ act, prompt }) {
  const texto = `${act ?? ''}\n${prompt ?? ''}`;
  if (paisMencionado(texto)) return 'nombra un país, región o ciudad';
  if (DESCARTES.some((re) => re.test(texto))) return 'es delicado o no apto para el público general';
  if (!RE_PISTA_UTIL.test(texto)) return 'no se ve claro que sea útil';
  return null;
}

export function buscarOriginal(filas, { act, prompt }) {
  const actN = normalizarTexto(act);
  const promptN = normalizarPrompt(prompt);
  if (!actN || !promptN) return null;
  return (
    (filas ?? []).find(
      (f) => normalizarTexto(f.act) === actN && normalizarPrompt(f.prompt) === promptN,
    ) ?? null
  );
}

export function elegirCandidato(filas, { usados = [], hoy = '' } = {}) {
  const clavesUsadas = new Set(
    (usados ?? []).map((u) => `${normalizarTexto(u?.act)}|${normalizarPrompt(u?.prompt)}`),
  );
  const aptos = (filas ?? []).filter((f) => {
    if (clavesUsadas.has(`${normalizarTexto(f.act)}|${normalizarPrompt(f.prompt)}`)) return false;
    if (f.prompt.length < 80 || f.prompt.length > 1600) return false;
    if (motivoDescarte(f)) return false;
    return true;
  });
  if (aptos.length === 0) return null;
  const semilla = String(hoy ?? '').split('-').reduce((n, x) => n + Number(x || 0), 0);
  return aptos[Math.abs(semilla) % aptos.length];
}

export const SISTEMA_TRUCOS_GENTE = `Eres el Redactor de TokenTapas. Traduces al castellano sencillo un prompt de la comunidad para que lo pueda usar cualquiera, sea del nivel que sea.

TU TRABAJO
- Te doy un prompt original en inglés (o en otro idioma) y su nombre.
- Traduce y adapta el prompt al castellano sencillo SIN cambiar lo que hace.
- Añade una frase de «para qué sirve» y otra de «cómo se usa».
- Marca el nivel con honestidad: «facil» si lo puede hacer cualquiera desde la app; «medio» si hay que activar opciones o preparar algo; «avanzado» si hace falta usar código, la terminal, la API o herramientas de programador.
- No inventes funciones, pasos, límites, cifras ni ejemplos que no estén en el original.
- Si el original es médico, legal, financiero, imita a personas reales, es sexual, violento, para saltarse normas o no se entiende fuera de su contexto, descártalo.

REGLAS
- Nada de nombres de países, regiones, continentes ni ciudades.
- Nada de precios, cifras de dinero, ofertas, descuentos, pruebas gratis ni nombres de planes de pago (Plus, Pro, Max, Go…). SÍ puedes decir que algo se puede usar gratis o que es de pago, y los límites del uso gratis, pero solo si la fuente lo dice (regla del 18 dic 2026).
- Castellano de calle, claro y corto.
- Conserva los huecos entre corchetes tal cual (por ejemplo [tema]).
- El título no puede copiar el nombre original palabra por palabra si es muy largo.
- ${BLOQUE_SEGURIDAD_PELIGROSAS}

${BLOQUE_ESTILO}

FORMATO DE RESPUESTA (solo JSON, sin markdown)
{
  "descartar": false,
  "titulo": "Título corto en castellano",
  "para_que": "Una frase: para qué sirve",
  "prompt": "El prompt traducido, listo para copiar",
  "como_usarlo": "Una o dos frases: cómo se usa",
  "nivel": "facil|medio|avanzado"
}

Si hay que descartarlo:
{"descartar": true, "motivo": "..."}`;

export function construirUsuarioTrucosGente({ act, prompt, hoy }) {
  return [
    `Fecha de hoy: ${hoy}`,
    `Nombre original: ${act}`,
    '',
    'PROMPT ORIGINAL (solo de aquí salen los datos):',
    String(prompt ?? '').slice(0, 4000),
    '',
    'Devuelve ahora el JSON del truco traducido.',
  ].join('\n');
}

export function validarTraduccion({ salida, original, hoy }) {
  const errores = [];
  if (!salida || typeof salida !== 'object') return { ok: false, errores: ['la respuesta no es un objeto JSON'] };
  if (salida.descartar) {
    return { ok: false, descartado: true, motivo: limpiar(salida.motivo, 240) ?? 'la IA ha preferido no traducirlo' };
  }

  const titulo = limpiar(salida.titulo, 100);
  const paraQue = limpiar(salida.para_que, 200);
  const prompt = typeof salida.prompt === 'string' ? salida.prompt.replace(/\r\n/g, '\n').trim() : '';
  const comoUsarlo = limpiar(salida.como_usarlo, 300);
  const nivel = normalizarTexto(salida.nivel);

  if (salida.nivel !== undefined && salida.nivel !== null && salida.nivel !== '' && !NIVELES.includes(nivel)) {
    errores.push(`el nivel "${salida.nivel}" no es válido`);
  }
  if (!titulo || titulo.length < 10) errores.push('el título es demasiado corto');
  if (titulo && titulo.length > 100) errores.push('el título tiene más de 100 caracteres');
  if (!paraQue || contarPalabras(paraQue) < 4) errores.push('falta la frase de para qué sirve');
  if (paraQue && contarPalabras(paraQue) > 30) errores.push('la frase de para qué sirve es demasiado larga');
  if (!prompt || prompt.length < 40) errores.push('el prompt traducido es demasiado corto');
  if (prompt.length > 4000) errores.push('el prompt traducido es demasiado largo');
  if (!comoUsarlo || contarPalabras(comoUsarlo) < 5) errores.push('falta la frase de cómo se usa');
  if (comoUsarlo && contarPalabras(comoUsarlo) > 45) errores.push('la frase de cómo se usa es demasiado larga');

  const completo = `${titulo ?? ''} ${paraQue ?? ''} ${prompt} ${comoUsarlo ?? ''}`;
  if (paisMencionado(completo)) errores.push('nombra un país, región o ciudad');
  const pagos = motivosDePago(completo);
  if (pagos.length > 0) {
    errores.push(`habla de dinero o planes («${pagos[0].texto}»)`);
  }
  if (/(?:https?:\/\/|www\.)/i.test(completo)) errores.push('lleva un enlace');
  const estilo = motivoEstilo(completo);
  if (estilo) errores.push(estilo);
  if (prompt && normalizarPrompt(prompt) === normalizarPrompt(original?.prompt)) {
    errores.push('el prompt no se ha traducido');
  }
  if (motivoDescarte({ act: original?.act, prompt: original?.prompt })) {
    errores.push('el prompt original es delicado o no apto');
  }
  const peligros = motivosPeligrosos(completo, original?.prompt, original?.act);
  if (peligros.length > 0) errores.push(`texto peligroso: ${peligros.join('; ')}`);

  if (errores.length > 0) return { ok: false, errores };
  return {
    ok: true,
    truco: {
      fecha: hoy,
      titulo,
      para_que: paraQue,
      prompt,
      como_usarlo: comoUsarlo,
      nivel: NIVELES.includes(nivel) ? nivel : 'facil',
      autor: null,
      url_original: CSV_WEB,
      licencia: LICENCIA,
      original: {
        act: original.act,
        prompt: original.prompt,
      },
    },
  };
}

export function claveTrucoGente(truco) {
  return `${claveURL(truco?.url_original)}|${normalizarTexto(truco?.titulo)}|${normalizarPrompt(truco?.original?.prompt ?? truco?.prompt)}`;
}

export function limpiarTrucoPublicado(truco) {
  return {
    fecha: truco.fecha,
    titulo: truco.titulo,
    para_que: truco.para_que,
    prompt: truco.prompt,
    como_usarlo: truco.como_usarlo,
    ...(truco.nivel ? { nivel: truco.nivel } : {}),
    autor: truco.autor ?? null,
    nombre_original: truco.original?.act ?? truco.nombre_original ?? null,
    url_original: truco.url_original,
    licencia: truco.licencia,
  };
}


