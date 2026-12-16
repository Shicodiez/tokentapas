// Control de novedades repetidas. Si en los últimos 7 días ya ha salido el
// mismo producto o modelo, no se vuelve a publicar; si llegan varias del mismo
// lanzamiento, se queda una sola. Además, como mucho una novedad al día por
// compañía, salvo que solo haya una compañía con algo que contar.

import { diasEntre, normalizarTexto } from './comun.mjs';
import { leerBorradoresExistentes } from './usadas.mjs';
import { empresaCanonica } from '../../comun/empresa.mjs';

const VENTANA_DIAS = 7;

// Los nombres se comparan sin acentos ni puntuación. Cada patrón devuelve una
// clave estable («nano banana 3», «gemini 4», «gpt 5»...).
const MODELOS = [
  [/\bnano banana\s+(\d+(?:\.\d+)?)\b/, (m) => `nano banana ${m[1]}`],
  [/\bnano banana\b/, () => 'nano banana'],
  [/\bgemini\s+(omni\s+)?(\d+(?:\.\d+)?)\b/, (m) => `gemini ${m[1] ? 'omni ' : ''}${m[2]}`],
  [/\bchatgpt\s*(\d+(?:\.\d+)?[a-z]?)\b/, (m) => `chatgpt ${m[1]}`],
  [/\bgpt\s*(\d+(?:\.\d+)?[a-z]?)\b/, (m) => `gpt ${m[1]}`],
  [/\bclaude\s+(\d+(?:\.\d+)?)\b/, (m) => `claude ${m[1]}`],
  [/\bsora\s+(\d+(?:\.\d+)?)\b/, (m) => `sora ${m[1]}`],
  [/\bgrok\s+(\d+(?:\.\d+)?)\b/, (m) => `grok ${m[1]}`],
  [/\bllama\s+(\d+(?:\.\d+)?)\b/, (m) => `llama ${m[1]}`],
  [/\bqwen\s+(\d+(?:\.\d+)?)\b/, (m) => `qwen ${m[1]}`],
  [/\bdeepseek\s+([a-z]?\d+(?:\.\d+)?)\b/, (m) => `deepseek ${m[1]}`],
  [/\bkimi\s+([a-z]?\d+(?:\.\d+)?)\b/, (m) => `kimi ${m[1]}`],
  [/\bmistral\s+([a-z]?\d+(?:\.\d+)?)\b/, (m) => `mistral ${m[1]}`],
  [/\bglm\s+(\d+(?:\.\d+)?)\b/, (m) => `glm ${m[1]}`],
  [/\bflux\s+(\d+(?:\.\d+)?)\b/, (m) => `flux ${m[1]}`],
  [/\bmidjourney\s+(\d+(?:\.\d+)?)\b/, (m) => `midjourney ${m[1]}`],
  [/\bveo\s+(\d+(?:\.\d+)?)\b/, (m) => `veo ${m[1]}`],
  [/\bwan\s+(\d+(?:\.\d+)?)\b/, (m) => `wan ${m[1]}`],
  [/\bpika\s+(\d+(?:\.\d+)?)\b/, (m) => `pika ${m[1]}`],
  [/\bkling\s+(\d+(?:\.\d+)?)\b/, (m) => `kling ${m[1]}`],
  [/\bstable diffusion\s+(\d+(?:\.\d+)?)\b/, (m) => `stable diffusion ${m[1]}`],
  [/\bdall e\s+(\d+(?:\.\d+)?)\b/, (m) => `dall e ${m[1]}`],
  [/\brunway gen\s+(\d+(?:\.\d+)?)\b/, (m) => `runway gen ${m[1]}`],
  [/\bseedance\s+(\d+(?:\.\d+)?)\b/, (m) => `seedance ${m[1]}`],
  [/\bhailuo\s+(\d+(?:\.\d+)?)\b/, (m) => `hailuo ${m[1]}`],
];

export function productoDeTexto(texto) {
  const t = normalizarTexto(texto);
  if (!t) return null;
  for (const [patron, clave] of MODELOS) {
    const m = t.match(patron);
    if (m) return clave(m).replace(/\s+/g, ' ').trim();
  }
  return null;
}

export function productoDeCandidato(candidato) {
  const titulo = [
    candidato?.titulo,
    candidato?.tituloFuente,
    candidato?.datos?.anuncio?.titulo,
  ]
    .filter(Boolean)
    .join(' ');
  const enTitulo = productoDeTexto(titulo);
  if (enTitulo) return enTitulo;
  return productoDeTexto(String(candidato?.textoFuente ?? '').slice(0, 800));
}

export function empresaDe(candidato) {
  if (candidato?.slug) return candidato.slug;
  const empresa = candidato?.empresa ?? null;
  if (!empresa) return null;
  const canonica = empresaCanonica(empresa);
  if (canonica === 'spacexsi') return 'grok';
  return canonica || empresa;
}

function dentroDeVentana(fecha, hoy, dias = VENTANA_DIAS) {
  const diferencia = diasEntre(fecha, hoy);
  return diferencia !== null && diferencia >= 0 && diferencia <= dias;
}

export function recientesDeUsadas(usadas) {
  const lista = Array.isArray(usadas?.usadas) ? usadas.usadas : [];
  return lista.map((u) => ({
    fecha: u?.fecha ?? null,
    empresa: u?.ia ?? null,
    producto: productoDeTexto(`${u?.titulo ?? ''} ${u?.titulo_fuente ?? ''}`),
    titulo: u?.titulo ?? u?.titulo_fuente ?? null,
  }));
}

export async function cargarRecientes({ dirs = [] } = {}) {
  const salida = [];
  for (const dir of dirs) {
    for (const entrada of await leerBorradoresExistentes(dir)) {
      salida.push({
        archivo: entrada.archivo,
        fecha: entrada.fecha,
        empresa: entrada.ia,
        producto: productoDeTexto(entrada.titulo),
        titulo: entrada.titulo,
      });
    }
  }
  return salida;
}

export function priorizarCandidatos({ candidatos = [], recientes = [], hoy } = {}) {
  const productosRecientes = new Set();
  const empresasConNovedadHoy = new Set();

  for (const r of recientes) {
    if (!r || !dentroDeVentana(r.fecha, hoy)) continue;
    if (r.producto) productosRecientes.add(r.producto);
    if (r.empresa && diasEntre(r.fecha, hoy) === 0) empresasConNovedadHoy.add(r.empresa);
  }

  const primeraPorEmpresa = [];
  const resto = [];
  const empresasVistas = new Set(empresasConNovedadHoy);
  const productosVistos = new Set(productosRecientes);
  const descartados = [];

  for (const candidato of candidatos) {
    const producto = productoDeCandidato(candidato);
    if (producto && productosVistos.has(producto)) {
      descartados.push({
        candidato,
        motivo: `repetida: ya hay otra novedad de «${producto}» en los últimos 7 días o en esta misma pasada`,
      });
      continue;
    }
    if (producto) productosVistos.add(producto);

    const empresa = empresaDe(candidato);
    if (empresa && empresasVistas.has(empresa)) {
      resto.push(candidato);
    } else {
      primeraPorEmpresa.push(candidato);
      if (empresa) empresasVistas.add(empresa);
    }
  }

  return { ordenados: [...primeraPorEmpresa, ...resto], descartados };
}

export function esRepetida({ titulo, texto = '', hoy, recientes = [], exceptoArchivo = null, dias = VENTANA_DIAS } = {}) {
  const producto = productoDeTexto(`${titulo ?? ''} ${String(texto ?? '').slice(0, 800)}`);
  if (!producto) return null;
  for (const r of recientes) {
    if (!r || (exceptoArchivo && r.archivo === exceptoArchivo)) continue;
    if (!dentroDeVentana(r.fecha, hoy, dias)) continue;
    if (r.producto === producto) {
      return { producto, fecha: r.fecha, titulo: r.titulo ?? null, archivo: r.archivo ?? null };
    }
  }
  return null;
}

export function motivoRepetida(args) {
  const repetida = esRepetida(args);
  if (!repetida) return null;
  const cuando = repetida.fecha ? ` (${repetida.fecha})` : '';
  return `repetida: ya hay una novedad de «${repetida.producto}» en los últimos 7 días${cuando}.`;
}
