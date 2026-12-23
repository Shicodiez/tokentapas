// El test «¿Qué IA te pega?» (plan de 10.000 visitas, fase 1, 17 dic 2026).
// Cómo sale el resultado: cada respuesta reparte puntos de dos maneras.
//   tareas  puntos para la tarea que has pedido. Se los llevan las IAs según su puesto de HOY en nuestra pizarra (data/resultados).
//   rasgos  puntos directos a cada IA por algo comprobado en su ficha (data/ias): está dentro de WhatsApp, tiene modelos abiertos…
// Gana la que más suma, después de un ajuste por IA que se recalcula en cada build para que salgan las diez (src/lib/test-ia-equilibrio.mjs).
// No se guarda ni se envía nada: las cuentas se hacen en el navegador.
// Las cuentas: src/lib/test-ia-cuentas.mjs (aparte, para no mandar estos textos dos veces al navegador).
// Control: node agentes/pruebas/test-ia.mjs (que salgan las 10, sin nada de pago ni lugares). Dibujos: agentes/test/dibujar.py
export const SECCION = 'que-ia-te-pega';

// Por qué te pega. Solo cosas que estén en su ficha; si la ficha cambia, revisar la frase.
export const RASGOS = {
  whatsapp: { 'meta-ai': 'Está dentro de WhatsApp, Instagram y Facebook, donde ya pasas el rato.' },
  office: { copilot: 'Vive dentro de Word, Excel y Teams: no tienes que salir del documento.' },
  google: { gemini: 'Va de la mano de Gmail y Drive, que ya los tienes abiertos.' },
  x: { grok: 'La tienes dentro de X, sin cambiar de app.' },
  fuentes: { grok: 'Te enseña de dónde saca lo que dice, y así se acaba la discusión.' },
  largos: { kimi: 'Es conocida por tragarse textos larguísimos.', claude: 'Se le dan muy bien los documentos largos.' },
  abierta: { deepseek: 'Tiene modelos abiertos, que también puedes usar en tu ordenador.', qwen: 'Tiene modelos abiertos, que también puedes instalar en tu ordenador.' },
  enchufes: { mistral: 'Se conecta con más de 100 herramientas.', claude: 'Se amplía con Skills y conectores.' },
  describir: { qwen: 'Le describes la web que quieres y te la monta.' },
  todo: { chatgpt: 'Sirve para casi todo, sin montar nada antes.' },
  conocida: { chatgpt: 'Es la más conocida: si te atascas, alguien cercano sabrá ayudarte.' },
  distinta: {
    mistral: 'Querías probar algo distinto, y esta no la pide todo el mundo.', kimi: 'Querías probar algo distinto, y esta no la pide todo el mundo.',
    deepseek: 'Querías probar algo distinto, y esta no la pide todo el mundo.', qwen: 'Querías probar algo distinto, y esta no la pide todo el mundo.',
  },
  amano: { 'meta-ai': 'La tienes a mano en apps que ya usas.', copilot: 'La tienes a mano en apps que ya usas.', gemini: 'La tienes a mano en apps que ya usas.' },
};

export const PREGUNTAS = [
  { texto: 'Buenas. ¿Qué te trae por aquí?', opciones: [
    { texto: 'Escribir mejor: correos, cartas, lo que toque', tareas: { 'escribir-correos-cartas-cv': 2 } },
    { texto: 'Estudiar, o entender algo de una vez', tareas: { 'mates-y-deberes': 1, 'ciencia-e-historia': 1 } },
    { texto: 'Hacer imágenes, retocar fotos, montar vídeos', tareas: { 'crear-imagenes': 1, 'retocar-fotos': .5, 'crear-videos': .5 } },
    { texto: 'Programar o montar una web', tareas: { programar: 1, 'crear-web-o-app': 1 }, rasgos: { describir: { qwen: 1.5 } } },
    { texto: 'Un poco de todo', tareas: { 'dudas-del-dia-a-dia': 1 }, rasgos: { todo: { chatgpt: .8 } } },
  ] },
  { texto: '¿Dónde te pasas el día?', opciones: [
    { texto: 'En WhatsApp y en Instagram', rasgos: { whatsapp: { 'meta-ai': 4.5 } } },
    { texto: 'Entre el Word y el Excel', tareas: { 'trabajo-y-negocio': .3 }, rasgos: { office: { copilot: 4.5 } } },
    { texto: 'Con Gmail y Drive siempre abiertos', rasgos: { google: { gemini: .6 } } },
    { texto: 'En X, discutiendo con desconocidos', rasgos: { x: { grok: 4.4 } } },
    { texto: 'Lejos de las pantallas, si me dejan' },
  ] },
  { texto: 'Te dejan un tocho de 80 páginas en la barra. ¿Qué haces?', opciones: [
    { texto: 'Pido que me lo resuman y me tomo algo', tareas: { 'leer-pdfs-y-documentos': 1.5 } },
    { texto: 'Le hago una foto y pregunto qué es', tareas: { 'entender-fotos-y-capturas': 1.5 } },
    { texto: 'Busco en internet si ya lo ha contado alguien', tareas: { 'buscar-en-internet': 1.5 } },
    { texto: '¿Solo uno? Que traigan diez', rasgos: { largos: { kimi: 3.3, claude: .9 } } },
  ] },
  { texto: 'Discuten en la mesa de al lado. ¿Y tú?', opciones: [
    { texto: 'Busco el dato y se lo enseño', tareas: { 'buscar-en-internet': .5 }, rasgos: { fuentes: { grok: 2.4 } } },
    { texto: 'Suelto un chiste y se acabó', tareas: { 'escritura-creativa': 1 } },
    { texto: 'Saco un boli y pongo orden', tareas: { 'trabajo-y-negocio': 1 } },
    { texto: 'Escucho, que algo se aprende', tareas: { 'ciencia-e-historia': 1 } },
  ] },
  { texto: '¿Cómo te gusta la cocina de un bar?', opciones: [
    { texto: 'Abierta: quiero ver cómo se hace y meter mano', rasgos: { abierta: { deepseek: 3.2, qwen: 3.1 } } },
    { texto: 'Llena de cacharros, y todos enchufados', rasgos: { enchufes: { mistral: 4.5, claude: 1.2 } } },
    { texto: 'Me da igual, yo he venido a comer', rasgos: { todo: { chatgpt: .4 } } },
  ] },
  { texto: 'Te dan el día libre. ¿Qué haces?', opciones: [
    { texto: 'Partido, peli o concierto', tareas: { 'ocio-deportes-cine-musica': 1 } },
    { texto: 'Irme lejos, aunque no entienda a nadie', tareas: { 'traducir-e-idiomas': 1 } },
    { texto: 'Montar un invento, a ver qué sale', tareas: { 'crear-web-o-app': 1 }, rasgos: { describir: { qwen: 1.4 } } },
    { texto: 'Poner los papeles en orden, por fin', tareas: { 'papeles-y-tramites': 1 } },
  ] },
  { texto: 'La última y te lo digo. ¿Qué tapa pides?', opciones: [
    { texto: 'La de siempre, que no falla', rasgos: { conocida: { chatgpt: .6 } } },
    { texto: 'Una que no haya probado nunca', rasgos: { distinta: { mistral: 2.6, kimi: 4.2, deepseek: 4.4, qwen: .5 } } },
    { texto: 'La que más horas lleve al fuego', rasgos: { largos: { kimi: 1.6, claude: 1.2 } } },
    { texto: 'La que tengas más a mano, que voy con prisa', rasgos: { amano: { 'meta-ai': 3.8, copilot: 3.7, gemini: .5 } } },
  ] },
];

// «me pega»: titular de la tarjeta y de la página que se comparte. «dice»: lo que suelta el camarero.
export const RESULTADOS = {
  chatgpt: { titulo: 'Me pega ChatGPT: soy de tortilla', dice: 'La tortilla vale para el desayuno, la comida y la cena. No quieres complicarte la vida: quieres una que sirva para casi todo y a otra cosa.' },
  claude: { titulo: 'Me pega Claude: soy de croquetas', dice: 'Las croquetas parecen fáciles y llevan un buen rato detrás. Te gusta que las cosas estén bien escritas y que nadie se salte páginas.' },
  gemini: { titulo: 'Me pega Gemini: soy de tabla variada', dice: 'Queso, embutido y aceitunas en la misma tabla. Tienes mil cosas abiertas a la vez y quieres que se entiendan entre ellas.' },
  copilot: { titulo: 'Me pega Copilot: soy de bocadillo', dice: 'El bocadillo se come sin levantarse de la mesa. Tienes faena, y la ayuda la quieres dentro del documento, no en otra ventana.' },
  grok: { titulo: 'Me pega Grok: soy de pimientos picantes', dice: 'Con los pimientos nunca se sabe: unos pican y otros no. Te va el jaleo, la última hora y opinar de todo.' },
  deepseek: { titulo: 'Me pega DeepSeek: soy de mejillones', dice: 'Los mejillones se sirven abiertos, igual que sus modelos. Te gusta saber qué hay dentro y llevártelo a casa para trastear.' },
  mistral: { titulo: 'Me pega Mistral Vibe: soy de brocheta', dice: 'En una brocheta cada cosa es distinta, pero va todo en el mismo palo. A ti te gusta tenerlo todo conectado.' },
  'meta-ai': { titulo: 'Me pega Meta AI: soy de aceitunas', dice: 'Las aceitunas están en la mesa antes de que pidas nada. No quieres otra app: quieres preguntar donde ya estás hablando.' },
  qwen: { titulo: 'Me pega Qwen: soy de empanadillas', dice: 'La empanadilla la rellenas de lo que te dé la gana. Cuentas lo que quieres, con tus palabras, y esperas que salga hecho.' },
  kimi: { titulo: 'Me pega Kimi: soy de guiso', dice: 'El guiso va a fuego lento y en olla grande. A ti un texto largo no te asusta: te asusta que te lo resuman mal.' },
};

// Pesos para el navegador: las opciones, sin sus textos.
export const pesos = PREGUNTAS.map((p) => p.opciones.map(({ texto, ...o }) => o));
// Todos los textos que se traducen aparte (para la prueba)
export const textosTest = () => [...PREGUNTAS.flatMap((p) => [p.texto, ...p.opciones.map((o) => o.texto)]), ...Object.values(RASGOS).flatMap((r) => Object.values(r)), ...Object.values(RESULTADOS).flatMap((r) => [r.titulo, r.dice])];
