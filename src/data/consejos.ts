// «El consejo de la casa» de cada tarea de «¿Qué IA uso para…?» (Claude, 9 dic 2026).
// Texto propio, escrito para cada tarea (no lo genera ningún agente): es lo que hace que cada guía
// aporte algo más que el ranking. Reglas: lenguaje de barra, sin cifras inventadas, sin nada de pago,
// sin nombrar países, idiomas concretos ni funciones de una app que puedan cambiar.
// Si añades una tarea en agentes/tareas.json, añade aquí su consejo.
export interface Consejo {
  entrada: string;        // 1-2 frases, en tono cercano
  pideloAsi: string;      // un prompt de ejemplo que se puede copiar
  trucos: string[];       // 3 trucos prácticos
  cuidado: string;        // el error típico
  pasos?: string[];       // «Hazlo hoy»: el paso a paso, sin botones que puedan cambiar (31 dic 2026: web, imágenes y vídeos)
  mas?: string[];         // más peticiones para copiar, debajo de los pasos
}

export const consejos: Record<string, Consejo> = {
  'dudas-del-dia-a-dia': {
    entrada: 'Para las preguntas de todos los días casi cualquier IA de la carta va sobrada. La diferencia la marca cómo le preguntas, no cuál eliges.',
    pideloAsi: 'Tengo en la nevera pollo, pimiento, cebolla y arroz. Somos dos y tengo 30 minutos. Dame una receta fácil, con los pasos numerados y sin ingredientes raros.',
    trucos: [
      'Cuéntale tu situación: cuántos sois, cuánto tiempo tienes, qué te falta. Cuanto más concreto, menos respuestas de manual.',
      'Si la respuesta es muy larga, dile «resúmelo en tres líneas». Si se queda corta, «explícamelo como si tuviera diez años».',
      'Puedes seguir la conversación: «¿y si en vez de pollo uso garbanzos?» sin empezar de cero.',
    ],
    cuidado: 'Para horarios, teléfonos o cosas que cambian, no te fíes a ciegas: pídele que busque en internet o compruébalo tú.',
  },
  'escribir-correos-cartas-cv': {
    entrada: 'Aquí la IA brilla: le das la idea a lo bruto y te la devuelve bien escrita. El truco está en decirle para quién es y qué tono quieres.',
    pideloAsi: 'Escríbeme un correo para mi casero pidiendo que arregle la caldera, que lleva una semana fallando. Tono educado pero firme, máximo 8 líneas.',
    trucos: [
      'Di siempre a quién va dirigido (un jefe, un cliente, un amigo) y el tono: formal, cercano, directo.',
      'Para el CV, pégale tu experiencia tal cual y pídele que la ordene. Luego pídele «hazlo más corto» hasta que quepa en una página.',
      'Pídele dos o tres versiones y quédate con lo mejor de cada una.',
    ],
    cuidado: 'Repasa nombres, fechas y datos antes de enviar: la IA puede «rellenar» huecos con cosas que no has dicho.',
  },
  'escritura-creativa': {
    entrada: 'Cuentos para dormir, un poema para un cumpleaños o el arranque de tu novela. Lo que mejor funciona es tratarla como a un compañero de escritura, no como a una máquina de textos.',
    pideloAsi: 'Escribe un cuento corto para un niño de 6 años sobre un dragón al que le dan miedo las tormentas. Que tenga un final bonito y frases cortas para leerlo en voz alta.',
    trucos: [
      'Dale personajes, lugar y tono. «Un cuento» da algo genérico; «un cuento de piratas con humor» ya tiene alma.',
      'Escribe tú un párrafo y pídele que siga con tu estilo, en vez de pedírselo todo de cero.',
      'Si algo no te gusta, dile exactamente qué: «el final es muy cursi, hazlo más sorprendente».',
    ],
    cuidado: 'Si lo vas a publicar, ponle tu toque: los textos tal cual salen suelen sonar parecidos entre sí.',
  },
  'mates-y-deberes': {
    entrada: 'Para mates, lo que más importa es que la IA razone paso a paso. Las que van arriba en esta tabla son justo las que mejor lo hacen.',
    pideloAsi: 'Explícame paso a paso cómo resolver esta ecuación: 3x + 7 = 2x − 5. No me des solo la solución: quiero entender cada paso para hacer los siguientes yo solo.',
    trucos: [
      'Pídele que te lo explique paso a paso y que te ponga un ejercicio parecido para practicar.',
      'Puedes hacer una foto al ejercicio en vez de copiarlo a mano (mira la tarea «Entender fotos y capturas»).',
      'Si no entiendes un paso, pregúntale solo por ese: «¿por qué has pasado el 7 al otro lado?».',
    ],
    cuidado: 'Las IAs todavía se equivocan en cuentas largas. Comprueba el resultado final, por ejemplo sustituyéndolo en la ecuación.',
  },
  'ciencia-e-historia': {
    entrada: 'Ideal para entender por fin eso que nunca te quedó claro en el colegio. Pídele ejemplos de la vida real y lo entenderás en dos minutos.',
    pideloAsi: 'Explícame cómo funcionan las vacunas usando una comparación con algo de la vida diaria. Luego hazme tres preguntas para comprobar que lo he entendido.',
    trucos: [
      'Pide comparaciones: «explícamelo como si fuera una cocina» funciona sorprendentemente bien.',
      'Pídele que te haga preguntas al final: es la mejor forma de saber si lo has entendido.',
      'Para trabajos de clase, pídele un esquema y desarróllalo tú.',
    ],
    cuidado: 'Fechas, nombres y cifras concretas pueden fallar. Si es para un trabajo o un examen, contrástalos con una fuente fiable.',
  },
  'programar': {
    entrada: 'Para código, las diferencias entre IAs sí se notan. Las de arriba escriben, arreglan y explican código mejor, sobre todo en proyectos largos.',
    pideloAsi: 'Tengo este error en Python: [pega aquí el error completo]. Este es el código: [pega el código]. Explícame qué falla y dame la versión corregida, sin cambiar nada más.',
    trucos: [
      'Pega siempre el mensaje de error completo y el trozo de código que falla, no solo «no funciona».',
      'Dile qué lenguaje y qué versión usas, y si quieres que toque lo mínimo o que lo reescriba.',
      'Pídele que añada comentarios o pruebas: así entiendes lo que hace antes de usarlo.',
    ],
    cuidado: 'No pegues contraseñas, claves ni datos de clientes en el chat. Y prueba el código antes de darlo por bueno.',
  },
  'crear-web-o-app': {
    entrada: 'Hoy puedes montar una web sencilla o una pequeña app sin saber programar, solo describiendo lo que quieres. Las de arriba son las que mejor convierten tu idea en algo que funciona.',
    pideloAsi: 'Hazme una página web de una sola página para mi peluquería: nombre, horario, dirección, un botón para llamar y tres fotos de ejemplo. Estilo sencillo y que se vea bien en el móvil.',
    trucos: [
      'Describe para quién es y qué tiene que hacer, no cómo programarlo.',
      'Ve paso a paso: primero que funcione lo básico, luego los colores, luego los extras.',
      'Si algo se rompe, dile exactamente qué ves en pantalla y qué esperabas ver.',
    ],
    cuidado: 'Si la web va a guardar datos de otras personas (formularios, pedidos), pide ayuda a alguien que sepa antes de publicarla.',
    pasos: [
      'Escribe en un papel qué tiene que poder hacer quien entre: llamarte, ver el horario, reservar. Una cosa principal, dos como mucho.',
      'Junta lo tuyo antes de empezar: los textos, las fotos y el teléfono bien escrito.',
      'Pega la petición de arriba, cambiada a tu caso, y mira lo que sale en el móvil antes que en el ordenador.',
      'Pide los cambios de uno en uno y guarda una copia cada vez que quede bien.',
      'Pulsa todos los botones y rellena tu propio formulario. Si algo no funciona, cópiale el error tal cual.',
      'Dásela a alguien que no la haya visto y no le expliques nada. Donde se pare, hay que arreglar.',
      'Cuando te guste, pregúntale cómo publicarla y qué opciones tienes para hacerlo sin pagar.',
    ],
    mas: [
      'Hazme una calculadora de una sola página para [qué quieres calcular]. Que pregunte [datos] y enseñe [resultado]. Botones grandes, para usarla con una mano en el móvil, y que avise si falta algún dato.',
      'Esta web me la has hecho tú y falla esto: [qué ves]. Yo esperaba [qué querías]. Dime primero por qué pasa y luego cámbialo tocando lo mínimo.',
      'Antes de publicar esta página, repásala como si fueras un cliente con prisa: textos que no se entiendan, botones que no hagan nada y cosas que falten.',
    ],
  },
  'crear-imagenes': {
    entrada: 'Para imágenes manda el ranking: aquí sí hay mucha diferencia entre unas y otras. Y fuera de la carta hay herramientas hechas solo para esto que van muy fuerte.',
    pideloAsi: 'Una ilustración de una gata naranja durmiendo en una ventana con lluvia, estilo acuarela, colores cálidos, formato cuadrado, sin texto.',
    trucos: [
      'Describe en este orden: qué sale, dónde está, qué estilo, qué luz y qué formato.',
      'Si quieres texto dentro de la imagen, escríbelo entre comillas y corto.',
      'Cuando una te guste, pide cambios pequeños sobre esa en vez de empezar otra vez.',
    ],
    cuidado: 'No pidas imágenes de personas reales ni copies el estilo de un artista concreto para algo que vayas a publicar.',
    pasos: [
      'Decide para qué es: un cartel, un perfil o un regalo. De eso dependen el tamaño y si lleva texto.',
      'Escribe la petición en orden: qué sale, dónde está, el estilo, la luz y el formato.',
      'Pide dos versiones muy distintas y quédate con la que más se acerque, aunque tenga fallos.',
      'Corrige sobre esa, con un cambio cada vez.',
      'Amplía la imagen y mira las manos, las letras y el fondo.',
      'Guárdala con el tamaño más grande que te deje y apunta la petición que ha funcionado.',
    ],
    mas: [
      'Un cartel vertical para [qué anuncias]. Fondo de un solo color, un dibujo grande de [qué] en el centro y arriba el texto «[tu texto]», con letras gruesas y fáciles de leer desde lejos. Nada más.',
      'Hazme cuatro ideas de logotipo para [negocio], muy sencillas, de uno o dos colores y que se entiendan en pequeño. Sin copiar marcas que existan.',
      'De esta imagen me gusta [qué] y no me gusta [qué]. Cambia solo lo segundo.',
    ],
  },
  'retocar-fotos': {
    entrada: 'Quitar a alguien del fondo, cambiar el cielo o arreglar una foto vieja ya se hace hablando. Sube la foto y di qué quieres cambiar.',
    pideloAsi: 'En esta foto, quita a la persona que sale al fondo a la derecha y deja todo lo demás igual. No cambies las caras ni los colores.',
    trucos: [
      'Di qué cambiar y también qué NO tocar: «deja las caras como están».',
      'Pide un cambio cada vez. Con muchos a la vez, suele estropear algo.',
      'Guarda siempre la foto original por si el resultado no te convence.',
    ],
    cuidado: 'Ojo con las fotos de otras personas: no las retoques para engañar ni las publiques sin su permiso.',
  },
  'crear-videos': {
    entrada: 'Los vídeos con IA avanzan cada mes. Hoy sirven de maravilla para clips cortos: una escena, una animación o dar vida a una foto.',
    pideloAsi: 'Vídeo de 5 segundos: una taza de café humeante en una mesa de madera, la cámara se acerca despacio, luz de mañana, sin personas.',
    trucos: [
      'Piensa en planos cortos: qué se ve, cómo se mueve la cámara y qué luz hay.',
      'Partir de una imagen tuya suele dar resultados más controlados que partir solo de texto.',
      'Haz varias pruebas cortas antes de buscar el vídeo perfecto.',
    ],
    cuidado: 'Si el vídeo parece real y lo vas a publicar, di que está hecho con IA.',
    pasos: [
      'Piensa una sola escena de pocos segundos. Una historia larga se hace juntando varias.',
      'Haz primero la imagen fija y retócala hasta que te convenza.',
      'Dale esa imagen y dile solo qué se mueve: «el humo sube y la cámara se acerca despacio».',
      'Mira el resultado sin sonido y busca lo raro: dedos que se funden, letras que bailan, cosas que aparecen.',
      'Repite cambiando una sola cosa de la petición.',
      'Junta los clips en un editor y pon ahí los textos y la música. A la IA se le dan mal las letras en movimiento.',
    ],
    mas: [
      'Partiendo de esta imagen, mueve solo [qué se mueve]. La cámara quieta, el resto igual y nada nuevo en la escena. Cinco segundos.',
      'Quiero contar esto en 20 segundos: [tu idea]. Pártelo en cuatro escenas y, para cada una, dame la petición de la imagen y la del movimiento.',
      'Plano muy de cerca de [producto] sobre una mesa. La cámara gira despacio a su alrededor, luz suave de ventana, fondo liso, sin manos ni texto.',
    ],
  },
  'leer-pdfs-y-documentos': {
    entrada: 'Sube el documento y pregúntale lo que necesites: es como tener a alguien que se lo ha leído entero por ti. Aquí cuenta mucho la «memoria» de cada IA.',
    pideloAsi: 'Te paso el contrato de alquiler. Hazme una lista con: cuánto dura, cómo se cancela, qué gastos me tocan a mí y cualquier cláusula rara. Di en qué apartado está cada cosa.',
    trucos: [
      'Pregunta cosas concretas en vez de «resúmelo»: sacarás lo que de verdad te importa.',
      'Pídele que te diga en qué página o apartado está cada dato, para comprobarlo tú.',
      'Si el documento es muy largo, ve por partes.',
    ],
    cuidado: 'No subas documentos con datos muy personales (DNI, cuentas, historiales médicos) si no sabes qué hace la IA con ellos. Mira su ficha de privacidad en La carta.',
  },
  'entender-fotos-y-capturas': {
    entrada: 'Haz una foto y pregunta: qué planta es, qué dice este cartel, qué significa este gráfico o por qué te sale este error en pantalla.',
    pideloAsi: 'Te paso una captura de un error en mi ordenador. Explícame qué significa en palabras sencillas y qué puedo hacer para solucionarlo, paso a paso.',
    trucos: [
      'Haz la foto con buena luz y sin cortar lo importante.',
      'Dile qué quieres saber de la imagen: «¿qué pone en la tercera línea?» funciona mejor que «¿qué ves?».',
      'Con gráficos, pídele que te diga la conclusión en una frase.',
    ],
    cuidado: 'Para identificar setas, plantas o medicamentos, no te fíes solo de la IA: puede equivocarse y ahí un error sale caro.',
  },
  'buscar-en-internet': {
    entrada: 'Para lo que ha pasado hoy, la IA tiene que buscar en internet: si no, te contesta con lo que sabía cuando la entrenaron. Las de arriba son las que mejor buscan y citan.',
    pideloAsi: 'Busca en internet las últimas noticias sobre [tema] de esta semana. Dame un resumen en 5 puntos y el enlace de dónde sale cada uno.',
    trucos: [
      'Pide siempre los enlaces de las fuentes y abre al menos uno.',
      'Di de qué fechas quieres la información: «de esta semana», «de este año».',
      'Si dos fuentes se contradicen, pídele que te lo diga en vez de elegir una.',
    ],
    cuidado: 'Que cite una web no significa que la web sea fiable. Fíjate de dónde sale cada dato.',
  },
  'traducir-e-idiomas': {
    entrada: 'Las IAs traducen mejor que los traductores de siempre porque entienden el contexto. Y además sirven de profe paciente para practicar.',
    pideloAsi: 'Traduce este mensaje a un tono cercano, como se lo diría a un amigo, no palabra por palabra: [pega el texto]. Luego dime dos frases que hayas cambiado y por qué.',
    trucos: [
      'Di el tono que quieres: formal, de amigos, de trabajo.',
      'Para practicar, pídele que te hable en el otro idioma y que te corrija los fallos al final.',
      'Pídele que te explique las frases hechas en vez de traducirlas literalmente.',
    ],
    cuidado: 'Para documentos oficiales o legales, la traducción de la IA sirve de borrador, no de traducción oficial.',
  },
  'trabajo-y-negocio': {
    entrada: 'Informes, correos de trabajo, ordenar ideas o repasar las cuentas de tu negocio. Úsala como un ayudante rápido, no como el que decide.',
    pideloAsi: 'Tengo una pequeña tienda. Con estos datos de ventas de los últimos tres meses [pega los datos], dime qué productos van mejor, cuáles peor y tres ideas para mejorar. Explícalo sin tecnicismos.',
    trucos: [
      'Pégale los datos en una tabla sencilla y pídele que te los explique en palabras.',
      'Para informes, dale un ejemplo de cómo te gusta que quede.',
      'Pídele que te diga qué datos le faltan para darte una respuesta mejor.',
    ],
    cuidado: 'Repasa siempre los números: la IA puede equivocarse al sumar. Y no subas datos de clientes sin permiso.',
  },
  'papeles-y-tramites': {
    entrada: 'Contratos, cartas oficiales y formularios explicados en palabras de andar por casa. La IA te ayuda a entender qué te piden, pero no sustituye a un profesional.',
    pideloAsi: 'Te paso una carta oficial que me ha llegado. Explícame en palabras sencillas qué me piden, qué plazo tengo y qué pasa si no respondo. Si no estás seguro de algo, dímelo.',
    trucos: [
      'Pídele que te diga qué no tiene claro: así sabes qué preguntar a un profesional.',
      'Pide una lista de pasos y de documentos que necesitas.',
      'Tacha antes los datos personales que no hagan falta (número de documento, cuentas).',
    ],
    cuidado: 'Las normas cambian según dónde vivas y la IA puede no saberlo. Para decisiones importantes, consulta a un profesional.',
  },
  'temas-de-salud': {
    entrada: 'Sirve para entender lo que te ha dicho el médico o un análisis, o para preparar preguntas para la consulta. Para diagnosticar, nunca.',
    pideloAsi: 'Mi médico me ha dicho que tengo el colesterol alto. Explícame en palabras sencillas qué significa y prepárame una lista de preguntas para hacerle en la próxima cita.',
    trucos: [
      'Úsala para preparar la consulta: llegarás con las dudas claras.',
      'Pídele que te explique las palabras raras de un informe, una a una.',
      'Si la respuesta te preocupa, no busques más en la IA: pregunta a tu médico.',
    ],
    cuidado: 'No cambies ni dejes un tratamiento por lo que diga una IA. Ante cualquier síntoma o duda, acude a un profesional.',
  },
  'ocio-deportes-cine-musica': {
    entrada: 'Recomendaciones de series, el resumen de una temporada que no recuerdas o una charla sobre tu grupo favorito. Aquí lo que cuenta es que te entienda los gustos.',
    pideloAsi: 'Me han encantado estas tres series: [pon tres]. Recomiéndame cinco parecidas, sin spoilers, y dime en una frase por qué me podría gustar cada una.',
    trucos: [
      'Dale ejemplos de lo que te gusta y de lo que no: acierta mucho más.',
      'Pide «sin spoilers» si no la has terminado.',
      'Para resultados de hoy, usa una IA que busque en internet.',
    ],
    cuidado: 'Fechas de estreno, plataformas y resultados cambian rápido: compruébalos antes de fiarte.',
  },
};
