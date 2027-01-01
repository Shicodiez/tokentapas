// Filtro de calidad para Google (9 dic 2026).
// Una pieza solo se indexa si cumple TODO:
//   1. La fuente está comprobada por el Revisor.
//   2. No repite otro producto en 14 días y no se parece más de un 40 % a otra pieza.
//   3. Aporta algo propio (campos con contenido real, sin copias ni relleno).
//   4. Llega a la extensión mínima.
//   5. La segunda opinión de DeepSeek no ha dicho que no aporta nada.
// Devuelve { indexar, motivos }. Los motivos van en castellano sencillo.

import { contarPalabras, diasEntre, normalizarTexto } from './util.mjs';
import { quitarMarkdown } from '../redactor/lib/comun.mjs';
import { productoDeTexto } from '../redactor/lib/repetidas.mjs';
import { separarActualizaciones } from './actualizaciones-texto.mjs';
import { motivoEstilo, muletillasEn } from './estilo.mjs';

export const VENTANA_CALIDAD_DIAS = 14;
export const SIMILITUD_MAXIMA = 0.4;

const MIN_PALABRAS = {
  novedad: 220,
  truco: 180,
  'truco-gente': 120,
  montaje: 60,
  complemento: 50,
};

const CAMPOS_PROPIOS = {
  novedad: [
    ['que_cambia', 'qué cambia para ti'],
    ['como_probarlo', 'cómo probarlo'],
    ['para_quien', 'para quién es'],
  ],
  truco: [['para_que_te_sirve', 'para qué te sirve']],
  'truco-gente': [
    ['para_que', 'para qué sirve'],
    ['como_usarlo', 'cómo usarlo'],
  ],
  montaje: [
    ['que_es', 'qué es'],
    ['por_que_mola', 'por qué mola'],
    ['idea_para_ti', 'idea para ti'],
  ],
  complemento: [
    ['que_hace', 'qué hace'],
    ['para_quien', 'para quién es'],
    ['ojo', 'ojo'],
  ],
};

const MIN_FRASES = {
  novedad: 2,
  truco: 2,
  'truco-gente': 1,
  montaje: 1,
  complemento: 1,
};

function textoDe(valor) {
  if (Array.isArray(valor)) return valor.filter((v) => typeof v === 'string').join('. ');
  return typeof valor === 'string' ? valor : '';
}

export function contarFrases(texto) {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!limpio) return 0;
  const trozos = limpio.split(/[.!?]+(?:["'”’»)]*)\s+/).map((t) => t.trim()).filter(Boolean);
  return Math.max(1, trozos.length);
}

export function seccionesDeNovedad(cuerpo) {
  const { cuerpo: sinActualizaciones } = separarActualizaciones(cuerpo);
  const lineas = String(sinActualizaciones ?? '').split(/\r?\n/);
  const secciones = {};
  let actual = null;
  let buffer = [];
  const cerrar = () => {
    if (actual) secciones[actual] = buffer.join('\n').trim();
    buffer = [];
  };
  for (const linea of lineas) {
    const m = linea.match(/^##\s+(.+?)\s*$/);
    if (m) {
      cerrar();
      const nombre = normalizarTexto(m[1]);
      if (nombre === 'que cambia para ti') actual = 'que_cambia';
      else if (nombre === 'como probarlo') actual = 'como_probarlo';
      else if (nombre === 'lo que no se sabe todavia') actual = 'lo_que_no_se_sabe';
      else if (nombre === 'para quien es') actual = 'para_quien';
      else if (nombre === 'como encaja con lo que ya habia') actual = 'como_encaja';
      else actual = `desconocida:${m[1]}`;
    } else if (actual) {
      buffer.push(linea);
    }
  }
  cerrar();
  return secciones;
}

export function textoVisibleNovedad(pieza) {
  const cuerpo = String(pieza?.texto ?? pieza?.cuerpo ?? '');
  const tieneSeccionesEnCuerpo = /^##\s+Qu[eé] cambia para ti/m.test(cuerpo);
  if (tieneSeccionesEnCuerpo) return cuerpo;
  const secciones = pieza?.secciones && typeof pieza.secciones === 'object' ? pieza.secciones : {};
  const partes = [cuerpo];
  for (const [clave] of CAMPOS_PROPIOS.novedad) {
    partes.push(textoDe(pieza?.[clave] ?? secciones?.[clave]));
  }
  return partes.filter(Boolean).join('\n\n');
}

function palabrasDeGrupo(texto, largo = 5) {
  const palabras = normalizarTexto(quitarMarkdown(texto)).split(' ').filter(Boolean);
  const grupos = [];
  for (let i = 0; i + largo <= palabras.length; i += 1) grupos.push(palabras.slice(i, i + largo).join(' '));
  return grupos;
}

export function parecidoCon(texto, otro, largo = 5) {
  const a = palabrasDeGrupo(texto, largo);
  const b = new Set(palabrasDeGrupo(otro, largo));
  if (a.length === 0) return 0;
  let repetidos = 0;
  for (const grupo of a) if (b.has(grupo)) repetidos += 1;
  return repetidos / a.length;
}

// Control de repetición interna (9 dic 2026): un reportaje no puede alargarse
// diciendo lo mismo con otras palabras. Compara los párrafos de la propia pieza
// por grupos de 5 palabras y avisa si dos se parecen demasiado.
export function parrafosDePieza(texto) {
  return String(texto ?? '')
    .split(/\n{2,}/)
    .map((p) => quitarMarkdown(p).replace(/\s+/g, ' ').trim())
    .filter((p) => contarPalabras(p) >= 15);
}

export function repeticionInterna(texto, { largo = 5, umbral = 0.5 } = {}) {
  const parrafos = parrafosDePieza(texto);
  for (let i = 0; i < parrafos.length; i += 1) {
    for (let j = i + 1; j < parrafos.length; j += 1) {
      const ratio = parecidoCon(parrafos[i], parrafos[j], largo);
      if (ratio >= umbral) return { primero: i + 1, segundo: j + 1, ratio: Number(ratio.toFixed(2)) };
    }
  }
  return null;
}

// Enlaces internos (solo rutas que empiezan por «/»): los usa la sección
// «Cómo encaja con lo que ya había». Nunca se aceptan enlaces externos.
export function enlacesInternosEn(texto) {
  const salida = new Set();
  const valor = String(texto ?? '');
  for (const m of valor.matchAll(/\]\((\/[^)\s]+)\)/g)) {
    const ruta = m[1].split(/[?#]/)[0];
    if (ruta.startsWith('/')) salida.add(ruta);
  }
  for (const m of valor.matchAll(/(?:^|[\s(«"'])(\/[a-z0-9][^\s)»"'.,;]*)/gi)) {
    const ruta = m[1].split(/[?#]/)[0];
    if (ruta.startsWith('/') && ruta.length > 1) salida.add(ruta);
  }
  return [...salida];
}

function copiaDeFuente(texto, fuente, minPalabras = 8) {
  const palabras = normalizarTexto(texto).split(' ').filter(Boolean);
  if (palabras.length < minPalabras) return false;
  const fuenteN = ` ${normalizarTexto(fuente)} `;
  for (let i = 0; i <= palabras.length - minPalabras; i += 1) {
    if (fuenteN.includes(` ${palabras.slice(i, i + minPalabras).join(' ')} `)) return true;
  }
  return false;
}

function rellenoEn(texto) {
  if (motivoEstilo(texto)) return true;
  const relleno = /\b(?:es importante|hay que destacar|sin duda alguna|de alguna manera|en cierto modo|a día de hoy)\b/i;
  return relleno.test(String(texto ?? ''));
}

function camposPropios(tipo, pieza) {
  const campos = CAMPOS_PROPIOS[tipo] ?? [];
  const secciones = pieza?.secciones && typeof pieza.secciones === 'object' ? pieza.secciones : {};
  return campos.map(([clave, nombre]) => ({
    clave,
    nombre,
    valor: textoDe(pieza?.[clave] ?? secciones?.[clave]).replace(/\s+/g, ' ').trim(),
  }));
}

function palabrasVisibles(tipo, pieza) {
  if (tipo === 'novedad') return contarPalabras(textoVisibleNovedad(pieza));
  const partes = [pieza?.titulo ?? pieza?.nombre, pieza?.texto, pieza?.resumen];
  if (tipo === 'truco') partes.push(pieza?.para_que_te_sirve, pieza?.pasos, pieza?.necesitas, pieza?.ojo_con);
  if (tipo === 'truco-gente') partes.push(pieza?.para_que, pieza?.como_usarlo, pieza?.prompt);
  if (tipo === 'montaje') partes.push(pieza?.que_es, pieza?.por_que_mola, pieza?.idea_para_ti);
  if (tipo === 'complemento') partes.push(pieza?.que_hace, pieza?.para_quien, pieza?.ojo, pieza?.repo);
  return contarPalabras(partes.map((p) => textoDe(p)).filter(Boolean).join(' '));
}

function fuentesDeTexto(pieza, contexto) {
  const crudas = [];
  if (pieza?.textoFuente) crudas.push(pieza.textoFuente);
  if (Array.isArray(pieza?.textosFuente)) crudas.push(...pieza.textosFuente);
  if (contexto?.textoFuente) crudas.push(contexto.textoFuente);
  if (Array.isArray(contexto?.textosFuente)) crudas.push(...contexto.textosFuente);
  return crudas.filter((t) => typeof t === 'string' && t.trim().length > 100);
}

export function evaluarCalidad(tipo, pieza, contexto = {}) {
  const motivos = [];
  const hoy = contexto.hoy ?? null;
  const datos = pieza && typeof pieza === 'object' ? pieza : {};

  // La web es para gente normal: un truco de programar se ve, pero no se le enseña a Google (1 ene 2027).
  if (tipo === 'truco' && /^avanzad[oa]$/i.test(String(datos.dificultad ?? ''))) {
    motivos.push('para programadores: no es para el público de la web');
  }

  if (contexto.fuenteComprobada !== true) {
    motivos.push('la fuente no se ha comprobado');
  }

  const producto = datos.producto ?? productoDeTexto(`${datos.titulo ?? datos.nombre ?? ''} ${String(datos.texto ?? '').slice(0, 800)}`);
  if (producto && Array.isArray(contexto.recientes) && hoy) {
    for (const reciente of contexto.recientes) {
      if (!reciente || reciente.producto !== producto) continue;
      if (reciente.archivo && reciente.archivo === datos.archivo) continue;
      if (reciente.indexar === false) continue;
      const dias = diasEntre(reciente.fecha, hoy);
      if (dias === null || dias < 0 || dias > VENTANA_CALIDAD_DIAS) continue;
      motivos.push(`repetida: ya hay otra pieza de «${producto}» en los últimos ${VENTANA_CALIDAD_DIAS} días`);
      break;
    }
  }

  const visible = tipo === 'novedad'
    ? textoVisibleNovedad(datos)
    : [datos.titulo ?? datos.nombre, datos.texto, datos.resumen, textoDe(datos.pasos), textoDe(datos.necesitas)]
        .filter(Boolean)
        .join('\n\n');

  const publicadas = Array.isArray(contexto.textosPublicados) ? contexto.textosPublicados : [];
  for (const publicada of publicadas) {
    const textoOtro = typeof publicada === 'string' ? publicada : publicada?.texto;
    if (!textoOtro || textoOtro === visible) continue;
    const ratio = parecidoCon(visible, textoOtro);
    if (ratio > SIMILITUD_MAXIMA) {
      const nombre = typeof publicada === 'object' ? publicada?.titulo ?? publicada?.archivo : null;
      motivos.push(
        `repetida: el texto se parece demasiado${nombre ? ` a «${nombre}»` : ' a otra pieza publicada'}`,
      );
      break;
    }
  }

  const campos = camposPropios(tipo, datos);
  const fuentes = fuentesDeTexto(datos, contexto);
  for (const campo of campos) {
    if (!campo.valor) {
      motivos.push(`aporta poco: falta «${campo.nombre}»`);
      continue;
    }
    if (contarFrases(campo.valor) < (MIN_FRASES[tipo] ?? 1)) {
      motivos.push(`aporta poco: «${campo.nombre}» no tiene al menos ${MIN_FRASES[tipo] ?? 1} frase(s)`);
    }
    if (campo.valor.length < 30) {
      motivos.push(`aporta poco: «${campo.nombre}» es demasiado corto`);
    }
    if (rellenoEn(campo.valor)) {
      motivos.push(`aporta poco: «${campo.nombre}» usa relleno o muletillas`);
    }
    if (fuentes.some((fuente) => copiaDeFuente(campo.valor, fuente, 8))) {
      motivos.push(`aporta poco: «${campo.nombre}» copia frases de la fuente`);
    }
  }

  const minimo = MIN_PALABRAS[tipo];
  if (Number.isFinite(minimo)) {
    const palabras = palabrasVisibles(tipo, datos);
    if (palabras < minimo) {
      motivos.push(`demasiado corta: ${palabras} palabras y hacen falta ${minimo}`);
    }
  }

  if (contexto.aporta === false) {
    motivos.push('segunda opinión: un lector no aprende nada que no esté ya en el anuncio oficial');
  }

  if (contexto.texto && muletillasEn(contexto.texto).length >= 1) {
    motivos.push('estilo: usa muletillas de IA');
  }

  return { indexar: motivos.length === 0, motivos: [...new Set(motivos)] };
}

export function motivoEnCastellano(motivos) {
  const lista = Array.isArray(motivos) ? motivos.filter(Boolean) : [];
  if (lista.length === 0) return null;
  return lista.slice(0, 4).join('; ');
}
