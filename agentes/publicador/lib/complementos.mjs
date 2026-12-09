import path from 'node:path';
import {
  MAX_COMPLEMENTOS,
  comprobarRepoGitHub,
  diasDesde,
  licenciaLibre,
  limpiarComplementoPublicado,
  parsearRepoGitHub,
} from '../../comun/lo-que-se-cuece.mjs';
import { claveURL as claveURLUtil, estable, hash } from '../../comun/util.mjs';
import { evaluarCalidad, motivoEnCastellano } from '../../comun/calidad.mjs';
import {
  borrar,
  correrBuild,
  escribirJson,
  escribirTexto,
  existe,
  fechaHoraMadrid,
  hoyMadrid,
  leerJson,
  leerTexto,
  mezclarAvisos,
} from './comun.mjs';

const REVISION_DIAS = 30;
const CAMBIOS_DIAS = 180;

async function actualizarControl(raiz, resumen, estado, avisosNuevos = []) {
  const fichero = path.join(raiz, 'control', 'agentes.json');
  let lista = [];
  try {
    const crudo = await leerJson(fichero, []);
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }
  const fila = {
    id: 'publicador',
    nombre: 'Publicador',
    que: 'Publica las novedades, las guías, «Por temática», los trucos de la gente, «Lo que monta la gente» y «Complementos» aprobados por el Revisor, y repasa los complementos cada 30 días.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    resumen,
  };
  const indice = lista.findIndex((x) => x?.id === 'publicador');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    lista[indice] = { ...lista[indice], ...fila };
  }
  await escribirJson(fichero, lista);
}

export async function repasarComplementos({
  datos,
  hoy,
  pedirImpl,
  token,
  repasoDias = REVISION_DIAS,
  diasSinCambios = CAMBIOS_DIAS,
} = {}) {
  const lista = Array.isArray(datos) ? datos : [];
  const salida = [];
  const bajas = [];
  let revisados = 0;
  let cambios = 0;

  for (const item of lista) {
    if (!item || typeof item !== 'object') continue;
    const edad = diasDesde(item.comprobado ?? item.fecha, hoy);
    if (edad === null || edad < repasoDias) {
      salida.push(item);
      continue;
    }

    revisados += 1;
    const parser = parsearRepoGitHub(item.repo);
    if (!parser) {
      bajas.push({ nombre: item.nombre ?? null, repo: item.repo ?? null, motivo: 'el enlace al repositorio no es válido' });
      continue;
    }
    const comprobado = await comprobarRepoGitHub({
      owner: parser.owner,
      repo: parser.repo,
      token,
      pedirImpl,
    });
    if (!comprobado.ok) {
      if (comprobado.estado === 404) {
        bajas.push({ nombre: item.nombre ?? null, repo: item.repo, motivo: 'el repositorio ya no existe' });
      } else {
        salida.push(item);
      }
      continue;
    }
    if (comprobado.repo.archivado) {
      bajas.push({ nombre: item.nombre ?? null, repo: item.repo, motivo: 'el repositorio está archivado' });
      continue;
    }
    if (!licenciaLibre(comprobado.repo.licencia)) {
      bajas.push({ nombre: item.nombre ?? null, repo: item.repo, motivo: 'la licencia ya no es libre' });
      continue;
    }
    const desdeCambio = diasDesde(comprobado.repo.ultimo_cambio, hoy);
    if (desdeCambio !== null && desdeCambio > diasSinCambios) {
      bajas.push({ nombre: item.nombre ?? null, repo: item.repo, motivo: 'lleva más de 180 días sin cambios' });
      continue;
    }

    const actualizado = {
      ...item,
      repo: comprobado.url,
      licencia: comprobado.repo.licencia,
      estrellas: Number(comprobado.repo.estrellas ?? item.estrellas ?? 0),
      ultimo_cambio: comprobado.repo.ultimo_cambio ?? item.ultimo_cambio ?? null,
      comprobado: hoy,
    };
    const distinto = JSON.stringify(actualizado) !== JSON.stringify(item);
    if (distinto) cambios += 1;
    salida.push(actualizado);
  }

  return { ok: true, datos: salida, revisados, bajas, cambios };
}

async function marcarUsado(rutaUsados, propuesta, { estado, motivo, hoy }) {
  const datos = await leerJson(rutaUsados, null);
  if (!datos || !Array.isArray(datos.usados)) return;
  let tocado = false;
  for (const u of datos.usados) {
    if (claveURLUtil(u?.repo) === claveURLUtil(propuesta?.repo)) {
      u.estado = estado;
      u.publicado = hoy;
      if (motivo) u.motivo = String(motivo).slice(0, 300);
      tocado = true;
    }
  }
  if (tocado) {
    datos.actualizado = new Date().toISOString();
    await escribirJson(rutaUsados, datos);
  }
}

export async function publicarComplementos({
  raiz,
  hoy = hoyMadrid(),
  pedirImpl,
  buildImpl = correrBuild,
  timeoutBuildMs = Number.parseInt(process.env.PUBLICADOR_BUILD_TIMEOUT_MS ?? '300000', 10),
  actualizarPanel = true,
} = {}) {
  const raizBase = raiz ?? path.resolve(process.env.TOKENTAPAS_RAIZ ?? process.cwd());
  const arranque = Date.now();
  const rutaPropuesta = path.join(raizBase, 'agentes', 'borradores', 'complementos', 'propuesta.json');
  const rutaRevision = path.join(raizBase, 'agentes', 'revisor', 'estado', 'complementos.json');
  const rutaDestino = path.join(raizBase, 'data', 'complementos.json');
  const rutaUsados = path.join(raizBase, 'agentes', 'redactor', 'estado', 'complementos-usados.json');
  const ficheroRegistro = path.join(raizBase, 'agentes', 'registro', 'publicador-complementos.json');
  const ficheroParada = path.join(raizBase, 'agentes', 'PARADA');

  if (await existe(ficheroParada)) {
    return { codigo: 0, registro: { omitido: 'freno echado', resumen: 'Existe agentes/PARADA. No se hace nada.' } };
  }

  const registro = {
    agente: 'publicador-complementos',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    publicado: false,
    omitido: null,
    repaso: { revisados: 0, bajas: [], cambios: 0 },
    build: { ok: null, error: null },
    resumen: '',
    estado: 'ok',
    duracion_seg: 0,
  };

  const terminar = async (codigo, avisos = []) => {
    registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);
    await escribirJson(ficheroRegistro, registro);
    if (actualizarPanel) await actualizarControl(raizBase, registro.resumen, registro.estado, avisos);
    return { codigo, registro };
  };

  const anteriorTexto = await leerTexto(rutaDestino);
  const anterior = (() => {
    try {
      const datos = JSON.parse(String(anteriorTexto ?? '[]').replace(/^\uFEFF/, ''));
      return Array.isArray(datos) ? datos : [];
    } catch {
      return [];
    }
  })();

  let lista = anterior;
  let huboRepaso = false;
  if (anterior.length > 0) {
    const repaso = await repasarComplementos({
      datos: anterior,
      hoy,
      pedirImpl,
      token: process.env.GITHUB_TOKEN,
    });
    registro.repaso = { revisados: repaso.revisados, bajas: repaso.bajas, cambios: repaso.cambios };
    if (repaso.revisados > 0) {
      huboRepaso = true;
      lista = repaso.datos;
    }
  }

  const revision = await leerJson(rutaRevision, null);
  let propuesta = null;
  if (revision?.estado === 'aprobado') {
    propuesta = await leerJson(rutaPropuesta, null);
    if (propuesta && revision.hash && revision.hash !== hash(estable(propuesta), 64)) {
      registro.omitido = 'la propuesta ha cambiado después de revisarse';
      propuesta = null;
    }
  }

  let huboPublicacion = false;
  if (propuesta) {
    if (lista.some((p) => p?.fecha === hoy)) {
      registro.omitido = 'ya hay un complemento publicado hoy';
    } else if (
      lista.some((p) => claveURLUtil(p?.repo) === claveURLUtil(propuesta.repo))
    ) {
      registro.omitido = 'ese complemento ya estaba publicado';
      await marcarUsado(rutaUsados, propuesta, { estado: 'rechazado', motivo: 'ya estaba publicado', hoy });
      await borrar(rutaPropuesta);
    } else {
      const limpio = limpiarComplementoPublicado(propuesta);
      const calidad = evaluarCalidad('complemento', limpio, {
        hoy,
        fuenteComprobada: true,
        textosPublicados: lista.map((p) =>
          [p?.nombre, p?.que_hace, p?.para_quien, p?.ojo].filter(Boolean).join('\n'),
        ),
        recientes: [],
        aporta: revision?.comprobacion?.aporta,
      });
      const complementoPublicado = {
        ...limpio,
        indexar: calidad.indexar,
        ...(calidad.indexar ? {} : { motivo_no_indexar: motivoEnCastellano(calidad.motivos) }),
      };
      lista = [complementoPublicado, ...lista].slice(0, MAX_COMPLEMENTOS);
      huboPublicacion = true;
    }
  }

  if (!huboRepaso && !huboPublicacion) {
    registro.resumen = registro.omitido
      ? `No se ha publicado nada: ${registro.omitido}.`
      : 'No había ningún complemento aprobado ni tocaba repaso.';
    return terminar(0);
  }

  const antes = anteriorTexto;
  await escribirTexto(rutaDestino, `${JSON.stringify(lista, null, 2)}\n`);

  const compilacion = buildImpl(raizBase, Number.isFinite(timeoutBuildMs) ? timeoutBuildMs : 300000);
  registro.build = {
    ok: compilacion.ok,
    error: compilacion.ok ? null : compilacion.salida || compilacion.error || 'la web no compila',
  };
  if (!compilacion.ok) {
    if (antes === null) await borrar(rutaDestino);
    else await escribirTexto(rutaDestino, antes);
    registro.estado = 'fallo';
    registro.resumen = 'La web no compila con los complementos: no se ha publicado nada.';
    return terminar(1, [{
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: 'Publicador: la web no compila con los complementos; no se ha publicado nada.',
      slug: null,
      tipo: 'build',
      confirmado: true,
      fuente: null,
      cita: null,
    }]);
  }

  const avisos = [];
  if (huboPublicacion) {
    await marcarUsado(rutaUsados, propuesta, { estado: 'publicado', hoy });
    await borrar(rutaPropuesta);
    registro.publicado = true;
    registro.resumen = `Ha publicado el complemento «${propuesta.nombre}».`;
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'info',
      texto: `Publicador: publicado el complemento «${propuesta.nombre}».`,
      slug: null,
      tipo: 'complementos',
      confirmado: true,
      fuente: propuesta.repo ?? null,
      cita: null,
    });
  }
  for (const baja of registro.repaso.bajas) {
    avisos.push({
      fecha: fechaHoraMadrid(),
      nivel: 'ojo',
      texto: `Publicador: se ha quitado el complemento «${baja.nombre ?? 'sin nombre'}»: ${baja.motivo}.`,
      slug: null,
      tipo: 'complementos',
      confirmado: true,
      fuente: baja.repo ?? null,
      cita: null,
    });
  }
  if (!registro.resumen) {
    registro.resumen = `Ha repasado ${registro.repaso.revisados} complementos: ${registro.repaso.bajas.length} bajas y ${registro.repaso.cambios} cambios.`;
  }
  return terminar(0, avisos);
}
