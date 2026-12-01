import { limpiar, normalizar, normalizarTexto } from '../../comun/util.mjs';
import { restoEsVariante } from '../../comun/empresa.mjs';
import { parsearFeed } from '../../comun/rss.mjs';

const RE_MODELO =
  /\b((?:GPT|ChatGPT)[-\s]?[0-9][A-Za-z0-9.\-]*(?:\s+(?:Sol|Luna|Terra|Astra|Carbon|Neon|Argon|Nova|Flash|Mini|Pro|Max|Nano))?|Claude\s+(?:Opus|Sonnet|Haiku)\s*[0-9][A-Za-z0-9.\-]*|Gemini\s+[0-9][A-Za-z0-9.\-]*(?:\s+(?:Pro|Flash|Ultra|Nano|Carbon|Neon|Argon|Omni))?|Grok\s+[0-9][A-Za-z0-9.\-]*|DeepSeek[-\s]?[VR]?[0-9][A-Za-z0-9.\-]*|Mistral\s+(?:Large|Medium|Small|Nemo|Magistral|Devstral|Codestral)\s*[0-9.]*|Qwen[0-9.]*[A-Za-z0-9.\-]*|Kimi\s*K?[0-9][A-Za-z0-9.\-]*|Llama\s*[0-9][A-Za-z0-9.\-]*)(?![A-Za-z0-9.\-])/gi;

function tokens(texto) {
  return normalizarTexto(texto).split(' ').filter(Boolean);
}

function contieneModelo(oracion, modelo) {
  const o = tokens(oracion);
  const m = tokens(modelo);
  if (m.length === 0) return false;
  for (let i = 0; i <= o.length - m.length; i += 1) {
    let igual = true;
    for (let j = 0; j < m.length; j += 1) {
      if (o[i + j] !== m[j]) {
        igual = false;
        break;
      }
    }
    if (!igual) continue;
    const siguiente = o[i + m.length];
    if (siguiente && /^\d+$/.test(siguiente)) continue;
    return true;
  }
  return false;
}

const RE_GRATIS = /\b(?:free users?|free tier|free plan|free version|free of charge|for free|gratis|plan gratuito|usuarios gratuitos|versi[oó]n gratuita)\b/i;
const RE_PAGO = /\b(?:plus|pro|max|premium|ultra|team|business|enterprise|paid|suscripci[oó]n|de pago|plan de pago)\b/i;
const RE_ENLACE =
  /\b(?:now uses|is now|now powered by|powered by|rolling out|available to|default for|switches? to|switch(?:ed)? to|upgrad(?:e|es|ed) to|uses the model|will use|now runs|runs on|est[aá] disponible|ahora usa|pasa a usar|por defecto para|impulsad[oa] por|se actualiza a|ahora funciona con)\b/i;

function sufijos(equivalencias) {
  return new Set((equivalencias?.sufijos_ignorados ?? []).map((s) => normalizarTexto(s)));
}

export function normalizarModelo(nombre, equivalencias) {
  let t = normalizarTexto(nombre);
  t = t.replace(/\([^)]*\)/g, ' ');
  t = t.replace(/\b(?:v|version)\s*\d+(?:\.\d+)*\b/g, ' ');
  const ignorados = sufijos(equivalencias);
  let palabras = t.split(' ').filter(Boolean);
  while (palabras.length > 1 && ignorados.has(palabras[palabras.length - 1])) palabras.pop();
  return palabras.join(' ');
}

function oraciones(texto) {
  return String(texto ?? '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

export function buscarOracion(texto, modelo) {
  for (const oracion of oraciones(texto)) {
    if (!contieneModelo(oracion, modelo)) continue;
    if (!RE_PLAN_ANY.test(oracion)) continue;
    if (!RE_ENLACE.test(oracion)) continue;
    return oracion;
  }
  for (const oracion of oraciones(texto)) {
    if (!contieneModelo(oracion, modelo)) continue;
    if (RE_PLAN_ANY.test(oracion)) return oracion;
  }
  return null;
}

const RE_PLAN_ANY = new RegExp(`${RE_GRATIS.source}|${RE_PAGO.source}`, 'i');

function recortarCita(oracion, max = 240) {
  let s = String(oracion ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const corte = s.slice(0, max);
  const punto = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('; '), corte.lastIndexOf(', '));
  if (punto >= 60) return corte.slice(0, punto + 1).trim();
  return null;
}

export function extraerAnuncios({ app, feed, feedUrl, equivalencias, hoy }) {
  const gratis = [];
  const pago = [];
  const avisos = [];
  const manuales = (equivalencias?.manual ?? []).filter((m) => m.app === app);

  for (const item of feed?.items ?? []) {
    const texto = [item.titulo, item.contenido].filter(Boolean).join('\n\n');
    if (texto.length < 30) continue;

    const encontrados = new Set();
    for (const m of texto.matchAll(RE_MODELO)) {
      const modelo = limpiar(m[1], 120);
      if (!modelo) continue;
      const clave = normalizarModelo(modelo, equivalencias);
      if (!clave || encontrados.has(clave)) continue;
      encontrados.add(clave);

      const oracion = buscarOracion(texto, modelo);
      if (!oracion) continue;
      if (!RE_ENLACE.test(oracion)) continue;

      const cita = recortarCita(oracion);
      if (!cita || !texto.includes(cita)) continue;

      const planes = [];
      if (RE_GRATIS.test(oracion)) planes.push('gratis');
      if (RE_PAGO.test(oracion)) planes.push('pago');
      if (planes.length === 0) continue;

      const manual = manuales.find(
        (m2) =>
          normalizarModelo(m2.nombre ?? '', equivalencias) === clave ||
          (m2.alias ?? []).some((a) => normalizarModelo(a, equivalencias) === clave),
      );

      const entrada = {
        nombre: manual?.nombre ?? modelo,
        id_lmarena: manual?.lmarena ?? null,
        id_modelsdev: manual?.modelsdev ?? null,
        fuente: feedUrl,
        cita,
        fecha: item.fecha ?? hoy,
      };

      for (const plan of planes) {
        (plan === 'gratis' ? gratis : pago).push({ ...entrada, plan });
      }
    }
  }

  const limpiarLista = (lista) => {
    const porClave = new Map();
    for (const e of lista) {
      const clave = normalizarModelo(e.nombre, equivalencias);
      const previo = porClave.get(clave);
      if (!previo || String(e.fecha ?? '') >= String(previo.fecha ?? '')) porClave.set(clave, e);
    }
    return [...porClave.values()]
      .sort((a, b) => String(b.fecha ?? '').localeCompare(String(a.fecha ?? '')))
      .slice(0, 5)
      .map(({ plan, ...resto }) => resto);
  };

  return { gratis: limpiarLista(gratis), pago: limpiarLista(pago), avisos };
}

function puntuarLmarena(candidato, fila) {
  const c = normalizarModelo(candidato, null);
  const n = normalizarModelo(fila.modelo, null);
  if (!c || !n) return 0;
  if (c === n) return 1000;
  if (n.startsWith(`${c} `)) return 800 + c.length;
  if (c.startsWith(`${n} `)) return 600 + n.length;
  const palabrasC = new Set(c.split(' '));
  const palabrasN = new Set(n.split(' '));
  const comunes = [...palabrasC].filter((p) => palabrasN.has(p)).length;
  const ratio = comunes / Math.max(palabrasC.size, palabrasN.size);
  if (ratio >= 0.8) return 400 + Math.round(ratio * 100);
  return 0;
}

export function emparejarLmarena({ nombre, app, equivalencias, modelos }) {
  const appCfg = equivalencias?.apps?.[app] ?? {};
  const orgs = new Set((appCfg.lmarena_orgs ?? []).map((o) => normalizarTexto(o)));
  const candidatos = (modelos ?? []).filter((m) => orgs.has(normalizarTexto(m.organizacion)));
  let mejores = [];
  let max = 0;

  for (const fila of candidatos) {
    const puntos = puntuarLmarena(nombre, fila);
    if (puntos > max) {
      max = puntos;
      mejores = [fila];
    } else if (puntos === max && puntos > 0) {
      if (!mejores.some((m) => normalizar(m.modelo) === normalizar(fila.modelo))) mejores.push(fila);
    }
  }

  if (max === 0) return { ok: false, motivo: `sin modelo equivalente en LMArena para «${nombre}»` };
  if (mejores.length > 1) {
    return {
      ok: false,
      ambiguo: true,
      motivo: `«${nombre}» encaja con varios modelos de LMArena (${mejores.slice(0, 3).map((m) => m.modelo).join(', ')})`,
    };
  }
  return { ok: true, modelo: mejores[0].modelo, organizacion: mejores[0].organizacion };
}

export function emparejarModelsdev({ nombre, app = null, equivalencias, datos }) {
  const appCfg = app ? equivalencias?.apps?.[app] ?? {} : null;
  const listaProviders = appCfg
    ? appCfg.modelsdev_providers ?? []
    : Object.values(equivalencias?.apps ?? {}).flatMap((cfg) => cfg?.modelsdev_providers ?? []);
  const providers = new Set(listaProviders.map((p) => normalizarTexto(p)));
  const candidato = normalizarModelo(nombre, equivalencias);
  if (!candidato) return { ok: false, motivo: 'nombre de modelo vacío' };

  const exactos = [];
  const variantes = [];
  for (const modelo of Object.values(datos?.modelos ?? {})) {
    if (providers.size > 0 && !providers.has(normalizarTexto(modelo.proveedor))) continue;
    const porId = normalizarModelo(modelo.id, equivalencias);
    const porNombre = normalizarModelo(modelo.nombre ?? '', equivalencias);
    if (porId === candidato || porNombre === candidato) {
      exactos.push(modelo);
      continue;
    }
    if (porId.startsWith(candidato) && restoEsVariante(porId.slice(candidato.length))) {
      variantes.push(modelo);
      continue;
    }
    if (porNombre.startsWith(candidato) && restoEsVariante(porNombre.slice(candidato.length))) {
      variantes.push(modelo);
    }
  }

  const elegir = (lista, tipo) => {
    if (lista.length === 1) return { ok: true, id: lista[0].id, tipo };
    if (lista.length > 1) {
      lista.sort((a, b) => String(a.id).length - String(b.id).length);
      return {
        ok: false,
        ambiguo: true,
        motivo: `«${nombre}» encaja con varios modelos de models.dev (${lista.slice(0, 3).map((m) => m.id).join(', ')})`,
      };
    }
    return null;
  };

  return (
    elegir(exactos, 'exacto') ??
    elegir(variantes, 'variante') ?? {
      ok: false,
      motivo: `sin equivalencia en models.dev para «${nombre}» (no se inventa)`,
    }
  );
}

export function parsearFeedTexto(texto) {
  return parsearFeed(texto);
}
