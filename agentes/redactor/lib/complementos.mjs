import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  MAX_COMPLEMENTOS,
  comprobarRepoGitHub,
  elegirPorFecha,
  esDeLas10Companias,
  hablaDeIA,
  licenciaLibre,
  motivoDescarteCategoria,
  motivoNoComplemento,
  pideClaveObligatoria,
  validarComplemento,
} from '../../comun/lo-que-se-cuece.mjs';
import { claveURL, estable, hash } from '../../comun/util.mjs';
import { escribirJson, leerJson } from './comun.mjs';
import { BLOQUE_ESTILO } from '../../comun/estilo.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS } from '../../comun/piezas-peligrosas.mjs';

const RUTA_PROPUESTA = ['agentes', 'borradores', 'complementos', 'propuesta.json'];
const RUTA_ESTADO = ['agentes', 'redactor', 'estado', 'complementos-usados.json'];
const RUTA_PUBLICADOS = ['data', 'complementos.json'];
const RUTA_REVISION = ['agentes', 'revisor', 'estado', 'complementos.json'];
const RUTA_FUENTES = ['agentes', 'redactor', 'complementos', 'fuentes.json'];

const SISTEMA = `Eres el Redactor de TokenTapas. Escribes, con tus propias palabras, una ficha corta de un complemento pequeño hecho por la gente.

TU TRABAJO
- Te doy la ficha del repositorio y su README.
- Cuenta qué hace, para quién es y una precaución útil (permisos que pide, si se instala a mano, si necesita un modelo en tu ordenador…).
- NUNCA copies frases del README: ni una secuencia de 8 palabras seguidas.
- No inventes datos que no estén en el README o en la ficha.
- Escribe en castellano sencillo, para todos los niveles; si hace falta saber algo técnico, dilo en una frase.

REGLAS
- Nada de países, regiones, continentes ni ciudades.
- Nada de precios, cifras de dinero, ofertas, descuentos, pruebas gratis ni nombres de planes de pago (Plus, Pro, Max, Go…). SÍ puedes decir que algo se puede usar gratis o que es de pago, y los límites del uso gratis, pero solo si la fuente lo dice (regla del 18 dic 2026).
- Nada de promesas de ganar dinero ni beneficios garantizados.
- Nada de enlaces dentro de los textos.
- Si es de cripto, apuestas, contenido adulto, salud, abogacía, dinero, vigilancia, spam, saltarse normas, imitar personas reales o hacking, descártalo.
- Si dice saltarse los límites de una IA, usar su web «sin cuenta» o «gratis sin límite», o leer sesiones del navegador, descártalo.
- Puedes contar complementos técnicos; si hace falta usar código, la terminal o una API, dilo en una frase y marca el nivel «avanzado».

${BLOQUE_SEGURIDAD_PELIGROSAS}

${BLOQUE_ESTILO}

DÓNDE SE INSTALA (elige uno)
navegador | vscode | obsidian | movil | ordenador | otro

FORMATO DE RESPUESTA (solo JSON, sin markdown)
{
  "descartar": false,
  "nombre": "el nombre del proyecto tal cual",
  "donde": "uno de los seis valores",
  "que_hace": "una frase de 8-35 palabras",
  "para_quien": "una frase corta de 4-20 palabras",
  "ojo": "una frase de 6-30 palabras con la precaución que toque",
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

async function leerJsonCon(pedirImpl, url, opciones) {
  const respuesta = await pedirImpl(url, opciones);
  if (!respuesta?.ok || typeof respuesta.texto !== 'string') return { ok: false, motivo: respuesta?.motivo };
  try {
    return { ok: true, datos: JSON.parse(respuesta.texto.replace(/^\uFEFF/, '')) };
  } catch {
    return { ok: false, motivo: 'la respuesta no es JSON' };
  }
}

function dentroDeDias(fecha, hoy, dias) {
  const a = new Date(`${String(fecha ?? '').slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${hoy}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return b - a <= dias * 86400000;
}

async function buscarRepos({ pedirImpl, cfg, hoy, token }) {
  const base = cfg?.endpoint_busqueda ?? 'https://api.github.com/search/repositories';
  const busquedas = Array.isArray(cfg?.busquedas) && cfg.busquedas.length > 0
    ? cfg.busquedas
    : ['topic:chrome-extension IA'];
  const estrellas = Number(cfg?.estrellas_minimas ?? 200);
  const dias = Number(cfg?.dias_cambios ?? 90);
  const vistos = new Set();
  const repos = [];

  for (const consulta of busquedas) {
    const url = `${base}?q=${encodeURIComponent(consulta)}&sort=stars&order=desc&per_page=30`;
    const respuesta = await leerJsonCon(pedirImpl, url, {
      timeoutMs: 45000,
      headers: {
        Accept: 'application/vnd.github+json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!respuesta.ok) continue;
    for (const item of Array.isArray(respuesta.datos?.items) ? respuesta.datos.items : []) {
      const urlRepo = String(item?.html_url ?? '').trim();
      if (!urlRepo || vistos.has(claveURL(urlRepo))) continue;
      const owner = String(item?.owner?.login ?? '').trim();
      const nombre = String(item?.name ?? '').trim();
      const descripcion = String(item?.description ?? '').trim();
      const topics = Array.isArray(item?.topics) ? item.topics.join(' ') : '';
      if (Number(item?.stargazers_count ?? 0) < estrellas) continue;
      if (item?.archived === true) continue;
      if (!dentroDeDias(item?.pushed_at, hoy, dias)) continue;
      if (!licenciaLibre(item?.license?.spdx_id)) continue;
      if (!hablaDeIA(`${nombre} ${descripcion} ${topics}`)) continue;
      if (esDeLas10Companias({ owner, repo: nombre, descripcion })) continue;
      if (motivoNoComplemento(`${nombre} ${descripcion}`)) continue;
      if (motivoDescarteCategoria(`${nombre} ${descripcion} ${topics}`)) continue;
      vistos.add(claveURL(urlRepo));
      repos.push({
        owner,
        nombre,
        url: urlRepo,
        descripcion,
        estrellas: Number(item.stargazers_count ?? 0),
        ultimo_cambio: String(item.pushed_at ?? '').slice(0, 10) || null,
        licencia: item.license.spdx_id,
      });
    }
  }

  return repos;
}

async function proponer({ repo, readme, hoy, preguntarImpl, maxIntentos = 2 }) {
  let feedback = [];
  for (let intento = 1; intento <= maxIntentos; intento += 1) {
    let salida;
    try {
      const respuesta = await preguntarImpl({
        sistema: SISTEMA,
        usuario: [
          `Fecha de hoy: ${hoy}`,
          `Repositorio: ${repo.repo.full_name}`,
          `Descripción: ${repo.repo.descripcion ?? '(sin descripción)'}`,
          `Licencia: ${repo.repo.licencia ?? 'sin licencia'}`,
          `Estrellas: ${repo.repo.estrellas}`,
          '',
          'README (recorte):',
          String(readme ?? '').slice(0, 8000),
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

    const validado = validarComplemento({ salida, repo: repo.repo, readme, hoy });
    if (validado.ok || validado.descartado) return validado;
    feedback = validado.errores ?? [];
  }
  return { ok: false, descartado: true, motivo: `no ha pasado la comprobación: ${feedback.slice(0, 4).join('; ')}` };
}

export async function ejecutarComplementos({
  raiz,
  hoy,
  pedirImpl = pedir,
  preguntarImpl = preguntarDeepSeek,
  maxIntentos = 5,
} = {}) {
  const registro = { seleccionado: null, propuesta: null, descartados: [], avisos: [], estado: 'ok' };

  if (!process.env.DEEPSEEK_API_KEY) {
    registro.avisos.push('No se mira ningún complemento: falta la clave de DeepSeek.');
    return { registro, estado: 'ok', texto: 'No se ha mirado ningún complemento: falta la clave de DeepSeek.' };
  }

  if (await propuestaPendiente(raiz)) {
    registro.avisos.push('Ya hay una propuesta de complemento esperando al Revisor o al Publicador.');
    return { registro, estado: 'ok', texto: 'Ya hay un complemento esperando.' };
  }

  const publicados = await leerJson(ruta(raiz, RUTA_PUBLICADOS), []);
  if (Array.isArray(publicados) && publicados.some((p) => p?.fecha === hoy)) {
    registro.avisos.push('Ya hay un complemento publicado hoy.');
    return { registro, estado: 'ok', texto: 'Ya hay un complemento publicado hoy.' };
  }

  const cfg = (await leerJson(ruta(raiz, RUTA_FUENTES), null)) ?? {};
  const repos = await buscarRepos({ pedirImpl, cfg, hoy, token: process.env.GITHUB_TOKEN });
  if (repos.length === 0) {
    registro.avisos.push('No hay ningún complemento que encaje y no se haya usado.');
    return { registro, estado: 'ok', texto: 'No hay ningún complemento nuevo que encaje.' };
  }

  const estado = normalizarEstado(await leerJson(ruta(raiz, RUTA_ESTADO), null));
  const vistos = new Set();
  for (const u of estado.usados) if (u?.repo) vistos.add(claveURL(u.repo));
  for (const p of Array.isArray(publicados) ? publicados : []) if (p?.repo) vistos.add(claveURL(p.repo));

  const candidatos = repos.filter((r) => !vistos.has(claveURL(r.url)));
  if (candidatos.length === 0) {
    registro.avisos.push('Todos los complementos que encajan ya se han usado.');
    return { registro, estado: 'ok', texto: 'No hay ningún complemento nuevo que encaje.' };
  }

  const base = elegirPorFecha(candidatos, hoy);
  const indice = base ? candidatos.indexOf(base) : 0;
  const cola = [...candidatos.slice(indice), ...candidatos.slice(0, indice)].slice(0, maxIntentos);

  for (const candidato of cola) {
    registro.seleccionado = { repo: candidato.url, nombre: candidato.nombre };
    const comprobado = await comprobarRepoGitHub({
      owner: candidato.owner,
      repo: candidato.nombre,
      token: process.env.GITHUB_TOKEN,
      pedirImpl,
    });
    if (!comprobado.ok) {
      registro.descartados.push({ repo: candidato.url, motivo: `repositorio: ${comprobado.motivo}` });
      continue;
    }
    if (comprobado.repo.archivado) {
      registro.descartados.push({ repo: candidato.url, motivo: 'el repositorio está archivado' });
      estado.usados.push({ repo: candidato.url, nombre: candidato.nombre, fecha: hoy, estado: 'rechazado', motivo: 'archivado' });
      continue;
    }
    if (!licenciaLibre(comprobado.repo.licencia)) {
      registro.descartados.push({ repo: candidato.url, motivo: 'licencia no libre' });
      estado.usados.push({ repo: candidato.url, nombre: candidato.nombre, fecha: hoy, estado: 'rechazado', motivo: 'licencia no libre' });
      continue;
    }
    if (pideClaveObligatoria(comprobado.readme)) {
      registro.descartados.push({ repo: candidato.url, motivo: 'pide una clave o una cuenta para usarlo' });
      estado.usados.push({ repo: candidato.url, nombre: candidato.nombre, fecha: hoy, estado: 'rechazado', motivo: 'pide clave' });
      continue;
    }

    const resultado = await proponer({ repo: comprobado, readme: comprobado.readme, hoy, preguntarImpl });
    if (!resultado.ok) {
      if (resultado.transitorio) {
        registro.estado = 'fallo';
        registro.avisos.push(`DeepSeek ha fallado: ${resultado.motivo}.`);
        break;
      }
      const motivo = resultado.motivo ?? (resultado.errores ?? []).join('; ');
      registro.descartados.push({ repo: candidato.url, motivo });
      estado.usados.push({ repo: candidato.url, nombre: candidato.nombre, fecha: hoy, estado: 'rechazado', motivo });
      continue;
    }

    const propuesta = { ...resultado.datos, original: { descripcion: candidato.descripcion } };
    await escribirJson(ruta(raiz, RUTA_PROPUESTA), propuesta);

    estado.usados.push({
      repo: propuesta.repo,
      nombre: propuesta.nombre,
      fecha: hoy,
      estado: 'propuesto',
    });
    estado.actualizado = new Date().toISOString();
    await escribirJson(ruta(raiz, RUTA_ESTADO), estado);

    registro.propuesta = { archivo: ruta(raiz, RUTA_PROPUESTA), nombre: propuesta.nombre, repo: propuesta.repo };
    registro.avisos.push(`Propuesta de complemento: «${propuesta.nombre}».`);
    return { registro, estado: 'ok', texto: `Ha dejado una propuesta de complemento: «${propuesta.nombre}».` };
  }

  estado.actualizado = new Date().toISOString();
  await escribirJson(ruta(raiz, RUTA_ESTADO), estado);
  if (registro.estado === 'fallo') {
    registro.avisos.push('No se ha podido preparar ningún complemento por un fallo temporal de DeepSeek.');
    return { registro, estado: 'fallo', texto: 'No se ha podido preparar el complemento.' };
  }
  registro.avisos.push('Ningún complemento apto ha pasado la redacción de hoy.');
  return { registro, estado: 'ok', texto: 'Ningún complemento confirmado hoy.' };
}

export { MAX_COMPLEMENTOS };
