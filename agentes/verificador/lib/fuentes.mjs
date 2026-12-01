import { pedir } from '../../comun/red.mjs';
import { parsearFeed } from '../../comun/rss.mjs';
import { normalizar, normalizarTexto } from '../../comun/util.mjs';
import { descargarLmarena } from '../../explorador/lib/lmarena.mjs';
import { descargarEpoch } from '../../explorador/lib/epoch.mjs';
import { descargarOpenrouter } from '../../explorador/lib/openrouter.mjs';
import { descargarModelsdev } from '../../explorador/lib/modelsdev.mjs';

const RE_GRATIS = /\b(?:free users?|free tier|free plan|free version|free of charge|for free|gratis|plan gratuito|usuarios gratuitos|versi[oó]n gratuita)\b/i;
const RE_PAGO = /\b(?:plus|pro|max|premium|ultra|team|business|enterprise|paid|suscripci[oó]n|de pago|plan de pago)\b/i;
const RE_ENLACE =
  /\b(?:now uses|is now|now powered by|powered by|rolling out|available to|default for|switches? to|switch(?:ed)? to|upgrad(?:e|es|ed) to|uses the model|will use|now runs|runs on|est[aá] disponible|ahora usa|pasa a usar|por defecto para|impulsad[oa] por|se actualiza a|ahora funciona con)\b/i;

function indice(filas) {
  const mapa = new Map();
  for (const fila of filas ?? []) {
    mapa.set(`${normalizar(fila.modelo)}|${normalizar(fila.organizacion ?? '')}`, fila);
  }
  return mapa;
}

export async function verificarLmarena({ propuesta, tareas, muestra = false }) {
  const opciones = { tareas, log: () => {}, maxFilas: muestra ? 100 : 450 };
  let nueva = await descargarLmarena(opciones);
  if (nueva.ok) {
    const faltan = Object.keys(propuesta?.categorias ?? {}).filter((clave) => !nueva.categorias?.[clave]);
    if (faltan.length > 0) {
      await new Promise((r) => setTimeout(r, 8000));
      nueva = await descargarLmarena({ ...opciones, sinCache: true });
    }
  }
  if (!nueva.ok) {
    return { ok: false, licencia_cambiada: nueva.licencia_cambiada === true, motivo: nueva.motivo, datos: null };
  }
  if (nueva.licencia !== propuesta?.licencia) {
    return {
      ok: false,
      licencia_cambiada: true,
      motivo: `la licencia ha cambiado (antes ${propuesta?.licencia}, ahora ${nueva.licencia})`,
      datos: null,
    };
  }

  const motivos = [];
  let comparadas = 0;
  let leves = 0;
  let graves = 0;
  let categoriasFaltantes = 0;
  const limite = muestra ? 25 : 200;

  for (const [clave, bloque] of Object.entries(propuesta?.categorias ?? {})) {
    const nuevaBloque = nueva.categorias[clave];
    if (!nuevaBloque) {
      motivos.push(`ha desaparecido la categoría ${clave}`);
      graves += 1;
      continue;
    }
    const mapa = indice(nuevaBloque.filas);
    const filasComparar = (bloque.filas ?? [])
      .filter((f) => Number(f.posicion) <= 200)
      .slice(0, limite);
    for (const fila of filasComparar) {
      const actual = mapa.get(`${normalizar(fila.modelo)}|${normalizar(fila.organizacion ?? '')}`);
      comparadas += 1;
      if (!actual) {
        graves += 1;
        if (motivos.length < 5) motivos.push(`${clave}: ya no aparece «${fila.modelo}»`);
        continue;
      }
      const saltoPos = Math.abs(Number(fila.posicion) - Number(actual.posicion));
      const saltoNota = Math.abs(Number(fila.puntuacion) - Number(actual.puntuacion));
      if (saltoPos === 0 && saltoNota <= 0.02) continue;
      if (saltoPos <= 3 && saltoNota <= 2) {
        leves += 1;
        if (motivos.length < 5) motivos.push(`${clave}: «${fila.modelo}» cambia poco (${fila.posicion}/${fila.puntuacion} → ${actual.posicion}/${actual.puntuacion})`);
      } else {
        graves += 1;
        if (motivos.length < 5) motivos.push(`${clave}: «${fila.modelo}» cambia mucho (${fila.posicion}/${fila.puntuacion} → ${actual.posicion}/${actual.puntuacion})`);
      }
    }
  }

  if (comparadas === 0) {
    return { ok: false, motivo: 'no hay filas que comparar en LMArena', datos: null };
  }
  const gravesPermitidos = categoriasFaltantes === 0 && graves / comparadas <= 0.001;
  if ((graves === 0 || gravesPermitidos) && leves / comparadas <= 0.02) {
    return {
      ok: true,
      motivo: null,
      datos: nueva,
      comparadas,
      avisos: graves + leves > 0 ? [`LMArena cambió ${graves + leves} de ${comparadas} filas mientras se comprobaba; se publica la descarga nueva.`] : [],
      motivos,
    };
  }
  return {
    ok: false,
    motivo: `las cifras de LMArena no coinciden (${graves} graves y ${leves} leves de ${comparadas} filas)`,
    motivos,
    datos: null,
  };
}

function valorNumerico(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

export async function verificarEpoch({ propuesta, muestra = false }) {
  const nueva = await descargarEpoch({ log: () => {} });
  if (!nueva.ok) {
    return { ok: false, licencia_cambiada: nueva.licencia_cambiada === true, motivo: nueva.motivo, datos: null };
  }
  if (nueva.licencia !== propuesta?.licencia) {
    return {
      ok: false,
      licencia_cambiada: true,
      motivo: `la licencia ha cambiado (antes ${propuesta?.licencia}, ahora ${nueva.licencia})`,
      datos: null,
    };
  }

  const motivos = [];
  let comparadas = 0;
  let distintas = 0;
  const limite = muestra ? 20 : Infinity;

  for (const [id, bloque] of Object.entries(propuesta?.benchmarks ?? {})) {
    const nuevaBloque = nueva.benchmarks[id];
    if (!nuevaBloque) {
      motivos.push(`ha desaparecido el benchmark ${id}`);
      distintas += 1;
      continue;
    }
    const mapa = new Map();
    for (const f of nuevaBloque.resultados ?? []) {
      const clave = normalizar(f.modelo);
      const previo = mapa.get(clave);
      if (!previo || Number(f.puntuacion) > Number(previo.puntuacion)) mapa.set(clave, f);
    }
    for (const fila of (bloque.resultados ?? []).slice(0, limite)) {
      const actual = mapa.get(normalizar(fila.modelo));
      comparadas += 1;
      if (!actual) {
        distintas += 1;
        if (motivos.length < 5) motivos.push(`${id}: ya no aparece «${fila.modelo}»`);
        continue;
      }
      const a = valorNumerico(fila.puntuacion);
      const b = valorNumerico(actual.puntuacion);
      if (a === null || b === null || Math.abs(a - b) > 0.0002) {
        distintas += 1;
        if (motivos.length < 5) motivos.push(`${id}: «${fila.modelo}» cambia de nota (${a} → ${b})`);
      }
    }
  }

  if (comparadas === 0) return { ok: false, motivo: 'no hay filas que comparar en Epoch', datos: null };
  if (distintas > 0) {
    return {
      ok: false,
      motivo: `las cifras de Epoch no coinciden (${distintas} de ${comparadas} filas)`,
      motivos,
      datos: null,
    };
  }
  return { ok: true, motivo: null, datos: nueva, comparadas };
}

export async function verificarOpenrouter({ propuesta, limite = 50 }) {
  if (!process.env.OPENROUTER_API_KEY) {
    return { ok: false, saltada: true, motivo: 'falta OPENROUTER_API_KEY; no se publica ni se borra lo anterior', datos: null };
  }
  const nueva = await descargarOpenrouter({ limite, log: () => {} });
  if (!nueva.ok) return { ok: false, saltada: nueva.saltada === true, motivo: nueva.motivo, datos: null };
  if (nueva.licencia !== propuesta?.licencia) {
    return { ok: false, licencia_cambiada: true, motivo: 'la licencia de OpenRouter ha cambiado', datos: null };
  }
  if (String(nueva.fecha) !== String(propuesta?.fecha)) {
    return { ok: false, motivo: `OpenRouter ha cambiado de fecha de datos (${propuesta?.fecha} → ${nueva.fecha})`, datos: null };
  }

  const antes = new Map((propuesta?.modelos ?? []).slice(0, 10).map((m) => [m.modelo, m.posicion]));
  const ahora = new Map((nueva.modelos ?? []).slice(0, 10).map((m) => [m.modelo, m.posicion]));
  for (const [modelo, posicion] of antes) {
    if (ahora.get(modelo) !== posicion) {
      return { ok: false, motivo: `el ranking de OpenRouter no coincide (${modelo}: ${posicion} → ${ahora.get(modelo) ?? 'fuera'})`, datos: null };
    }
  }
  return { ok: true, motivo: null, datos: nueva };
}

export async function verificarModelsdev({ propuesta, proveedores, muestra = false }) {
  const nueva = await descargarModelsdev({ proveedores, log: () => {} });
  if (!nueva.ok) return { ok: false, saltada: nueva.saltada === true, motivo: nueva.motivo, datos: null };
  if (nueva.licencia !== propuesta?.licencia) {
    return { ok: false, licencia_cambiada: true, motivo: 'la licencia de models.dev ha cambiado', datos: null };
  }

  const motivos = [];
  const modelos = {};
  const campos = [
    'lee_imagenes',
    'lee_archivos',
    'lee_audio',
    'lee_video',
    'razona',
    'herramientas',
    'memoria_contexto',
    'fecha_lanzamiento',
  ];

  for (const [id, antes] of Object.entries(propuesta?.modelos ?? {})) {
    const ahora = nueva.modelos?.[id];
    if (!ahora) {
      motivos.push(`ya no está el modelo ${id}`);
      continue;
    }
    const diferencias = campos.filter((c) => JSON.stringify(antes?.[c]) !== JSON.stringify(ahora?.[c]));
    if (diferencias.length > 0) {
      motivos.push(`${id}: cambian ${diferencias.join(', ')}`);
      continue;
    }
    modelos[id] = ahora;
  }

  if (Object.keys(modelos).length === 0) {
    return { ok: false, motivo: `models.dev no coincide con lo descargado: ${motivos.slice(0, 3).join('; ')}`, datos: null };
  }
  return {
    ok: true,
    motivo: motivos.length ? `algunos modelos no coinciden: ${motivos.slice(0, 3).join('; ')}` : null,
    datos: { ...nueva, indice: propuesta?.indice ?? {}, modelos },
    avisos: motivos,
  };
}

const cacheFeeds = new Map();

async function feedDe(url) {
  if (cacheFeeds.has(url)) return cacheFeeds.get(url);
  const r = await pedir(url, { timeoutMs: 45000 });
  const resultado = r.ok && r.texto ? parsearFeed(r.texto) : null;
  cacheFeeds.set(url, resultado);
  return resultado;
}

export async function verificarEntradaModelo({ app, entrada, feeds, hoy }) {
  if (!entrada || typeof entrada !== 'object') return { ok: false, motivo: 'entrada vacía' };
  const nombre = String(entrada.nombre ?? '').trim();
  const cita = String(entrada.cita ?? '').replace(/\s+/g, ' ').trim();
  const plan = entrada.plan === 'gratis' ? 'gratis' : 'pago';
  const fuente = String(entrada.fuente ?? '').trim();

  if (!nombre || !cita) return { ok: false, motivo: 'faltan el modelo o la cita' };
  if (cita.length < 12 || cita.length > 300) return { ok: false, motivo: 'la cita no mide entre 12 y 300 caracteres' };
  if (entrada.fecha && String(entrada.fecha) > hoy) return { ok: false, motivo: 'la fecha del anuncio es futura' };

  const planFeed = (feeds ?? []).find((f) => f.url === fuente);
  if (!planFeed) return { ok: false, motivo: 'la fuente no es un RSS oficial configurado para esta app' };

  let encontrada = null;
  for (const cfg of feeds) {
    const feed = await feedDe(cfg.url);
    if (!feed) continue;
    for (const item of feed.items) {
      const texto = [item.titulo, item.contenido].filter(Boolean).join('\n\n');
      if (normalizar(texto).includes(normalizar(cita))) {
        encontrada = { item, feed: cfg.url, texto };
        break;
      }
    }
    if (encontrada) break;
  }
  if (!encontrada) return { ok: false, motivo: 'la cita ya no aparece literalmente en el RSS oficial' };

  if (!normalizar(entrada.cita).includes(normalizar(nombre))) {
    return { ok: false, motivo: `la cita no menciona el modelo «${nombre}»` };
  }
  if (!RE_ENLACE.test(cita)) {
    return { ok: false, motivo: 'la cita no dice claramente que ese plan use ese modelo' };
  }
  if (plan === 'gratis' && !RE_GRATIS.test(cita)) {
    return { ok: false, motivo: 'la cita no dice que sea el plan gratis' };
  }
  if (plan === 'pago' && !RE_PAGO.test(cita)) {
    return { ok: false, motivo: 'la cita no dice que sea un plan de pago' };
  }
  return {
    ok: true,
    motivo: null,
    entrada: {
      nombre,
      id_lmarena: entrada.id_lmarena ?? null,
      id_modelsdev: entrada.id_modelsdev ?? null,
      fuente: encontrada.feed,
      cita,
      fecha: encontrada.item.fecha ?? entrada.fecha ?? hoy,
    },
  };
}

export function planesDeConfig(fuentes, app) {
  const cfg = fuentes?.apps?.[app];
  return Array.isArray(cfg?.feeds) ? cfg.feeds : [];
}





