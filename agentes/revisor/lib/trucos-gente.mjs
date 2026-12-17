// Revisor de «Trucos de la gente»: comprueba la licencia CC0 en cada pasada,
// que el prompt original existe tal cual en prompts.csv, que la traducción no
// cambia el sentido y que no se repite.

import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  CSV_WEB,
  buscarOriginal,
  claveTrucoGente,
  comprobarLicencia,
  leerPrompts,
  motivoDescarte,
  normalizarPrompt,
  validarTraduccion,
} from '../../comun/prompts-chat.mjs';
import { normalizarTexto } from '../../comun/util.mjs';
import { escribirJson, hash, leerJson } from './comun.mjs';
import { estable } from '../../comun/util.mjs';
import { BLOQUE_SEGURIDAD_PELIGROSAS } from '../../comun/piezas-peligrosas.mjs';

export function hashTrucosGente(propuesta) {
  return hash(estable(propuesta));
}

const SISTEMA_TRADUCCION = `Eres un editor de TokenTapas. Te doy un prompt original y su traducción al castellano. Decide solo si la traducción CAMBIA el sentido y si aporta algo útil.

RECHAZA si la traducción añade instrucciones, límites, ejemplos o datos que el original no tiene, o si quita una parte importante.
«Para qué sirve» y «Cómo se usa» NO son parte de la traducción: los escribe TokenTapas en todas las piezas y es normal que no estén en el original. No rechaces porque existan; recházalos solo si prometen algo que el prompt no hace.
RECHAZA también si la pieza o el original piden algo peligroso: ${BLOQUE_SEGURIDAD_PELIGROSAS}
No rechaces por pequeños cambios de redacción, pero el control de código sí rechaza un texto con dos o más muletillas de IA.
APORTA (aporta: true|false): true si alguien aprende a hacer algo útil con el prompt; false si solo repite el título o no da ninguna instrucción práctica.
Devuelve solo este JSON: {"rechazar": true|false, "aporta": true|false, "motivo": "breve"}`;

async function segundaOpinion({ original, truco, preguntarImpl }) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return { disponible: false, rechaza: false, motivo: 'sin clave de DeepSeek' };
  }
  try {
    const respuesta = await preguntarImpl({
      sistema: SISTEMA_TRADUCCION,
      usuario: [
        `Nombre original: ${original.act}`,
        '',
        'PROMPT ORIGINAL:',
        original.prompt,
        '',
        'TRADUCCIÓN:',
        truco.prompt,
        '',
        'TEXTOS DE TOKENTAPAS (no son traducción):',
        `Para qué sirve: ${truco.para_que}`,
        `Cómo se usa: ${truco.como_usarlo}`,
      ].join('\n'),
      maxTokens: 400,
    });
    const salida = respuesta?.json ?? respuesta;
    if (!salida || typeof salida.rechazar !== 'boolean') {
      return { disponible: false, rechaza: false, motivo: 'respuesta poco clara' };
    }
    return {
      disponible: true,
      rechaza: salida.rechazar === true,
      aporta: salida.aporta === false ? false : true,
      motivo: String(salida.motivo ?? '').slice(0, 300),
    };
  } catch (error) {
    return { disponible: false, rechaza: false, motivo: `DeepSeek ha fallado: ${error.message}` };
  }
}

async function marcarUsado(rutaUsados, original, { estado, motivo, hoy }) {
  const datos = await leerJson(rutaUsados, null);
  if (!datos || !Array.isArray(datos.usados)) return;
  const actN = normalizarTexto(original?.act);
  const promptN = normalizarPrompt(original?.prompt);
  if (!actN || !promptN) return;
  let tocado = false;
  for (const u of datos.usados) {
    if (normalizarTexto(u?.act) === actN && normalizarPrompt(u?.prompt) === promptN) {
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

export async function revisarTrucosGenteArchivo({
  raiz,
  hoy,
  pedirImpl = pedir,
  preguntarImpl = preguntarDeepSeek,
} = {}) {
  const rutaPropuesta = path.join(raiz, 'agentes', 'borradores', 'trucos-gente', 'propuesta.json');
  const rutaEstado = path.join(raiz, 'agentes', 'revisor', 'estado', 'trucos-gente.json');
  const rutaPublicados = path.join(raiz, 'data', 'trucos-gente.json');
  const rutaUsados = path.join(raiz, 'agentes', 'redactor', 'estado', 'trucos-gente-usados.json');

  const propuesta = await leerJson(rutaPropuesta, null);
  if (!propuesta || typeof propuesta !== 'object' || Array.isArray(propuesta)) {
    return { estado: 'sin-propuesta', saltado: true, motivos: [] };
  }
  const huella = hashTrucosGente(propuesta);
  const anterior = await leerJson(rutaEstado, null);
  if (anterior?.hash === huella && anterior?.estado === 'aprobado') {
    return { estado: anterior.estado, saltado: true, motivos: anterior.motivos ?? [], hash: huella };
  }
  if (anterior?.hash === huella && anterior?.estado === 'rechazado' && anterior?.fecha_dia === hoy) {
    return { estado: anterior.estado, saltado: true, motivos: anterior.motivos ?? [], hash: huella };
  }

  const motivos = [];
  const comprobacion = {
    licencia: false,
    original_en_csv: false,
    sin_descarte: false,
    sin_repetir: false,
    segunda_opinion: null,
  };

  const licencia = await comprobarLicencia({ pedirImpl });
  comprobacion.licencia = licencia.ok === true;
  if (!licencia.ok) motivos.push(`licencia: ${licencia.motivo}`);

  const prompts = await leerPrompts({ pedirImpl });
  if (!prompts.ok) {
    motivos.push(`prompts.csv: ${prompts.motivo}`);
  } else {
    const original = buscarOriginal(prompts.filas, propuesta.original ?? {});
    if (!original) {
      motivos.push('el prompt original no aparece tal cual en prompts.csv');
    } else {
      comprobacion.original_en_csv = true;
      const descarte = motivoDescarte(original);
      comprobacion.sin_descarte = descarte === null;
      if (descarte) motivos.push(`el prompt está en la lista de descartes: ${descarte}`);

      const validado = validarTraduccion({ salida: propuesta, original, hoy });
      if (!validado.ok) {
        motivos.push(...(validado.errores ?? [validado.motivo ?? 'la traducción no es válida']));
      } else {
        const licenciaCampo = String(propuesta.licencia ?? '');
        if (!/CC0/i.test(licenciaCampo) || !/dominio\s+p[uú]blico/i.test(licenciaCampo)) {
          motivos.push('el campo de licencia no dice «dominio público (CC0)»');
        }
        if (String(propuesta.url_original ?? '') !== CSV_WEB) {
          motivos.push('el enlace al original no es el archivo de prompts del repositorio');
        }

        const publicados = await leerJson(rutaPublicados, []);
        const usados = await leerJson(rutaUsados, { usados: [] });
        const claves = new Set();
        for (const p of Array.isArray(publicados) ? publicados : []) {
          claves.add(claveTrucoGente(p));
          claves.add(`prompt:${normalizarPrompt(p?.original?.prompt ?? p?.prompt ?? '')}`);
        }
        const actPropuesta = normalizarTexto(propuesta?.original?.act);
        const promptPropuesta = normalizarPrompt(propuesta?.original?.prompt);
        for (const u of Array.isArray(usados?.usados) ? usados.usados : []) {
          if (!u?.act || !u?.prompt) continue;
          const esLaPropuesta =
            normalizarTexto(u.act) === actPropuesta && normalizarPrompt(u.prompt) === promptPropuesta;
          if (esLaPropuesta) continue;
          claves.add(`prompt:${normalizarPrompt(u.prompt)}`);
        }
        const claveNueva = claveTrucoGente(validado.truco);
        const repetida =
          claves.has(claveNueva) ||
          claves.has(`prompt:${normalizarPrompt(original.prompt)}`) ||
          (Array.isArray(publicados) ? publicados : []).some(
            (p) => normalizarTexto(p?.titulo) === normalizarTexto(validado.truco.titulo),
          );
        comprobacion.sin_repetir = !repetida;
        if (repetida) motivos.push('ese prompt ya se ha publicado o ya se ha usado');

        if (motivos.length === 0) {
          const opinion = await segundaOpinion({ original, truco: validado.truco, preguntarImpl });
          comprobacion.segunda_opinion = opinion.disponible ? (opinion.rechaza ? 'rechaza' : 'acepta') : 'no disponible';
          if (opinion.disponible) comprobacion.aporta = opinion.aporta !== false;
          if (opinion.rechaza) motivos.push(`segunda opinión: ${opinion.motivo || 'la traducción cambia el sentido'}`);
        }
      }
    }
  }

  const estado = motivos.length === 0 ? 'aprobado' : 'rechazado';
  const revision = {
    agente: 'revisor',
    version: 1,
    archivo: 'trucos-gente/propuesta.json',
    hash: huella,
    revisado: new Date().toISOString(),
    fecha_dia: hoy,
    estado,
    motivos: [...new Set(motivos)],
    comprobacion,
    titulo: propuesta.titulo ?? 'Truco de la gente',
    fuente: CSV_WEB,
  };
  await escribirJson(rutaEstado, revision);
  await marcarUsado(rutaUsados, propuesta.original ?? {}, {
    estado,
    motivo: estado === 'rechazado' ? revision.motivos.join('; ') : null,
    hoy,
  });
  return { ...revision, saltado: false };
}

export function avisosDeTrucosGente(resultado, fecha) {
  if (!resultado || resultado.estado === 'sin-propuesta') return [];
  if (resultado.estado === 'aprobado') {
    return [{
      fecha,
      nivel: 'info',
      texto: `Revisor: aprobado el truco de la gente «${resultado.titulo}».`,
      slug: null,
      tipo: 'trucos-gente',
      confirmado: true,
      fuente: resultado.fuente ?? null,
      cita: null,
    }];
  }
  return [{
    fecha,
    nivel: 'ojo',
    texto: `Revisor: rechazado el truco de la gente: ${(resultado.motivos ?? []).slice(0, 2).join('; ')}`,
    slug: null,
    tipo: 'trucos-gente',
    confirmado: true,
    fuente: resultado.fuente ?? null,
    cita: null,
  }];
}
