import { readFile, writeFile, mkdir, readdir, access, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarPagina, cerrarNavegador } from '../explorador/lib/paginas.mjs';
import { verificarBandeja, validarFormato } from './lib/verificar.mjs';
import { estable, hoyMadrid, fechaHoraMadrid, proximaEjecucion } from './lib/comun.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const DIR_DATOS = path.join(RAIZ, 'data', 'ias');
const DIR_BANDEJA = path.join(RAIZ, 'agentes', 'bandeja');
const DIR_REGISTRO = path.join(RAIZ, 'agentes', 'registro');
const DIR_PROPUESTA = path.join(RAIZ, 'agentes', 'verificador', 'propuesta');
const FICHERO_CONTROL = path.join(RAIZ, 'control', 'agentes.json');
const FICHERO_PARADA = path.join(RAIZ, 'agentes', 'PARADA');
const FICHERO_REGISTRO = path.join(DIR_REGISTRO, 'verificador.json');
const FICHERO_FUENTES = path.join(RAIZ, 'agentes', 'explorador', 'fuentes.json');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function existe(ruta) {
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

async function leerJson(ruta, porDefecto = null) {
  try {
    const crudo = await readFile(ruta, 'utf8');
    return JSON.parse(crudo.replace(/^\uFEFF/, ''));
  } catch {
    return porDefecto;
  }
}

async function listarJson(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
}

const cache = new Map();
let ultimoAcceso = 0;

async function abrir(url) {
  const clave = url.trim().replace(/\/+$/, '').toLowerCase();
  if (cache.has(clave)) return cache.get(clave);
  const desde = Date.now() - ultimoAcceso;
  if (desde < 1500) await esperar(1500 - desde);
  console.log(`  → ${url}`);
  const resultado = await cargarPagina(url);
  ultimoAcceso = Date.now();
  cache.set(clave, resultado);
  return resultado;
}

function hostsDe(slug, actual, bandeja, fuentes) {
  const curados = fuentes?.[slug]?.hosts;
  if (Array.isArray(curados) && curados.length > 0) return curados;
  const web = actual?.web ?? bandeja?.web;
  try {
    return web ? [new URL(web).hostname] : [];
  } catch {
    return [];
  }
}

function resumenDe(ias) {
  const total = ias.length;
  const verificados = ias.filter((i) => i.verificado).length;
  const parciales = ias.filter((i) => !i.verificado && i.estado === 'parcial').length;
  const fallos = ias.filter((i) => i.estado === 'fallo').length;
  if (total === 0) return 'No hay nada en la bandeja que verificar.';
  return `Ha revisado ${total} ${total === 1 ? 'IA' : 'IAs'}: ${verificados} verificadas, ${parciales} parciales, ${fallos} con fallos.`;
}

function contarEspecialidades(ias) {
  const conteo = { verificadas: 0, parciales: 0, fallidas: 0 };
  for (const entrada of ias) {
    const estado = entrada?.secciones?.especialidades?.estado;
    if (estado === 'ok') conteo.verificadas += 1;
    else if (estado === 'parcial') conteo.parciales += 1;
    else if (estado === 'fallo') conteo.fallidas += 1;
  }
  return conteo;
}

function resumenEspecialidades(conteo) {
  const total = conteo.verificadas + conteo.parciales + conteo.fallidas;
  if (total === 0) return '';
  return ` Especialidades: ${conteo.verificadas} verificadas, ${conteo.parciales} parciales, ${conteo.fallidas} fallidas.`;
}

function mezclarAvisos(existentes, nuevos, max = 30) {
  const porClave = new Map();
  for (const aviso of [...(Array.isArray(existentes) ? existentes : []), ...(Array.isArray(nuevos) ? nuevos : [])]) {
    if (!aviso || typeof aviso.texto !== 'string') continue;
    const clave = `${aviso.slug ?? ''}|${aviso.tipo ?? ''}|${aviso.texto}`;
    const previo = porClave.get(clave);
    if (!previo || String(aviso.fecha ?? '') >= String(previo.fecha ?? '')) porClave.set(clave, aviso);
  }
  return [...porClave.values()]
    .sort((a, b) => String(a.fecha ?? '').localeCompare(String(b.fecha ?? '')))
    .slice(-max);
}

function avisosDeCambios(entradas, aplicado) {
  const fecha = fechaHoraMadrid();
  const avisos = [];
  for (const entrada of Array.isArray(entradas) ? entradas : []) {
    const cambios = Array.isArray(entrada?.cambios_nombre) ? entrada.cambios_nombre : [];
    for (const cambio of cambios) {
      const etiqueta = cambio?.tipo === 'empresa' ? 'empresa' : 'nombre';
      const nombre = entrada?.nombre ?? cambio?.antes ?? entrada?.slug ?? 'IA';
      const confirmado = cambio?.confirmado === true;
      const guardado = aplicado && entrada?.aplicado === true;
      let texto;
      if (confirmado) {
        texto = guardado
          ? `${nombre}: cambia de ${etiqueta} («${cambio.antes}» → «${cambio.despues}»). Actualizado en la ficha.`
          : `${nombre}: cambio de ${etiqueta} confirmado («${cambio.antes}» → «${cambio.despues}»), pero no se ha guardado en la ficha.`;
      } else {
        texto = `${nombre}: posible cambio de ${etiqueta}, sin confirmar («${cambio.antes}» → «${cambio.despues}»). No se ha cambiado nada.`;
      }
      avisos.push({
        fecha,
        nivel: confirmado ? 'info' : 'ojo',
        texto: texto.trim(),
        slug: entrada?.slug ?? null,
        tipo: cambio?.tipo ?? 'nombre',
        confirmado,
        fuente: cambio?.fuente ?? null,
        cita: cambio?.cita ?? null,
      });
    }
  }
  return avisos;
}

async function actualizarControl(resumen, estado, avisosNuevos = []) {
  let lista = [];
  try {
    const crudo = JSON.parse((await readFile(FICHERO_CONTROL, 'utf8')).replace(/^\uFEFF/, ''));
    if (Array.isArray(crudo)) lista = crudo;
  } catch {
    lista = [];
  }

  const fila = {
    id: 'verificador',
    nombre: 'Verificador',
    que: 'Comprueba lo que encuentra el Explorador (precios, plan gratis, ofertas, privacidad y especialidades) y solo pasa a la web los datos confirmados.',
    estado: estado === 'ok' ? 'ok' : 'fallo',
    ultima: fechaHoraMadrid(),
    proxima: proximaEjecucion(),
    resumen,
  };

  const indice = lista.findIndex((x) => x?.id === 'verificador');
  if (indice === -1) {
    if (avisosNuevos.length > 0) fila.avisos = mezclarAvisos([], avisosNuevos);
    lista.push(fila);
  } else {
    if (avisosNuevos.length > 0) {
      fila.avisos = mezclarAvisos(lista[indice].avisos, avisosNuevos);
    }
    lista[indice] = { ...lista[indice], ...fila };
  }

  await mkdir(path.dirname(FICHERO_CONTROL), { recursive: true });
  await writeFile(FICHERO_CONTROL, `${JSON.stringify(lista, null, 2)}\n`, 'utf8');
}

async function guardarRegistro(registro) {
  await mkdir(DIR_REGISTRO, { recursive: true });
  await writeFile(FICHERO_REGISTRO, `${JSON.stringify(registro, null, 2)}\n`, 'utf8');
}

function registroBase(hoy, solo) {
  return {
    agente: 'verificador',
    version: 1,
    fecha: new Date().toISOString(),
    fecha_dia: hoy,
    modo: solo ? `manual (${solo})` : process.env.GITHUB_ACTIONS ? 'programado (tras el Explorador)' : 'local',
    build: { ok: null, error: null },
    especialidades: { verificadas: 0, parciales: 0, fallidas: 0 },
    ias: [],
    cambios_nombre: [],
    resumen: '',
    duracion_seg: 0,
    estado: 'ok',
  };
}

async function preparar() {
  const arranque = Date.now();
  const hoy = hoyMadrid();
  const solo = (process.env.IA_SOLO ?? '').trim();
  const fuentes = (await leerJson(FICHERO_FUENTES, {})) ?? {};

  await rm(DIR_PROPUESTA, { recursive: true, force: true });

  const datos = new Map();
  for (const fichero of await listarJson(DIR_DATOS)) {
    const datosIA = await leerJson(path.join(DIR_DATOS, fichero), null);
    if (datosIA?.slug) datos.set(datosIA.slug, datosIA);
  }

  let ficherosBandeja = await listarJson(DIR_BANDEJA);
  if (solo) ficherosBandeja = ficherosBandeja.filter((f) => path.basename(f, '.json') === solo);
  ficherosBandeja = ficherosBandeja.filter((f) => {
    const slug = path.basename(f, '.json');
    if (Object.prototype.hasOwnProperty.call(fuentes, slug)) return true;
    console.warn(`[verificador] Se ignora ${f}: ${slug} no está en fuentes.json.`);
    return false;
  });

  ficherosBandeja.sort((a, b) => {
    const sa = path.basename(a, '.json');
    const sb = path.basename(b, '.json');
    return (datos.get(sa)?.orden ?? 99) - (datos.get(sb)?.orden ?? 99);
  });

  const registro = registroBase(hoy, solo);

  for (const fichero of ficherosBandeja) {
    const slug = path.basename(fichero, '.json');
    if (!/^[a-z0-9-]+$/.test(slug)) {
      console.warn(`[verificador] Nombre de bandeja no válido: ${fichero}`);
      continue;
    }

    const bandeja = await leerJson(path.join(DIR_BANDEJA, fichero), null);
    if (!bandeja) {
      registro.ias.push({
        slug,
        nombre: slug,
        estado: 'fallo',
        verificado: false,
        aplicado: false,
        cambia: false,
        cambios: [],
        secciones: {},
        motivos: ['el archivo de la bandeja no se puede leer'],
        avisos: [],
      });
      continue;
    }
    if (bandeja.slug && bandeja.slug !== slug) {
      registro.ias.push({
        slug,
        nombre: bandeja.nombre ?? slug,
        estado: 'fallo',
        verificado: false,
        aplicado: false,
        cambia: false,
        cambios: [],
        secciones: {},
        motivos: [`el slug de la bandeja (${bandeja.slug}) no coincide con el nombre del archivo`],
        avisos: [],
      });
      continue;
    }

    const actual = datos.get(slug) ?? null;
    const hosts = hostsDe(slug, actual, bandeja, fuentes);
    const ofertasUrls = fuentes?.[slug]?.paginas?.ofertas ?? [];
    const especialidadesUrls = fuentes?.[slug]?.paginas?.especialidades ?? [];

    console.log(`[verificador] ${bandeja.nombre ?? slug}`);
    let resultado;
    try {
      resultado = await verificarBandeja({
        bandeja,
        actual,
        hosts,
        ofertasUrls,
        especialidadesUrls,
        hoy,
        abrir,
      });
    } catch (error) {
      resultado = {
        slug,
        nombre: bandeja.nombre ?? slug,
        estado: 'fallo',
        verificado: false,
        secciones: {},
        erroresFormato: [],
        avisos: [],
        motivos: [`error inesperado: ${error.message}`],
        propuesta: null,
      };
    }

    if (resultado.propuesta) {
      await mkdir(DIR_PROPUESTA, { recursive: true });
      await writeFile(
        path.join(DIR_PROPUESTA, `${slug}.json`),
        `${JSON.stringify(resultado.propuesta, null, 2)}\n`,
        'utf8',
      );
    }

    const cambia = Boolean(resultado.propuesta) && (!actual || estable(actual) !== estable(resultado.propuesta));

    registro.ias.push({
      slug,
      nombre: resultado.nombre ?? bandeja.nombre ?? slug,
      estado: resultado.estado,
      verificado: resultado.verificado,
      aplicado: false,
      cambia,
      cambios: cambia ? ['datos actualizados'] : [],
      secciones: resultado.secciones,
      motivos: resultado.motivos,
      avisos: resultado.avisos,
      cambios_nombre: resultado.secciones?.nombres?.cambios ?? [],
    });

    const nota = resultado.verificado ? 'verificada' : resultado.estado;
    console.log(`  ${nota}${resultado.motivos.length ? ` (${resultado.motivos.join('; ')})` : ''}`);
  }

  registro.cambian = registro.ias.filter((i) => i.cambia).map((i) => i.slug);
  registro.especialidades = contarEspecialidades(registro.ias);
  registro.cambios_nombre = registro.ias.flatMap((i) =>
    (Array.isArray(i.cambios_nombre) ? i.cambios_nombre : []).map((cambio) => ({ slug: i.slug, ...cambio })),
  );
  registro.resumen = `${resumenDe(registro.ias)}${resumenEspecialidades(registro.especialidades)}`;
  registro.estado = registro.ias.some((i) => i.estado !== 'fallo') ? 'ok' : (registro.ias.length > 0 ? 'fallo' : 'ok');
  registro.duracion_seg = Math.round((Date.now() - arranque) / 1000);

  await guardarRegistro(registro);
  console.log(`[verificador] ${registro.resumen} (${registro.duracion_seg} s)`);

  return 0;
}

async function confirmar() {
  const hoy = hoyMadrid();
  const fuentes = (await leerJson(FICHERO_FUENTES, {})) ?? {};
  const registro = (await leerJson(FICHERO_REGISTRO, null)) ?? registroBase(hoy, '');
  const propuestas = await listarJson(DIR_PROPUESTA);
  const porSlug = new Map(registro.ias.map((i) => [i.slug, i]));

  let guardadas = 0;

  for (const fichero of propuestas) {
    const slug = path.basename(fichero, '.json');
    if (!/^[a-z0-9-]+$/.test(slug)) continue;
    if (!Object.prototype.hasOwnProperty.call(fuentes, slug)) {
      console.warn(`[verificador] Se ignora la propuesta ${fichero}: ${slug} no está en fuentes.json.`);
      continue;
    }

    const propuesta = await leerJson(path.join(DIR_PROPUESTA, fichero), null);
    const entrada = porSlug.get(slug) ?? { slug, nombre: slug, estado: 'fallo', verificado: false, aplicado: false, cambios: [], secciones: {}, motivos: [], avisos: [] };

    if (!propuesta) {
      entrada.motivos.push('la propuesta no se puede leer, no se guarda');
      porSlug.set(slug, entrada);
      continue;
    }

    const errores = validarFormato(propuesta, hoy);
    if (errores.length > 0) {
      entrada.motivos.push(...errores.map((e) => `formato: ${e}`));
      entrada.aplicado = false;
      porSlug.set(slug, entrada);
      continue;
    }

    const ruta = path.join(DIR_DATOS, `${slug}.json`);
    const anterior = await leerJson(ruta, null);
    const cambia = typeof entrada.cambia === 'boolean'
      ? entrada.cambia
      : (!anterior || estable(anterior) !== estable(propuesta));

    await mkdir(DIR_DATOS, { recursive: true });
    await writeFile(ruta, `${JSON.stringify(propuesta, null, 2)}\n`, 'utf8');

    if (cambia) {
      guardadas += 1;
      if (!Array.isArray(entrada.cambios)) entrada.cambios = [];
      if (!entrada.cambios.includes('datos actualizados')) entrada.cambios.push('datos actualizados');
    }

    entrada.cambia = cambia;
    entrada.aplicado = true;
    entrada.verificado = propuesta.verificado === true;
    if (typeof propuesta.nombre === 'string' && propuesta.nombre.trim()) entrada.nombre = propuesta.nombre;
    porSlug.set(slug, entrada);
  }

  for (const slug of porSlug.keys()) {
    if (!Object.prototype.hasOwnProperty.call(fuentes, slug)) porSlug.delete(slug);
  }

  registro.ias = [...porSlug.values()];
  registro.cambian = registro.ias.filter((i) => i.cambia).map((i) => i.slug);
  registro.especialidades = contarEspecialidades(registro.ias);
  registro.cambios_nombre = registro.ias.flatMap((i) =>
    (Array.isArray(i.cambios_nombre) ? i.cambios_nombre : []).map((cambio) => ({ slug: i.slug, ...cambio })),
  );
  registro.build = { ok: true, error: null };

  const algunaOk = registro.ias.some((i) => i.aplicado || i.estado !== 'fallo');
  const manualSinDatos = String(registro.modo ?? '').startsWith('manual') && registro.ias.length === 0;
  registro.estado = algunaOk || (registro.ias.length === 0 && !manualSinDatos) ? 'ok' : 'fallo';

  const base = resumenDe(registro.ias);
  const especialidadesTexto = resumenEspecialidades(registro.especialidades);
  registro.resumen = propuestas.length === 0
    ? (registro.ias.length === 0
        ? (registro.resumen || 'No hay nada en la bandeja que verificar.')
        : `No había datos nuevos que guardar.${especialidadesTexto}`)
    : `${base} Se han guardado ${guardadas} ${guardadas === 1 ? 'IA' : 'IAs'}.${especialidadesTexto}`;

  await guardarRegistro(registro);
  await actualizarControl(registro.resumen, registro.estado, avisosDeCambios(registro.ias, true));
  await rm(DIR_PROPUESTA, { recursive: true, force: true });

  console.log(`[verificador] ${registro.resumen}`);
  return 0;
}

async function falloBuild() {
  const hoy = hoyMadrid();
  const fuentes = (await leerJson(FICHERO_FUENTES, {})) ?? {};
  const registro = (await leerJson(FICHERO_REGISTRO, null)) ?? registroBase(hoy, '');
  registro.ias = registro.ias.filter((i) => Object.prototype.hasOwnProperty.call(fuentes, i.slug));
  const error = (process.env.VERIFICADOR_BUILD_ERROR ?? 'La web no se ha podido construir.').trim();

  registro.build = { ok: false, error: error || 'La web no se ha podido construir.' };
  registro.estado = 'fallo';
  registro.especialidades = contarEspecialidades(registro.ias);
  for (const entrada of registro.ias) {
    entrada.aplicado = false;
    if (!entrada.motivos.includes('la web no compila con estos datos, no se guarda nada')) {
      entrada.motivos.push('la web no compila con estos datos, no se guarda nada');
    }
  }
  registro.resumen = `La web no compila: no se ha guardado nada. ${resumenDe(registro.ias)}${resumenEspecialidades(registro.especialidades)}`;

  await guardarRegistro(registro);
  await actualizarControl(registro.resumen, 'fallo', avisosDeCambios(registro.ias, false));
  await rm(DIR_PROPUESTA, { recursive: true, force: true });

  console.log(`[verificador] ${registro.resumen}`);
  console.log(`[verificador] Error de la web: ${registro.build.error}`);
  return 0;
}

async function main() {
  if (await existe(FICHERO_PARADA)) {
    console.log('[verificador] Existe agentes/PARADA. No se hace nada.');
    return 0;
  }

  const args = process.argv.slice(2);
  if (args.includes('--confirmar')) return confirmar();
  if (args.includes('--fallo-build')) return falloBuild();
  return preparar();
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[verificador] Error grave:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cerrarNavegador();
  });
