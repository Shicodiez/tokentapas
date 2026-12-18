import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  MAX_MONTAJES,
  comprobarRepoGitHub,
  claveMontaje,
  elegirPorFecha,
  itemHNApto,
  normalizarItemHN,
  parsearRepoGitHub,
  secuenciaCopiada,
  validarMontaje,
} from '../../comun/lo-que-se-cuece.mjs';
import { escribirJson, leerJson } from './comun.mjs';
import { claveURL, estable, hash } from '../../comun/util.mjs';
import { BLOQUE_ESTILO } from '../../comun/estilo.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS } from '../../comun/piezas-peligrosas.mjs';

const RUTA_PROPUESTA = ['agentes', 'borradores', 'montajes', 'propuesta.json'];
const RUTA_ESTADO = ['agentes', 'redactor', 'estado', 'montajes-usados.json'];
const RUTA_PUBLICADOS = ['data', 'montajes.json'];
const RUTA_REVISION = ['agentes', 'revisor', 'estado', 'montajes.json'];
const RUTA_FUENTES = ['agentes', 'redactor', 'montajes', 'fuentes.json'];

const SISTEMA = `Eres el Redactor de TokenTapas. Escribes, con tus propias palabras, una ficha corta de un proyecto que alguien ha enseñado en Hacker News («Show HN»).

TU TRABAJO
- Te doy el título, el texto del autor y, si hay, la ficha y el README de su repositorio.
- Cuenta qué es, por qué puede interesar y una idea que el lector pueda copiar con su IA de siempre.
- NUNCA copies frases del texto original: ni una secuencia de 8 palabras seguidas.
- No inventes datos que no estén en el texto o en el README.
- Escribe en castellano sencillo, para todos los niveles; si hace falta saber algo técnico, dilo en una frase.

REGLAS
- Nada de países, regiones, continentes ni ciudades.
- Nada de precios, cifras de dinero, ofertas, descuentos, pruebas gratis ni nombres de planes de pago (Plus, Pro, Max, Go…). SÍ puedes decir que algo se puede usar gratis o que es de pago, y los límites del uso gratis, pero solo si la fuente lo dice (regla del 18 dic 2026).
- Nada de promesas de ganar dinero ni beneficios garantizados.
- Nada de enlaces dentro de los textos.
- Si el proyecto es de cripto, apuestas, contenido adulto, salud, abogacía, dinero, vigilancia, spam, saltarse normas, imitar personas reales o hacking, descártalo.
- Puedes contar proyectos técnicos; si hace falta usar código, la terminal o una API, dilo en una frase y marca el nivel «avanzado».

${BLOQUE_SEGURIDAD_PELIGROSAS}

${BLOQUE_ESTILO}

FORMATO DE RESPUESTA (solo JSON, sin markdown)
{
  "descartar": false,
  "titulo": "10-90 caracteres, qué es, en castellano",
  "que_es": "una frase de 8-35 palabras",
  "por_que_mola": "una frase de 8-35 palabras",
  "idea_para_ti": "una frase de 8-40 palabras que empiece por «Pídele a tu IA que…» o similar",
  "nivel": "facil|medio|avanzado"
}

Si hay que descartarlo:
{"descartar": true, "motivo": "..."}`;

function ruta(raiz, partes) {
  return path.join(raiz, ...partes);
}

function estadoVacio() {
  return { version: 1, actualizado: null, usados: [] };
}

function normalizarEstado(crudo) {
  if (!crudo || typeof crudo !== 'object') return estadoVacio();
  return {
    version: 1,
    actualizado: crudo.actualizado ?? null,
    usados: Array.isArray(crudo.usados) ? crudo.usados.slice(-500) : [],
  };
}

async function propuestaPendiente(raiz) {
  const propuesta = await leerJson(ruta(raiz, RUTA_PROPUESTA), null);
  if (!propuesta) return false;
  const revision = await leerJson(ruta(raiz, RUTA_REVISION), null);
  if (!revision) return true;
  if (revision.hash && revision.hash !== hash(estable(propuesta), 64)) return false;
  if (revision.estado === 'rechazado') return false;
  return true;
}

function clavesDe(item) {
  const claves = [];
  const hilo = item?.hilo_hn ?? (item?.id ? `https://news.ycombinator.com/item?id=${item.id}` : null);
  if (hilo) claves.push(`h:${claveURL(hilo)}`);
  const enlace = item?.enlace ?? item?.url ?? null;
  if (enlace) claves.push(`e:${claveURL(enlace)}`);
  if (item?.repo) claves.push(`r:${claveURL(item.repo)}`);
  return claves;
}

function yaVisto(item, vistos) {
  return clavesDe(item).some((c) => vistos.has(c));
}

async function leerJsonCon(pedirImpl, url, opciones) {
  const respuesta = await pedirImpl(url, opciones);
  if (!respuesta?.ok || typeof respuesta.texto !== 'string') return { ok: false, motivo: respuesta?.motivo };
  try {
    return { ok: true, datos: JSON.parse(respuesta.texto.replace(/^\uFEFF/, '')) };
  } catch {
    return { ok: false, motivo: 'la respuesta no es JSON' };
  }
}

async function buscarHN({ pedirImpl, cfg, hoy }) {
  const base = cfg?.endpoint_busqueda ?? 'https://hn.algolia.com/api/v1/search_by_date';
  const dias = Number(cfg?.dias ?? 14);
  const puntos = Number(cfg?.puntos_minimos ?? 20);
  const max = Number(cfg?.max_candidatos ?? 100);
  const desde = Math.floor(new Date(`${hoy}T00:00:00Z`).getTime() / 1000) - dias * 86400;
  const url =
    `${base}?tags=show_hn&numericFilters=${encodeURIComponent(`created_at_i>${desde},points>=${puntos}`)}` +
    `&hitsPerPage=${max}`;
  const respuesta = await leerJsonCon(pedirImpl, url, { timeoutMs: 45000 });
  if (!respuesta.ok) return { ok: false, motivo: respuesta.motivo ?? 'no se ha podido leer Hacker News' };
  const hits = Array.isArray(respuesta.datos?.hits) ? respuesta.datos.hits : [];
  return { ok: true, items: hits.map(normalizarItemHN) };
}

async function proponer({ item, repo, hoy, preguntarImpl, maxIntentos = 2 }) {
  let feedback = [];
  for (let intento = 1; intento <= maxIntentos; intento += 1) {
    let salida;
    try {
      const respuesta = await preguntarImpl({
        sistema: SISTEMA,
        usuario: [
          `Fecha de hoy: ${hoy}`,
          `Título original: ${item.titulo}`,
          '',
          'TEXTO DEL AUTOR:',
          item.texto || '(sin texto)',
          '',
          repo
            ? [
                'REPOSITORIO (ficha):',
                `Nombre: ${repo.repo.nombre}`,
                `Descripción: ${repo.repo.descripcion ?? '(sin descripción)'}`,
                `Licencia: ${repo.repo.licencia ?? 'sin licencia'}`,
                '',
                'README (recorte):',
                repo.readme.slice(0, 6000),
              ].join('\n')
            : 'REPOSITORIO: no hay.',
          '',
          'Devuelve ahora el JSON de la ficha.',
          feedback.length ? `\nCORRIGE ESTOS PROBLEMAS:\n${feedback.map((e) => `- ${e}`).join('\n')}` : '',
        ].join('\n'),
        maxTokens: 1400,
      });
      salida = respuesta?.json ?? respuesta;
    } catch (error) {
      return { ok: false, transitorio: true, motivo: `DeepSeek ha fallado: ${error.message}` };
    }

    const validado = validarMontaje({ salida, item, repo, hoy });
    if (validado.ok || validado.descartado) return validado;
    feedback = validado.errores ?? [];
  }
  return { ok: false, descartado: true, motivo: `no ha pasado la comprobación: ${feedback.slice(0, 4).join('; ')}` };
}

export async function ejecutarMontajes({
  raiz,
  hoy,
  pedirImpl = pedir,
  preguntarImpl = preguntarDeepSeek,
  maxIntentos = 5,
} = {}) {
  const registro = { seleccionado: null, propuesta: null, descartados: [], avisos: [], estado: 'ok' };

  if (!process.env.DEEPSEEK_API_KEY) {
    registro.avisos.push('No se mira ningún montaje: falta la clave de DeepSeek.');
    return { registro, estado: 'ok', texto: 'No se ha mirado ningún montaje: falta la clave de DeepSeek.' };
  }

  if (await propuestaPendiente(raiz)) {
    registro.avisos.push('Ya hay una propuesta de montaje esperando al Revisor o al Publicador.');
    return { registro, estado: 'ok', texto: 'Ya hay un montaje esperando.' };
  }

  const publicados = await leerJson(ruta(raiz, RUTA_PUBLICADOS), []);
  if (Array.isArray(publicados) && publicados.some((p) => p?.fecha === hoy)) {
    registro.avisos.push('Ya hay un montaje publicado hoy.');
    return { registro, estado: 'ok', texto: 'Ya hay un montaje publicado hoy.' };
  }

  const cfg = (await leerJson(ruta(raiz, RUTA_FUENTES), null)) ?? {};
  const busqueda = await buscarHN({ pedirImpl, cfg, hoy });
  if (!busqueda.ok) {
    registro.estado = 'fallo';
    registro.avisos.push(`No se puede leer Hacker News: ${busqueda.motivo}.`);
    return {
      registro,
      estado: 'fallo',
      texto: `No se puede leer Hacker News: ${busqueda.motivo}.`,
      avisoControl: { nivel: 'ojo', texto: `Lo que monta la gente: ${busqueda.motivo}.`, tipo: 'fuente', fuente: null },
    };
  }

  const estado = normalizarEstado(await leerJson(ruta(raiz, RUTA_ESTADO), null));
  const vistos = new Set();
  for (const u of estado.usados) for (const c of clavesDe(u)) vistos.add(c);
  for (const p of Array.isArray(publicados) ? publicados : []) for (const c of clavesDe(p)) vistos.add(c);

  const candidatos = busqueda.items.filter(
    (item) => itemHNApto(item, { hoy, dias: cfg?.dias ?? 14, puntosMinimos: cfg?.puntos_minimos ?? 20 }) && !yaVisto(item, vistos),
  );
  if (candidatos.length === 0) {
    registro.avisos.push('No hay ningún «Show HN» de IA que encaje y no se haya usado.');
    return { registro, estado: 'ok', texto: 'No hay ningún montaje nuevo que encaje.' };
  }

  const base = elegirPorFecha(candidatos, hoy);
  const indice = base ? candidatos.indexOf(base) : 0;
  const cola = [...candidatos.slice(indice), ...candidatos.slice(0, indice)].slice(0, maxIntentos);

  for (const item of cola) {
    registro.seleccionado = { hilo_hn: item.id, titulo: item.titulo };
    let repo = null;
    const parser = parsearRepoGitHub(item.enlace);
    if (parser) {
      const comprobado = await comprobarRepoGitHub({
        owner: parser.owner,
        repo: parser.repo,
        token: process.env.GITHUB_TOKEN,
        pedirImpl,
      });
      if (!comprobado.ok) {
        registro.descartados.push({ hilo_hn: item.id, motivo: `repositorio: ${comprobado.motivo}` });
        continue;
      }
      if (comprobado.repo.archivado) {
        registro.descartados.push({ hilo_hn: item.id, motivo: 'el repositorio está archivado' });
        estado.usados.push({
          hilo_hn: `https://news.ycombinator.com/item?id=${item.id}`,
          enlace: item.enlace,
          titulo: item.titulo,
          fecha: hoy,
          estado: 'rechazado',
          motivo: 'el repositorio está archivado',
        });
        continue;
      }
      repo = comprobado;
    }

    const resultado = await proponer({ item, repo, hoy, preguntarImpl });
    if (!resultado.ok) {
      if (resultado.transitorio) {
        registro.estado = 'fallo';
        registro.avisos.push(`DeepSeek ha fallado: ${resultado.motivo}.`);
        break;
      }
      const motivo = resultado.motivo ?? (resultado.errores ?? []).join('; ');
      registro.descartados.push({ hilo_hn: item.id, motivo });
      estado.usados.push({
        hilo_hn: `https://news.ycombinator.com/item?id=${item.id}`,
        enlace: item.enlace,
        titulo: item.titulo,
        fecha: hoy,
        estado: 'rechazado',
        motivo,
      });
      continue;
    }

    const propuesta = {
      ...resultado.datos,
      original: { titulo: item.titulo, texto: item.texto, enlace: item.enlace },
    };
    await escribirJson(ruta(raiz, RUTA_PROPUESTA), propuesta);

    estado.usados.push({
      hilo_hn: propuesta.hilo_hn,
      enlace: item.enlace,
      titulo: propuesta.titulo,
      fecha: hoy,
      estado: 'propuesto',
    });
    estado.actualizado = new Date().toISOString();
    await escribirJson(ruta(raiz, RUTA_ESTADO), estado);

    registro.propuesta = { archivo: ruta(raiz, RUTA_PROPUESTA), titulo: propuesta.titulo, hilo_hn: propuesta.hilo_hn };
    registro.avisos.push(`Propuesta de montaje: «${propuesta.titulo}».`);
    return { registro, estado: 'ok', texto: `Ha dejado una propuesta de montaje: «${propuesta.titulo}».` };
  }

  estado.actualizado = new Date().toISOString();
  await escribirJson(ruta(raiz, RUTA_ESTADO), estado);
  if (registro.estado === 'fallo') {
    registro.avisos.push('No se ha podido preparar ningún montaje por un fallo temporal de DeepSeek.');
    return { registro, estado: 'fallo', texto: 'No se ha podido preparar el montaje.' };
  }
  registro.avisos.push('Ningún «Show HN» apto ha pasado la redacción de hoy.');
  return { registro, estado: 'ok', texto: 'Ningún montaje confirmado hoy.' };
}

export { MAX_MONTAJES };
export { secuenciaCopiada };
