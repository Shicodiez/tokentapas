// «Pregunta en la barra» (plan de 10.000 visitas, fase 1, 17 dic 2026).
// Escribes lo que quieres hacer y sale qué IA va primera hoy en nuestra carta y un texto listo para copiar.
// No hay ninguna IA detrás: se buscan palabras en lo que has escrito (src/lib/barra/claves/<idioma>.json) y se elige un ENCARGO de esta lista.
//   tarea    una de las 18 de agentes/tareas.json: de ahí salen la IA (data/resultados) y el «Ojo» (src/data/consejos.ts)
//   hueco    lo que se pone entre corchetes si no has escrito nada
//   lineas   lo que se le pide a la IA, línea a línea
//   extras   casillas que se ofrecen (las marcadas con * salen ya puestas)
// La cuenta de qué encargo es: src/lib/barra-buscar.mjs. Control: node agentes/pruebas/barra.mjs
export const SECCION = 'pregunta-en-la-barra';

export const EXTRAS = {
  pregunta: { casilla: 'Que me haga preguntas antes', linea: 'Antes de empezar, hazme hasta tres preguntas si te falta algún dato importante.' },
  corto: { casilla: 'Corto y al grano', linea: 'Sé breve: ve al grano y quita todo lo que sobre.' },
  sencillo: { casilla: 'Con palabras sencillas', linea: 'Usa palabras sencillas. Si sale un término técnico, explícalo.' },
  versiones: { casilla: 'Tres versiones para elegir', linea: 'Dame tres versiones distintas para que elija.' },
  tabla: { casilla: 'En una tabla', linea: 'Ponlo en una tabla.' },
  foto: { casilla: 'Que parezca una foto', linea: 'Que parezca una fotografía real, con luz natural.' },
  dibujo: { casilla: 'Que parezca un dibujo', linea: 'Estilo de ilustración, con trazo limpio y pocos colores.' },
  vertical: { casilla: 'En vertical, para el móvil', linea: 'Formato vertical, para verlo en el móvil.' },
  sintexto: { casilla: 'Sin letras', linea: 'No pongas letras ni palabras.' },
};
const TEXTO = ['pregunta*', 'corto', 'sencillo', 'versiones'];
const EXPLICAR = ['pregunta', 'sencillo*', 'corto', 'tabla'];
const IDEAS = ['pregunta*', 'corto', 'tabla', 'versiones'];

export const ENCARGOS = [
  { id: 'correo', tarea: 'escribir-correos-cartas-cv', nombre: 'Escribir un correo o un mensaje', hueco: 'a quién escribes y qué quieres decirle', extras: TEXTO, lineas: [
    'Escríbeme el mensaje entero, listo para enviar, con su asunto si es un correo.',
    'Tono natural y educado, como lo escribiría una persona, sin frases hechas.',
    'Que quede claro desde el principio qué pido o qué cuento.',
    'No te inventes nombres, fechas ni datos: deja un hueco entre corchetes donde falte algo.'] },
  { id: 'queja', tarea: 'escribir-correos-cartas-cv', nombre: 'Escribir una queja o una reclamación', hueco: 'qué ha pasado, con quién y qué quieres que hagan', extras: TEXTO, lineas: [
    'Escríbeme la reclamación entera, lista para enviar.',
    'Cuenta los hechos en orden, di qué solución pido y cuándo espero la respuesta.',
    'Tono firme y educado, sin amenazas ni insultos.',
    'No te inventes nombres, fechas ni datos: deja un hueco entre corchetes donde falte algo.'] },
  { id: 'cv', tarea: 'escribir-correos-cartas-cv', nombre: 'Hacer o mejorar el currículum', hueco: 'a qué trabajo te presentas y qué experiencia tienes', extras: ['pregunta*', 'corto', 'versiones'], lineas: [
    'Te pego mi experiencia debajo. Ordénala y redáctala para ese puesto: [pega aquí tu experiencia].',
    'Empieza cada punto con un verbo y cuenta logros, no solo tareas.',
    'Que quepa en una página.',
    'No añadas nada que yo no haya dicho. Al final, dime qué tres cosas mejorarías.'] },
  { id: 'entrevista', tarea: 'trabajo-y-negocio', nombre: 'Preparar una entrevista de trabajo', hueco: 'el puesto y qué te preocupa de la entrevista', extras: ['corto', 'sencillo'], lineas: [
    'Haz de entrevistador para ese puesto. Hazme las preguntas de una en una y espera mi respuesta.',
    'Después de cada respuesta, dime qué ha estado bien y cómo la mejorarías.',
    'Mezcla preguntas fáciles, difíciles y alguna que no me espere.',
    'Al acabar, dime mis tres puntos fuertes y qué tengo que practicar.'] },
  { id: 'mejorar-texto', tarea: 'escribir-correos-cartas-cv', nombre: 'Corregir o mejorar un texto', hueco: 'qué texto es, para quién y cómo quieres que suene', extras: ['corto', 'sencillo', 'versiones'], lineas: [
    'Este es el texto: [pega aquí tu texto].',
    'Corrige las faltas y las frases que no se entiendan, pero conserva mi manera de escribir.',
    'No cambies lo que digo ni añadas ideas nuevas.',
    'Debajo, hazme una lista corta con los cambios más importantes y por qué los has hecho.'] },
  { id: 'redes', tarea: 'escritura-creativa', nombre: 'Escribir para las redes sociales', hueco: 'qué quieres publicar, en qué red y para quién', extras: TEXTO, lineas: [
    'Escríbeme la publicación lista para copiar.',
    'La primera frase tiene que dar ganas de seguir leyendo.',
    'Frases cortas, tono cercano y nada de exageraciones.',
    'Como mucho, tres etiquetas al final. Dime también qué foto o vídeo le iría bien.'] },
  { id: 'cuento', tarea: 'escritura-creativa', nombre: 'Escribir un cuento, un poema o una felicitación', hueco: 'para quién es, de qué va y qué tono quieres', extras: ['pregunta*', 'corto', 'versiones'], lineas: [
    'Escríbelo entero, con un principio que enganche y un final que no se vea venir.',
    'Usa detalles concretos de lo que te he contado, nada de frases de tarjeta.',
    'Que suene bien al leerlo en voz alta.',
    'Al final, propónme dos cambios posibles para darle otro aire.'] },
  { id: 'mates', tarea: 'mates-y-deberes', nombre: 'Resolver un ejercicio o unos deberes', hueco: 'copia aquí el ejercicio', extras: ['sencillo*', 'corto'], lineas: [
    'Explícamelo paso a paso y di por qué haces cada paso.',
    'No me des solo la solución: quiero saber hacerlo yo.',
    'Comprueba el resultado antes de dármelo.',
    'Al final, ponme un ejercicio parecido y espera mi respuesta para corregirlo.'] },
  { id: 'examen', tarea: 'ciencia-e-historia', nombre: 'Estudiar para un examen', hueco: 'de qué es el examen, qué nivel tiene y cuándo es', extras: ['pregunta*', 'sencillo', 'corto', 'tabla'], lineas: [
    'Primero, hazme un esquema con lo que no puede faltar.',
    'Después, ponme preguntas de una en una, de fácil a difícil, y espera mi respuesta.',
    'Si fallo, explícame el porqué y vuelve a preguntármelo más tarde.',
    'Al acabar, dime qué partes tengo que repasar.'] },
  { id: 'explicar', tarea: 'ciencia-e-historia', nombre: 'Entender un tema', hueco: 'qué quieres entender y cuánto sabes ya', extras: EXPLICAR, lineas: [
    'Empieza con la idea principal en dos frases.',
    'Luego explícalo con una comparación de la vida diaria y un ejemplo.',
    'Dime cuál es el error más común al hablar de esto.',
    'Si algo no está claro o se discute, dilo. Acaba con tres preguntas para ver si lo he entendido.'] },
  { id: 'codigo', tarea: 'programar', nombre: 'Escribir o arreglar código', hueco: 'qué tiene que hacer el programa, en qué lenguaje y qué falla', extras: ['pregunta*', 'sencillo', 'corto'], lineas: [
    'Si ya hay código, es este: [pega aquí el código y el error completo].',
    'Dame el código entero y que funcione tal cual. Si es un arreglo, cambia lo mínimo.',
    'Explícame en pocas líneas qué has hecho y por qué.',
    'Dime cómo probarlo y en qué casos podría fallar.'] },
  { id: 'web', tarea: 'crear-web-o-app', nombre: 'Montar una web o una app', hueco: 'para quién es y qué tiene que poder hacer', extras: ['pregunta*', 'sencillo'], lineas: [
    'Hazla en un solo archivo que pueda abrir en el navegador.',
    'Empieza por lo básico y que funcione. Ya añadiremos cosas después.',
    'Tiene que verse bien en el móvil, con letra grande y botones fáciles de tocar.',
    'No sé programar: dime paso a paso cómo abrirla y cómo cambiar los textos.'] },
  { id: 'imagen', tarea: 'crear-imagenes', nombre: 'Crear una imagen', hueco: 'qué se ve, dónde está y qué ambiente tiene', extras: ['foto', 'dibujo', 'vertical', 'sintexto*'], lineas: [
    'Crea la imagen directamente, sin explicarme antes lo que vas a hacer.',
    'Que se entienda de un vistazo: una cosa principal y el fondo sencillo.',
    'Cuida la luz y los colores para que peguen con el ambiente.'] },
  { id: 'logo', tarea: 'crear-imagenes', nombre: 'Hacer un logo o un cartel', hueco: 'para qué es, qué texto lleva y qué estilo te gusta', extras: ['pregunta', 'versiones*', 'dibujo', 'vertical'], lineas: [
    'Diseño sencillo, que se entienda también en pequeño.',
    'Como mucho, tres colores y mucho contraste.',
    'Escribe el texto exactamente como te lo he puesto, sin añadir nada.',
    'Que no se parezca al de ninguna marca conocida.'] },
  { id: 'retocar', tarea: 'retocar-fotos', nombre: 'Retocar una foto', hueco: 'qué quieres cambiar de la foto', extras: ['vertical', 'versiones'], lineas: [
    'Te adjunto la foto.',
    'Cambia solo lo que te he pedido y deja todo lo demás igual.',
    'No toques las caras, las manos ni los textos que salgan.',
    'Que la luz y las sombras cuadren con el resto de la foto.'] },
  { id: 'video', tarea: 'crear-videos', nombre: 'Crear un vídeo', hueco: 'qué se ve, qué pasa y qué ambiente tiene', extras: ['foto', 'dibujo', 'vertical*', 'sintexto'], lineas: [
    'Crea un vídeo corto con una sola escena.',
    'La cámara se mueve despacio y sin cortes.',
    'Pasa una sola cosa, de principio a fin, y se entiende sin sonido.'] },
  { id: 'resumir', tarea: 'leer-pdfs-y-documentos', nombre: 'Resumir un PDF o un texto largo', hueco: 'qué documento es y qué necesitas sacar de él', extras: ['corto', 'sencillo*', 'tabla'], lineas: [
    'Te adjunto el documento.',
    'Empieza con lo más importante en tres frases.',
    'Luego, una lista con los puntos clave y en qué página o apartado está cada uno.',
    'Usa solo lo que pone en el documento. Si algo no está, dilo.'] },
  { id: 'foto', tarea: 'entender-fotos-y-capturas', nombre: 'Saber qué sale en una foto o en una captura', hueco: 'qué quieres saber de la foto', extras: ['corto', 'sencillo*'], lineas: [
    'Te adjunto la imagen.',
    'Primero di qué ves y luego contesta a lo que te pregunto.',
    'Si hay un texto, cópialo tal cual.',
    'Si no estás seguro, dilo y cuéntame qué otra foto te ayudaría.'] },
  { id: 'buscar', tarea: 'buscar-en-internet', nombre: 'Buscar algo en internet', hueco: 'qué buscas y de qué fechas', extras: ['corto*', 'sencillo', 'tabla'], lineas: [
    'Busca en internet y usa información reciente.',
    'Pon al lado de cada dato el enlace de donde sale y su fecha.',
    'Usa primero fuentes oficiales. Si dos no dicen lo mismo, cuéntamelo.',
    'Si no lo encuentras, dímelo. No te lo inventes.'] },
  { id: 'comparar', tarea: 'buscar-en-internet', nombre: 'Elegir entre varias opciones', hueco: 'entre qué dudas y para qué lo quieres', extras: ['pregunta*', 'corto', 'sencillo', 'tabla*'], lineas: [
    'Busca en internet y compara las opciones en lo que de verdad importa para mi caso.',
    'De cada una, dime lo mejor, lo peor y para quién es.',
    'Acaba con tu recomendación y el motivo en una frase.',
    'Pon los enlaces de donde sacas los datos.'] },
  { id: 'traducir', tarea: 'traducir-e-idiomas', nombre: 'Traducir un texto', hueco: 'a qué idioma y para quién es', extras: ['corto', 'versiones'], lineas: [
    'Este es el texto: [pega aquí tu texto].',
    'Tradúcelo para que suene natural, no palabra por palabra.',
    'Mantén el tono, los nombres y el formato del original.',
    'Debajo, explícame las frases que no tengan una traducción exacta.'] },
  { id: 'idiomas', tarea: 'traducir-e-idiomas', nombre: 'Practicar un idioma', hueco: 'qué idioma, qué nivel tienes y de qué quieres hablar', extras: ['corto*', 'sencillo'], lineas: [
    'Habla conmigo en ese idioma, adaptado a mi nivel, y hazme una pregunta cada vez.',
    'Después de cada respuesta, corrígeme como mucho dos fallos y sigue la conversación.',
    'Si me atasco, dame una pista antes que la respuesta.',
    'Cuando escriba «fin», hazme una lista con mis fallos y las palabras nuevas.'] },
  { id: 'trabajo', tarea: 'trabajo-y-negocio', nombre: 'Preparar un informe o una presentación', hueco: 'de qué va, quién lo va a leer y qué quieres conseguir', extras: ['pregunta*', 'corto', 'tabla', 'versiones'], lineas: [
    'Estos son mis datos y notas: [pega aquí lo que tengas].',
    'Propón primero el índice y, debajo, desarrolla cada parte.',
    'Empieza por la conclusión y apoya cada idea en un dato mío.',
    'No te inventes cifras. Marca con [falta] lo que tenga que completar.'] },
  { id: 'cuentas', tarea: 'trabajo-y-negocio', nombre: 'Hacer una hoja de cálculo o unas cuentas', hueco: 'qué quieres calcular y qué datos tienes', extras: ['pregunta*', 'sencillo', 'tabla'], lineas: [
    'Estos son los datos: [pega aquí tu tabla].',
    'Dime qué columnas necesito y dame cada fórmula lista para copiar.',
    'Pon un ejemplo con números para que vea que cuadra.',
    'Avísame si ves algún dato raro o repetido.'] },
  { id: 'negocio', tarea: 'trabajo-y-negocio', nombre: 'Darle vueltas a un negocio o a un proyecto', hueco: 'cuál es la idea, para quién y en qué punto estás', extras: IDEAS, lineas: [
    'Dame cinco ideas concretas que pueda empezar esta semana.',
    'De cada una, dime qué necesito, cuánto trabajo lleva y qué puede salir mal.',
    'Sé sincero: si algo no tiene sentido, dímelo.',
    'Acaba con el primer paso que darías tú mañana.'] },
  { id: 'papeles', tarea: 'papeles-y-tramites', nombre: 'Entender un contrato o una carta oficial', hueco: 'qué papel es y qué te preocupa', extras: ['corto', 'sencillo*', 'tabla'], lineas: [
    'Te paso el texto, sin mis datos personales: [pega aquí el texto].',
    'Explícame qué dice, qué me piden y qué plazo tengo.',
    'Señala lo que me puede perjudicar o me suene raro, y di en qué apartado está.',
    'Dime qué no tienes claro y qué debería preguntarle a un profesional.'] },
  { id: 'salud', tarea: 'temas-de-salud', nombre: 'Entender un tema de salud', hueco: 'qué te han dicho o qué quieres entender', extras: ['corto', 'sencillo*'], lineas: [
    'Explícame qué significa, sin alarmarme y sin quitarle importancia.',
    'No me des un diagnóstico ni me digas que cambie un tratamiento.',
    'Dime qué señales son para ir al médico cuanto antes.',
    'Prepárame cinco preguntas para llevar a la consulta.'] },
  { id: 'receta', tarea: 'dudas-del-dia-a-dia', nombre: 'Cocinar algo', hueco: 'qué tienes en casa, cuántos sois y cuánto tiempo hay', extras: ['pregunta', 'corto*', 'versiones'], lineas: [
    'Dame una receta fácil con eso, sin ingredientes raros.',
    'Primero las cantidades y luego los pasos numerados, con sus tiempos.',
    'Dime con qué puedo sustituir lo que me falte.',
    'Avísame de los alérgenos y de en qué paso se suele fallar.'] },
  { id: 'viaje', tarea: 'dudas-del-dia-a-dia', nombre: 'Preparar un viaje o una escapada', hueco: 'adónde, cuántos días, con quién y qué os gusta', extras: ['pregunta*', 'corto', 'tabla'], lineas: [
    'Hazme un plan día a día, con lo que está cerca junto.',
    'Deja ratos libres y pon una alternativa por si llueve.',
    'Dime qué hay que reservar antes y qué suele llenarse.',
    'Busca en internet los horarios y pon el enlace para que los compruebe.'] },
  { id: 'organizar', tarea: 'dudas-del-dia-a-dia', nombre: 'Organizarme', hueco: 'qué tienes que hacer, cuánto tiempo tienes y qué se te hace más difícil', extras: ['pregunta*', 'corto', 'tabla'], lineas: [
    'Hazme un plan realista, con pasos pequeños y en orden.',
    'Pon primero lo urgente y di qué puedo dejar para otro día.',
    'Deja hueco para imprevistos y descansos.',
    'Acaba con lo primero que puedo hacer en los próximos diez minutos.'] },
  { id: 'ocio', tarea: 'ocio-deportes-cine-musica', nombre: 'Saber qué ver, leer o escuchar', hueco: 'qué te apetece y qué te ha gustado antes', extras: ['pregunta', 'corto*', 'tabla'], lineas: [
    'Recomiéndame cinco cosas, y que no sean las que salen en todas las listas.',
    'De cada una, dime en una frase por qué me va a gustar. Sin destripar nada.',
    'Di cuál es la más segura y cuál la más arriesgada.',
    'Recomienda solo cosas que existan de verdad.'] },
  { id: 'ideas', tarea: 'dudas-del-dia-a-dia', nombre: 'Ideas para un regalo o una fiesta', hueco: 'para quién es, qué le gusta y qué celebráis', extras: IDEAS, lineas: [
    'Dame diez ideas distintas entre sí, de la más sencilla a la más original.',
    'De cada una, dime qué necesito y cuánto se tarda en prepararla.',
    'Evita lo típico y aprovecha los detalles que te he contado.',
    'Di con cuál te quedarías tú y por qué.'] },
  { id: 'otra-cosa', tarea: 'dudas-del-dia-a-dia', nombre: 'Otra cosa', hueco: 'qué necesitas, con todos los detalles que puedas', extras: ['pregunta*', 'corto', 'sencillo', 'tabla'], lineas: [
    'Dame una respuesta que pueda usar ya, con pasos concretos.',
    'Si hay varias maneras de hacerlo, dime cuál elegirías y por qué.',
    'Si no estás seguro de algo, dilo. No te lo inventes.'] },
];

export const textosBarra = () => [...Object.values(EXTRAS).flatMap((e) => [e.casilla, e.linea]), ...ENCARGOS.flatMap((e) => [e.nombre, e.hueco, ...e.lineas])];
