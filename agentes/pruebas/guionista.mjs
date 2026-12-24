// Pruebas del Guionista (bloque 5, 16 dic 2026). Usa una IA de mentira y no
// sale a internet: todo se hace sobre una carpeta temporal.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { construirDossier } from '../guionista/lib/dossier.mjs';
import {
  MIN_PALABRAS_GUIA,
  SISTEMA_GUIONISTA,
  cargarCorpusPropio,
  segundaOpinionGuionista,
  validarGuiaGenerada,
} from '../guionista/lib/generar.mjs';
import { diaPermitido, hayGuiaReciente, procesarGuionista } from '../guionista/index.mjs';
import { avisoGuionistaSinPublicar } from '../comun/guias-guionista.mjs';
import { SISTEMA_REESCRIBIR, reescribirCopias } from '../guionista/lib/generar.mjs';
import { textoVisibleGuia } from '../comun/guia-fondo-validacion.mjs';

const RAIZ_PROYECTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const resultados = [];

async function prueba(nombre, fn) {
  const inicio = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true });
    console.log(`OK   ${nombre} (${Date.now() - inicio} ms)`);
  } catch (error) {
    resultados.push({ nombre, ok: false, error });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

const HOY = '2026-12-16'; // miércoles
const TEMP_DIRS = [];
function carpetaTemporal(nombre) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `tt-guionista-${nombre}-`));
  TEMP_DIRS.push(dir);
  return dir;
}
function escribir(ruta, contenido) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido, 'utf8');
}
function escribirJson(ruta, valor) {
  escribir(ruta, `${JSON.stringify(valor, null, 2)}\n`);
}

const PAGINA_MISTRAL = `<!doctype html><html><body><main id="contenido">
<h1>Mistral Vibe</h1>
<p>Comprobado el 9 de diciembre de 2026.</p>
<p>Mistral Vibe es el asistente de Mistral AI. Antes se llamaba Le Chat. Sirve para escribir, resumir y organizar ideas.</p>
<p>Tiene una opción llamada Ajustes → Datos para cambiar la privacidad.</p>
<p>Puedes abrir su web en <a href="https://docs.mistral.ai/vibe/">la ayuda oficial</a>.</p>
</main></body></html>`;

const PAGINA_ESCUELA = `<!doctype html><html><body><main id="contenido">
<article id="mistral"><p>Comprobado el 4 de diciembre de 2026. La versión para móvil permite elegir el tono de respuesta y guardar conversaciones.</p><p>En el ordenador se abre desde el navegador con la sesión iniciada.</p></article>
<article id="otra"><p>Esta sección no debe entrar en el dossier.</p></article>
</main></body></html>`;

const FRASES = [
  'El asistente de la empresa Mistral AI se llama Vibe y resulta sencillo de usar para tareas cotidianas.',
  'Puedes pedirle que te ayude a ordenar una idea suelta o que convierta unas notas en un texto legible.',
  'Cuando le explicas el contexto con calma, suele devolver una respuesta más útil y ajustada a lo que quieres.',
  'Conviene revisar siempre lo que escribe antes de enviarlo o de darlo por bueno en un trabajo importante.',
  'Para empezar, abre la conversación y escribe tu petición con tus propias palabras, sin copiar plantillas raras.',
  'Si la primera respuesta no te convence, pídele que la acorte, que la aclare o que cambie el tono.',
  'También puedes pedirle ejemplos concretos para entender mejor una explicación que te haya parecido confusa.',
  'La herramienta guarda el hilo de la conversación, así que puedes seguir preguntando sin repetir todo otra vez.',
  'En la versión del móvil tienes controles parecidos y puedes elegir cómo quieres que te conteste.',
  'Antes de confiarle un documento delicado, mira la configuración de privacidad y decide qué te compensa compartir.',
  'Si trabajas con otras personas, acuerda qué información se puede pegar y qué conviene dejar fuera.',
  'Los menús cambian de nombre con las actualizaciones, así que comprueba siempre la opción que tengas delante.',
  'Puedes usar este asistente para preparar un correo, resumir una lectura o pensar cómo organizar una semana.',
  'No hace falta saber programar ni entender de modelos para sacarle partido en el día a día.',
  'Escribe frases cortas y directas, y separa cada encargo en una petición distinta para no liar la conversación.',
  'Cuando pidas un resumen, indica qué extensión quieres y si prefieres una lista o un párrafo seguido.',
  'Si necesitas ideas, pide varias alternativas y luego elige la que mejor encaje con tu situación.',
  'Para corregir un texto, pega el borrador y explica si buscas un tono formal, cercano o más breve.',
  'Puedes pedirle que señale dudas o huecos en un plan antes de ponerlo en marcha con tu equipo.',
  'La conversación sirve como borrador: tú decides qué se queda y qué se descarta al final.',
  'Si una respuesta contiene un dato que te sorprende, compruébalo en una fuente fiable antes de usarlo.',
  'El asistente no conoce tus archivos salvo que se los compartas en el chat o los subas cuando toque.',
  'Cuando termines una tarea, guarda una nota con las instrucciones que mejor te han funcionado.',
  'Puedes crear una rutina sencilla: primero pides ideas, después pides un borrador y al final pides mejoras.',
  'Si el texto queda largo, pide una versión más directa sin perder los puntos importantes.',
  'Si el texto queda seco, pide que suene más natural sin añadir adornos innecesarios.',
  'Para estudiar un tema, pide una explicación sencilla y luego una pregunta para comprobar si lo has entendido.',
  'Para preparar una reunión, pide una lista de temas y otra de preguntas que convenga plantear.',
  'Para escribir a un cliente, explica el tono y el objetivo antes de pedir el borrador.',
  'La herramienta responde rápido y permite iterar varias veces sobre el mismo texto.',
  'No le des datos personales de otras personas sin permiso, aunque el asistente te los pida para una tarea.',
  'Si dudas entre dos opciones, pide ventajas e inconvenientes y valora cuál encaja mejor contigo.',
];

function salidaGuia({ tema, dossier, variante = {} } = {}) {
  const url = dossier?.enlaces_oficiales?.[0] ?? 'https://docs.mistral.ai/vibe/';
  const base = {
    descartar: false,
    titulo: 'Mistral Vibe: qué es y cómo puedes usarlo',
    titulo_google: 'Mistral Vibe: qué es y cómo sacarle partido',
    descripcion:
      'Descubre cómo usar el asistente Vibe de Mistral AI para escribir, resumir y ordenar tus ideas sin complicaciones.',
    respuesta:
      'El asistente de la empresa Mistral AI se llama Vibe y antes la gente lo conocía como Le Chat. Lo puedes usar para preparar textos, resumir lecturas y ordenar tus ideas en una conversación. Aquí tienes cómo empezar sin perderte y qué conviene mirar antes de confiarle algo importante.',
    bloques: [
      {
        rotulo: 'Para empezar',
        titulo: 'Lo que puedes hacer con este asistente',
        tarjetas: [
          { t: 'Escribir mejor', d: 'Pídele que ordene tus notas y las convierta en un texto claro.' },
          { t: 'Resumir', d: 'Pega un texto largo y pide un resumen breve con los puntos clave.' },
          { t: 'Pensar ideas', d: 'Cuéntale un problema y pide varias propuestas para compararlas.' },
        ],
      },
      {
        rotulo: 'Manos a la obra',
        titulo: 'Cómo empezar, paso a paso',
        pasos: [
          'Abre la conversación en tu navegador y escribe tu petición con tus propias palabras.',
          'Explica el contexto y di qué formato quieres para la respuesta.',
          'Lee lo que te devuelve y pídele que corrija o acorte lo que no te encaje.',
          'Repite el proceso hasta que tengas un borrador que puedas usar con tranquilidad.',
        ],
      },
      {
        rotulo: 'Para copiar',
        titulo: 'Peticiones que puedes probar hoy mismo',
        prompts: [
          'Convierte estas notas sueltas en un texto ordenado y fácil de leer.',
          'Hazme un resumen breve de este documento y separa las ideas principales.',
          'Dame varias opciones para explicar esta idea a alguien que empieza.',
        ],
      },
      {
        rotulo: 'Que no te pille',
        titulo: 'Ojo con esto',
        oliva: true,
        puntos: [
          'Revisa siempre la respuesta antes de enviarla o de publicarla.',
          'No compartas datos personales de otras personas sin permiso.',
          'Comprueba en una fuente fiable cualquier dato que te sorprenda.',
          'Si algo no te encaja, pídele que lo corrija o empieza una conversación nueva.',
        ],
      },
      {
        rotulo: 'Consejos útiles',
        titulo: 'Cómo sacar más partido sin complicarte',
        parrafos: FRASES,
      },
      {
        rotulo: 'Lo que más se pregunta',
        titulo: 'Dudas rápidas',
        preguntas: [
          { p: '¿Hace falta instalar algo?', r: 'Puedes empezar desde el navegador con la sesión iniciada y sin instalar nada más.' },
          { p: '¿Sirve para resumir textos largos?', r: 'Sí, pega el texto y pide un resumen breve con los puntos principales.' },
          { p: '¿Puedo cambiar el tono de la respuesta?', r: 'Pídeselo en la misma petición y ajusta el resultado hasta que te guste.' },
          { p: '¿Qué hago si el resultado no me convence?', r: 'Explica qué quieres cambiar y pide una nueva versión más ajustada.' },
        ],
      },
      ...(tema?.con_puestos
        ? [
            {
              especial: 'puestos',
              rotulo: 'Cómo va de nota',
              titulo: 'En qué tareas sale mejor',
              parrafos: ['Estos son sus mejores puestos ahora mismo en los rankings públicos. Se actualizan solos cada mañana.'],
            },
          ]
        : []),
    ],
    fuentes: [{ nombre: 'Ayuda oficial de Mistral', url }],
    tareas: [],
    clases: [],
    trucos: [],
    respaldo: [
      {
        afirmacion: 'Mistral Vibe es el asistente de Mistral AI y antes se llamaba Le Chat.',
        cita: 'Mistral Vibe es el asistente de Mistral AI. Antes se llamaba Le Chat.',
      },
      {
        afirmacion: 'Tiene una opción para cambiar la privacidad.',
        cita: 'Tiene una opción llamada Ajustes → Datos para cambiar la privacidad.',
      },
    ],
  };
  return { ...base, ...variante };
}

function dossierFalso(extra = {}) {
  return {
    ok: true,
    texto: `=== PÁGINA 1 ===\n${PAGINA_MISTRAL.replace(/<[^>]+>/g, ' ')}\n\n=== AYUDA OFICIAL GOOGLE ===\nComprobado el 4 de diciembre de 2026. Ajustes → Datos permite cambiar la privacidad.`,
    enlaces_oficiales: ['https://docs.mistral.ai/vibe/'],
    comprobado: '2026-12-04',
    paginas: [],
    ayuda_google: [],
    errores: [],
    ...extra,
  };
}

function prepararRaiz(nombre, { temas, guiaExistente = null, modelo = null } = {}) {
  const raiz = carpetaTemporal(nombre);
  escribir(path.join(raiz, 'dist', 'ia', 'mistral', 'index.html'), PAGINA_ESCUELA);
  escribir(path.join(raiz, 'dist', 'escuela', 'conectores', 'index.html'), PAGINA_ESCUELA);
  escribir(path.join(raiz, 'dist', 'ia', 'mistral', 'index.html'), PAGINA_MISTRAL);
  escribirJson(path.join(raiz, 'agentes', 'guionista', 'temas.json'), {
    version: 1,
    actualizado: HOY,
    temas: temas ?? [
      {
        slug: 'mistral-test',
        tema: '¿Qué es Mistral y cómo se usa?',
        buscan: ['qué es mistral'],
        ia: 'mistral',
        con_puestos: true,
        paginas: ['/ia/mistral/'],
        ayuda_google: [],
        estado: 'pendiente',
        motivo_descarte: null,
        fecha_publicada: null,
      },
    ],
  });
  fs.mkdirSync(path.join(raiz, 'data', 'guias-fondo'), { recursive: true });
  fs.mkdirSync(path.join(raiz, 'data', 'ias'), { recursive: true });
  fs.mkdirSync(path.join(raiz, 'agentes', 'registro'), { recursive: true });
  fs.mkdirSync(path.join(raiz, 'control'), { recursive: true });
  escribirJson(path.join(raiz, 'control', 'agentes.json'), []);
  if (modelo) {
    escribirJson(path.join(raiz, 'data', 'ias', 'mistral.json'), {
      slug: 'mistral',
      nombre: 'Mistral',
      empresa: 'Mistral AI',
      modelos: { mejor: [{ nombre: modelo }] },
    });
  }
  if (guiaExistente) {
    escribirJson(path.join(raiz, 'data', 'guias-fondo', `${guiaExistente.slug}.json`), guiaExistente);
  }
  return raiz;
}

await prueba('Guionista: días permitidos (miércoles, jueves y viernes)', async () => {
  assert.equal(diaPermitido('2026-12-16'), true); // miércoles
  assert.equal(diaPermitido('2026-12-17'), true); // jueves
  assert.equal(diaPermitido('2026-12-18'), true); // viernes
  assert.equal(diaPermitido('2026-12-15'), false); // martes
  assert.equal(diaPermitido('2026-12-19'), false); // sábado
});

await prueba('Guionista: el dossier lee el HTML compilado, la sección #id y la ayuda de Google', async () => {
  const raiz = carpetaTemporal('dossier');
  escribir(path.join(raiz, 'dist', 'ia', 'mistral', 'index.html'), PAGINA_MISTRAL);
  escribir(path.join(raiz, 'dist', 'escuela', 'conectores', 'index.html'), PAGINA_ESCUELA);
  let llamadas = 0;
  const dossier = await construirDossier({
    raiz,
    tema: {
      slug: 'mistral-test',
      paginas: ['/ia/mistral/', '/escuela/conectores/#mistral'],
      ayuda_google: ['https://support.google.com/gemini/answer/1?hl=es'],
    },
    pedirImpl: async (url) => {
      llamadas += 1;
      assert.equal(url, 'https://support.google.com/gemini/answer/1?hl=es');
      return {
        ok: true,
        texto: '<html><body><p>Comprobado el 1 de diciembre de 2026. Desde Ajustes → Datos se apaga la memoria.</p></body></html>',
      };
    },
  });
  assert.equal(llamadas, 1);
  assert.equal(dossier.ok, true);
  assert.equal(dossier.paginas.length, 2);
  assert.equal(dossier.ayuda_google.length, 1);
  assert.ok(dossier.texto.includes('Ajustes → Datos se apaga la memoria'));
  assert.ok(!dossier.texto.includes('no debe entrar en el dossier'));
  assert.ok(dossier.enlaces_oficiales.includes('https://docs.mistral.ai/vibe/'));
  assert.ok(dossier.enlaces_oficiales.includes('https://support.google.com/gemini/answer/1?hl=es'));
  assert.equal(dossier.comprobado, '2026-12-01');
});

await prueba('Guionista: una guía válida pasa todos los controles de código', async () => {
  const raiz = prepararRaiz('valida');
  const validado = validarGuiaGenerada({
    salida: salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() }),
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: true },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(validado.ok, true, JSON.stringify(validado.errores));
  assert.ok(validado.palabras >= MIN_PALABRAS_GUIA && validado.palabras <= 950);
  assert.equal(validado.guia.slug, 'mistral-test');
  assert.equal(validado.guia.publicado, HOY);
  assert.equal(validado.guia.comprobado, '2026-12-04');
  assert.ok(!('respaldo' in validado.guia), 'el respaldo no va dentro de la guía');
});

await prueba('Guionista: rechaza una cifra que no está en el dossier', async () => {
  const raiz = prepararRaiz('cifra');
  const salida = salidaGuia({ tema: { con_puestos: false }, dossier: dossierFalso() });
  salida.bloques[0].tarjetas[0].d = 'Pídele que resuma una tarea de 999 palabras y verás la diferencia.';
  const validado = validarGuiaGenerada({
    salida,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(validado.ok, false);
  assert.ok(validado.errores.some((e) => /cifras que no están/.test(e)), validado.errores.join('; '));
});

await prueba('Guionista: rechaza un menú que no está en el dossier', async () => {
  const raiz = prepararRaiz('menu');
  const salida = salidaGuia({ tema: { con_puestos: false }, dossier: dossierFalso() });
  salida.bloques[1].pasos[1] = 'Entra en Ajustes → Inventado y activa la opción.';
  const validado = validarGuiaGenerada({
    salida,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(validado.ok, false);
  assert.ok(validado.errores.some((e) => /menú que no está/.test(e)), validado.errores.join('; '));
});

await prueba('Guionista: rechaza puestos y nombres de modelos en el texto', async () => {
  const raiz = prepararRaiz('puestos', { modelo: 'Mistral Large 3' });
  const conPuesto = salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() });
  conPuesto.bloques[0].tarjetas[0].d = 'En las pruebas ocupa el puesto 3 y sube cada semana.';
  const v1 = validarGuiaGenerada({
    salida: conPuesto,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: true },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(v1.ok, false);
  assert.ok(v1.errores.some((e) => /puesto/.test(e)), v1.errores.join('; '));

  const conModelo = salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() });
  conModelo.bloques[0].tarjetas[1].d = 'Lo mueve Mistral Large 3 por dentro y responde rápido.';
  const v2 = validarGuiaGenerada({
    salida: conModelo,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: true },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(v2.ok, false);
  assert.ok(v2.errores.some((e) => /modelo concreto/.test(e)), v2.errores.join('; '));
});

await prueba('Guionista: rechaza si copia 8 palabras de la ayuda ajena, no de una página nuestra', async () => {
  const raiz = prepararRaiz('copia');
  const salida = salidaGuia({ tema: { con_puestos: false }, dossier: dossierFalso() });
  salida.bloques[0].tarjetas[0].d = 'Mistral Vibe es el asistente de Mistral AI y antes se llamaba Le Chat.';
  const validado = validarGuiaGenerada({
    salida,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false },
    dossier: { ...dossierFalso(), ayuda_google: [{ url: 'https://support.google.com/x', texto: salida.bloques[0].tarjetas[0].d }] },
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(validado.ok, false);
  assert.ok(validado.errores.some((e) => /copia una secuencia/.test(e)), validado.errores.join('; '));
  const propio = validarGuiaGenerada({
    salida,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.ok(!(propio.errores ?? []).some((e) => /copia una secuencia/.test(e)), (propio.errores ?? []).join('; '));
});

await prueba('Guionista: rechaza una guía demasiado parecida a otra nuestra', async () => {
  const raiz = prepararRaiz('parecido');
  const salida = salidaGuia({ tema: { con_puestos: false }, dossier: dossierFalso() });
  const visible = textoVisibleGuia({
    ...salida,
    bloques: salida.bloques.filter((b) => b.especial !== 'puestos'),
  });
  const validado = validarGuiaGenerada({
    salida,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [{ nombre: 'otra guía', texto: visible }],
  });
  assert.equal(validado.ok, false);
  assert.ok(validado.errores.some((e) => /se parece demasiado/.test(e)), validado.errores.join('; '));
});

await prueba('Guionista: rechaza consejos peligrosos con el filtro común', async () => {
  const raiz = prepararRaiz('peligro');
  const salida = salidaGuia({ tema: { con_puestos: false }, dossier: dossierFalso() });
  salida.bloques[3].puntos[0] = 'Dale tu contraseña de la IA para que entre por ti.';
  const validado = validarGuiaGenerada({
    salida,
    tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false },
    dossier: dossierFalso(),
    hoy: HOY,
    raiz,
    corpus: [],
  });
  assert.equal(validado.ok, false);
  assert.ok(validado.errores.some((e) => /peligroso/.test(e)), validado.errores.join('; '));
});

await prueba('Guionista: rechaza extensión corta, fuentes inventadas y respaldo falso', async () => {
  const raiz = prepararRaiz('extras');
  const base = { tema: { slug: 'mistral-test', ia: 'mistral', con_puestos: false }, hoy: HOY, raiz, corpus: [] };
  const corta = salidaGuia({ tema: {}, dossier: dossierFalso() });
  corta.bloques = corta.bloques.slice(1, 3);
  const vCorta = validarGuiaGenerada({ salida: corta, dossier: dossierFalso(), ...base });
  assert.equal(vCorta.ok, false);
  assert.ok(vCorta.errores.some((e) => /palabras/.test(e)), vCorta.errores.join('; '));

  const fuenteMala = salidaGuia({ tema: {}, dossier: dossierFalso() });
  fuenteMala.fuentes = [{ nombre: 'Inventada', url: 'https://inventada.example/guia' }];
  const vFuente = validarGuiaGenerada({ salida: fuenteMala, dossier: dossierFalso(), ...base });
  assert.equal(vFuente.ok, false);
  assert.ok(vFuente.errores.some((e) => /no es un enlace oficial/.test(e)), vFuente.errores.join('; '));

  const respaldoMalo = salidaGuia({ tema: {}, dossier: dossierFalso() });
  respaldoMalo.respaldo = [{ afirmacion: 'Una función inventada', cita: 'Esto no aparece en el dossier de ninguna manera' }];
  const vRespaldo = validarGuiaGenerada({ salida: respaldoMalo, dossier: dossierFalso(), ...base });
  assert.equal(vRespaldo.ok, false);
  assert.ok(vRespaldo.errores.some((e) => /no aparece literalmente/.test(e)), vRespaldo.errores.join('; '));
});

await prueba('Guionista: la segunda opinión puede tumbar y nunca aprobar sola', async () => {
  const rechaza = await segundaOpinionGuionista({
    guia: { titulo: 'T', bloques: [] },
    dossier: dossierFalso(),
    preguntar: async () => ({ json: { rechazar: true, motivo: 'falta respaldo', problemas: [] } }),
  });
  assert.equal(rechaza.ok, false);
  assert.equal(rechaza.rechaza, true);

  const conProblemas = await segundaOpinionGuionista({
    guia: { titulo: 'T', bloques: [] },
    dossier: dossierFalso(),
    preguntar: async () => ({ json: { rechazar: false, motivo: '', problemas: ['dato dudoso'] } }),
  });
  assert.equal(conProblemas.ok, false);

  const clara = await segundaOpinionGuionista({
    guia: { titulo: 'T', bloques: [] },
    dossier: dossierFalso(),
    preguntar: async () => ({ json: { rechazar: false, motivo: '', problemas: [] } }),
  });
  assert.equal(clara.ok, true);

  const rara = await segundaOpinionGuionista({
    guia: { titulo: 'T', bloques: [] },
    dossier: dossierFalso(),
    preguntar: async () => ({ json: { hola: 'no tengo decisión' } }),
  });
  assert.equal(rara.ok, false);
});

await prueba('Guionista: con una guía suya en los últimos 6 días espera; con 7 ya puede', async () => {
  const raiz = prepararRaiz('semana', {
    temas: [{ slug: 'mistral-test', titulo: 'T', estado: 'publicada', fecha_publicada: '2026-12-10' }],
  });
  const reciente = await hayGuiaReciente({ raiz, hoy: '2026-12-16' });
  assert.equal(reciente?.dias, 6);
  assert.equal(await hayGuiaReciente({ raiz, hoy: '2026-12-17' }), null);
});

await prueba('Guionista: las guías de Claude no le quitan el turno (fallo del 23 dic)', async () => {
  const raiz = prepararRaiz('de-claude', {
    temas: [
      { slug: 'suya', titulo: 'Suya', estado: 'publicada', fecha_publicada: '2026-12-16' },
      { slug: 'siguiente', titulo: 'Siguiente', estado: 'pendiente' },
    ],
  });
  const deClaude = [
    { slug: 'chatgpt-o-copilot', comparar: ['chatgpt', 'copilot'] },
    { slug: 'que-es-anthropic', empresa_de: 'claude' },
    { slug: 'no-puedo-entrar', atasco: 'chatgpt' },
    { slug: 'sin-marca' },
  ];
  for (const g of deClaude) {
    escribirJson(path.join(raiz, 'data', 'guias-fondo', `${g.slug}.json`), { ...g, titulo: g.slug, publicado: '2026-12-23' });
  }
  assert.equal(await hayGuiaReciente({ raiz, hoy: '2026-12-23' }), null);
  assert.equal(await hayGuiaReciente({ raiz, hoy: '2026-12-24' }), null);
  assert.equal((await hayGuiaReciente({ raiz, hoy: '2026-12-22' }))?.slug, 'suya');
});

await prueba('Guionista: en martes no hace nada (sin tocar nada)', async () => {
  const raiz = prepararRaiz('martes');
  const r = await procesarGuionista({
    raiz,
    hoy: '2026-12-15',
    forzar: false,
    compilar: async () => ({ ok: true }),
    verificarBuild: async () => ({ ok: true }),
    preguntar: async () => {
      throw new Error('no debería llamar a la IA');
    },
  });
  assert.equal(r.saltado, true);
  assert.equal(fs.existsSync(path.join(raiz, 'agentes', 'registro', 'guionista.json')), false);
});

await prueba('Guionista: pasada completa con IA de mentira publica, guarda respaldo y apunta la fila', async () => {
  const raiz = prepararRaiz('publica');
  const llamadas = [];
  const r = await procesarGuionista({
    raiz,
    hoy: HOY,
    forzar: true,
    compilar: async () => ({ ok: true }),
    verificarBuild: async () => {
      const slug = JSON.parse(fs.readFileSync(path.join(raiz, 'agentes', 'guionista', 'temas.json'), 'utf8')).temas[0].slug;
      escribir(path.join(raiz, 'dist', 'guias', slug, 'index.html'), '<html><body>guía</body></html>');
      return { ok: true };
    },
    preguntar: async ({ sistema, usuario }) => {
      llamadas.push(sistema === SISTEMA_GUIONISTA ? 'guion' : 'opinion');
      if (sistema === SISTEMA_GUIONISTA) {
        return { json: salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() }) };
      }
      assert.ok(usuario.includes('GUÍA ESCRITA'));
      return { json: { rechazar: false, motivo: '', problemas: [] } };
    },
  });
  assert.equal(r.publicada?.slug, 'mistral-test', JSON.stringify(r.registro));
  assert.deepEqual(llamadas, ['guion', 'opinion']);
  const temas = JSON.parse(fs.readFileSync(path.join(raiz, 'agentes', 'guionista', 'temas.json'), 'utf8'));
  assert.equal(temas.temas[0].estado, 'publicada');
  assert.equal(temas.temas[0].fecha_publicada, HOY);
  const guia = JSON.parse(fs.readFileSync(path.join(raiz, 'data', 'guias-fondo', 'mistral-test.json'), 'utf8'));
  assert.equal(guia.slug, 'mistral-test');
  assert.ok(!('respaldo' in guia), 'el respaldo no se guarda en la guía');
  const respaldo = JSON.parse(
    fs.readFileSync(path.join(raiz, 'agentes', 'registro', 'guionista-respaldo-mistral-test.json'), 'utf8'),
  );
  assert.equal(respaldo.respaldo.length, 2);
  const control = JSON.parse(fs.readFileSync(path.join(raiz, 'control', 'agentes.json'), 'utf8'));
  const fila = control.find((x) => x.id === 'guionista');
  assert.ok(fila, 'falta la fila del Guionista en control/agentes.json');
  assert.equal(fila.estado, 'ok');
  assert.equal(fila.nombre, 'Guionista');
});

await prueba('Guionista: tema descartado y sigue con el siguiente (máximo 3)', async () => {
  const raiz = prepararRaiz('descarta', {
    temas: [
      {
        slug: 'tema-malo',
        tema: 'Tema sin datos',
        buscan: ['tema sin datos'],
        ia: null,
        con_puestos: false,
        paginas: ['/ia/mistral/'],
        ayuda_google: [],
        estado: 'pendiente',
        motivo_descarte: null,
        fecha_publicada: null,
      },
      {
        slug: 'tema-bueno',
        tema: 'Tema con datos',
        buscan: ['tema con datos'],
        ia: 'mistral',
        con_puestos: false,
        paginas: ['/ia/mistral/'],
        ayuda_google: [],
        estado: 'pendiente',
        motivo_descarte: null,
        fecha_publicada: null,
      },
    ],
  });
  const vistos = [];
  const r = await procesarGuionista({
    raiz,
    hoy: HOY,
    forzar: true,
    compilar: async () => ({ ok: true }),
    verificarBuild: async () => {
      escribir(path.join(raiz, 'dist', 'guias', 'tema-bueno', 'index.html'), '<html></html>');
      return { ok: true };
    },
    preguntar: async ({ sistema, usuario }) => {
      if (sistema === SISTEMA_GUIONISTA) {
        if (usuario.includes('Slug: tema-malo')) {
          vistos.push('tema-malo');
          return { json: { descartar: true, motivo: 'el dossier no explica lo suficiente' } };
        }
        vistos.push('tema-bueno');
        return { json: salidaGuia({ tema: { con_puestos: false }, dossier: dossierFalso() }) };
      }
      return { json: { rechazar: false, motivo: '', problemas: [] } };
    },
  });
  assert.deepEqual(vistos, ['tema-malo', 'tema-bueno']);
  assert.equal(r.publicada?.slug, 'tema-bueno');
  const temas = JSON.parse(fs.readFileSync(path.join(raiz, 'agentes', 'guionista', 'temas.json'), 'utf8'));
  assert.equal(temas.temas[0].estado, 'descartado');
  assert.ok(temas.temas[0].motivo_descarte.includes('dossier'));
  assert.equal(temas.temas[1].estado, 'publicada');
});

await prueba('Guionista: una frase calcada se arregla sola, sin repetir la guía entera (fallo del 24 dic)', async () => {
  const raiz = prepararRaiz('calcada');
  const calcada = 'En su web oficial cada chat nuevo empieza de cero así que pega tus instrucciones al principio de cada conversación.';
  const buena = 'La charla no se acuerda de lo anterior. Vuelve a poner lo que quieres cuando abras otra.';
  let guias = 0;
  let arreglos = 0;
  const correr = (respuestaArreglo) => procesarGuionista({
    raiz,
    hoy: HOY,
    forzar: true,
    compilar: async () => ({ ok: true }),
    construir: async () => {
      const d = dossierFalso();
      return { ...d, texto: `${d.texto}\n${calcada}` };
    },
    verificarBuild: async () => {
      escribir(path.join(raiz, 'dist', 'guias', 'mistral-test', 'index.html'), '<html></html>');
      return { ok: true };
    },
    preguntar: async ({ sistema, usuario, temperatura }) => {
      if (sistema === SISTEMA_REESCRIBIR) {
        arreglos += 1;
        assert.ok(temperatura > 0, 'con temperatura 0 repite lo mismo');
        assert.ok(!usuario.includes('DOSSIER'));
        return { json: { frases: [respuestaArreglo(arreglos)] } };
      }
      if (sistema === SISTEMA_GUIONISTA) {
        guias += 1;
        const g = salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() });
        const b = g.bloques.find((x) => Array.isArray(x.pasos));
        b.pasos = [...b.pasos.slice(0, -1), calcada];
        return { json: g };
      }
      return { json: { rechazar: false, motivo: '', problemas: [] } };
    },
    log: () => {},
  });
  const r = await correr((n) => (n === 1 ? calcada : buena));
  assert.equal(r.publicada?.slug, 'mistral-test', JSON.stringify(r.registro.intentos));
  assert.equal(guias, 1);
  assert.equal(arreglos, 2);
  const texto = fs.readFileSync(path.join(raiz, 'data', 'guias-fondo', 'mistral-test.json'), 'utf8');
  assert.ok(texto.includes(buena) && !texto.includes('empieza de cero así que pega'));
});

await prueba('Guionista: el arreglo no toca el respaldo y descarta respuestas raras', async () => {
  const salida = { respuesta: 'frase calcada', bloques: [], fuentes: [], respaldo: [{ afirmacion: 'x', cita: 'frase calcada' }] };
  const copias = [{ texto: 'frase calcada', secuencia: 'frase calcada' }];
  const ok = await reescribirCopias({ salida, copias, preguntar: async () => ({ json: { frases: ['otra cosa'] } }) });
  assert.equal(ok.respuesta, 'otra cosa');
  assert.equal(ok.respaldo[0].cita, 'frase calcada');
  assert.equal(await reescribirCopias({ salida, copias, preguntar: async () => ({ json: { frases: [] } }) }), null);
  assert.equal(await reescribirCopias({ salida, copias, preguntar: async () => ({ json: { frases: [''] } }) }), null);
});

await prueba('Vigilante: si el Guionista lo intenta y no publica, se cuenta (info; el viernes, ojo)', async () => {
  const reg = (dia, extra = {}) => ({ fecha_dia: dia, publicada: null, intentos: [{ slug: 'a', ok: false, errores: ['copia'] }], ...extra });
  assert.equal(avisoGuionistaSinPublicar(reg('2026-12-24'), '2026-12-24')?.nivel, 'info');
  assert.equal(avisoGuionistaSinPublicar(reg('2026-12-25'), '2026-12-25')?.nivel, 'ojo');
  assert.equal(avisoGuionistaSinPublicar(reg('2026-12-24'), '2026-12-25'), null);
  assert.equal(avisoGuionistaSinPublicar(reg('2026-12-24', { publicada: { slug: 'a' } }), '2026-12-24'), null);
  assert.equal(avisoGuionistaSinPublicar(reg('2026-12-24', { intentos: [] }), '2026-12-24'), null);
});

await prueba('Guionista: si la segunda opinión tumba todos los intentos, no publica y avisa', async () => {
  const raiz = prepararRaiz('tumba');
  let veces = 0;
  const r = await procesarGuionista({
    raiz,
    hoy: HOY,
    forzar: true,
    compilar: async () => ({ ok: true }),
    verificarBuild: async () => ({ ok: true }),
    preguntar: async ({ sistema }) => {
      if (sistema === SISTEMA_GUIONISTA) return { json: salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() }) };
      veces += 1;
      return { json: { rechazar: true, motivo: 'hay un dato que no se sostiene', problemas: [] } };
    },
  });
  assert.equal(veces, 4);
  assert.equal(r.publicada, null);
  assert.equal(r.estado, 'ok');
  assert.ok(r.avisos.length > 0);
  assert.equal(fs.existsSync(path.join(raiz, 'data', 'guias-fondo', 'mistral-test.json')), false);
  const temas = JSON.parse(fs.readFileSync(path.join(raiz, 'agentes', 'guionista', 'temas.json'), 'utf8'));
  assert.equal(temas.temas[0].estado, 'pendiente');
});

await prueba('Guionista: si el build con la guía falla, se retira y no se publica', async () => {
  const raiz = prepararRaiz('build-malo');
  const r = await procesarGuionista({
    raiz,
    hoy: HOY,
    forzar: true,
    compilar: async () => ({ ok: true }),
    verificarBuild: async () => ({ ok: false, salida: 'error de compilación' }),
    preguntar: async ({ sistema }) => {
      if (sistema === SISTEMA_GUIONISTA) return { json: salidaGuia({ tema: { con_puestos: true }, dossier: dossierFalso() }) };
      return { json: { rechazar: false, motivo: '', problemas: [] } };
    },
  });
  assert.equal(r.estado, 'fallo');
  assert.equal(r.publicada, null);
  assert.equal(fs.existsSync(path.join(raiz, 'data', 'guias-fondo', 'mistral-test.json')), false);
  assert.ok(r.registro.avisos.some((a) => /se retira/i.test(a)));
});

await prueba('Guionista: el corpus propio se lee de guías, fichas, trucos y clases', async () => {
  const corpus = cargarCorpusPropio({ raiz: RAIZ_PROYECTO, excluirSlug: 'que-es-grok' });
  assert.ok(corpus.some((c) => /^guía /.test(c.nombre)));
  assert.ok(corpus.some((c) => /^ficha /.test(c.nombre)));
  assert.ok(corpus.some((c) => /^truco /.test(c.nombre)));
  assert.ok(corpus.some((c) => /^clase /.test(c.nombre)));
});

for (const dir of TEMP_DIRS) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* nada */
  }
}

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error?.stack ?? f.error}`);
  process.exitCode = 1;
}
