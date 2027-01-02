# Vídeos didácticos (Sergio, 1 ene 2027)

Desde el 1 de enero de 2027 los vídeos enseñan a hacer algo. Arriba, una pantalla animada con los pasos; abajo, el camarero que lo explica. Los de chistes están parados (`agentes/videos/config.json`, `dias: []`).

## Normas de Sergio
- Empiezan por **«¿Sabías que…?»** y lo sorprendente va justo detrás. Solo si el vídeo va de algo que falla, `"sin_sabias": true`.
- Todos útiles, tipo guía, y **para todos los niveles** (fácil, medio, avanzado).
- **Primero, lo recién salido:** funciones nuevas y programas de GitHub. De ahí sale el radar.
- **Cada novedad: vídeo Y artículo** (Sergio, 2 ene 2027). El artículo va en `data/novedades/AAAA-MM-DD-nombre.md` y el vídeo lleva a él (`pagina: /novedades/…/`; si no, el guion no pasa). Cuenta: qué es y desde cuándo, qué cambia para ti (qué te ahorras), cómo se usa paso a paso, lo que hemos probado y lo que puede salir mal, y para quién no es. Con `con_video: "<id del vídeo>"` en la cabecera puede decir «gratis» y «sin pagar»; precios y nombres de planes, nunca. No hace falta además un truco. **De momento con `indexar: false`** y su motivo: la web lo enseña a todo el mundo, pero a Google no hasta revisarlo el 18 de enero (docs/ANTES-DE-PUBLICAR.md). Ejemplo: `2027-01-02-bleed-editor-de-fotos-gratis.md`.

**Hoy o mañana, no más tarde** (Sergio, 2 ene 2027: «si una novedad sale hoy, quiero el vídeo hoy o como muy tarde al día siguiente; no quiero que un vídeo de una novedad del día 29 salga el día 3»). `salio.fecha` es el día del anuncio oficial, y el guion no pasa si no es de hoy o de ayer. El vídeo lleva `hasta` (el día siguiente) en `videos.json`: la cola lo pone el primero y sale en cuanto Sergio da el Vale, de 8:00 a 23:00, a tres horas de otro y con dos vídeos al día como mucho. **Hay dos colas:** manda la de novedades y, cuando no hay ninguna, sale la otra (uno al día, a la hora que toque). Pasado `hasta`, el vídeo no se pierde: pasa a la segunda cola. Como puede salir más tarde, en el guion no se dice «hoy», «ayer» ni «esta semana». Cada mañana una tarea programada busca lo de ayer y lo de hoy (`de_hoy_o_ayer` en `control/radar-videos.json` y las notas oficiales de cada IA). **Si no hay nada que cumpla las tres cosas, ese día no hay vídeo: no se rebaja el listón ni se cambia la fecha.**

**Novedad, ahorro Y utilidad: LAS TRES, o no se graba** (Sergio, 1 ene 2027, noche: «prefiero que tenga los 3 requisitos para que se grabe el vídeo»). Cada guion lleva `busca` con las tres, `salio` (fecha y fuente oficial) y `porque` (qué se ahorra y qué resuelve); novedad y ahorro se oyen en las dos primeras frases. `preparar.mjs` bloquea el que no cumpla; solo se libran los cuatro primeros, aprobados antes:
  - *novedad*: qué acaba de salir y desde cuándo. Solo si es cierto: hace 45 días o menos.
  - *ahorro*: de dinero o de tiempo. Decir «gratis» solo si la cuenta gratuita lo trae; las cifras de ahorro, con quién las da.
  - *utilidad*: un problema de verdad, resuelto al acabar el vídeo.
  Antes de escribir el guion, contestar las tres por separado. Si una cojea, se busca otro tema: «reclamar con IA» se retiró porque no era nuevo ni ahorraba dinero.
- Todos esperan su Vale en La cocina.

## Formato corto: obligatorio en todos los nuevos (2 ene 2027)
Sale de nuestras cifras de Instagram (16 vídeos, 2.215 personas): en los dos didácticos largos se ven unos 6 segundos de 37 y el 45 % se va al empezar; solo 4 personas han compartido algo. Son pocos datos: se revisa hacia el 15 de enero.
- `"corto": true` y entre 45 y 72 palabras (unos 20-25 segundos).
- **El resultado, a la vista desde el primer fotograma:** `muestra` en el gancho (una pieza, por ejemplo `{"tipo": "retrato"}`), o `antes` y `despues`.
- **Un paso por frase**, y la imagen cambia con cada una.
- `etiquetas`: de 2 a 4, con las palabras que la gente escribe al buscar («quitar fondo foto»). El `titulo`, igual.
- Ojo al oído: «y sin cuenta» suena a «cincuenta»; mejor «sin registrarte». Leer siempre `oido` en el informe.
- Ejemplo: `quita-el-fondo-bleed.json`. Los cinco primeros son de antes y no cambian.

## El examen: requisito indispensable (Sergio, 2 ene 2027)
«Tenemos que empezar a crear vídeos de manera experta y que enganche a la gente a que se quede, que comente y que vaya a la web.» `preparar.mjs` (`examen`) no deja grabar el que no cumpla los cuatro:
1. **Engancha:** primera frase de 11 palabras como mucho, que le hable a quien mira (te, tu, puedes) y con el resultado ya en pantalla. Nada de presentaciones ni del nombre del programa: eso, en la segunda.
2. **Retiene:** `intriga.abre` promete algo en las dos primeras frases («Tiene una trampa, ahora te la cuento») e `intriga.cierra` lo resuelve en una de las tres últimas. La promesa tiene que ser cierta y valer la espera: nunca un anzuelo vacío.
3. **Hace comentar:** `pregunta`, que se conteste en dos palabras («¿Tú qué foto arreglarías?»). Se dice en la última frase.
4. **Lleva a la web:** `premio`, algo útil que solo está en el artículo (`dice`, como suena; `seccion`, el título exacto del apartado, que se escribe antes). En Instagram, «Comenta GILDA y te mando…» con ese premio: comentar y recibir el enlace es lo mismo.

**Una sola petición al final.** `mandar` («Mándaselo a quien…») va en el texto, no en la voz.

**Antes de escribir otro guion: `node agentes/videos/didactico/nota.mjs`.** Pone nota a cada vídeo con las cifras de Instagram. Metas nuestras: que al empezar se vaya el 30 % o menos y que se vea al menos la mitad. El 2 de enero suspendían los 16. Si los dos últimos cortos suspenden en lo mismo, el siguiente cambia eso: otro tipo de arranque si no engancha, menos segundos si no retiene. No repetir el arranque que ha suspendido. También dice en qué frase se cansan, de media, los que pasan el arranque (cálculo aproximado): esa frase y la anterior son las que hay que acortar o adelantar en el siguiente.

**La barrera de los 10 segundos (2 ene 2027).** En 15 de los 16 primeros, duren 19 o 39 segundos, quien pasa el arranque aguanta de media entre 7 y 12 segundos. En los dos didácticos, justo cuando empieza el paso uno. Por eso: lo bueno (el paso que da el resultado) tiene que llegar antes del segundo 10, y ahí mismo otra razón para seguir. Explicar qué es el programa, en media frase.

**Si un vídeo se vuelve a grabar**, antes se hace `git pull` y se mira si ya tiene el Vale en `control/decisiones.json`. Si lo tiene, no se sustituye: se hace otro con otro `id`. Por si acaso, un Vale anterior a `grabado` no cuenta, ni en la cola ni en La cocina.

## Idea por probar: la línea del tiempo con banderas (2 ene 2027)
Vista en un vídeo de otro que pasó Sergio (59 segundos; 522 «me gusta», 501 comentarios, 1.777 guardados). Abajo hay una línea que avanza, con una bandera por cada paso dado y otra por delante que pone «PRUEBA ?» desde la mitad: se ve que falta algo por contar. Se puede hacer con nuestro estilo (sin copiar su dibujo ni sus textos) en los que llevan `intriga`. Probarla en uno solo y mirar la nota.

## Lo que funciona a otros (4 perfiles que pasó Sergio, mirados el 1 ene 2027)
Solo ideas y formas de empezar: no se copian guiones, dibujos ni frases. Las visitas pueden llevar publicidad pagada: desde fuera no se sabe.

| Vídeo | Visitas | Qué promete |
|---|---|---|
| Lynx: tu videojuego con Claude | 1,9 M | antes y después en pantalla, 8 pasos |
| Lynx: tu wifi más rápido | 1,3 M | ahorro en algo que todos tienen en casa |
| Tomás: Claude dentro de un altavoz Alexa viejo | 1 M | aprovechar un trasto de casa |
| Bhawna: buscar trabajo con una hoja hecha sola | 1,6 M | ahorro de tiempo (fijado, 22 semanas) |
| Subproceso: 4 diferencias de Opus 5.6, el mismo día que salió | 180.000 | novedad |
| Lynx: su propio producto | 5.079 | nada para quien mira |

- **Un objeto de todos los días** (wifi, altavoz, factura) gana a «5 herramientas» y a los nombres técnicos.
- **El resultado o el problema se VE en el primer segundo**, no solo se dice.
- **Portada con la promesa en 3 o 4 palabras.** «¿Sabías que…?» se dice con la voz; en grande va lo concreto, para que no salgan todas iguales.
- **«Comenta X y te lo mando»**: dicho y escrito en pantalla. Todos los grandes lo llevan (de 3.500 a 37.000 comentarios).
- Dicen el pero (si es de pago, si depende de tu casa). Nosotros también.
- La mayoría de sus vídeos se quedan en pocos miles: hacen muchos y unos pocos revientan. Con 11.000 seguidores se llega a 1 M.
- Subproceso sube el mismo vídeo con tres portadas: 10.400, 1.561 y 1.249.

**Final de Instagram:** cada vídeo sale en dos archivos, `<id>.mp4` e `<id>-ig.mp4`. El de Instagram acaba con «Comenta GILDA y te paso el enlace», dicho y en el cartel (`final_instagram` en el guion cambia la frase). Las demás redes llevan el normal. Si el envío por privado está apagado en `agentes/redes/comentarios.json`, Instagram también lleva el normal. Los cuatro primeros solo tienen el normal.

**Antes y después:** en la frase del gancho, `antes` y `despues` (hasta 3 líneas cortas cada uno) sacan dos carteles a los lados desde el primer segundo. Ejemplo: `editor-fotos-bleed.json`.

## Cómo se hace uno
1. Elegir tema en `control/radar-videos.json` (programas nacidos hace 45 días o menos y novedades de 10 días) . Las guías antiguas ya no valen solas: no son novedad. El radar **no recomienda**: las estrellas se compran.
2. **Comprobar en la fuente oficial** los pasos, el nombre de cada botón en español, si va en la cuenta gratis y qué puede salir mal. De un programa de GitHub: quién está detrás, licencia, qué permisos pide. Nada que maneje el ordenador o pida claves sin decirlo en el vídeo.
3. Que exista **una página nuestra con los mismos pasos** (guía, truco o novedad). Si no existe, se escribe antes.
4. Escribir `agentes/videos/didactico/guiones/<nombre>.json`. Copiar uno de los que hay.
5. `node agentes/pruebas/didacticos.mjs`, compilar y subir. `didacticos.yml` le pone voz, lo monta, lo controla y lo deja en La cocina (unos 15 minutos por vídeo).

## El guion
`id` (`didactico-…`), `nivel`, `busca`, `salio`, `porque`, `rotulo` (2 líneas), `pizarra` (2 líneas de 10 letras), `titulo`, `entradilla`, `alt`, `pagina`, `nombra`, `fuentes`, `comprobado`, `orden` (menor, antes) y `frases`. Los nuevos, entre 45 y 72 palabras (ver «Formato corto»); los números, con letras.

Cada frase lleva `id`, `personaje: "camarero"`, `texto` y `escena`:
- `gancho`: el camarero en grande y algo que cae en la barra (`cae`: papeles, foto, movil, ojo, programa, altavoz, lupa, robot, libro, sobre, musica, carpeta, mundo).
- `ventana`: la pantalla (`titulo`, `numero` del paso y `piezas`).
- `avisos`: `carteles` con lo que puede salir mal. Obligatorio.
- `final`: `titulo` y 3 `pasos`, para guardarlo.

Piezas: `etiquetas`, `boton` (`pulsa: true` saca el dedo), `campo` (texto que se escribe), `iconos` (`de` → `a`), `lista`, `terminal`, `barra`, `opcion` (desplegable), `audio`, `charla`, `fregar`, `retrato` (foto a la que se le va el fondo), `movil`, `compara` (barras) y `texto`. Cada una aparece con la palabra `en` de esa frase (`mas`: segundos de ajuste).

Ver un guion sin voz: montar.py con `--ver 1,2,3 hoja.jpg`. Si no caben las piezas, lo dice.
