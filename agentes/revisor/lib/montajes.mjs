import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  comprobarRepoGitHub,
  itemHNApto,
  limpiarMontajePublicado,
  normalizarItemHN,
  parsearRepoGitHub,
  validarMontaje,
} from '../../comun/lo-que-se-cuece.mjs';
import { claveURL, estable, normalizarTexto } from '../../comun/util.mjs';
import { escribirJson, hash, leerJson } from './comun.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS } from '../../comun/piezas-peligrosas.mjs';

const SISTEMA = `Eres un editor de TokenTapas. Te doy el texto original de un proyecto de Hacker News y una ficha escrita con otras palabras. Decide SOLO si hay que rechazarla.

RECHAZA si la ficha inventa datos que no están en el original o en el README, si copia una frase larga del original, si habla de dinero o planes, si nombra países o ciudades, o si es delicada (contenido adulto, salud, dinero, violencia…).
RECHAZA también si la pieza o el original piden algo peligroso: ${BLOQUE_SEGURIDAD_PELIGROSAS}
No rechaces por ser técnico ni porque vaya a gente con experiencia. No rechaces por pequeñas diferencias de redacción, pero el control de código sí rechaza un texto con dos o más muletillas de IA.
APORTA (aporta: true|false): true si la ficha enseña al lector algo útil que no está ya en el título o en el texto original; false si solo lo repite.
Devuelve solo este JSON: {"rechazar": true|false, "aporta": true|false, "motivo": "breve"}`;

function ruta(raiz, partes) {
  return path.join(raiz, ...partes);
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

function idDeHilo(url) {
  const m = String(url ?? '').match(/[?&]id=(\d+)/);
  return m ? m[1] : null;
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

async function segundaOpinion({ item, propuesta, repo, preguntarImpl }) {
  if (!process.env.DEEPSEEK_API_KEY) return { disponible: false, rechaza: false, motivo: 'sin clave de DeepSeek' };
  try {
    const respuesta = await preguntarImpl({
      sistema: SISTEMA,
      usuario: [
        'TEXTO ORIGINAL:',
        `${item.titulo}\n${item.texto}`,
        '',
        repo ? `README:\n${repo.readme.slice(0, 5000)}` : 'SIN README',
        '',
        'FICHA ESCRITA:',
        `Título: ${propuesta.titulo}`,
        `Qué es: ${propuesta.que_es}`,
        `Por qué mola: ${propuesta.por_que_mola}`,
        `Idea para ti: ${propuesta.idea_para_ti}`,
      ].join('\n'),
      maxTokens: 400,
    });
    const salida = respuesta?.json ?? respuesta;
    if (!salida || typeof salida.rechazar !== 'boolean') {
      return { disponible: false, rechaza: false, motivo: 'respuesta poco clara' };
    }
    return { disponible: true, rechaza: salida.rechazar === true, aporta: salida.aporta === false ? false : true, motivo: String(salida.motivo ?? '').slice(0, 300) };
  } catch (error) {
    return { disponible: false, rechaza: false, motivo: `DeepSeek ha fallado: ${error.message}` };
  }
}

async function marcarUsado(rutaUsados, propuesta, { estado, motivo, hoy }) {
  const datos = await leerJson(rutaUsados, null);
  if (!datos || !Array.isArray(datos.usados)) return;
  const id = propuesta?.hilo_hn;
  let tocado = false;
  for (const u of datos.usados) {
    if (claveURL(u?.hilo_hn) === claveURL(id)) {
      u.estado = estado;
      u.revisado = hoy;
      if (motivo) u.motivo = String(motivo).slice(0, 300);
      tocado = true;
    }
  }
  if (tocado) {
    datos.actualizado = new Date().toISOString();
    await escribirJson(rutaUsados, datos);
  }
}

export async function revisarMontajesArchivo({
  raiz,
  hoy,
  pedirImpl = pedir,
  preguntarImpl = preguntarDeepSeek,
} = {}) {
  const rutaPropuesta = ruta(raiz, ['agentes', 'borradores', 'montajes', 'propuesta.json']);
  const rutaEstado = ruta(raiz, ['agentes', 'revisor', 'estado', 'montajes.json']);
  const rutaPublicados = ruta(raiz, ['data', 'montajes.json']);
  const rutaUsados = ruta(raiz, ['agentes', 'redactor', 'estado', 'montajes-usados.json']);

  const propuesta = await leerJson(rutaPropuesta, null);
  if (!propuesta || typeof propuesta !== 'object' || Array.isArray(propuesta)) {
    return { estado: 'sin-propuesta', saltado: true, motivos: [] };
  }

  const huella = hash(estable(propuesta));
  const anterior = await leerJson(rutaEstado, null);
  if (anterior?.hash === huella && anterior?.estado) {
    return { ...anterior, saltado: true };
  }

  const motivos = [];
  const comprobacion = {
    hilo: false,
    mismo_titulo: false,
    repo: null,
    sin_repetir: false,
    segunda_opinion: null,
  };

  const id = idDeHilo(propuesta.hilo_hn);
  let item = null;
  let repo = null;

  if (!id) {
    motivos.push('el enlace al hilo de Hacker News no es válido');
  } else {
    const respuesta = await leerJsonCon(pedirImpl, `https://hn.algolia.com/api/v1/items/${id}`, {
      timeoutMs: 45000,
    });
    if (!respuesta.ok) {
      motivos.push(`no se ha podido comprobar el hilo: ${respuesta.motivo}`);
    } else {
      item = normalizarItemHN(respuesta.datos);
      comprobacion.hilo = true;
      if (normalizarTexto(item.titulo) !== normalizarTexto(propuesta.original?.titulo)) {
        motivos.push('el título del hilo no coincide con el de la propuesta');
      } else {
        comprobacion.mismo_titulo = true;
      }
      if (
        propuesta.original?.enlace &&
        claveURL(item.enlace) !== claveURL(propuesta.original.enlace)
      ) {
        motivos.push('el enlace del hilo no coincide con el de la propuesta');
      }
      if (!itemHNApto(item, { hoy: propuesta.fecha ?? hoy, dias: 14, puntosMinimos: 20 })) {
        motivos.push('el hilo ya no cumple las condiciones (puntos, fecha o tema)');
      }
    }
  }

  const parser = parsearRepoGitHub(propuesta.original?.enlace ?? propuesta.repo ?? '');
  if (parser) {
    const comprobado = await comprobarRepoGitHub({
      owner: parser.owner,
      repo: parser.repo,
      token: process.env.GITHUB_TOKEN,
      pedirImpl,
    });
    comprobacion.repo = comprobado.ok ? 'ok' : 'error';
    if (!comprobado.ok) {
      motivos.push(`repositorio: ${comprobado.motivo}`);
    } else if (comprobado.repo.archivado) {
      motivos.push('el repositorio está archivado');
    } else if (claveURL(comprobado.url) !== claveURL(propuesta.repo)) {
      motivos.push('el repositorio no es el mismo que el enlace del hilo');
    } else {
      repo = comprobado;
    }
  } else if (propuesta.repo) {
    motivos.push('la propuesta guarda un repositorio que no estaba en el enlace');
  }

  if (item) {
    const validado = validarMontaje({ salida: propuesta, item, repo, hoy: propuesta.fecha ?? hoy });
    if (!validado.ok) {
      motivos.push(...(validado.errores ?? [validado.motivo ?? 'la ficha no es válida']));
    }

    const publicados = await leerJson(rutaPublicados, []);
    const usados = await leerJson(rutaUsados, { usados: [] });
    const vistos = new Set();
    for (const p of Array.isArray(publicados) ? publicados : []) {
      for (const c of clavesDe(p)) vistos.add(c);
    }
    for (const u of Array.isArray(usados?.usados) ? usados.usados : []) {
      if (claveURL(u?.hilo_hn) === claveURL(propuesta.hilo_hn)) continue;
      for (const c of clavesDe(u)) vistos.add(c);
    }
    const repetida = clavesDe(propuesta).some((c) => vistos.has(c));
    comprobacion.sin_repetir = !repetida;
    if (repetida) motivos.push('ese hilo o ese enlace ya se ha publicado o ya se ha usado');

    if (motivos.length === 0) {
      const opinion = await segundaOpinion({ item, propuesta, repo, preguntarImpl });
      comprobacion.segunda_opinion = opinion.disponible
        ? opinion.rechaza
          ? 'rechaza'
          : 'acepta'
        : 'no disponible';
      if (opinion.disponible) comprobacion.aporta = opinion.aporta !== false;
      if (opinion.rechaza) motivos.push(`segunda opinión: ${opinion.motivo || 'la ficha no se sostiene'}`);
    }
  }

  const estado = motivos.length === 0 ? 'aprobado' : 'rechazado';
  const revision = {
    agente: 'revisor',
    version: 1,
    archivo: 'montajes/propuesta.json',
    hash: huella,
    revisado: new Date().toISOString(),
    fecha_dia: hoy,
    estado,
    motivos: [...new Set(motivos)],
    comprobacion,
    titulo: propuesta.titulo ?? 'Montaje',
    fuente: propuesta.hilo_hn ?? null,
  };
  await escribirJson(rutaEstado, revision);
  await marcarUsado(rutaUsados, propuesta, {
    estado,
    motivo: estado === 'rechazado' ? revision.motivos.join('; ') : null,
    hoy,
  });
  return { ...revision, saltado: false };
}

export function avisosDeMontajes(resultado, fecha) {
  if (!resultado || resultado.estado === 'sin-propuesta') return [];
  if (resultado.estado === 'aprobado') {
    return [{
      fecha,
      nivel: 'info',
      texto: `Revisor: aprobado el montaje «${resultado.titulo}».`,
      slug: null,
      tipo: 'montajes',
      confirmado: true,
      fuente: resultado.fuente ?? null,
      cita: null,
    }];
  }
  return [{
    fecha,
    nivel: 'ojo',
    texto: `Revisor: rechazado el montaje: ${(resultado.motivos ?? []).slice(0, 2).join('; ')}`,
    slug: null,
    tipo: 'montajes',
    confirmado: true,
    fuente: resultado.fuente ?? null,
    cita: null,
  }];
}

export { limpiarMontajePublicado };
