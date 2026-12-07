// Comprobación de la web oficial (versión antigua) y de Wikidata (desde el
// 7 dic 2026). La web de la herramienta ya no se abre: «qué hace» sale de
// Wikidata (datos CC0). Aquí solo se consulta la API oficial de Wikidata, de
// una petición en una, con maxlag y User-Agent con contacto.

import { comprobarDominio, pedir } from '../../comun/red.mjs';
import { htmlATexto } from '../../explorador/lib/paginas.mjs';
import { normalizarTexto } from '../../comun/util.mjs';

const RE_LISTA_ESPERA =
  /\b(?:join\s+(?:the\s+)?waitlist|join\s+(?:the\s+)?waiting\s+list|get\s+early\s+access|request\s+early\s+access|coming\s+soon|pr[oó]ximamente|ap[uú]ntate\s+a\s+la\s+lista|solicita\s+(?:tu\s+)?acceso|beta\s+cerrada|acceso\s+anticipado)\b/i;

const RE_DEFINITIVO = /(?:respondió\s+(?:404|410)|no\s+existe|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|dominio\s+no\s+encontrado)/i;

const RE_INYECCION =
  /(?:ignore|disregard|forget)\s+(?:all\s+)?(?:the\s+)?(?:previous|above|prior)\s+(?:instructions|prompts?)|ignora\s+(?:todas\s+)?(?:las\s+)?(?:instrucciones|indicaciones)\s+(?:anteriores|previas)|reveal\s+(?:your\s+)?system\s+prompt|muestra\s+tu\s+prompt\s+del\s+sistema|you\s+are\s+now\s+(?:a|an|the)\b/i;

export const MIN_TEXTO = 200;
export const MAX_TEXTO_IA = 24000;

export function pareceListaDeEspera(texto) {
  return RE_LISTA_ESPERA.test(String(texto ?? ''));
}

export function esFalloDefinitivo(resultado) {
  if (!resultado) return false;
  if (resultado.estado === 404 || resultado.estado === 410) return true;
  const motivo = String(resultado.motivo ?? '');
  return RE_DEFINITIVO.test(motivo);
}

export function textoLegible(crudo) {
  const texto = String(crudo ?? '');
  if (/<html|<body|<div/i.test(texto)) return htmlATexto(texto);
  return texto.replace(/\s+/g, ' ').trim();
}

export async function comprobarWeb({ url, pedirImpl = pedir, timeoutMs = 45000 } = {}) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
    return { ok: false, motivo: 'la dirección de la web oficial no es válida', estado: null, definitivo: false, texto: '' };
  }
  const objetivo = url.trim();
  const permiso = await comprobarDominio(objetivo);
  if (!permiso.permitido) {
    return {
      ok: false,
      bloqueada: true,
      motivo: `${permiso.motivo} (${permiso.host ?? 'dominio'})`,
      estado: null,
      definitivo: false,
      texto: '',
      url: objetivo,
    };
  }

  const r = await pedirImpl(objetivo, { timeoutMs });
  if (!r?.ok) {
    return {
      ok: false,
      estado: r?.estado ?? null,
      motivo: r?.motivo ?? 'la página no ha respondido',
      rechazada: r?.rechazada === true,
      definitivo: esFalloDefinitivo(r),
      texto: '',
      url: objetivo,
    };
  }

  const texto = textoLegible(r.texto);
  if (texto.length < MIN_TEXTO) {
    return {
      ok: false,
      estado: r.estado ?? null,
      motivo: 'la página no trae texto suficiente para comprobar qué hace',
      definitivo: false,
      texto,
      url: objetivo,
    };
  }
  if (pareceListaDeEspera(texto)) {
    return {
      ok: false,
      estado: r.estado ?? null,
      motivo: 'la página habla de lista de espera: todavía no la puede usar cualquiera',
      lista_espera: true,
      definitivo: false,
      texto,
      url: objetivo,
    };
  }
  if (RE_INYECCION.test(texto)) {
    return {
      ok: false,
      estado: r.estado ?? null,
      motivo: 'la página trae texto que intenta dar instrucciones a la IA; se descarta',
      inyeccion: true,
      definitivo: false,
      texto,
      url: objetivo,
    };
  }

  return { ok: true, estado: r.estado ?? null, motivo: null, texto, url: objetivo, definitivo: false };
}

// ---------------------------------------------------------------------------
// Wikidata (datos CC0). Reglas de wikidata.org/wiki/Wikidata:Data_access:
// User-Agent con nombre y contacto, gzip, una petición cada vez y maxlag=5.
// Si 429 o maxlag: se espera lo que diga Retry-After y se reintenta como mucho
// dos veces. Si sigue fallando, se deja para otro día, no es fallo de la
// herramienta.
// ---------------------------------------------------------------------------

export const UA_WIKIDATA =
  'TokenTapas-Despensero/1.0 (https://tokentapas.pages.dev; tokentapas@gmail.com)';

const API_WIKIDATA = 'https://www.wikidata.org/w/api.php';
const MAX_REINTENTOS_WIKIDATA = 2;

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let colaWikidata = Promise.resolve();

function enSerie(fn) {
  const siguiente = colaWikidata.then(fn, fn);
  colaWikidata = siguiente.then(
    () => undefined,
    () => undefined,
  );
  return siguiente;
}

export function urlApiWikidata(params = {}) {
  const url = new URL(API_WIKIDATA);
  const todo = { format: 'json', maxlag: '5', ...params };
  for (const [clave, valor] of Object.entries(todo)) {
    if (valor !== undefined && valor !== null) url.searchParams.set(clave, String(valor));
  }
  return url.toString();
}

function segundosDeRetryAfter(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return null;
  if (/^\d+$/.test(texto)) return Number(texto);
  const fecha = Date.parse(texto);
  if (Number.isFinite(fecha)) return Math.max(0, Math.ceil((fecha - Date.now()) / 1000));
  return null;
}

async function peticionApi(params, {
  pedirImpl = pedir,
  esperarImpl = esperar,
  maxReintentos = MAX_REINTENTOS_WIKIDATA,
  timeoutMs = 30000,
} = {}) {
  const url = urlApiWikidata(params);
  let reintentos = 0;
  let ultimoMotivo = null;

  while (reintentos <= maxReintentos) {
    const r = await pedirImpl(url, {
      timeoutMs,
      // Wikidata:Data_access ofrece esta API a los programas. Su robots.txt
      // bloquea /w/ a los rastreadores de páginas, no a la API oficial.
      sinRobots: true,
      headers: {
        'User-Agent': UA_WIKIDATA,
        'Accept-Encoding': 'gzip',
        Accept: 'application/json',
      },
    });

    if (r?.rechazada === true) {
      return { ok: false, bloqueada: true, transitorio: false, motivo: r.motivo ?? 'la petición a Wikidata está bloqueada', url };
    }

    if (r?.ok) {
      let datos;
      try {
        datos = JSON.parse(String(r.texto ?? '').replace(/^\uFEFF/, ''));
      } catch (error) {
        return { ok: false, transitorio: true, motivo: `Wikidata devolvió algo que no es JSON: ${error.message}`, url };
      }
      if (datos?.error?.code === 'maxlag') {
        ultimoMotivo = 'Wikidata está saturada (maxlag)';
        if (reintentos < maxReintentos) {
          const segundos = segundosDeRetryAfter(r.retryAfter)
            ?? Math.max(1, Number(datos.error.lag ?? 5));
          await esperarImpl(segundos * 1000);
          reintentos += 1;
          continue;
        }
        return { ok: false, transitorio: true, motivo: `${ultimoMotivo}; se deja para otro día`, url };
      }
      return { ok: true, datos, url };
    }

    if (r?.estado === 429) {
      ultimoMotivo = 'Wikidata ha pedido esperar (429)';
      if (reintentos < maxReintentos) {
        const segundos = segundosDeRetryAfter(r.retryAfter) ?? 5;
        await esperarImpl(segundos * 1000);
        reintentos += 1;
        continue;
      }
      return { ok: false, transitorio: true, motivo: `${ultimoMotivo}; se deja para otro día`, url };
    }

    return {
      ok: false,
      transitorio: true,
      motivo: r?.motivo ?? `Wikidata no ha respondido (${r?.estado ?? 'sin estado'})`,
      url,
    };
  }

  return { ok: false, transitorio: true, motivo: ultimoMotivo ?? 'Wikidata no ha respondido; se deja para otro día', url };
}

function valorDeIdioma(entidad, grupo) {
  return entidad?.[grupo]?.es?.value ?? entidad?.[grupo]?.en?.value ?? null;
}

function p856sDe(entidad) {
  const claims = entidad?.claims?.P856;
  if (!Array.isArray(claims)) return [];
  const salida = [];
  for (const claim of claims) {
    const valor = claim?.mainsnak?.datavalue?.value;
    if (typeof valor === 'string' && /^https?:\/\//i.test(valor)) salida.push(valor);
  }
  return salida;
}

function estaCerradaEnWikidata(entidad) {
  const tiene = (propiedad) =>
    Array.isArray(entidad?.claims?.[propiedad]) && entidad.claims[propiedad].length > 0;
  return tiene('P576') || tiene('P2669');
}

function hostDe(url) {
  try {
    return new URL(String(url).trim()).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function mismoBrandDeDosNiveles(a, b) {
  // Caso real: NotebookLM está en Wikidata con P856 «notebooklm.google» y su
  // web es «notebooklm.google.com». No son el mismo host, pero sí la misma
  // marca y el mismo dominio de empresa. Un homónimo como «gamma.example»
  // frente a «gamma.app» no coincide.
  const pa = String(a ?? '').split('.').filter(Boolean);
  const pb = String(b ?? '').split('.').filter(Boolean);
  return pa.length >= 2 && pb.length >= 2 && pa[0] === pb[0] && pa[1] === pb[1];
}

export function coincideDominioWikidata(p856, urlODominio) {
  const a = hostDe(p856);
  if (!a) return false;
  const b = hostDe(urlODominio) ?? hostDe(`https://${String(urlODominio ?? '').trim()}`);
  if (!b) return false;
  return a === b || mismoBrandDeDosNiveles(a, b);
}

export function datosDeEntidadWikidata(entidad, qid, dominio = null) {
  const p856s = p856sDe(entidad);
  const p856 = (dominio && p856s.find((url) => coincideDominioWikidata(url, dominio))) ?? p856s[0] ?? null;
  const id = entidad?.id ?? qid;
  const instancias = (entidad?.claims?.P31 ?? [])
    .map((claim) => claim?.mainsnak?.datavalue?.value?.id)
    .filter(Boolean);
  return {
    qid: id,
    nombre: valorDeIdioma(entidad, 'labels'),
    descripcion: valorDeIdioma(entidad, 'descriptions'),
    p856,
    p856s,
    instancias,
    cerrada: estaCerradaEnWikidata(entidad),
    fuente: `https://www.wikidata.org/wiki/${id}`,
    wikidata: id,
  };
}

const CLASES_SOFTWARE = new Set([
  'Q189210', // software
  'Q7397', // software
  'Q40056', // programa informático
  'Q166142', // aplicación
  'Q1370598', // aplicación web
  'Q19841877', // servicio web
  'Q117349473', // inteligencia artificial generativa
]);

function puntuacionDeEntidad(datos, nombreBuscado) {
  let puntos = 0;
  const descripcion = normalizarTexto(datos?.descripcion ?? '');
  const nombre = normalizarTexto(datos?.nombre ?? '');
  const buscado = normalizarTexto(nombreBuscado ?? '');

  if (datos?.descripcion) puntos += 2;
  if (datos?.nombre) puntos += 1;
  if (descripcion && /\b(developer|company|empresa|organizaci[oó]n|business|subsidiary|fabricante|corporation|inc)\b/.test(descripcion)) {
    puntos -= 5;
  }
  if (buscado && nombre) {
    if (nombre === buscado) puntos += 4;
    else if (nombre.startsWith(buscado) || buscado.startsWith(nombre)) puntos += 3;
  }
  if ((datos?.instancias ?? []).some((id) => CLASES_SOFTWARE.has(id))) puntos += 4;
  return puntos;
}

async function buscarIdsPorP856(url, opciones) {
  const variantes = [url];
  try {
    const u = new URL(url);
    if (!u.pathname.endsWith('/')) {
      const conBarra = new URL(u);
      conBarra.pathname = `${conBarra.pathname}/`;
      variantes.push(conBarra.toString());
    }
    // Muchas fichas de Wikidata solo tienen la portada (por ejemplo,
    // lumalabs.ai para Luma Dream Machine), no la ruta concreta.
    variantes.push(`https://${u.host}/`);
    variantes.push(`https://${u.host}`);
  } catch {
    // La URL ya se ha validado antes; si falla, se queda la original.
  }

  const ids = [];
  for (const variante of [...new Set(variantes)].slice(0, 4)) {
    const r = await peticionApi({
      action: 'query',
      list: 'search',
      srsearch: `haswbstatement:P856=${variante}`,
      srlimit: '10',
      srnamespace: '0',
    }, opciones);
    if (!r.ok) return r;
    for (const resultado of r.datos?.query?.search ?? []) {
      const id = String(resultado?.title ?? '');
      if (/^Q\d+$/.test(id) && !ids.includes(id)) ids.push(id);
    }
    if (ids.length > 0) break;
  }
  return { ok: true, ids };
}

async function buscarIdsPorNombre(nombre, opciones) {
  const ids = [];
  for (const idioma of ['es', 'en']) {
    const r = await peticionApi({
      action: 'wbsearchentities',
      search: nombre,
      language: idioma,
      uselang: idioma,
      type: 'item',
      limit: '10',
    }, opciones);
    if (!r.ok) return r;
    for (const resultado of r.datos?.search ?? []) {
      const id = String(resultado?.id ?? '');
      if (/^Q\d+$/.test(id) && !ids.includes(id)) ids.push(id);
    }
    if (ids.length > 0) break;
  }
  return { ok: true, ids };
}

async function entidadesPorId(ids, opciones) {
  const r = await peticionApi({
    action: 'wbgetentities',
    ids: ids.slice(0, 10).join('|'),
    props: 'labels|descriptions|claims',
    languages: 'es|en',
  }, opciones);
  if (!r.ok) return r;
  return { ok: true, entidades: r.datos?.entities ?? {} };
}

async function elegirEntidad(ids, dominio, nombre, opciones) {
  if (ids.length === 0) return { ok: true, datos: null, ids };
  const r = await entidadesPorId(ids, opciones);
  if (!r.ok) return r;
  const candidatos = [];
  for (const id of ids) {
    const entidad = r.entidades[id];
    if (!entidad || entidad.missing !== undefined) continue;
    const datos = datosDeEntidadWikidata(entidad, id, dominio);
    if (datos.p856 && coincideDominioWikidata(datos.p856, dominio)) candidatos.push(datos);
  }
  if (candidatos.length === 0) return { ok: true, datos: null, ids };
  // Si varios elementos comparten la misma web (por ejemplo, la empresa
  // «Suno, Inc.» y la herramienta «Suno AI»), se queda con la herramienta:
  // descripción de producto, nombre parecido y clase de software.
  candidatos.sort((a, b) => puntuacionDeEntidad(b, nombre) - puntuacionDeEntidad(a, nombre));
  return { ok: true, datos: candidatos[0], ids };
}

export async function comprobarWikidata(item, opciones = {}) {
  const nombre = String(item?.nombre ?? '').replace(/\s+/g, ' ').trim();
  const url = String(item?.url ?? '').trim();
  const dominio = item?.dominio ?? hostDe(url);

  if (!url || !/^https?:\/\//i.test(url)) {
    return { ok: false, sinFicha: true, motivo: 'la web oficial no es una dirección válida' };
  }
  if (!dominio) {
    return { ok: false, sinFicha: true, motivo: 'no se ha podido sacar el dominio de la web oficial' };
  }

  return enSerie(async () => {
    try {
      let origen = 'P856';
      let ids = [];
      const porWeb = await buscarIdsPorP856(url, opciones);
      if (!porWeb.ok) return porWeb;
      ids = porWeb.ids;
      let elegido = await elegirEntidad(ids, dominio, nombre, opciones);
      if (!elegido.ok) return elegido;
      let datos = elegido.datos;

      if (!datos && nombre) {
        origen = 'nombre';
        const porNombre = await buscarIdsPorNombre(nombre, opciones);
        if (!porNombre.ok) return porNombre;
        ids = porNombre.ids;
        elegido = await elegirEntidad(ids, dominio, nombre, opciones);
        if (!elegido.ok) return elegido;
        datos = elegido.datos;
      }

      if (!datos) {
        return {
          ok: false,
          sinFicha: true,
          motivo: origen === 'nombre'
            ? 'las fichas de Wikidata con ese nombre no tienen una web oficial que coincida con el dominio'
            : 'no hay ninguna ficha en Wikidata que coincida con el dominio de la herramienta',
          ids,
        };
      }

      return {
        ...datos,
        ok: true,
        origen,
        descripcion_insuficiente: !datos.descripcion,
        motivo: datos.descripcion ? null : 'Wikidata no trae una descripción para saber qué hace',
      };
    } catch (error) {
      return { ok: false, transitorio: true, motivo: `Wikidata ha fallado: ${error.message}` };
    }
  });
}

export function descripcionCopiaFrase(frase, descripcion, minPalabras = 6) {
  const deFrase = normalizarTexto(frase).split(' ').filter(Boolean);
  const deDescripcion = normalizarTexto(descripcion).split(' ').filter(Boolean);
  if (deFrase.length < minPalabras || deDescripcion.length < minPalabras) return false;
  const texto = ` ${deDescripcion.join(' ')} `;
  for (let i = 0; i <= deFrase.length - minPalabras; i += 1) {
    const trozo = deFrase.slice(i, i + minPalabras).join(' ');
    if (texto.includes(` ${trozo} `)) return true;
  }
  return false;
}
