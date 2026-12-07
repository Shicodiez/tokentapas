// «Trucos de la gente»: una vez al día se elige un prompt de prompts.chat,
// se traduce al castellano y se deja como propuesta. El Revisor comprueba la
// licencia y el original; el Publicador lo mete en data/trucos-gente.json.

import path from 'node:path';
import { pedir } from '../../comun/red.mjs';
import { preguntarDeepSeek } from '../../explorador/lib/deepseek.mjs';
import {
  CSV_WEB,
  MAX_PUBLICADOS,
  SISTEMA_TRUCOS_GENTE,
  elegirCandidato,
  comprobarLicencia,
  construirUsuarioTrucosGente,
  esPromptDeImagen,
  leerPrompts,
  motivoDescarte,
  normalizarPrompt,
  permiteOtroDeImagen,
  validarTraduccion,
} from '../../comun/prompts-chat.mjs';
import { normalizarTexto } from '../../comun/util.mjs';
import { escribirJson, leerJson } from './comun.mjs';

const RUTA_PROPUESTA = ['agentes', 'borradores', 'trucos-gente', 'propuesta.json'];
const RUTA_ESTADO = ['agentes', 'redactor', 'estado', 'trucos-gente-usados.json'];
const RUTA_PUBLICADOS = ['data', 'trucos-gente.json'];
const RUTA_REVISION = ['agentes', 'revisor', 'estado', 'trucos-gente.json'];

function ruta(raiz, partes) {
  return path.join(raiz, ...partes);
}

function estadoVacio() {
  return { version: 1, actualizado: null, usados: [], rechazados: [] };
}

function normalizarEstado(crudo) {
  if (!crudo || typeof crudo !== 'object') return estadoVacio();
  return {
    version: 1,
    actualizado: crudo.actualizado ?? null,
    usados: Array.isArray(crudo.usados) ? crudo.usados.slice(-500) : [],
    rechazados: Array.isArray(crudo.rechazados) ? crudo.rechazados.slice(-200) : [],
  };
}

function propuestaPendiente({ propuesta, revision }) {
  if (!propuesta) return false;
  if (!revision || revision.hash !== undefined) {
    // Si hay una revisión para la propuesta actual, solo se puede sustituir si
    // el Revisor la rechazó. Si está aprobada, el Publicador la está esperando.
    if (revision?.estado === 'rechazado') return false;
  }
  return true;
}

async function proponerTraduccion({ original, hoy, preguntarImpl, maxIntentos = 2 }) {
  let feedback = [];
  for (let intento = 1; intento <= maxIntentos; intento += 1) {
    let salida;
    try {
      const respuesta = await preguntarImpl({
        sistema: SISTEMA_TRUCOS_GENTE,
        usuario:
          construirUsuarioTrucosGente({ act: original.act, prompt: original.prompt, hoy }) +
          (feedback.length ? `\n\nCORRIGE ESTOS PROBLEMAS:\n${feedback.map((e) => `- ${e}`).join('\n')}` : ''),
        maxTokens: 1600,
      });
      salida = respuesta?.json ?? respuesta;
    } catch (error) {
      return { ok: false, transitorio: true, motivo: `DeepSeek ha fallado: ${error.message}` };
    }

    const validado = validarTraduccion({ salida, original, hoy });
    if (validado.ok || validado.descartado) return validado;
    feedback = validado.errores ?? [];
  }
  return { ok: false, descartado: true, motivo: `no ha pasado la comprobación: ${feedback.slice(0, 4).join('; ')}` };
}

export async function ejecutarTrucosGente({
  raiz,
  hoy,
  pedirImpl = pedir,
  preguntarImpl = preguntarDeepSeek,
  maxIntentos = 5,
} = {}) {
  const registro = {
    seleccionado: null,
    propuesta: null,
    descartados: [],
    avisos: [],
    estado: 'ok',
  };

  if (!process.env.DEEPSEEK_API_KEY) {
    registro.avisos.push('No se mira ningún truco de la gente: falta la clave de DeepSeek.');
    return { registro, estado: 'ok', texto: 'No se ha mirado ningún truco de la gente: falta la clave de DeepSeek.' };
  }

  const propuestaAntes = await leerJson(ruta(raiz, RUTA_PROPUESTA), null);
  const revisionAntes = await leerJson(ruta(raiz, RUTA_REVISION), null);
  if (propuestaPendiente({ propuesta: propuestaAntes, revision: revisionAntes })) {
    registro.avisos.push('Ya hay una propuesta de truco de la gente esperando al Revisor o al Publicador.');
    return { registro, estado: 'ok', texto: 'Ya hay un truco de la gente esperando.' };
  }

  const publicados = await leerJson(ruta(raiz, RUTA_PUBLICADOS), []);
  if (Array.isArray(publicados) && publicados.some((p) => p?.fecha === hoy)) {
    registro.avisos.push('Ya hay un truco de la gente publicado hoy.');
    return { registro, estado: 'ok', texto: 'Ya hay un truco de la gente publicado hoy.' };
  }

  const licencia = await comprobarLicencia({ pedirImpl });
  if (!licencia.ok) {
    registro.estado = 'fallo';
    registro.avisos.push(`No se publica nada: ${licencia.motivo}.`);
    return {
      registro,
      estado: 'fallo',
      texto: `No se publica ningún truco de la gente: ${licencia.motivo}.`,
      avisoControl: {
        nivel: 'ojo',
        texto: `Trucos de la gente: ${licencia.motivo}. No se publica nada.`,
        tipo: 'licencia',
        fuente: licencia.url ?? null,
      },
    };
  }

  const prompts = await leerPrompts({ pedirImpl });
  if (!prompts.ok) {
    registro.estado = 'fallo';
    registro.avisos.push(`No se puede leer prompts.csv: ${prompts.motivo}.`);
    return {
      registro,
      estado: 'fallo',
      texto: `No se puede leer prompts.csv: ${prompts.motivo}.`,
      avisoControl: {
        nivel: 'ojo',
        texto: `Trucos de la gente: ${prompts.motivo}.`,
        tipo: 'fuente',
        fuente: null,
      },
    };
  }

  const estado = normalizarEstado(await leerJson(ruta(raiz, RUTA_ESTADO), null));
  const usados = [
    ...estado.usados.map((u) => ({ act: u.act, prompt: u.prompt })),
    ...estado.rechazados.map((r) => ({ act: r.act, prompt: r.prompt })),
  ];
  const vistos = new Set(usados.map((u) => `${normalizarTexto(u.act)}|${normalizarPrompt(u.prompt)}`));
  if (Array.isArray(publicados)) {
    for (const p of publicados) {
      if (p?.original?.act && p?.original?.prompt) {
        vistos.add(`${normalizarTexto(p.original.act)}|${normalizarPrompt(p.original.prompt)}`);
      }
    }
  }

  const puedeImagen = permiteOtroDeImagen(publicados);
  const aptos = prompts.filas.filter(
    (f) =>
      !vistos.has(`${normalizarTexto(f.act)}|${normalizarPrompt(f.prompt)}`) &&
      !motivoDescarte(f) &&
      (puedeImagen || !esPromptDeImagen(f)),
  );
  if (aptos.length === 0) {
    registro.avisos.push('No quedan prompts aptos que no se hayan usado.');
    return { registro, estado: 'ok', texto: 'No quedan prompts aptos nuevos.' };
  }

  const base = elegirCandidato(aptos, { usados: [], hoy });
  const indice = base ? aptos.indexOf(base) : 0;
  const cola = [...aptos.slice(indice), ...aptos.slice(0, indice)].slice(0, maxIntentos);

  for (const original of cola) {
    registro.seleccionado = { act: original.act, fecha: hoy };
    const resultado = await proponerTraduccion({ original, hoy, preguntarImpl });
    if (!resultado.ok) {
      const motivo = resultado.motivo ?? (resultado.errores ?? []).join('; ') ?? 'sin traducción';
      registro.descartados.push({ act: original.act, motivo });
      estado.rechazados.push({ act: original.act, prompt: original.prompt, motivo, fecha: hoy, estado: 'rechazado' });
      if (resultado.transitorio) {
        registro.estado = 'fallo';
        break;
      }
      continue;
    }

    const propuesta = {
      ...resultado.truco,
      autor: null,
      url_original: CSV_WEB,
      licencia: 'dominio público (CC0 1.0 Universal)',
      cita_licencia: licencia.cita ?? null,
      original: { act: original.act, prompt: original.prompt },
    };
    await escribirJson(ruta(raiz, RUTA_PROPUESTA), propuesta);

    estado.usados.push({
      act: original.act,
      prompt: original.prompt,
      titulo: propuesta.titulo,
      fecha: hoy,
      estado: 'propuesto',
    });
    estado.actualizado = new Date().toISOString();
    await escribirJson(ruta(raiz, RUTA_ESTADO), estado);

    registro.propuesta = {
      archivo: ruta(raiz, RUTA_PROPUESTA),
      titulo: propuesta.titulo,
      para_que: propuesta.para_que,
      act: original.act,
    };
    registro.avisos.push(`Propuesta de truco de la gente: «${propuesta.titulo}».`);
    return {
      registro,
      estado: 'ok',
      texto: `Ha dejado una propuesta de truco de la gente: «${propuesta.titulo}».`,
    };
  }

  estado.actualizado = new Date().toISOString();
  await escribirJson(ruta(raiz, RUTA_ESTADO), estado);
  if (registro.estado === 'fallo') {
    registro.avisos.push('No se ha podido traducir ningún prompt por un fallo temporal de DeepSeek.');
    return { registro, estado: 'fallo', texto: 'No se ha podido preparar el truco de la gente.' };
  }
  registro.avisos.push('Ningún prompt apto ha pasado la traducción de hoy.');
  return { registro, estado: 'ok', texto: 'Ningún truco de la gente confirmado hoy.' };
}

export { MAX_PUBLICADOS };
