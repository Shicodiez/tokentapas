import { normalizar } from '../../comun/util.mjs';
import { descargarLmarena } from '../../explorador/lib/lmarena.mjs';
import { descargarEpoch } from '../../explorador/lib/epoch.mjs';
import { descargarOpenrouter } from '../../explorador/lib/openrouter.mjs';
import { descargarModelsdev } from '../../explorador/lib/modelsdev.mjs';

function indice(filas) {
  const mapa = new Map();
  for (const fila of filas ?? []) {
    mapa.set(`${normalizar(fila.modelo)}|${normalizar(fila.organizacion ?? '')}`, fila);
  }
  return mapa;
}

// LMArena puede tener dos filas con el mismo nombre y la misma empresa (26 dic 2026: «Qwen3.8-27B» en los puestos 80 y 92).
// Con un solo hueco por nombre se comparaba una con la otra, «no coincidían» y el ranking dejaba de publicarse: se compara con la más parecida.
function indiceRepetidos(filas) {
  const mapa = new Map();
  for (const fila of filas ?? []) {
    const clave = `${normalizar(fila.modelo)}|${normalizar(fila.organizacion ?? '')}`;
    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave).push(fila);
  }
  return mapa;
}
const masParecida = (fila, lista) => [...(lista ?? [])].sort((a, b) =>
  Math.abs(Number(fila.posicion) - Number(a.posicion)) - Math.abs(Number(fila.posicion) - Number(b.posicion)))[0];

function datoTexto(valor) {
  return valor === null || valor === undefined || valor === '' ? 'sin dato' : String(valor);
}

export async function verificarLmarena({ propuesta, tareas, muestra = false, descargar = descargarLmarena }) {
  const opciones = { tareas, log: () => {}, maxFilas: muestra ? 100 : 450 };
  let nueva = await descargar(opciones);
  if (nueva.ok) {
    const faltan = Object.keys(propuesta?.categorias ?? {}).filter((clave) => !nueva.categorias?.[clave]);
    if (faltan.length > 0) {
      await new Promise((r) => setTimeout(r, 8000));
      nueva = await descargar({ ...opciones, sinCache: true });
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
    const mapa = indiceRepetidos(nuevaBloque.filas);
    const filasComparar = (bloque.filas ?? [])
      .filter((f) => Number(f.posicion) <= 200)
      .slice(0, limite);
    for (const fila of filasComparar) {
      const actual = masParecida(fila, mapa.get(`${normalizar(fila.modelo)}|${normalizar(fila.organizacion ?? '')}`));
      comparadas += 1;
      if (!actual) {
        graves += 1;
        if (motivos.length < 5) motivos.push(`${clave}: ya no aparece «${datoTexto(fila.modelo)}»`);
        continue;
      }
      const saltoPos = Math.abs(Number(fila.posicion) - Number(actual.posicion));
      const saltoNota = Math.abs(Number(fila.puntuacion) - Number(actual.puntuacion));
      if (saltoPos === 0 && saltoNota <= 0.02) continue;
      if (saltoPos <= 3 && saltoNota <= 2) {
        leves += 1;
        if (motivos.length < 5) {
          motivos.push(
            `${clave}: «${datoTexto(fila.modelo)}» cambia poco (${datoTexto(fila.posicion)}/${datoTexto(fila.puntuacion)} → ${datoTexto(actual.posicion)}/${datoTexto(actual.puntuacion)})`,
          );
        }
      } else {
        graves += 1;
        if (motivos.length < 5) {
          motivos.push(
            `${clave}: «${datoTexto(fila.modelo)}» cambia mucho (${datoTexto(fila.posicion)}/${datoTexto(fila.puntuacion)} → ${datoTexto(actual.posicion)}/${datoTexto(actual.puntuacion)})`,
          );
        }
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

export async function verificarEpoch({ propuesta, muestra = false, descargar = descargarEpoch }) {
  const nueva = await descargar({ log: () => {} });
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

export async function verificarOpenrouter({ propuesta, limite = 50, desde = null }) {
  if (!process.env.OPENROUTER_API_KEY) {
    return { ok: false, saltada: true, motivo: 'falta OPENROUTER_API_KEY; no se publica ni se borra lo anterior', datos: null };
  }
  const { dias = null, ...nueva } = await descargarOpenrouter({ limite, desde, log: () => {} });
  if (!nueva.ok) return { ok: false, saltada: nueva.saltada === true, motivo: nueva.motivo, datos: null };
  if (nueva.licencia !== propuesta?.licencia) {
    return { ok: false, licencia_cambiada: true, motivo: 'la licencia de OpenRouter ha cambiado', datos: null };
  }
  // La serie diaria se guarda aunque el ranking del día no cuadre con el del Explorador.
  if (String(nueva.fecha) !== String(propuesta?.fecha)) {
    return { ok: false, serie: { datos: nueva, dias }, motivo: `OpenRouter ha cambiado de fecha de datos (${propuesta?.fecha} → ${nueva.fecha})`, datos: null };
  }

  const antes = new Map((propuesta?.modelos ?? []).slice(0, 10).map((m) => [m.modelo, m.posicion]));
  const ahora = new Map((nueva.modelos ?? []).slice(0, 10).map((m) => [m.modelo, m.posicion]));
  for (const [modelo, posicion] of antes) {
    if (ahora.get(modelo) !== posicion) {
      return { ok: false, serie: { datos: nueva, dias }, motivo: `el ranking de OpenRouter no coincide (${modelo}: ${posicion} → ${ahora.get(modelo) ?? 'fuera'})`, datos: null };
    }
  }
  return { ok: true, motivo: null, datos: nueva, serie: { datos: nueva, dias } };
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
