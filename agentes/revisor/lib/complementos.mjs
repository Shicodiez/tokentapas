import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  comprobarRepoGitHub,
  licenciaLibre,
  parsearRepoGitHub,
  pideClaveObligatoria,
  validarComplemento,
} from '../../comun/lo-que-se-cuece.mjs';
import { claveURL, estable } from '../../comun/util.mjs';
import { escribirJson, hash, leerJson } from './comun.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS } from '../../comun/piezas-peligrosas.mjs';

const SISTEMA = `Eres un editor de TokenTapas. Te doy el README de un complemento y una ficha escrita con otras palabras. Decide SOLO si hay que rechazarla.

RECHAZA si la ficha inventa datos que no están en el README o en la ficha del repositorio, si copia una frase larga del README, si habla de dinero o planes, si nombra países o ciudades, o si es delicada (contenido adulto, salud, dinero, violencia…).
RECHAZA también si la pieza o el README piden algo peligroso: ${BLOQUE_SEGURIDAD_PELIGROSAS}
No rechaces por ser técnico ni porque vaya a gente con experiencia. No rechaces por pequeñas diferencias de redacción, pero el control de código sí rechaza un texto con dos o más muletillas de IA.
APORTA (aporta: true|false): true si la ficha enseña al lector algo útil que no está ya en el README; false si solo lo repite.
Devuelve solo este JSON: {"rechazar": true|false, "aporta": true|false, "motivo": "breve"}`;

function ruta(raiz, partes) {
  return path.join(raiz, ...partes);
}

async function segundaOpinion({ repo, readme, propuesta, preguntarImpl }) {
  if (!process.env.DEEPSEEK_API_KEY) return { disponible: false, rechaza: false, motivo: 'sin clave de DeepSeek' };
  try {
    const respuesta = await preguntarImpl({
      sistema: SISTEMA,
      usuario: [
        `REPOSITORIO: ${repo.repo.full_name}`,
        `DESCRIPCIÓN: ${repo.repo.descripcion ?? '(sin descripción)'}`,
        '',
        'README (recorte):',
        String(readme ?? '').slice(0, 6000),
        '',
        'FICHA ESCRITA:',
        `Nombre: ${propuesta.nombre}`,
        `Dónde: ${propuesta.donde}`,
        `Qué hace: ${propuesta.que_hace}`,
        `Para quién: ${propuesta.para_quien}`,
        `Ojo: ${propuesta.ojo}`,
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

async function marcarUsado(rutaUsados, repoUrl, { estado, motivo, hoy }) {
  const datos = await leerJson(rutaUsados, null);
  if (!datos || !Array.isArray(datos.usados)) return;
  let tocado = false;
  for (const u of datos.usados) {
    if (claveURL(u?.repo) === claveURL(repoUrl)) {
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

export async function revisarComplementosArchivo({
  raiz,
  hoy,
  pedirImpl = pedir,
  preguntarImpl = preguntarDeepSeek,
} = {}) {
  const rutaPropuesta = ruta(raiz, ['agentes', 'borradores', 'complementos', 'propuesta.json']);
  const rutaEstado = ruta(raiz, ['agentes', 'revisor', 'estado', 'complementos.json']);
  const rutaPublicados = ruta(raiz, ['data', 'complementos.json']);
  const rutaUsados = ruta(raiz, ['agentes', 'redactor', 'estado', 'complementos-usados.json']);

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
    repo: false,
    licencia: false,
    sin_clave: false,
    sin_repetir: false,
    segunda_opinion: null,
  };

  const parser = parsearRepoGitHub(propuesta.repo);
  let repo = null;
  let readme = '';

  if (!parser) {
    motivos.push('el enlace al repositorio no es válido');
  } else {
    const comprobado = await comprobarRepoGitHub({
      owner: parser.owner,
      repo: parser.repo,
      token: process.env.GITHUB_TOKEN,
      pedirImpl,
    });
    comprobacion.repo = comprobado.ok;
    if (!comprobado.ok) {
      motivos.push(`repositorio: ${comprobado.motivo}`);
    } else {
      repo = comprobado;
      readme = comprobado.readme;
      comprobacion.licencia = licenciaLibre(comprobado.repo.licencia);
      if (!comprobacion.licencia) motivos.push('la licencia no es libre o no se ha podido comprobar');
      if (comprobado.repo.archivado) motivos.push('el repositorio está archivado');
      comprobacion.sin_clave = !pideClaveObligatoria(readme);
      if (!comprobacion.sin_clave) motivos.push('pide una clave o una cuenta para usarlo');
    }
  }

  const publicados = await leerJson(rutaPublicados, []);
  const usados = await leerJson(rutaUsados, { usados: [] });
  const vistos = new Set();
  for (const p of Array.isArray(publicados) ? publicados : []) if (p?.repo) vistos.add(claveURL(p.repo));
  for (const u of Array.isArray(usados?.usados) ? usados.usados : []) {
    if (claveURL(u?.repo) === claveURL(propuesta.repo)) continue;
    if (u?.repo) vistos.add(claveURL(u.repo));
  }
  const repetida = vistos.has(claveURL(propuesta.repo));
  comprobacion.sin_repetir = !repetida;
  if (repetida) motivos.push('ese complemento ya se ha publicado o ya se ha usado');

  if (repo) {
    const validado = validarComplemento({ salida: propuesta, repo: repo.repo, readme, hoy: propuesta.fecha ?? hoy });
    if (!validado.ok) {
      motivos.push(...(validado.errores ?? [validado.motivo ?? 'la ficha no es válida']));
    }
    if (motivos.length === 0) {
      const opinion = await segundaOpinion({ repo, readme, propuesta, preguntarImpl });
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
    archivo: 'complementos/propuesta.json',
    hash: huella,
    revisado: new Date().toISOString(),
    fecha_dia: hoy,
    estado,
    motivos: [...new Set(motivos)],
    comprobacion,
    titulo: propuesta.nombre ?? 'Complemento',
    fuente: propuesta.repo ?? null,
  };
  await escribirJson(rutaEstado, revision);
  await marcarUsado(rutaUsados, propuesta.repo, {
    estado,
    motivo: estado === 'rechazado' ? revision.motivos.join('; ') : null,
    hoy,
  });
  return { ...revision, saltado: false };
}

export function avisosDeComplementos(resultado, fecha) {
  if (!resultado || resultado.estado === 'sin-propuesta') return [];
  if (resultado.estado === 'aprobado') {
    return [{
      fecha,
      nivel: 'info',
      texto: `Revisor: aprobado el complemento «${resultado.titulo}».`,
      slug: null,
      tipo: 'complementos',
      confirmado: true,
      fuente: resultado.fuente ?? null,
      cita: null,
    }];
  }
  return [{
    fecha,
    nivel: 'ojo',
    texto: `Revisor: rechazado el complemento: ${(resultado.motivos ?? []).slice(0, 2).join('; ')}`,
    slug: null,
    tipo: 'complementos',
    confirmado: true,
    fuente: resultado.fuente ?? null,
    cita: null,
  }];
}

