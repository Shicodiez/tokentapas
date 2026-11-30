const normalizar = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');

const limpiar = (valor, max = 300) => {
  if (typeof valor !== 'string') return null;
  const s = valor.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

const limpiarLista = (lista, maxItems = 8, maxLargo = 220) =>
  (Array.isArray(lista) ? lista : [])
    .map((x) => limpiar(x, maxLargo))
    .filter(Boolean)
    .slice(0, maxItems);

function aNumero(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor !== 'string') return null;
  let s = valor.replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (n < 0 || n > 2000) return null;
  return Math.round(n * 100) / 100;
}

function aFecha(valor) {
  if (typeof valor !== 'string') return null;
  const m = valor.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const fecha = new Date(`${m[0]}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime())) return null;
  return m[0];
}

const SIMBOLOS = { '€': 'EUR', $: 'USD', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };

function aMoneda(valor) {
  if (typeof valor !== 'string') return null;
  const bruto = valor.trim();
  if (!bruto) return null;
  const codigo = bruto.toUpperCase();
  if (/^[A-Z]{3}$/.test(codigo)) return codigo;
  return SIMBOLOS[bruto] ?? null;
}

function patronNumero(n) {
  const texto = String(n);
  const [entero, decimales] = texto.split('.');
  const variantes = new Set();
  if (!decimales || Number(decimales) === 0) {
    variantes.add(entero);
    variantes.add(`${entero}[.,]0+`);
  } else {
    variantes.add(`${entero}[.,]${decimales}`);
    variantes.add(`${entero}[.,]${decimales}0*`);
  }
  if (Number(entero) >= 1000) {
    const conSeparador = (sep) => String(Number(entero)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    variantes.add(conSeparador('.'));
    variantes.add(conSeparador(','));
    variantes.add(conSeparador(' '));
  }
  return [...variantes].map((v) => `(?<![\\d.,])${v}(?![.,]\\d)(?!\\d)`).join('|');
}

function apariciones(texto, numero) {
  const re = new RegExp(patronNumero(numero), 'g');
  const salida = [];
  let m;
  while ((m = re.exec(texto)) !== null) {
    salida.push({ inicio: m.index, fin: m.index + m[0].length });
    if (salida.length > 60) break;
  }
  return salida;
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

function tokensMoneda(texto) {
  const tokens = [];
  for (const [code, re] of TOKENS_MONEDA) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(texto)) !== null) {
      tokens.push({ code, inicio: m.index, fin: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  return tokens;
}

function distancia(aInicio, aFin, bInicio, bFin) {
  if (aFin <= bInicio) return bInicio - aFin;
  if (bFin <= aInicio) return aInicio - bFin;
  return 0;
}

function precioConMoneda(texto, precio, moneda) {
  const posiciones = apariciones(texto, precio);
  if (posiciones.length === 0) return false;

  const tokens = tokensMoneda(texto);

  for (const posicion of posiciones) {
    let minima = Infinity;
    const cercanas = new Set();

    for (const token of tokens) {
      const d = distancia(posicion.inicio, posicion.fin, token.inicio, token.fin);
      if (d < minima) {
        minima = d;
        cercanas.clear();
        cercanas.add(token.code);
      } else if (d === minima) {
        cercanas.add(token.code);
      }
    }

    if (minima <= 16 && cercanas.has(moneda)) return true;
  }

  return false;
}

function recortarCita(texto, inicio, fin) {
  const tokens = tokensMoneda(texto);
  let desde = inicio;
  let minima = Infinity;

  for (const token of tokens) {
    const d = distancia(inicio, fin, token.inicio, token.fin);
    if (d < minima) {
      minima = d;
      desde = Math.min(inicio, token.inicio);
    }
  }

  let pos = fin;
  let salida = texto.slice(desde, fin).replace(/\s+/g, ' ').trim();
  let intentos = 0;
  let contenido = 0;

  while (pos < texto.length && (normalizar(salida).length < 10 || salida.length < 16) && intentos < 8 && contenido < 5) {
    const siguiente = texto.indexOf('\n', pos);
    const linea = texto.slice(pos, siguiente === -1 ? texto.length : siguiente).trim();
    if (linea) {
      salida += `\n${linea}`;
      contenido += 1;
    }
    pos = siguiente === -1 ? texto.length : siguiente + 1;
    intentos += 1;
  }

  const limpio = salida.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (limpio.length < 12) return null;
  return limpio.length > 240 ? limpio.slice(0, 240).trimEnd() : limpio;
}

function citaCortaPrecio(texto, precio, moneda, nombre) {
  const posiciones = apariciones(texto, precio);
  const candidatas = [];
  const nombrePos = [];

  if (nombre) {
    const re = new RegExp(`\\b${nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    let m;
    while ((m = re.exec(texto)) !== null && nombrePos.length < 100) {
      nombrePos.push(m.index);
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }

  for (const posicion of posiciones) {
    const margen = 50;
    const ventana = texto.slice(Math.max(0, posicion.inicio - margen), Math.min(texto.length, posicion.fin + margen));
    if (!precioConMoneda(ventana, precio, moneda)) continue;
    const cercaDelNombre = nombrePos.some((p) => p < posicion.inicio && posicion.inicio - p < 400);
    candidatas.push({ posicion, cercaDelNombre });
  }

  candidatas.sort((a, b) => Number(b.cercaDelNombre) - Number(a.cercaDelNombre) || a.posicion.inicio - b.posicion.inicio);

  for (const { posicion } of candidatas) {
    const cita = recortarCita(texto, posicion.inicio, posicion.fin);
    if (cita) return cita;
  }

  return null;
}

function citaCortaGratis(texto, nombre) {
  const cero = /(?:[$€£]\s?0(?:[.,]0+)?|0(?:[.,]0+)?\s?[$€£])/i.exec(texto);
  if (cero) {
    let desde = cero.index;
    const inicioVentana = Math.max(0, cero.index - 80);
    const antes = texto.slice(inicioVentana, cero.index);
    const libre = /\b(Free|Gratis|Gratuito)\b/i.exec(antes);
    if (libre) {
      const inicioLibre = inicioVentana + libre.index;
      const finLibre = inicioLibre + libre[0].length;
      if (!/[a-zA-ZÀ-ÿ]/.test(texto.slice(finLibre, cero.index))) desde = inicioLibre;
    }
    const cita = recortarCita(texto, desde, cero.index + cero[0].length);
    if (cita) return cita;
  }

  for (const palabra of ['Free', 'Gratis', 'Gratuito', nombre]) {
    if (!palabra) continue;
    const re = new RegExp(`\\b${palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const m = re.exec(texto);
    if (!m) continue;
    const cita = recortarCita(texto, m.index, m.index + m[0].length);
    if (cita) return cita;
  }

  return null;
}

function buscarPagina(url, paginas) {
  if (typeof url !== 'string') return null;
  const limpia = (u) => u.trim().replace(/\/+$/, '').toLowerCase();
  const buscada = limpia(url);
  return paginas.find((p) => limpia(p.url) === buscada) ?? null;
}

function citaValida(cita, texto) {
  if (typeof cita !== 'string' || cita.trim().length < 12) return false;
  const c = normalizar(cita);
  if (c.length < 10) return false;
  return normalizar(texto).includes(c);
}

const GRATIS = /\bfree\b|\bgratis\b|\bgratuit[oa]s?\b|\bsin cargos?\b|\bsin coste\b|\bsin costo\b|\bno cost\b|\bfree of charge\b|免费|kostenlos/i;
const GRATIS_NEGADO = /\b(?:not|isn'?t|no|nunca)\s+(?:free|gratis|gratuito|gratuita)\b|\bno\s+es\s+gratis\b|不是[^。]{0,12}免费|并非[^。]{0,12}免费|不免费|非免费/i;

export function validarSalida({ salida, paginas, hoy }) {
  const problemas = [];
  const avisos = [];

  const precios = {
    actualizado: hoy,
    fuente: null,
    cita: null,
    planes: [],
  };

  const planGratis = { actualizado: hoy, fuente: null, cita: null, resumen: null, limites: [] };
  const privacidad = { actualizado: hoy, fuente: null, cita: null, resumen: null, puntos: [] };
  const ofertas = [];

  avisos.push(...avisosModelo(salida));

  const bruto = salida && typeof salida === 'object' ? salida : {};

  const pagPrecios = buscarPagina(bruto?.precios?.fuente, paginas);
  if (!bruto?.precios?.fuente) {
    avisos.push('Precios: la página no da precios claros');
  } else if (!pagPrecios) {
    problemas.push('Precios: la fuente no es una de las páginas revisadas');
  } else {
    const citaGeneralValida = Boolean(bruto.precios.cita) && citaValida(bruto.precios.cita, pagPrecios.texto);
    if (bruto.precios.cita && !citaGeneralValida) {
      avisos.push('Precios: la cita general no aparece literalmente en la página; se usan las citas cortas de cada plan.');
    }
    precios.fuente = pagPrecios.url;
    precios.cita = citaGeneralValida ? limpiar(bruto.precios.cita, 300) : null;

    const lista = Array.isArray(bruto.precios.planes) ? bruto.precios.planes : [];
    const vistos = new Set();

    for (const plan of lista.slice(0, 12)) {
      const nombre = limpiar(plan?.nombre, 80);
      if (!nombre) continue;
      const clave = normalizar(nombre);
      if (vistos.has(clave)) continue;

      let precio = aNumero(plan?.precio_mes);
      const moneda = aMoneda(plan?.moneda);
      const impuestos = typeof plan?.impuestos_incluidos === 'boolean' ? plan.impuestos_incluidos : null;
      const nota = limpiar(plan?.nota, 220);
      const citaModelo = typeof plan?.cita === 'string' && citaValida(plan.cita, pagPrecios.texto)
        ? limpiar(plan.cita, 300)
        : null;
      if (plan?.cita && !citaModelo) {
        avisos.push(`Precios: ${nombre}: la cita corta no aparece literalmente en la página; se comprueba el precio en el texto.`);
      }

      let nombreSalida = nombre;
      let monedaSalida = moneda;
      let impuestosSalida = impuestos;

      if (precio !== null && precio > 0) {
        if (!moneda) {
          problemas.push(`Precios: ${nombre} no indica una moneda válida, se deja null`);
          precio = null;
        } else if (!precioConMoneda(pagPrecios.texto, precio, moneda)) {
          problemas.push(
            `Precios: ${nombre} vale ${precio} ${moneda} pero esa cifra con su moneda no aparece literalmente en la página (se deja null)`,
          );
          precio = null;
        } else if (citaModelo && !precioConMoneda(citaModelo, precio, moneda)) {
          avisos.push(`Precios: ${nombre}: la cita corta no contiene la cifra y moneda exactas; se usa la página para comprobarlo.`);
        }
      } else if (precio === 0) {
        const evidenciaGratis = `${nombre} ${citaModelo ?? ''} ${citaGeneralValida ? bruto.precios.cita : ''}`;
        if (!GRATIS.test(evidenciaGratis) || GRATIS_NEGADO.test(evidenciaGratis)) {
          problemas.push(
            `Precios: ${nombre} es gratis pero ni el nombre ni la cita dicen que sea gratis (se descarta el plan)`,
          );
          vistos.add(clave);
          continue;
        }
        monedaSalida = null;
        impuestosSalida = null;
        if (/^(free|gratis|gratuito|freeplan|plangratis)$/.test(clave)) nombreSalida = 'Gratis';
      }

      const citaGenerada = precio === 0
        ? citaCortaGratis(pagPrecios.texto, nombre)
        : (precio !== null && precio > 0 && moneda ? citaCortaPrecio(pagPrecios.texto, precio, moneda, nombre) : null);
      const citaPlan = citaGenerada ?? citaModelo;

      vistos.add(clave);
      precios.planes.push({
        nombre: nombreSalida,
        precio_mes: precio,
        moneda: monedaSalida,
        impuestos_incluidos: impuestosSalida,
        ...(nota ? { nota } : {}),
        ...(citaPlan ? { cita: citaPlan } : {}),
      });
      if (!precios.cita && citaPlan) precios.cita = citaPlan;
    }

    if (precios.planes.length === 0) problemas.push('Precios: no se ha confirmado ningún plan');
  }

  const pagGratis = buscarPagina(bruto?.plan_gratis?.fuente, paginas);
  if (bruto?.plan_gratis && pagGratis && citaValida(bruto.plan_gratis.cita, pagGratis.texto)) {
    planGratis.fuente = pagGratis.url;
    planGratis.cita = limpiar(bruto.plan_gratis.cita, 300);
    planGratis.resumen = limpiar(bruto.plan_gratis.resumen, 400);
    planGratis.limites = limpiarLista(bruto.plan_gratis.limites, 8);
  } else if (bruto?.plan_gratis?.fuente) {
    problemas.push('Plan gratis: falta una cita válida o la fuente no es válida');
  }

  if (!planGratis.resumen) {
    const gratis = precios.planes.find((plan) => plan.precio_mes === 0 && plan.cita);
    if (gratis) {
      planGratis.fuente = precios.fuente;
      planGratis.cita = gratis.cita;
      planGratis.resumen = `Tiene un plan ${gratis.nombre} sin coste.`;
      planGratis.limites = [];
    }
  }

  const pagPrivacidad = buscarPagina(bruto?.privacidad?.fuente, paginas);
  if (bruto?.privacidad && pagPrivacidad && citaValida(bruto.privacidad.cita, pagPrivacidad.texto)) {
    privacidad.fuente = pagPrivacidad.url;
    privacidad.cita = limpiar(bruto.privacidad.cita, 300);
    privacidad.resumen = limpiar(bruto.privacidad.resumen, 400);
    privacidad.puntos = limpiarLista(bruto.privacidad.puntos, 8);
  } else if (bruto?.privacidad?.fuente) {
    problemas.push('Privacidad: falta una cita válida o la fuente no es válida');
  }

  const listaOfertas = Array.isArray(bruto?.ofertas) ? bruto.ofertas : [];
  for (const oferta of listaOfertas.slice(0, 6)) {
    const titulo = limpiar(oferta?.titulo, 120);
    if (!titulo) continue;
    const pagOferta = buscarPagina(oferta?.fuente, paginas);
    if (!pagOferta || !citaValida(oferta?.cita, pagOferta.texto)) {
      problemas.push(`Oferta «${titulo}»: sin fuente o cita válida, se descarta`);
      continue;
    }
    const hasta = aFecha(oferta?.hasta);
    if (hasta && hasta < hoy) {
      avisos.push(`Oferta «${titulo}» ya ha caducado, se descarta`);
      continue;
    }
    const enlace = typeof oferta?.enlace === 'string' && /^https?:\/\//i.test(oferta.enlace.trim())
      ? oferta.enlace.trim()
      : null;
    ofertas.push({
      titulo,
      detalle: limpiar(oferta?.detalle, 300) ?? '',
      hasta,
      enlace,
      afiliado: false,
      fuente: pagOferta.url,
      cita: limpiar(oferta?.cita, 300),
    });
  }

  return {
    datos: { precios, plan_gratis: planGratis, ofertas, privacidad },
    problemas,
    avisos,
  };
}

function avisosModelo(salida) {
  return limpiarLista(salida?.avisos, 6, 220);
}

function palabras(texto) {
  return texto.trim().split(/\s+/).filter(Boolean).length;
}

function recortarCitaEspecialidad(cita, max = 220) {
  if (typeof cita !== 'string') return null;
  const s = cita.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (s.length <= max) return s;

  const corte = s.slice(0, max);
  const pos = Math.max(
    corte.lastIndexOf('. '),
    corte.lastIndexOf(', '),
    corte.lastIndexOf('; '),
    corte.lastIndexOf(': '),
  );
  if (pos < 40) return null;
  return corte.slice(0, pos + 1).trim();
}

const MODELO_O_PLAN =
  /\b(?:gpt[-\s]?\d|o[1-9]\b|claude\s+(?:\d|opus|sonnet|haiku)|gemini\s+(?:\d|pro|flash|ultra|nano)|grok\s+\d|qwen\s*[\d.]|qwen\s+(?:max|plus|turbo)|kimi\s+k?\d|deepseek[-\s]?[rv]?\d|mistral\s+(?:large|medium|small|nemo|pixtral|codestral|magistral|devstral)|llama\s*\d)/i;
const SOLO_PLAN =
  /^(?:gratis|free|plus|pro|premium|ultra|max|team|teams|enterprise|business|student|students|education|api|go|advanced|standard|basic|unlimited)$/i;
const SUFIJO_PLAN =
  /\b(?:gratis|free|plus|pro|premium|ultra|max|team|teams|enterprise|business|student|students|education|advanced|standard|basic|unlimited)$/i;
const GENERICAS_NOMBRE = new Set([
  'super', 'intelligence', 'technologies', 'technology', 'company', 'corporation',
  'group', 'systems', 'solutions', 'labs', 'limited',
]);

function limpiarNombreOficial(valor) {
  let s = limpiar(valor, 80);
  if (!s) return null;
  s = s
    .replace(/\s*\((?:formerly|antes(?:\s+se\s+llamaba)?|now called)[^)]*\)\s*$/i, '')
    .replace(/\s*[-–—]\s*(?:formerly|antes(?:\s+se\s+llamaba)?)\b.*$/i, '')
    .replace(/[.,;:]+$/, '')
    .trim();
  return s || null;
}

function pareceModeloOPlan(nombre) {
  const limpio = nombre.trim();
  return SOLO_PLAN.test(limpio) || MODELO_O_PLAN.test(limpio) || SUFIJO_PLAN.test(limpio);
}

function nombreEnTexto(nombre, texto) {
  const buscado = normalizar(nombre);
  if (!buscado || !texto) return false;
  if (normalizar(texto).includes(buscado)) return true;
  const palabras = String(nombre)
    .toLowerCase()
    .split(/[^a-z0-9áéíóúñü]+/)
    .filter((palabra) => palabra.length >= 4 && !GENERICAS_NOMBRE.has(palabra));
  return palabras.some((palabra) => normalizar(texto).includes(normalizar(palabra)));
}

export function validarNombres({ salida, paginas, hoy, ia }) {
  const problemas = [];
  const avisos = [];
  const nombre_oficial = {
    producto: null,
    fuente_producto: null,
    cita_producto: null,
    empresa: null,
    fuente_empresa: null,
    cita_empresa: null,
  };

  const bruto = salida && typeof salida === 'object' ? salida : {};
  avisos.push(...avisosModelo(bruto));

  for (const campo of ['producto', 'empresa']) {
    const nombre = limpiarNombreOficial(bruto?.[campo]);
    const fuente = bruto?.[`fuente_${campo}`];
    const cita = limpiar(bruto?.[`cita_${campo}`], 240);
    if (!nombre) continue;

    if (pareceModeloOPlan(nombre)) {
      avisos.push(`Nombre oficial: «${nombre}» parece un modelo o un plan, no el nombre del producto; se descarta.`);
      continue;
    }
    if (campo === 'producto' && ia?.antes_se_llamaba) {
      const viejo = normalizar(ia.antes_se_llamaba);
      const nuevo = normalizar(ia.nombre);
      const candidato = normalizar(nombre);
      if (candidato === viejo || (candidato.includes(viejo) && !candidato.includes(nuevo))) {
        avisos.push(`Nombre oficial: «${nombre}» es el nombre antiguo, no el actual; se descarta.`);
        continue;
      }
    }

    const pagina = buscarPagina(fuente, paginas);
    if (!pagina) {
      problemas.push(`Nombre oficial: la fuente del ${campo} no es una de las páginas revisadas.`);
      continue;
    }
    if (!citaValida(cita, pagina.texto)) {
      avisos.push(`Nombre oficial: la cita del ${campo} no aparece literalmente en la página, se descarta.`);
      continue;
    }
    if (!nombreEnTexto(nombre, pagina.texto)) {
      avisos.push(`Nombre oficial: «${nombre}» no aparece en la página del ${campo}, se descarta.`);
      continue;
    }
    if (!nombreEnTexto(nombre, cita)) {
      avisos.push(`Nombre oficial: la cita del ${campo} no menciona el nombre; el Verificador lo comprobará en la página.`);
    }

    nombre_oficial[campo] = nombre;
    nombre_oficial[`fuente_${campo}`] = pagina.url;
    nombre_oficial[`cita_${campo}`] = cita;
  }

  if (!nombre_oficial.producto && !nombre_oficial.empresa) {
    avisos.push('Nombre oficial: no se ha podido confirmar ni el producto ni la empresa con cita.');
  }

  return { nombre_oficial, problemas, avisos };
}

export function validarEspecialidades({ salida, pagina, hoy, fuente }) {
  const problemas = [];
  const avisos = [];
  const puntos = [];
  const vistos = new Set();

  const especialidades = {
    actualizado: hoy,
    fuente: fuente ?? pagina?.url ?? null,
    puntos: [],
  };

  if (!pagina?.ok || typeof pagina.texto !== 'string' || pagina.texto.length < 300) {
    avisos.push('Especialidades: la página no se ha podido leer, no se saca ningún punto.');
    return { especialidades, problemas, avisos };
  }

  const bruto = salida && typeof salida === 'object' ? salida : {};
  avisos.push(...avisosModelo(bruto));

  const lista = Array.isArray(bruto.puntos) ? bruto.puntos : [];
  for (const item of lista.slice(0, 10)) {
    const texto = limpiar(item?.texto, 80);
    const cita = recortarCitaEspecialidad(item?.cita, 220);
    if (!texto || !cita) {
      avisos.push('Especialidades: hay un punto sin texto o sin cita, se descarta.');
      continue;
    }
    if (palabras(texto) > 9) {
      avisos.push(`Especialidades: «${texto}» tiene más de 9 palabras, se descarta.`);
      continue;
    }
    if (!citaValida(cita, pagina.texto)) {
      avisos.push(`Especialidades: la cita de «${texto}» no aparece literalmente en la página, se descarta.`);
      continue;
    }
    const clave = normalizar(texto);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    puntos.push({ texto, cita });
    if (puntos.length >= 3) break;
  }

  if (puntos.length === 0) {
    avisos.push('Especialidades: no se ha podido confirmar ningún punto con cita.');
  }

  especialidades.puntos = puntos;
  return { especialidades, problemas, avisos };
}
