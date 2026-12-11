---
titulo: "Gemini aprende a transcribir audio real: voces de agente y grabaciones largas"
fecha: "2026-12-11"
resumen: "Google presenta Gemini Transcribe 1 y Gemini Transcribe Live 1, dos modelos pensados para pasar audio a texto con más precisión, incluso en conversaciones de voz y grabaciones de horas."
ia: "gemini"
tipo: "funcion-nueva"
formato: "reportaje"
fuentes: ["https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-transcribe-1/"]
indexar: true
---

Pasar audio a texto suena fácil hasta que la grabación tiene ruido, acentos raros o palabras que nadie pronuncia igual. Google acaba de presentar Gemini Transcribe 1 y Gemini Transcribe Live 1, dos modelos que apuntan justo a eso: transcribir audio del mundo real con más acierto. Uno está pensado para conversaciones de voz en directo y el otro para tandas largas de grabaciones.

Los dos modelos nuevos se llaman Gemini Transcribe 1 y Gemini Transcribe Live 1. El primero se centra en transcribir por lotes, es decir, coger un montón de audio y devolverlo convertido en texto de una vez. El segundo está enfocado a agentes de voz que necesitan pasar a texto lo que se dice mientras la conversación ocurre, sin esperar al final.

La fuente destaca tres cosas concretas: más precisión en la transcripción de voz para agentes que funcionan en directo, tandas de hasta ocho horas seguidas de audio y un mecanismo para sesgar el reconocimiento hacia términos concretos, con capacidad para mil términos. Ese sesgo sirve para que el modelo entienda mejor nombres propios, palabras técnicas o expresiones que aparecen una y otra vez en una grabación.

El detalle de las ocho horas importa si piensas en una reunión maratoniana, una jornada de entrevistas o la grabación de un curso entero. En lugar de trocear el audio a mano, el modelo está preparado para procesar bloques largos de una sola vez. Y los mil términos de sesgo apuntan a entornos donde el vocabulario es muy específico: un laboratorio, un juzgado o una consulta médica, por poner ejemplos.

La idea de fondo es que la transcripción aguante audio real, no solo estudios limpios. Ruido de fondo, micrófonos regulares y habla rápida son el pan de cada día, y ahí es donde estos modelos quieren marcar la diferencia frente a una transcripción genérica.

## Qué cambia para ti

Ahora puedes plantearte pasar a texto grabaciones muy largas sin partirlas en trozos, y decirle al modelo qué palabras concretas debe reconocer sí o sí. Por ejemplo, si grabas una clase sobre un tema con nombres raros, puedes cargar esos nombres como términos de sesgo para que no salgan escritos de cualquier manera. También cambia la conversación en directo: un agente de voz puede ir transcribiendo lo que dice la persona al otro lado con más fidelidad.

## Cómo probarlo

Si programas, ya los tienes en la API de Gemini y en Google AI Studio. Si no, Google cuenta que esta transcripción llega a la app de Gemini y a los subtítulos automáticos de YouTube, y que se está extendiendo a Chrome. No llega a todas partes a la vez: mira su ayuda.

## Lo que no se sabe todavía

Google no ha contado cuándo llegará a todos los usuarios de la app de Gemini ni qué formatos de audio acepta cada modelo. Tampoco ha contado si los mil términos de sesgo se podrán usar fuera de la API.

## Para quién es

Para quien trabaja con audio de verdad: periodistas que transcriben entrevistas, equipos que graban reuniones largas o desarrolladores que montan agentes de voz. Si solo quieres pasar una nota de voz corta a texto, tienes opciones más simples y esto te sobra. Para el resto, es una mejora que se notará sobre todo cuando el audio no sea perfecto.
