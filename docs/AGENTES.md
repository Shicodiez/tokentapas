# Agentes y horarios

## Pasada diaria (Madrid)
- **06:10** — Explorador → Verificador → Cadena (Archivista → Redactor → Revisor → Publicador → Guionista → Traductor → Vigilante). Respaldo a las **07:10**.
- **07:40** — Despensero. Respaldo a las **08:40**.
- Los horarios `schedule` de GitHub se mantienen como respaldo del respaldo.

## El Guionista (miércoles; reintenta jueves y viernes)
- Escribe como mucho **una guía a fondo por semana** para `/guias/`. Si ya hay una publicada en los últimos 6 días, no hace nada.
- Objetivo: `agentes/guionista/temas.json` (el primero con `estado: "pendiente"`). Claude añade temas; el agente solo cambia su estado (`pendiente` → `publicada` o `descartado`).
- Antes de empezar compila la web con `SIN_IMAGENES=1` y monta el **dossier** solo con:
  - las páginas propias del tema (`dossier`, leyendo `dist/<ruta>/index.html`; si lleva `#id`, solo ese elemento) y sus enlaces oficiales;
  - las páginas de `ayuda_google` (solo `support.google.com`, por `agentes/comun/red.mjs`).
  No abre webs de otras compañías ni usa lo que «sepa» la IA. Lo que el dossier diga «por confirmar» no se afirma.
- Si el dossier no da para una guía honrada, el tema pasa a `descartado` con su motivo y se prueba el siguiente (máximo 3 temas por pasada).
- Escribe el JSON de `docs/FORMATO-DATOS.md` («Guías a fondo»): entre 650 y 950 palabras, `publicado` = hoy, `comprobado` = la fecha más antigua que traen las páginas del dossier (nunca hoy por defecto), `titulo_google` con las búsquedas reales, bloque `especial: "puestos"` si el tema lo pide (sin nombres de modelo ni puestos en el texto) y `fuentes` solo con enlaces oficiales que estén en el dossier. Devuelve aparte un `respaldo`: cada afirmación sobre una IA con una cita literal del dossier; se guarda en `agentes/registro/guionista-respaldo-<slug>.json`, nunca dentro de la guía.
- Controles, en este orden; si algo falla, corrige lo escrito con los motivos (4 intentos en total) y, si sigue fallando, no se publica y se avisa:
  1. `agentes/comun/guia-fondo-validacion.mjs`: largo, pago, lugares, muletillas, enlaces internos; además cifras y rutas de menú (`Menú → Opción`) que salgan del dossier, citas literales del respaldo y nada de puestos ni nombres de modelos.
  2. Parecido máximo de 0,4 con cualquier guía, clase, ficha o truco nuestro (`parecidoCon`) y ninguna secuencia copiada: 8 palabras de la ayuda de Google o 14 de nuestras páginas.
  3. El filtro de piezas peligrosas del punto 1.
  4. Segunda opinión con el encargo contrario: puede tumbar la guía, nunca aprobarla sola.
  5. `npm run build` sin errores con la guía puesta y `dist/guias/<slug>/index.html`; si no, se retira la guía.
- Al publicar: `estado: "publicada"` y la fecha en el tema, fila `guionista` en `control/agentes.json`, registro en `agentes/registro/guionista.json` y el respaldo en `agentes/registro/guionista-respaldo-<slug>.json`.
- Workflow propio `guionista.yml` (`workflow_call` y `workflow_dispatch`), freno `agentes/PARADA`. En la Cadena va después del Publicador y antes del Traductor; su fallo no para ni la Cadena ni el Vigilante.
- Si un tema falla sus 4 intentos, se le suma 1 en `fallos` y pasa detrás de los que aún no se han probado: no puede atascar la cola.
- El agente recibe una guía escrita por Claude (`que-es-qwen`) como modelo de forma y tono, nunca como fuente de datos.

## El despertador de Cloudflare
GitHub a veces no lanza sus ejecuciones programadas. Para no depender de eso, Sergio tiene un Worker de Cloudflare («despertador», código en `despertador/despertador.js`, fuera del repositorio) que llama a la API de GitHub y arranca los workflows con `workflow_dispatch`:

```json
{ "ref": "main", "inputs": { "origen": "despertador" } }
```

- Explorador: 06:10 y 07:10.
- Despensero: 07:40 y 08:40.
- Redes (salida del vídeo del día): 09:01, 15:01 y 21:01. `redes.yml` mira la cola y solo sale si ya es la hora del día (`agentes/redes/horario.json`); si a su hora no sale, sale en la siguiente (desde 18 dic 2026).

Una ejecución con `origen = "despertador"` se trata **exactamente igual que una pasada de `schedule`**: respeta la hora, no repite la pasada del día y deja las marcas con `modo: "programado"`. Un lanzamiento manual de verdad (botón «Run workflow», `origen` vacío) sigue funcionando como siempre.

El campo `origen` **no se toca a mano**: es solo para el despertador. En el repositorio no hay ninguna clave; el token de GitHub vive como secreto en Cloudflare.

## El Analista (lunes)
- **08:10** — Analista: lee las visitas de Cloudflare, revisa el SEO, junta las tendencias de IA de la semana y las visitas de Wikipedia, y deja 3-5 propuestas para Sergio. Solo propone; no cambia nada.
- **Search Console (solo lectura, sin claves):** en `analista.yml` pide `id-token: write` y usa `google-github-actions/auth@v2` con `token_format: access_token`, alcance `https://www.googleapis.com/auth/webmasters.readonly` y `continue-on-error: true`. La cuenta es `analista-search-console@tokentapas-analista.iam.gserviceaccount.com` y la propiedad `sc-domain:tokentapas.com`. **Nunca** se crea una clave JSON.
- `agentes/analista/lib/searchconsole.mjs` consulta con `fetch`, solo lectura: búsquedas, páginas y total por carpeta de idioma (`/en/`, `/pt/`…; sin carpeta, español) de los últimos 28 días con datos (hasta hace 3 días, lo que tarda Google) frente a los 28 anteriores. Antes de guardar quita búsquedas con posibles datos personales (correos, teléfonos, nombres con apellidos) y las que nombren lugares: el repositorio es público.
- Si Search Console responde 401 o 403, el informe sale igual con `search_console: { "estado": "sin-acceso" }`; es un aviso `info`, nunca un fallo.
- **Hoja mensual:** en su primera pasada de cada mes a partir del día 4 (antes Google no tiene cerrado el mes) escribe `control/mensual.json` con el mes anterior completo (visitas y comparación, 10 páginas más vistas, de dónde vienen, clics e impresiones de Google por idioma, 10 páginas y 20 búsquedas con más impresiones, guías publicadas y 3 frases en castellano sencillo). Guarda los 12 últimos meses; lo que no exista va a `null` y la frase lo dice. **No se mide quién vuelve** (pediría aviso de cookies).
- Las búsquedas con impresiones que no contesta ninguna guía, clase ni ficha van en `ideas_guias` (para Claude); el Guionista no las usa directamente.
- El **Despensero** lee cada día el feed RSS oficial de «Tendencias del momento» de Google Trends en 13 países y guarda solo las búsquedas de IA en `agentes/analista/estado/tendencias.json` (máximo 60 días). Ese paso es solo código, sin DeepSeek, y va con `continue-on-error`.
- Fuentes: Google Trends (solo `/trending/rss`), Wikimedia pageviews (CC0) y Search Console (solo lectura). Prohibido `/explore`, `/trends/api`, pytrends y los servicios de pago.

## Secciones nuevas (sin workflows nuevos)
- **Trucos de la gente:** el Revisor ya no rechaza la propuesta del día por encontrarse a sí misma; los usados quedan como `publicado` o `rechazado`. Como mucho 1 de cada 3 trucos publicados puede ser de imagen; el resto son tareas de texto.
- **Lo que monta la gente:** va dentro del Redactor, el Revisor y el Publicador que ya corren en la Cadena. Coge «Show HN» de IA de los últimos 14 días con 20 puntos o más, escribe la ficha y la publica en `data/montajes.json` (máximo 1 al día y 30 a la vez). Se puede saltar con `--sin-montajes`.
- **Complementos:** también dentro de la Cadena. Busca extensiones y programas pequeños en GitHub con licencia libre, 200 estrellas o más y cambios recientes; publica en `data/complementos.json` (máximo 1 al día y 40 a la vez) y repasa cada 30 días los que ya están. Se puede saltar con `--sin-complementos`.
- **Vigilante:** avisa con nivel `ojo` si pasan 3 días seguidos sin publicar nada en estas tres secciones.
- **Filtro de piezas peligrosas (16 dic 2026):** `agentes/comun/piezas-peligrosas.mjs` (`motivosPeligrosos`) rechaza lo que anime a ejecutar en el ordenador, la terminal o el navegador órdenes o código que dé la IA sin revisarlos; dar a una IA contraseñas, claves, dinero o control total; saltarse normas o filtros de una IA (jailbreak, «sin restricciones», «escapar») o fingir que no es una IA; o apagar antivirus, permisos o avisos de seguridad. Se aplica en el Redactor (trucos de la casa, trucos de la gente, montajes y complementos) antes de proponer, y en el Revisor antes de aprobar, mirando el texto y también el original en inglés. Programar con IA, un truco avanzado con terminal y pasos oficiales o una herramienta de seguridad que explica riesgos son válidos.
- **Vigilante (bloque 5, 16 dic 2026):**
  - `ojo`: más de 9 días sin guía nueva y con temas pendientes; una guía de `data/guias-fondo/` no pasa `validarGuiaFondo`; una pieza publicada cae en el filtro de piezas peligrosas.
  - `info`: quedan 4 temas o menos; algún `comprobado` de `data/otra-ia.json` o de las guías tiene más de 60 días; se ha publicado una guía; hay hoja mensual nueva; tres días seguidos sin truco.
  - Los avisos no urgentes no se repiten cada día si no han cambiado (`agentes/vigilante/estado/avisos.json`), aunque el mismo día sí; los «ojo» que siguen sin arreglar se cuentan en el resumen y van en `siguen_sin_resolver`. Los `urgente` se repiten siempre. El aviso viejo «LMArena: undefined» se arregló para que diga qué pasa.
- **Novedades antiguas:** workflow manual `rehacer-novedades.yml` (`workflow_dispatch`, con `max` y `solo`), con la clave de GitHub como secreto (`DEEPSEEK_API_KEY`). Usa `agentes/herramientas/rehacer-novedades.mjs`, conserva fecha, dirección, fuentes, `titulo_google` y los bloques «Actualización», y pasa por el Revisor. Si la fuente no da para 220 palabras (o el filtro la deja corta), la pieza se queda como está y se marca `indexar: false` con su `motivo_no_indexar`. No se ejecuta solo: lo lanza Claude.
- **La cocina (solo en el PC):** la copia `cocina\index-bloque5.html` añade el apartado «La hoja del mes» y la tarjeta del Guionista, con el freno y los botones «Vale / No» intactos.

## Redes (16 dic 2026, de Claude)
- `agentes/redes/`: publica cada vídeo **a la vez en todas las redes conectadas** (`activas.json`), con una sola orden y por las API oficiales. Solo código, sin IA ni paquetes. Con código: Bluesky (`tokentapas.bsky.social`), YouTube (`@Tokentapas`), Instagram, Threads, Pinterest y TikTok (`tokentapas`; TikTok a través de Buffer). **Pinterest no está en `activas.json`:** con el acceso «Trial» lo publicado solo lo ve la propia cuenta; se activa cuando den «Standard».
- Qué hacer lo dice `agentes/redes/orden.json`; al subir ese archivo a `main` arranca el workflow `redes.yml`:
  - `{ "accion": "ninguna" }`: nada.
  - `{ "accion": "probar", "red": "youtube" }`: entra y comprueba el permiso. No publica. Sin `red`, prueba todas las activas.
  - `{ "accion": "ensayar", "video": "<id>" }`: lo comprueba todo y deja que Instagram, Threads, Pinterest y TikTok (Buffer) preparen el vídeo. No publica.
  - `{ "accion": "publicar", "video": "<id>" }`: publica ese vídeo de `videos.json`, solo si tiene `"aprobado": true`.
- Antes de publicar en ninguna comprueba que todas están listas. Si una falla a mitad, se repite la misma orden y solo se completa la que falta.
- No repite: mira su registro (`agentes/registro/redes.json`) y lo último publicado en cada cuenta.
- El vídeo (`archivo`) tiene que estar en una dirección de `raw.githubusercontent.com/Shicodiez/tokentapas/`.
- Claves, siempre como secretos de GitHub y puestas por Sergio:
  - Bluesky: `BLUESKY_APP_PASSWORD`, una contraseña de aplicación sin acceso a mensajes directos.
  - YouTube: `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` y `YOUTUBE_REFRESH_TOKEN`, con los permisos `youtube.upload` y `youtube.readonly`. La app de Google tiene que estar «En producción»: en «Prueba» el permiso caduca a los 7 días. También caduca si pasa 6 meses sin usarse.
  - Instagram: `INSTAGRAM_TOKEN`, con los permisos `instagram_basic`, `instagram_content_publish` e `instagram_manage_insights` (visitas, desde el 17 dic). Sale de «API setup with Unified login» (app «TokenTapas Redes», porfolio TokenTapas) y no caduca. Deja de valer si la cuenta cambia de porfolio o se quita la app.
  - Threads: `THREADS_TOKEN` (permisos `threads_basic` y `threads_content_publish`) y `THREADS_APP_SECRET`, por si la clave sale de las que duran 1 hora. El perfil tiene que ser público: si no, el permiso caduca a los 90 días.
  - Pinterest (app «TokenTapas Redes», 1656675): `PINTEREST_APP_SECRET` y, para entrar la primera vez, `PINTEREST_CODE` (el código que sale al autorizar la app; dirección de vuelta `https://tokentapas.com/`). Con eso, `redes-claves.yml` saca y guarda solo `PINTEREST_TOKEN` (publicar, 30 días) y `PINTEREST_REFRESH_TOKEN` (renovar, 60 días). Publica en el tablero «Trucos de IA».
  - TikTok: `BUFFER_API_KEY`, la clave de Buffer (plan sin coste, cuenta tokentapas@gmail.com). TikTok no aprueba apps hechas solo para publicar en la cuenta propia, y sin aprobar todo queda privado; por eso va por Buffer. **Caduca el 16 dic 2027 y se cambia a mano:** clave nueva en `https://publish.buffer.com/settings/api`, guardarla en ese secreto y poner la fecha nueva en `agentes/registro/redes-claves.json` (`claves.tiktok`). El Vigilante avisa 14 días antes. Si Buffer pierde el permiso de TikTok, se vuelve a conectar en Buffer, sin tocar la clave.
  - `REDES_LLAVERO`: permiso de GitHub que solo lee y escribe los secretos de este repositorio. Sirve para guardar las claves renovadas.
- **Renovación:** la clave de Threads dura 60 días y la de Pinterest, 30. `redes-claves.yml` las renueva cada lunes (`agentes/redes/renovar.mjs`) y apunta solo las fechas en `agentes/registro/redes-claves.json`. Si falla o pasan 20 días sin renovar, el Vigilante avisa como urgente. Sigue funcionando con el freno echado, para no perder la clave.
- El publicador respeta el freno `agentes/PARADA`. Pruebas: `node agentes/pruebas/redes.mjs`.
- Está contado en `/como-lo-hacemos/#videos` (17 dic). Si cambia algo (por ejemplo, que los vídeos salgan sin el «Vale» de Sergio), hay que cambiar ese apartado. Las cuentas que se enlazan al pie de la web están en `src/data/redes.ts`: añadir Pinterest cuando se active.

## Medir las redes (de Claude, 17 dic 2026)
`redes-medir.yml` corre cuatro veces al día. `agentes/redes/medir.mjs` lee cada vídeo publicado durante 30 días y `agentes/redes/analisis.mjs` hace las cuentas. Sin IA y solo lectura: no publica ni cambia nada en las redes.
- **Qué se lee:** YouTube (visitas, «me gusta», comentarios), Bluesky (todo menos visitas, que no las da), Instagram («me gusta» y comentarios; las visitas piden el permiso `instagram_manage_insights`), Threads (todo pide `threads_manage_insights`) y TikTok por Buffer (refresca una vez al día; permiso `insightsRead`). Si falta un permiso se apunta en `falta_permiso`, no es un fallo, y empieza a leerse solo cuando la clave lo tenga. Lo que una red no dice queda sin dato, nunca a 0.
- **Archivos:** `agentes/registro/redes-medidas.json` (`"<video>|<red>": [{h, vistas, gusta, comentarios, compartidos…}]`, con `h` = horas desde que salió) y `control/redes.json`, que es lo que pinta La cocina.
- **Cómo se compara:** cada vídeo a las 72 horas de salir, cada red consigo misma (1 = lo normal) y por hora, día, tema, personaje y duración. Un grupo cuenta con 4 vídeos. Antes de dar un ganador se calcula si puede ser suerte: «claro» por debajo de 1 de cada 100, «parece» por debajo de 5 de cada 100.
- **Horas:** `agentes/redes/horario.json` rota 9:00, 15:00 y 21:00 (Madrid), una por día; en 21 días cada hora pasa por los siete días de la semana. Cuando haya una ganadora clara, dejar solo esa. Si GitHub se retrasa, sale en la pasada siguiente y cuenta la hora real.
- En La cocina salen los 16 agentes: los 12 de `control/agentes.json` y cuatro que se leen de sus registros (Vídeos, Redes, Medidor y Comentarios). **Si se añade un agente, hay que ponerlo en la lista `AGENTES` de `cocina/index.html`** y volver a subir La cocina de internet.
- El Vigilante avisa si lleva más de 2 días sin medir o sin poder leer una red. Pruebas: `node agentes/pruebas/redes-medir.mjs`.

## Los vídeos del camarero (de Claude, 17 dic 2026)

`agentes/videos/` hace un vídeo entero dentro de GitHub, sin nadie y sin coste. Lo lanza `videos.yml` al acabar la Cadena los días de `config.json` (todos, desde el 17 dic), al cambiar `orden.json` (`{"accion": "hacer", "cuantos": 1, "truco": "título exacto del tema o null"}`, máximo 3) o a mano.

1. `lib/temas.mjs` junta **todo el material de la web** (Sergio, 17 dic): trucos, comparativas, guías, novedades de menos de 21 días, las 18 tareas de «¿Qué IA uso?», la privacidad de cada ficha, los consejos de la escuela, «Por temática» y «Lo que se cuece». Lo nuevo entra solo; lo que lleva `indexar: false`, no. Va alternando: nunca dos seguidos del mismo material, cada uno con su `peso` en `TIPOS`, y una novedad de menos de 5 días se cuela. Las comparativas nunca dicen quién va primera y los consejos generales no nombran ninguna marca. Si se crea una sección nueva en la web, añadirla ahí. `guion.mjs` reparte personajes, carteles y remate visual sin repetir los de los últimos vídeos, y pide a Gemini (`GEMINI_API_KEY`, cuota sin coste) cuatro guiones por vuelta. `lib/reglas.mjs` tira por código los que no cumplen (largo, tacos, dinero, lugares, otras marcas, chistes repetidos). Otra lectura, con la fuente delante, tira los que digan algo falso y elige el mejor. Si en cuatro vueltas ninguno llega, no hay vídeo. Si el día queda sin vídeo, `videos.yml` lo intenta otra vez a las 8:25 y a las 11:25 (hora UTC): el cupo de Gemini se renueva hacia las 8:00.
   - **Final del vídeo (17 dic):** el camarero invita al test («¿Qué IA te pega?») o a «Pregunta en la barra». Hay cuatro finales en `INVITACIONES` (`lib/reglas.mjs`), cada uno con su frase, su cartel y su enlace para las redes; salen por turnos, sin repetir hasta que han salido los cuatro, y queda apuntado en `invita` (`agentes/registro/videos.json`). Si cambia la dirección de una de esas dos páginas, cambiarla también ahí.
2. `voces.py`: Qwen3-TTS Base 0.6B en el procesador, con las voces sintéticas de `voces/`. Whisper comprueba cada frase (hasta 4 intentos) y da el momento de cada palabra.
3. `escena.py` y `render.py`: planos, subtítulos, cartones, gestos y dibujo, todo por código. Para ver fotogramas sueltos: `python render.py escena.json voz.wav --ver 1,2,3 hoja.jpg`.
4. `revisar.py` (formato, duración, volumen, cabezas dentro del cuadro, subtítulos, la voz oída otra vez sobre el vídeo final) y `ojo.mjs` (Gemini ve el vídeo; solo tumba fallos graves).
5. `index.mjs` lo guarda en la rama `videos` (solo los 12 últimos) y en `agentes/redes/videos.json`.

**Publicar (Sergio, 17 dic): cada vídeo espera su «Vale» en La cocina.** El botón apunta en `control/decisiones.json` `{tipo:"video", id, orden:"vale"|"no"|"esperar", mensaje}`. `redes.yml` mira la cola (`agentes/redes/cola.mjs`) al cambiar ese archivo, al acabar la Cadena y a las horas de `agentes/redes/horario.json`: sale uno al día, a partir de la hora que toque ese día (ver «Medir las redes»), por orden de Vale, en todas las redes; lo que quedó a medias se termina antes. Un «No» hace que el truco se repita con otro guion (a los dos, se deja) y su mensaje llega al guionista. Con 10 vídeos sin mirar, el agente deja de hacer más. La rama `videos` guarda los 12 últimos y los que no han salido. `"publicar_solo": true` en `config.json` se saltaría el Vale: no tocarlo sin el sí de Sergio. Respeta `agentes/PARADA`. Registro: `agentes/registro/videos.json`. Pruebas: `node agentes/pruebas/videos.mjs`.

**Enlace en cada vídeo (Sergio, 17 dic 2026):** todos los textos de redes (`textosRedes` en `lib/reglas.mjs`) llevan debajo «Entero, paso a paso:» con la página de ese vídeo, también Instagram y TikTok (allí no se puede pulsar, pero se ve). Ya no se dice «enlace en el perfil». En Bluesky, si no cabe en 300 letras, se acorta la entradilla, nunca el enlace.

### Series, dudas del público y recopilatorio (Sergio, 17 dic 2026)
- **Series con día fijo** (`series` en `agentes/videos/config.json`, 1 = lunes): lunes, `error` («No le pidas esto a una IA», sale del `cuidado` de cada tarea en `src/data/consejos.ts`; salud y trámites, fuera); miércoles, `cunado` (siempre `cliente-02`, con su propio papel; sale de los consejos de la escuela, primero de los errores, y no cuenta lo que ya se contó); viernes, `duelo` (un asalto por cada tarjeta de las comparativas; pide el voto en los comentarios y nunca dice quién gana). Si a una serie se le acaban los temas, ese día sale lo normal. Es el día en que se HACE el vídeo; sale cuando le toque en la cola.
- **Dudas del público** (`publico`): Sergio las escribe en La cocina y quedan en `control/decisiones.json` como `{tipo:"pregunta", id, pregunta}` (`orden:"quitar"` la retira). `paginaDe` (`lib/temas.mjs`) busca por palabras la página de la web que la contesta, sin IA; si no hay ninguna, no se hace vídeo. Pasan delante de todo, menos el día de una serie. Nunca con @usuarios, enlaces, correos ni teléfonos.
- **Finales propios** (`FINALES` en `lib/reglas.mjs`): el duelo y las dudas no usan el turno del test y la barra.
- **Recopilatorio:** `recopilatorio.yml`, días 2 y 3 de cada mes. Junta de 8 a 10 vídeos ya publicados en los últimos 45 días, los más vistos, en uno apaisado con capítulos (`recopilar.mjs` y `recopilar.py`). Sin Gemini. Se guarda en la rama `recopilatorios` (solo el último) y espera el Vale. Lleva `redes: ["youtube"]` y `largo: true`: sale aparte, sin quitarle el día al vídeo corto, y no cuenta en las comparaciones. Registro: `agentes/registro/recopilatorios.json`.
- **Página del perfil:** `/videos/` enseña los vídeos publicados con su truco (`src/lib/videos.ts`). Por eso el registro de Redes ya no lleva `[CF-Pages-Skip]` cuando sale un vídeo. Es la dirección que va en el perfil de cada red.

## Los comentarios (de Claude, 17 dic 2026). APAGADO hasta el sí de Sergio
`comentarios.yml` (cada dos horas, de 6 a 22 UTC, y al decidir algo en La cocina) ejecuta `agentes/redes/comentarios.mjs`. Se enciende en `agentes/redes/comentarios.json`: `activo` (leer y preparar respuestas) y `gilda` (enlace por privado en Instagram a quien comente GILDA).
- **Sin IA:** `lib/respuestas.mjs` mira de qué va el comentario y elige una frase de la casa; si es una pregunta, pone el enlace de la página que la contesta. Los insultos y la publicidad no llevan borrador. Si alguien habla de hacerse daño, la propuesta es que pida ayuda, sin bromas.
- **Nada sale sin el Vale:** La cocina apunta `{tipo:"comentario", id, orden:"vale"|"no", texto_respuesta}`. La única excepción es GILDA, que responde solo a quien lo pide, una vez por comentario.
- **Privacidad:** el repositorio es público. El texto de los comentarios va cifrado (`lib/sobre.mjs`) a la rama `comentarios`, sin historial, y solo lo abren los navegadores donde Sergio tiene La cocina: cada uno crea su llave y deja la parte pública en `control/llaves-cocina.json`. No se guardan nombres de usuario; en el registro, solo códigos.
- **Permisos que hacen falta:** Bluesky, ninguno nuevo. Instagram: `instagram_manage_comments` y, para GILDA, `instagram_manage_messages` (clave `INSTAGRAM_TOKEN` nueva). Threads: `threads_read_replies` y `threads_manage_replies` (clave `THREADS_TOKEN` nueva). YouTube: `youtube.force-ssl` para contestar (volver a dar el permiso y cambiar `YOUTUBE_REFRESH_TOKEN`). **Cómo (18 dic 2026):** Sergio abre `https://accounts.google.com/o/oauth2/v2/auth?client_id=68277633341-5520us2tnl4rp3uiabn6g1en9irhb9gs.apps.googleusercontent.com&redirect_uri=https://tokentapas.com/&response_type=code&access_type=offline&prompt=consent&scope=https://www.googleapis.com/auth/youtube.upload%20https://www.googleapis.com/auth/youtube.readonly%20https://www.googleapis.com/auth/youtube.force-ssl` con tokentapas@gmail.com, acepta todo y pega el `code=` en el workflow `youtube-permiso.yml`, que comprueba permisos y canal y guarda solo `YOUTUBE_REFRESH_TOKEN` (con `REDES_LLAVERO`). `https://tokentapas.com/` está como dirección de vuelta del cliente `tokentapas-github`. TikTok no se puede: va por Buffer. Lo que falte sale en `falta_permiso`, no como fallo.
- **Encendido el 18 dic 2026:** Sergio aprobó el texto de Privacidad (ya publicado, con GitHub en «Quién más recibe datos») y los permisos; la línea está en `/como-lo-hacemos/#videos`. Falta que Sergio dé los permisos en Meta y YouTube y se cambien las claves; hasta entonces esas redes salen en `falta_permiso`.
- Pruebas: `node agentes/pruebas/comentarios.mjs`.

**Texto propuesto para Privacidad** (apartado 4, después del primer párrafo; y GitHub, Inc. en «Quién más recibe datos»):
> Para contestar los comentarios de nuestros vídeos usamos un programa propio. Los lee, propone una respuesta y una persona decide si se publica. No usa inteligencia artificial. Mientras un comentario está por contestar, guardamos una copia cifrada y sin tu nombre de usuario en GitHub, 14 días como mucho.
> Si comentas la palabra GILDA en un vídeo de Instagram, te mandamos un único mensaje privado automático con el enlace que pides.

## Que las IAs nos citen (17 dic 2026)
`robots.txt` deja pasar a todos. En Cloudflare (AI Crawl Control → Seguridad) ningún robot de los que se ven está bloqueado, y ya han entrado GPTBot, ChatGPT-User, Claude-User y Meta-ExternalAgent. `/llms.txt` es un índice en texto para ellas. **Cuando se pongan anuncios, volver a mirarlo:** Cloudflare bloquea por defecto en los dominios nuevos a los robots de entrenamiento y a los agentes en las páginas con publicidad.
