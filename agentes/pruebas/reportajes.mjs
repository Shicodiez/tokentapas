import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validarSalida } from '../redactor/lib/redactar.mjs';
import { validarFormato } from '../revisor/lib/revisar.mjs';
import { evaluarCalidad, seccionesDeNovedad } from '../comun/calidad.mjs';
import { ampliarConAyudaGoogle } from '../redactor/lib/ayuda-google.mjs';
import { limpiarEncaje, validarComoEncaja } from '../comun/encaje.mjs';
import { tareasRelacionadas } from '../redactor/lib/contexto.mjs';
import { validarPropuesta } from '../redactor/lib/trucos.mjs';
import { procesarRehaceres, rehacerNovedadArchivo } from '../herramientas/rehacer-novedades.mjs';
import { parsearFrontmatter } from '../comun/calidad-archivo.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const TEMP = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'tokentapas-pruebas-reportajes');
const HOY = '2026-12-09';
const URL_FUENTE = 'https://blog.google/products-and-platforms/products/gemini/paquetes-de-estilo/';

const resultados = [];

async function prueba(nombre, fn) {
  const inicio = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true, ms: Date.now() - inicio });
    console.log(`OK   ${nombre} (${Date.now() - inicio} ms)`);
  } catch (error) {
    resultados.push({ nombre, ok: false, ms: Date.now() - inicio, error: error.message });
    console.log(`FALLO ${nombre}: ${error.message}`);
  }
}

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

async function escribir(ruta, texto) {
  await mkdir(path.dirname(ruta), { recursive: true });
  await writeFile(ruta, texto, 'utf8');
}

async function crearNovedadVieja(carpeta, archivo, { fuentes = ['https://blog.google/fuente-antigua'], extra = '' } = {}) {
  const raiz = path.join(TEMP, carpeta);
  await rm(raiz, { recursive: true, force: true });
  const ruta = path.join(raiz, 'data', 'novedades', archivo);
  const crudo = [
    '---',
    'titulo: "Gemini prueba antigua"',
    'fecha: "2026-12-01"',
    'resumen: "Una novedad antigua que hay que rehacer con el formato nuevo."',
    'ia: "gemini"',
    'tipo: "funcion-nueva"',
    `fuentes: [${fuentes.map((u) => JSON.stringify(u)).join(', ')}]`,
    'indexar: true',
    '---',
    '',
    'Texto viejo de la novedad, escrito con el formato anterior.',
    '',
    ...(extra ? [extra, ''] : []),
  ].join('\n');
  await escribir(ruta, crudo);
  return { raiz, ruta, archivo, crudo };
}

const FUENTE = [
  'Google ha presentado en Gemini una función llamada paquetes de estilo. Estos paquetes permiten aplicar un aspecto concreto a las imágenes que se generan.',
  'La compañía explica que el control de edición permite cambiar una parte de la imagen sin tocar el resto. Así se puede ajustar el fondo de una portada y dejar el texto como estaba.',
  'Según el anuncio oficial, la herramienta está pensada para quien crea o retoca imágenes dentro de la aplicación. El equipo de Google dice que los estilos se eligen con un toque y que la edición mantiene el resto de la imagen igual.',
  'La fuente también cuenta que la función llega primero a la aplicación de Gemini. No detalla cuándo estará en todos los dispositivos ni si cambiará de nombre más adelante.',
  'Google indica que el anuncio está disponible para cuentas personales y que los paquetes de estilo se pueden combinar con otras herramientas de edición. La empresa recomienda revisar el resultado antes de guardar la imagen final y probar varias opciones hasta dar con el aspecto deseado.',
  'Otra novedad que menciona la compañía es que la edición parcial ayuda a mantener el texto de una portada sin cambios cuando solo se quiere cambiar el fondo o el color. El anuncio no incluye precios ni fechas exactas de llegada a otros dispositivos.',
  'La ayuda oficial recuerda que estas funciones pueden cambiar de nombre con el tiempo y que conviene mirar las opciones disponibles en la aplicación antes de usarlas. Si una opción no aparece, lo mejor es volver a abrir la aplicación y comprobar que está actualizada.',
].join('\n\n');

const CANDIDATO = {
  slug: 'gemini',
  nombre: 'Gemini',
  empresa: 'Google',
  tipo: 'funcion-nueva',
  titulo: 'Gemini adds style packs and better image editing',
  urls: [URL_FUENTE],
  textoFuente: FUENTE,
  origen: 'rss',
  feed: 'https://blog.google/products-and-platforms/products/gemini/rss/',
};

const CONTEXTO = {
  resumen:
    'NOVEDADES ANTERIORES DE LA MISMA IA:\n- «Gemini estrena Nano Banana 3» (2026-12-08) → enlace interno /novedades/2026-12-08-gemini-estrena-nano-banana-3-para-crear-y-editar-imagenes/\n\nGUÍAS «¿QUÉ IA USO PARA…?» RELACIONADAS:\n- «Crear imágenes» → enlace interno /que-ia-uso/crear-imagenes/; esta IA va en el puesto 2 de 4 con Gemini Nano Banana 3',
  enlaces: [
    '/novedades/2026-12-08-gemini-estrena-nano-banana-3-para-crear-y-editar-imagenes/',
    '/que-ia-uso/crear-imagenes/',
  ],
  numeros: ['2', '4', '2026', '12', '08'],
  vacio: false,
};

function salidaReportaje(extra = {}) {
  return {
    titulo: 'Gemini estrena paquetes de estilo para sus imágenes',
    resumen: 'Gemini añade paquetes de estilo y una edición más precisa para crear y retocar imágenes.',
    tipo: 'funcion-nueva',
    entradilla:
      'Gemini suma paquetes de estilo para dar un aspecto concreto a las imágenes. También afina la edición para cambiar una parte sin rehacer el resto.',
    parrafos: [
      'La novedad se centra en dos herramientas. Los paquetes de estilo evitan describir el aspecto con palabras cada vez. El control de edición deja ajustar el fondo de una portada sin tocar el texto.',
      'Google presenta la función dentro de la app de Gemini. El anuncio habla de quien crea o retoca imágenes y de un uso sencillo con un toque. La compañía no entra en detalles técnicos ni en nombres de modelos.',
    ],
    que_cambia:
      'Ahora puedes dar un estilo preparado a una imagen y luego cambiar solo el fondo. Por ejemplo, preparas la portada de un trabajo y ajustas el fondo sin rehacer el texto.',
    como_probarlo:
      'Los pasos para probarlo están en el anuncio oficial, enlazado abajo. Si no lo ves aún, mira su ayuda.',
    lo_que_no_se_sabe: '',
    para_quien:
      'Es para todos: sirve si empiezas y si ya diseñas a menudo. Lo agradecerás cuando quieras un resultado rápido con un estilo concreto.',
    como_encaja:
      'En la guía de crear imágenes, Gemini aparece en el puesto 2 de 4 aplicaciones. Puedes leerla entera en [crear imágenes](/que-ia-uso/crear-imagenes/).',
    citas: [
      {
        dato: 'qué hacen los paquetes de estilo',
        fuente: URL_FUENTE,
        cita: 'Estos paquetes permiten aplicar un aspecto concreto a las imágenes que se generan',
      },
      {
        dato: 'qué permite el control de edición',
        fuente: URL_FUENTE,
        cita: 'cambiar una parte de la imagen sin tocar el resto',
      },
    ],
    ...extra,
  };
}

await prueba('Fuente larga: reportaje con entradilla, secciones y «Cómo encaja» con enlaces internos', async () => {
  const validado = validarSalida({
    salida: salidaReportaje(),
    candidato: CANDIDATO,
    hoy: HOY,
    contextoTokenTapas: CONTEXTO,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.match(validado.texto, /## Qué cambia para ti/);
  assert.match(validado.texto, /## Cómo probarlo/);
  assert.ok(!validado.texto.includes('## Lo que no se sabe todavía'));
  assert.match(validado.texto, /## Para quién es/);
  assert.match(validado.texto, /## Cómo encaja con lo que ya había/);
  assert.ok(validado.como_encaja.includes('/que-ia-uso/crear-imagenes/'));
  assert.ok(validado.comprobacion.parrafos >= 2);
});

await prueba('Fuente corta: la pieza corta no llega al mínimo y se queda con indexar false', async () => {
  const texto = [
    'Gemini añade una forma nueva de ordenar imágenes con una frase.',
    'Puedes pedirlo desde la caja de texto y la app agrupa las fotos.',
    '## Qué cambia para ti',
    'Ahora ordenas tus fotos con una frase y te ahorras arrastrar archivos. Por ejemplo, pides separar las fotos del viaje.',
    '## Cómo probarlo',
    'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.',
    '## Para quién es',
    'Es para todos: sirve si empiezas y si ya tienes muchas fotos. Lo agradecerás cuando no encuentres una imagen.',
  ].join('\n\n');
  const calidad = evaluarCalidad(
    'novedad',
    {
      titulo: 'Gemini ordena fotos con una frase',
      resumen: 'Una forma nueva de ordenar las fotos con una frase sencilla.',
      texto,
      secciones: seccionesDeNovedad(texto),
      archivo: 'corta.md',
    },
    { hoy: HOY, fuenteComprobada: true, recientes: [], textosPublicados: [] },
  );
  assert.equal(calidad.indexar, false);
  assert.ok(calidad.motivos.some((m) => /demasiado corta/i.test(m)), calidad.motivos.join('; '));
});

await prueba('Dos párrafos que dicen lo mismo: el Revisor lo rechaza por repetición interna', async () => {
  const repetido =
    'Esta es una frase de prueba que se repite igual en dos párrafos distintos para comprobar el control de repetición interna de la pieza completa.';
  const cuerpo = [
    repetido,
    repetido,
    '## Qué cambia para ti',
    'Ahora puedes hacer algo nuevo y útil. Por ejemplo, lo pruebas en casa sin complicarte.',
    '## Cómo probarlo',
    'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.',
    '## Para quién es',
    'Es para todos: sirve si empiezas y si ya tienes experiencia. Lo agradecerás en el día a día.',
  ].join('\n\n');
  const formato = validarFormato({
    datos: {
      titulo: 'Una novedad de prueba para el control de repetición',
      resumen: 'Un resumen de prueba que sirve para comprobar el control de repetición interna.',
      fecha: HOY,
      tipo: 'funcion-nueva',
      ia: 'gemini',
      fuentes: [URL_FUENTE],
    },
    cuerpo,
    hoy: HOY,
  });
  assert.ok(
    formato.errores.some((e) => /repite lo mismo para alargar/i.test(e)),
    formato.errores.join('; '),
  );
});

await prueba('«Cómo encaja» con una cifra que no está en el contexto: se quita la sección', async () => {
  const salida = salidaReportaje({
    como_encaja:
      'En la guía de crear imágenes, Gemini aparece en el puesto 9 de 4 aplicaciones. Puedes leerla entera en [crear imágenes](/que-ia-uso/crear-imagenes/).',
  });
  const validado = validarSalida({ salida, candidato: CANDIDATO, hoy: HOY, contextoTokenTapas: CONTEXTO });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.ok(!validado.texto.includes('## Cómo encaja'));
  assert.ok(validarComoEncaja(salida.como_encaja, CONTEXTO).some((e) => /contexto de TokenTapas/i.test(e)));
});

await prueba('«Lo que no se sabe todavía» vacío: la sección no aparece', async () => {
  const validado = validarSalida({
    salida: salidaReportaje({ lo_que_no_se_sabe: '' }),
    candidato: CANDIDATO,
    hoy: HOY,
    contextoTokenTapas: CONTEXTO,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.ok(!validado.texto.includes('## Lo que no se sabe todavía'));
});

await prueba('Rehacer una novedad antigua: misma fecha y mismo slug', async () => {
  const raiz = path.join(TEMP, 'rehacer');
  await rm(raiz, { recursive: true, force: true });
  const archivo = '2026-12-01-gemini-prueba-antigua.md';
  const ruta = path.join(raiz, 'data', 'novedades', archivo);
  await escribir(
    ruta,
    [
      '---',
      'titulo: "Gemini prueba antigua"',
      'fecha: "2026-12-01"',
      'resumen: "Una novedad antigua que hay que rehacer con el formato nuevo."',
      'ia: "gemini"',
      'tipo: "funcion-nueva"',
      'fuentes: ["https://blog.google/fuente-antigua"]',
      'indexar: true',
      '---',
      '',
      'Texto viejo de la novedad, escrito con el formato anterior.',
      '',
    ].join('\n'),
  );

  const nuevoTexto = [
    'Gemini estrena una prueba para rehacer novedades antiguas.',
    '',
    'La pieza conserva la fecha y el nombre del archivo. El texto nuevo cuenta lo mismo con más detalle.',
    '',
    '## Qué cambia para ti',
    'Ahora la novedad se lee como un reportaje. Por ejemplo, puedes entender el cambio sin salir de la página.',
    '',
    '## Cómo probarlo',
    'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.',
    '',
    '## Para quién es',
    'Es para todos: sirve si empiezas y si ya la usas. Lo agradecerás cuando quieras el detalle completo.',
  ].join('\n');

  const resultado = await rehacerNovedadArchivo({
    raiz,
    ruta,
    hoy: HOY,
    deps: {
      leerFuente: async () => ({
        ok: true,
        texto: FUENTE,
        verificacion: { tipo: 'web', url: 'https://blog.google/fuente-antigua', enlace: 'https://blog.google/fuente-antigua' },
        url: 'https://blog.google/fuente-antigua',
      }),
      ampliarGoogle: async ({ candidato }) => ({ candidato, ayuda: null }),
      contexto: async () => ({ resumen: '', enlaces: [], numeros: [], vacio: true }),
      redactar: async () => ({
        ok: true,
        formatoReportaje: true,
        titulo: 'Gemini rehace una novedad antigua como reportaje',
        resumen: 'La novedad antigua se reescribe con entradilla, secciones y más detalle.',
        tipo: 'funcion-nueva',
        texto: nuevoTexto,
        citas: [
          {
            dato: 'prueba',
            fuente: 'https://blog.google/fuente-antigua',
            cita: 'Estos paquetes permiten aplicar un aspecto concreto a las imágenes que se generan',
          },
        ],
      }),
      revisar: async () => ({ estado: 'aprobado', motivos: [], segunda_opinion: null }),
      leerContexto: async () => ({ recientes: [], textosPublicados: [] }),
      evaluar: () => ({ indexar: true, motivos: [] }),
      iasValidas: ['gemini'],
      build: async () => ({ ok: true }),
    },
  });

  assert.equal(resultado.ok, true, resultado.motivo);
  const crudo = await readFile(ruta, 'utf8');
  const { datos } = parsearFrontmatter(crudo);
  assert.equal(path.basename(ruta), archivo);
  assert.equal(datos.fecha, '2026-12-01');
  assert.equal(datos.formato, 'reportaje');
  assert.match(crudo, /rehace una novedad antigua como reportaje/);
});

await prueba('Truco con ojo_con que no sale de la ayuda oficial: rechazado', async () => {
  const urlPagina = 'https://support.google.com/gemini/answer/14903178?hl=es';
  const pagina = [
    'Gemini permite crear un gráfico a partir de una hoja de cálculo. Abre Gemini y adjunta tu hoja de cálculo.',
    'Escribe qué gráfico quieres y envía el mensaje. Gemini dibuja el gráfico con tus datos.',
  ].join('\n');
  const propuesta = {
    titulo: 'Pide a Gemini un gráfico con tu hoja de cálculo',
    texto:
      'Sirve para ver tus datos en un gráfico sin dibujarlo a mano. Adjuntas la hoja y pides lo que quieres.',
    para_que_te_sirve:
      'Te sirve para preparar una presentación con los números del mes. Por ejemplo, cuando tienes que enseñar las ventas en una reunión y no quieres montar el gráfico a mano. También te saca de un apuro si preparas una entrega para clase o para tu equipo y no quieres perder tiempo maquetando la hoja de cálculo.',
    categoria: 'Otro',
    dificultad: 'Fácil',
    cita: 'Gemini permite crear un gráfico a partir de una hoja de cálculo',
    pasos: [
      'Abre Gemini y ten la sesión iniciada en tu cuenta antes de empezar a trabajar con tu hoja de cálculo.',
      'Adjunta tu hoja de cálculo desde la caja de texto y comprueba que Gemini la ha leído correctamente.',
      'Pide el gráfico que quieras y envía el mensaje con tus palabras para que Gemini lo dibuje.',
      'Pulsa «Editar» debajo del gráfico y explica qué etiquetas o qué tipo de gráfico quieres cambiar.',
      'Revisa el resultado y, si algo no te encaja, vuelve a explicar el cambio y pide una actualización.',
    ],
    necesitas: [
      'Ten la sesión iniciada en Gemini para poder subir tu archivo y pedir el gráfico.',
      'Si Gemini tarda un poco en leer el archivo, espera sin cerrar la conversación y vuelve a intentarlo.',
    ],
    ojo_con: [],
  };
  const contexto = {
    candidato: { slug: 'gemini', url: urlPagina },
    paginaTexto: pagina,
    hoy: HOY,
    ias: [{ slug: 'gemini', nombre: 'Gemini', empresa: 'Google', web: 'https://gemini.google.com', orden: 1 }],
    fuentes: {
      gemini: {
        nombre: 'Gemini',
        empresa: 'Google',
        hosts: ['gemini.google.com', 'support.google.com'],
        trucos: { paginas: [urlPagina], repos: [], rss: false },
      },
    },
  };

  const buena = validarPropuesta({ salida: clonar(propuesta), ...contexto });
  assert.equal(buena.ok, true, (buena.errores ?? []).join('; '));

  const mala = clonar(propuesta);
  mala.ojo_con = [
    {
      texto: 'No funciona en la versión web ni en el móvil.',
      cita: 'No funciona en la versión web ni en el móvil.',
    },
  ];
  const validado = validarPropuesta({ salida: mala, ...contexto });
  assert.equal(validado.ok, false);
  assert.ok(
    (validado.errores ?? []).some((e) => /ojo_con/i.test(e)),
    (validado.errores ?? []).join('; '),
  );
});

await prueba('Novedad de Gemini: la ayuda oficial de Google entra como segunda fuente', async () => {
  const pagina = [
    'Gemini Live lets you have a spoken conversation with Gemini. You can interrupt it and change the subject whenever you want.',
    'Open the Gemini app on your phone and tap Live. Start speaking normally and Gemini answers out loud.',
    'Gemini Live is not available in the web version of Gemini. You can end the conversation and read the transcript later.',
    'If the microphone does not work, check the permissions of the Gemini app on your phone and try again.',
  ].join('\n');
  const candidato = {
    ...CANDIDATO,
    titulo: 'Gemini Live brings spoken conversations to the app',
    textoFuente:
      'Gemini Live lets you have a spoken conversation with Gemini. Open the Gemini app on your phone and tap Live.',
    urls: [URL_FUENTE],
  };
  const { candidato: ampliado, ayuda } = await ampliarConAyudaGoogle({
    candidato,
    cfg: { trucos: { paginas: ['https://support.google.com/gemini/answer/15274899?hl=en'] } },
    abrir: async () => ({
      ok: true,
      titulo: 'Gemini Live lets you have a spoken conversation',
      texto: pagina,
    }),
  });
  assert.ok(ayuda, 'debe encontrar una página de ayuda relacionada');
  assert.ok(ayuda.palabras > 0);
  assert.ok(ampliado.urls.includes('https://support.google.com/gemini/answer/15274899?hl=en'));
  assert.match(ampliado.textoFuente, /TEXTO DE LA AYUDA OFICIAL DE GOOGLE/);
});

await prueba('Rehacer conserva todas las fuentes y la actualización', async () => {
  const actualizacion = '**Actualización del 5 de diciembre de 2026:** Se añade una cosa nueva a la novedad.';
  const { raiz, ruta } = await crearNovedadVieja('rehacer-fuentes', '2026-12-01-vieja.md', {
    fuentes: ['https://blog.google/a', 'https://blog.google/b'],
    extra: actualizacion,
  });
  const nuevoTexto = [
    'Gemini rehace la novedad con todo el material disponible.',
    '',
    'El texto nuevo cuenta lo mismo, pero con más detalle y con el formato de reportaje.',
    '',
    '## Qué cambia para ti',
    'Ahora puedes entender el cambio sin salir de la página. Por ejemplo, lo ves en el mismo artículo.',
    '',
    '## Cómo probarlo',
    'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.',
    '',
    '## Para quién es',
    'Es para todos: sirve si empiezas y si ya la usas. Lo agradecerás cuando quieras el detalle.',
  ].join('\n');
  const resultado = await rehacerNovedadArchivo({
    raiz,
    ruta,
    hoy: HOY,
    deps: {
      leerFuente: async () => ({
        ok: true,
        textos: [
          { url: 'https://blog.google/a', texto: 'Fuente A con datos.', verificacion: { tipo: 'rss', url: 'https://feed/a', enlace: 'https://blog.google/a' } },
          { url: 'https://blog.google/b', texto: 'Fuente B con datos.', verificacion: { tipo: 'rss', url: 'https://feed/b', enlace: 'https://blog.google/b' } },
        ],
        texto: `TEXTO DE LA FUENTE 1 (https://blog.google/a):\nFuente A con datos.\n\nTEXTO DE LA FUENTE 2 (https://blog.google/b):\nFuente B con datos.\n\n${FUENTE}\n\n${FUENTE}`.replace(/\n\n\n+/g, '\n\n'),
        verificacion: [
          { tipo: 'rss', url: 'https://feed/a', enlace: 'https://blog.google/a' },
          { tipo: 'rss', url: 'https://feed/b', enlace: 'https://blog.google/b' },
        ],
      }),
      ampliarGoogle: async ({ candidato }) => ({ candidato, ayuda: null }),
      contexto: async () => ({ resumen: '', enlaces: [], numeros: [], vacio: true }),
      redactar: async () => ({
        ok: true,
        formatoReportaje: true,
        titulo: 'Gemini rehace la novedad con todas las fuentes',
        resumen: 'La novedad se reescribe con las dos fuentes y conserva la actualización.',
        tipo: 'funcion-nueva',
        texto: nuevoTexto,
        citas: [{ dato: 'prueba', fuente: 'https://blog.google/a', cita: 'Fuente A con datos' }],
      }),
      revisar: async () => ({ estado: 'aprobado', motivos: [], segunda_opinion: null }),
      leerContexto: async () => ({ recientes: [], textosPublicados: [] }),
      evaluar: () => ({ indexar: true, motivos: [] }),
      iasValidas: ['gemini'],
      build: async () => ({ ok: true }),
    },
  });
  assert.equal(resultado.ok, true, resultado.motivo);
  const crudo = await readFile(ruta, 'utf8');
  const { datos, cuerpo } = parsearFrontmatter(crudo);
  assert.deepEqual(datos.fuentes, ['https://blog.google/a', 'https://blog.google/b']);
  assert.equal(datos.formato, 'reportaje');
  assert.ok(cuerpo.includes(actualizacion), 'debe conservar el bloque de actualización');
});

await prueba('Rehacer con una fuente que no responde: la pieza no se toca', async () => {
  const { raiz, ruta, crudo } = await crearNovedadVieja('rehacer-sin-fuente', '2026-12-01-vieja.md');
  const resultado = await rehacerNovedadArchivo({
    raiz,
    ruta,
    hoy: HOY,
    deps: { leerFuente: async () => ({ ok: false, motivo: 'la fuente ya no está' }) },
  });
  assert.equal(resultado.ok, false);
  assert.equal(await readFile(ruta, 'utf8'), crudo);
});

await prueba('Rehacer con la compilación rota: el archivo publicado queda igual', async () => {
  const { raiz, ruta, crudo } = await crearNovedadVieja('rehacer-build-roto', '2026-12-01-vieja.md');
  let vistoEnBuild = null;
  const resultado = await rehacerNovedadArchivo({
    raiz,
    ruta,
    hoy: HOY,
    deps: {
      leerFuente: async () => ({
        ok: true,
        texto: FUENTE,
        verificacion: { tipo: 'web', url: 'https://blog.google/a', enlace: 'https://blog.google/a' },
      }),
      ampliarGoogle: async ({ candidato }) => ({ candidato, ayuda: null }),
      contexto: async () => ({ resumen: '', enlaces: [], numeros: [], vacio: true }),
      redactar: async () => ({
        ok: true,
        formatoReportaje: true,
        titulo: 'Gemini prueba de compilación rota',
        resumen: 'Una prueba que no debe reemplazar la novedad si la web no compila.',
        tipo: 'funcion-nueva',
        texto: [
          'Gemini prueba de compilación rota.',
          '',
          'El texto nuevo no debe llegar al archivo si la compilación falla.',
          '',
          '## Qué cambia para ti',
          'Ahora puedes probar el cambio. Por ejemplo, lo ves en el mismo artículo.',
          '',
          '## Cómo probarlo',
          'La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.',
          '',
          '## Para quién es',
          'Es para todos: sirve si empiezas y si ya la usas. Lo agradecerás en el día a día.',
        ].join('\n'),
        citas: [{ dato: 'prueba', fuente: 'https://blog.google/a', cita: 'Estos paquetes permiten aplicar un aspecto concreto a las imágenes que se generan' }],
      }),
      revisar: async () => ({ estado: 'aprobado', motivos: [], segunda_opinion: null }),
      leerContexto: async () => ({ recientes: [], textosPublicados: [] }),
      evaluar: () => ({ indexar: true, motivos: [] }),
      iasValidas: ['gemini'],
      build: async () => {
        // La web tiene que compilar con la versión NUEVA en su sitio.
        vistoEnBuild = await readFile(ruta, 'utf8');
        return { ok: false, error: 'fallo de compilación' };
      },
    },
  });
  assert.equal(resultado.ok, false);
  assert.match(resultado.motivo, /no compila/i);
  assert.match(vistoEnBuild ?? '', /formato: "reportaje"/);
  assert.equal(await readFile(ruta, 'utf8'), crudo);
});

await prueba('Pieza sin entradilla: rechazada', async () => {
  const validado = validarSalida({
    salida: salidaReportaje({ entradilla: '' }),
    candidato: CANDIDATO,
    hoy: HOY,
    contextoTokenTapas: CONTEXTO,
  });
  assert.equal(validado.ok, false);
  assert.ok((validado.errores ?? []).some((e) => /entradilla/i.test(e)), (validado.errores ?? []).join('; '));
});

await prueba('«Cómo encaja» con una valoración: se quita la sección', async () => {
  const texto = 'Gemini es la mejor opción para esto. También es la más recomendable para todos.';
  const validado = validarSalida({
    salida: salidaReportaje({ como_encaja: texto }),
    candidato: CANDIDATO,
    hoy: HOY,
    contextoTokenTapas: CONTEXTO,
  });
  assert.equal(validado.ok, true, (validado.errores ?? []).join('; '));
  assert.ok(!validado.texto.includes('## Cómo encaja'));
  assert.ok(validarComoEncaja(texto, CONTEXTO).some((e) => /valoraciones|no se apoya/i.test(e)));
});

await prueba('«Cómo encaja»: «Título» (/ruta/) se convierte en enlace y las rutas sueltas no pasan', async () => {
  const limpio = limpiarEncaje('Gemini sale en «Crear imágenes» (/que-ia-uso/crear-imagenes/) en el puesto 2. La guía completa está en [Crear imágenes](/que-ia-uso/crear-imagenes/).');
  assert.match(limpio, /\[Crear imágenes\]\(\/que-ia-uso\/crear-imagenes\/\)/);
  assert.equal(validarComoEncaja(limpio, CONTEXTO).length, 0, validarComoEncaja(limpio, CONTEXTO).join('; '));
  const suelta = 'Gemini sale en la guía de Crear imágenes /que-ia-uso/crear-imagenes/ en el puesto 2. Es el dato de la guía de Crear imágenes.';
  assert.ok(validarComoEncaja(suelta, CONTEXTO).some((e) => /rutas sueltas/.test(e)));
});

await prueba('«Cómo encaja»: más de 3 frases no pasa', async () => {
  const largo = 'Gemini sale en el puesto 7 de la guía de crear imágenes. Es el dato de la guía de crear imágenes. Lo puedes ver en [crear imágenes](/que-ia-uso/crear-imagenes/). Otra vez el puesto 7 de la guía de crear imágenes.';
  assert.ok(validarComoEncaja(largo, CONTEXTO).some((e) => /más de 3 frases/.test(e)));
});

await prueba('Ayuda de Google: «Gemini Apps» en el título de la página no basta', async () => {
  const { ayuda } = await ampliarConAyudaGoogle({
    candidato: {
      ...CANDIDATO,
      titulo: 'Bringing the Gemini agent to businesses everywhere',
      textoFuente: 'The Gemini agent can answer questions, do knowledge work, and generate code from a single box. Projects and notebooks for businesses.',
      urls: [URL_FUENTE],
    },
    cfg: { trucos: { paginas: ['https://support.google.com/gemini/answer/16972047'] } },
    abrir: async () => ({
      ok: true,
      titulo: 'Organize your projects with notebooks in Gemini Apps - Android phone & tablet - Gemini Apps Help',
      texto: 'Organize your projects with notebooks in Gemini Apps. Notebooks keep your projects, files and chats for businesses and knowledge work together. '.repeat(4),
    }),
  });
  assert.equal(ayuda, null);
});

await prueba('La tarea no se elige por un trozo de palabra', async () => {
  const tareas = [{ slug: 'programar', titulo: 'Programar', descripcion: 'Escribir código.' }];
  const falso = tareasRelacionadas({
    candidato: { titulo: 'A rapid change', textoFuente: 'This is rapid.' },
    tareas,
  });
  assert.deepEqual(falso, []);
  const bueno = tareasRelacionadas({
    candidato: { titulo: 'API help', textoFuente: 'Use the API.' },
    tareas,
  });
  assert.deepEqual(bueno.map((t) => t.slug), ['programar']);
});

await prueba('Ayuda de Google con solo palabras genéricas: no se usa', async () => {
  const candidato = {
    slug: 'gemini',
    empresa: 'Google',
    nombre: 'Gemini',
    titulo: 'Gemini can create and edit images',
    textoFuente: 'Gemini can create and edit images',
    urls: [],
  };
  const pagina = 'Gemini can create and edit images with the app. Gemini can create and edit images in the app.'.repeat(5);
  const { ayuda } = await ampliarConAyudaGoogle({
    candidato,
    cfg: { trucos: { paginas: ['https://support.google.com/gemini/answer/1?hl=en'] } },
    abrir: async () => ({ ok: true, titulo: 'Gemini help', texto: pagina }),
  });
  assert.equal(ayuda, null);
});

await prueba('Corte a mitad: el intento ya cuenta para el límite del día', async () => {
  const { raiz, ruta, archivo, crudo } = await crearNovedadVieja('rehacer-corte', '2026-12-01-vieja.md');
  const estadoRuta = path.join(raiz, 'estado.json');
  let vistos = 0;
  const resultado = await procesarRehaceres({
    raiz,
    hoy: HOY,
    maximo: 1,
    estadoRuta,
    deps: {
      listar: async () => [archivo],
      rehacer: async () => {
        const estado = JSON.parse(await readFile(estadoRuta, 'utf8'));
        vistos = estado.intentos.length;
        throw new Error('corte a mitad');
      },
    },
  });
  assert.equal(vistos, 1);
  const estado = JSON.parse(await readFile(estadoRuta, 'utf8'));
  assert.equal(estado.intentos.length, 1);
  assert.equal(estado.rehacidas.length, 0);
  assert.equal(resultado.intentos, 1);
  assert.equal(await readFile(ruta, 'utf8'), crudo);
});

await prueba('Ayuda de Google: una palabra corriente en el título de la página no basta', async () => {
  const { ayuda } = await ampliarConAyudaGoogle({
    candidato: {
      ...CANDIDATO,
      titulo: 'Gemini adds Deep Research to Workspace',
      textoFuente: 'Google generates reports with Deep Research. You can generate, share and edit images and photos in the Gemini app on your phone today.',
      urls: [URL_FUENTE],
    },
    cfg: { trucos: { paginas: ['https://support.google.com/gemini/answer/1'] } },
    abrir: async () => ({
      ok: true,
      titulo: 'Generate images with Gemini Apps',
      texto: 'Generate images in Gemini app. You can create, edit and share images and photos on your phone. '.repeat(5),
    }),
  });
  assert.equal(ayuda, null);
});

const fallos = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas correctas.`);
if (fallos.length > 0) {
  for (const f of fallos) console.log(`- ${f.nombre}: ${f.error}`);
  process.exitCode = 1;
}
