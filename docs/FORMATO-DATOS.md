# Formato de los datos de TokenTapas (contrato web ↔ agentes)

La web **solo lee** la carpeta `data/`. Los agentes (los hace Kilo) **solo escriben** en `data/`.
Si un archivo no cumple este formato, la web no se publica (el build falla): el Revisor debe validarlo antes.

## Reglas de oro
1. **Nunca inventar datos.** Si no se ha podido comprobar algo, se deja `null` o la lista vacía. La web muestra «comprobando…».
2. **Todo dato lleva fecha y fuente** (`actualizado` = `AAAA-MM-DD`, `fuente` = URL oficial).
3. Precios **tal cual los publica la compañía** (decisión de Sergio, 30 nov 2026): la cifra al mes en `precio_mes` (número con punto decimal, `19.99`; `0` = gratis) y su moneda en `moneda` (código de 3 letras: `"USD"`, `"EUR"`…). **Nunca convertir de moneda ni sumar impuestos.** `impuestos_incluidos`: `true` o `false` según diga su web; `null` si no lo dice. La web añade siempre la nota «Los impuestos dependen de tu país».
4. Textos en castellano, lenguaje sencillo, sin jerga.
5. No tocar `slug` ni `orden` (los decide Sergio).

## 1. `data/ias/<slug>.json` — una por cada una de las 10 IAs
```json
{
  "slug": "claude",
  "nombre": "Claude",
  "empresa": "Anthropic",
  "web": "https://claude.ai",
  "orden": 2,
  "descripcion": "Frase corta y sencilla de qué es.",
  "verificado": true,
  "precios": {
    "actualizado": "2026-12-01",
    "fuente": "https://… (página oficial de precios)",
    "planes": [
      { "nombre": "Gratis", "precio_mes": 0, "moneda": "USD", "impuestos_incluidos": null },
      { "nombre": "Pro", "precio_mes": 20, "moneda": "USD", "impuestos_incluidos": false, "nota": "Pagando el año entero: 17 $/mes" }
    ]
  },
  "plan_gratis": {
    "actualizado": "2026-12-01", "fuente": "https://…",
    "resumen": "Qué puedes hacer gratis, en una o dos frases.",
    "limites": ["Límite 1 en lenguaje sencillo", "Límite 2"]
  },
  "ofertas": [
    { "titulo": "2 meses a mitad de precio", "detalle": "Solo nuevos usuarios.", "hasta": "2026-12-31",
      "enlace": "https://…", "afiliado": false }
  ],
  "privacidad": {
    "actualizado": "2026-12-01", "fuente": "https://… (política de privacidad oficial)",
    "resumen": "Qué hace con tus conversaciones, en una o dos frases.",
    "puntos": ["¿Entrena con tus chats? …", "¿Se puede desactivar? …"]
  },
  "especialidades": {
    "actualizado": "2026-12-01", "fuente": "https://… (página oficial donde la compañía cuenta para qué sirve)",
    "cita": "(solo en la bandeja; frase literal de la página)",
    "puntos": ["Escribir y corregir textos largos", "Programar"]
  },
  "historico_precios": [
    { "fecha": "2026-12-15", "plan": "Pro", "moneda": "USD", "antes": 20, "despues": 22 }
  ]
}
```
- `especialidades` (opcional; decisión de Sergio, 30 nov 2026): **para qué destaca cada IA según su propia compañía**, nunca opinión propia ni rankings de terceros. **3 puntos** cortos, en lenguaje sencillo (decisión de Sergio, 30 nov 2026). Si la web oficial no da para 3, se ponen solo los que se puedan comprobar; nunca se rellena inventando. Lo busca el Explorador con cita literal y lo comprueba el Verificador; `cita` solo va en la bandeja, no en `data/`. La web lo muestra como «Para qué destaca, según su web». Si no se ha comprobado, el campo no se pone.
- `antes_se_llamaba` (opcional; decisión de Sergio, 30 nov 2026): si la IA cambia de nombre **en su web oficial**, `nombre` pasa a ser el nuevo y aquí va el anterior (ej.: `"nombre": "Mistral Vibe"`, `"antes_se_llamaba": "Le Chat"`). Lo mismo con `empresa` si cambia de dueño (ej.: xAI → SpaceX). **Nunca se cambia el `slug`** (la dirección de la ficha se mantiene). La web muestra «Antes se llamaba…». Los agentes deben **conservar** este campo y cualquier otro que no conozcan al reescribir la ficha.
- `historico_precios`: el Archivista **añade** una línea cada vez que cambia un precio. Nunca se borra.
- `ofertas`: las caducadas (`hasta` < hoy) se quitan.
- `afiliado: true` solo si el enlace es de un programa de afiliados (la web lo marca como tal).

## 2. `data/novedades/AAAA-MM-DD-titulo-corto.md` — un archivo por novedad
```markdown
---
titulo: "Gemini baja el precio de su plan Plus"
fecha: "2026-12-02"
resumen: "Una o dos frases que se ven en la portada."
ia: "gemini"            # opcional: slug de una de las 10 IAs
tipo: "baja-precio"     # obligatorio: uno de los 9 tipos de abajo
fuentes: ["https://…"]  # obligatorio: al menos una fuente oficial
---
Texto de la novedad (3-6 párrafos cortos, explicado fácil, con tus propias palabras: nunca copiar la noticia).
```
- `tipo` (decisión de Sergio, 30 nov 2026) decide la ilustración de bar de la novedad. Solo puede ser uno de estos 9:
  `sube-precio` (sube de precio), `baja-precio` (baja de precio), `cambio-planes` (sale o desaparece un plan), `oferta` (descuento o prueba gratis), `gratis` (cambia lo que dan gratis), `funcion-nueva` (la IA hace algo nuevo), `modelo-nuevo` (sale una versión nueva de la IA), `privacidad` (cambia qué hacen con tus conversaciones), `otra` (lo que no encaje).
- La imagen de cada novedad la genera la web (ilustración del tipo + título y nombre de la IA con letra de pizarra). El Redactor **no** pone imágenes.
- Fuentes del Redactor (decisión de Sergio, 30 nov 2026): cambios que detectan los robots, blogs y páginas de novedades oficiales de las 10 compañías y su GitHub oficial. Nada de prensa ni repos de terceros. **Máximo 3 novedades al día.**
- Mientras no existan el Revisor y el Publicador, el Redactor **no escribe en `data/novedades/`**: deja cada novedad, con este mismo formato, en `agentes/borradores/novedades/`.

## 3. `data/tematicas.json` — IAs por temática
Lista de las 8 temáticas. Los agentes solo rellenan `herramientas` (el Despensero) y el Publicador escribe el archivo si la web compila:
```json
[
  {
    "slug": "musica",
    "nombre": "Música",
    "emoji": "🎵",
    "herramientas": [
      {
        "nombre": "Suno",
        "url": "https://suno.com",
        "frase": "Crea canciones con letra y voz a partir de una descripción.",
        "precio": "gratis con límites",
        "fuente_precio": "https://suno.com/pricing",
        "cita": "The Free plan includes 50 credits per month",
        "alta": "2026-12-05",
        "comprobado": "2026-12-05"
      }
    ]
  }
]
```
- `precio` solo puede ser: `"gratis"`, `"gratis con límites"` o `"de pago"`.
- `frase`: una sola frase en castellano sencillo, de 20 palabras como mucho, con palabras propias. Sin cifras de precio y sin nombrar países, regiones ni ciudades.
- `fuente_precio`: página oficial de precios de la propia herramienta (mismo sitio que `url`).
- `cita`: 4-25 palabras literales de `fuente_precio` que demuestren la etiqueta. Sin puntos suspensivos.
- `alta`: fecha `AAAA-MM-DD` del día en que entró. `comprobado`: última comprobación. Los dos los pone el código, nunca la IA.
- **Regla de exclusividad (Sergio, 4 dic 2026):** solo entran herramientas pensadas exclusivamente para esa temática. No entran chats generales, las 10 IAs de la carta ni suites que hacen de todo. Si hay duda, no entra: se deja como propuesta en `control/`.
- **Máximo 3 altas al día.** No se repite una herramienta por su dominio oficial.
- Las herramientas con más de 30 días sin `comprobado` se revisan por turnos. Una baja solo se acepta tras **dos comprobaciones seguidas** en las que la web ya no existe (dos fechas distintas), y el Revisor lo comprueba.
- **Nunca** se añaden temáticas nuevas ni se cambia `slug`, `nombre` o `emoji` sin permiso de Sergio.
- El flujo es: Despensero → `agentes/borradores/tematicas.json` (+ `tematicas-detalle.json`) → Revisor → `agentes/revisor/estado/tematicas.json` → Publicador → `data/tematicas.json`.

## 4. `data/tapa-del-dia.json` — La tapa del día (portada)
Una sola cosa al día, **novedosa e interesante**: una IA nueva que sorprende, un uso curioso, una función recién salida que merece la pena probar… No vale repetir una ya servida (guardar las anteriores en `data/tapas-servidas.json` para no repetir), ni algo de relleno o un simple cambio de precio.
```json
{
  "fecha": "2026-12-02",
  "titulo": "Título corto y con gancho",
  "texto": "Dos o tres frases, en lenguaje sencillo y con tus propias palabras: qué es y por qué te puede interesar.",
  "enlace": "https://… (dónde probarlo; null si no hay)",
  "fuentes": ["https://… (al menos una)"]
}
```
Si un día no hay nada que de verdad lo merezca, se deja la del día anterior. Si el archivo no existe, la sección no aparece.

## 5. `data/tareas.json` — las 18 tareas de «¿Qué IA uso para…?»
La lista canónica vive en `agentes/tareas.json`; el Verificador la copia a `data/tareas.json`.
```json
{
  "version": 1,
  "actualizado": "2026-12-01",
  "tareas": [
    {
      "slug": "programar",
      "titulo": "Programar",
      "descripcion": "Escribir, revisar y arreglar código en cualquier lenguaje.",
      "lmarena": ["text:coding", "text:industry_software_and_it_services"],
      "epoch": ["swe_bench_verified", "aider_polyglot_external"],
      "aviso": null
    }
  ]
}
```
- `slug`: nombre fijo de la página. `titulo` y `descripcion`: en castellano sencillo.
- `lmarena`: claves `conjunto:categoría` del dataset de LMArena. La web no necesita interpretarlas, solo mostrarlas si quiere.
- `epoch`: benchmarks de apoyo (mates, ciencia y programación). Puede faltar.
- `aviso`: texto fijo obligatorio en `papeles-y-tramites` y `temas-de-salud`; `null` en las demás.

## 6. `data/lmarena.json` — rankings públicos de LMArena
```json
{
  "fuente": "LMArena",
  "url": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
  "licencia": "CC BY 4.0",
  "atribucion": "LMArena (lmarena-ai/leaderboard-dataset), CC BY 4.0",
  "fecha_datos": "2026-11-22",
  "categorias": {
    "text:overall": {
      "conjunto": "text",
      "categoria": "overall",
      "fecha_datos": "2026-11-22",
      "filas": [
        { "posicion": 1, "modelo": "Gemini 4 Carbon (High)", "organizacion": "google",
          "puntuacion": 1538.87, "intervalo": { "inferior": 1529.32, "superior": 1548.43 },
          "votos": 4255, "fecha": "2026-11-22" }
      ]
    }
  }
}
```
- Solo se publica si el Verificador comprueba que la licencia sigue siendo **CC BY 4.0** y que las cifras coinciden con una descarga nueva.
- La descarga es directa: un Parquet `latest` por conjunto (`https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/resolve/main/<conjunto>/latest-00000-of-00001.parquet`), sin `datasets-server`. El agente filtra las categorías en el código.
- Si el último `data/lmarena.json` bueno tiene más de 14 días, el Verificador deja un aviso de nivel «ojo» en `control/agentes.json` (tipo `datos`).
- `posicion` es el puesto dentro de esa categoría; `puntuacion`, la nota (rating) de LMArena. Nunca los escribe una IA.

## 7. `data/epoch.json` — benchmarks de Epoch AI
```json
{
  "fuente": "Epoch AI", "url": "https://epoch.ai/data", "licencia": "CC BY 4.0",
  "atribucion": "Epoch AI (epoch.ai/data), CC BY 4.0", "fecha_datos": "2026-11-27",
  "benchmarks": {
    "swe_bench_verified": {
      "nombre": "SWE-bench Verified", "archivo": "swe_bench_verified.csv",
      "tarea": "programar", "licencia": "CC BY 4.0",
      "resultados": [{ "modelo": "glm-5.2_max", "organizacion": "Z.ai", "puntuacion": 0.787, "fecha": "2026-06-16" }]
    }
  }
}
```
- Solo benchmarks publicados por Epoch AI en `benchmark_data.zip` cuya licencia sea **CC BY 4.0**. Si el README de Epoch deja de citar esa licencia, no se publica nada de Epoch.
- `puntuacion` va en tanto por uno (0-1), tal como la da Epoch.

## 8. `data/openrouter.json` — las más usadas
```json
{
  "fuente": "OpenRouter", "url": "https://openrouter.ai/rankings", "licencia": "CC BY 4.0",
  "fecha": "2026-11-30",
  "cita": "Source: OpenRouter (openrouter.ai/rankings), as of 2026-12-01T02:00:00.000Z. Licensed under CC BY 4.0.",
  "modelos": [{ "posicion": 1, "modelo": "xiaomi/mimo-v2.6-flash", "proveedor": "xiaomi", "tokens": 7174077994 }]
}
```
- La cita es obligatoria al mostrar estos datos. Se usa la fecha de `meta.as_of` de la respuesta.
- Endpoint oficial de la Data API: `https://openrouter.ai/api/v1/datasets/rankings-daily` (documentación: `https://openrouter.ai/docs/cookbook/administration/data-api`). Si no existe el secreto `OPENROUTER_API_KEY` o la clave no es válida, la fuente se salta y no se borra lo anterior.

## 9. `data/modelsdev.json` — qué sabe hacer cada modelo
```json
{
  "fuente": "models.dev", "url": "https://models.dev/api.json", "licencia": "MIT",
  "indice": { "gpt 5 1": "openai/gpt-5.1" },
  "modelos": {
    "openai/gpt-5.1": {
      "id": "openai/gpt-5.1", "nombre": "GPT-5.1", "proveedor": "openai",
      "lee_imagenes": true, "lee_archivos": true, "lee_audio": false, "lee_video": false,
      "razona": true, "herramientas": true, "memoria_contexto": 400000,
      "fecha_lanzamiento": "2025-11-12"
    }
  }
}
```
- `indice` traduce el nombre normalizado del modelo en LMArena al id de models.dev. Se usa para rellenar `id_modelsdev` en Pagando y Gratis.
- Se guardan las capacidades de todos los modelos que salen en Pagando y Gratis, más el mejor de cada compañía. Si cambia la licencia MIT, no se publica.

## 10. Modelos por plan en `data/ias/<slug>.json`
Campo nuevo, sin borrar los campos antiguos de precios:
```json
{
  "modelos": {
    "gratis": [
      { "nombre": "GPT-5.6 Luna", "id_lmarena": "GPT-5.6 Luna", "id_modelsdev": "openai/gpt-5.6-luna",
        "fuente": "https://openai.com/news/rss.xml", "nota": "GPT-5.6 Luna is now the default for free users.",
        "fecha": "2026-12-01" }
    ],
    "pago": [
      { "nombre": "GPT-6 Astra (Max)", "id_lmarena": "GPT-6 Astra (Max)", "id_modelsdev": "openai/gpt-6-astra",
        "fuente": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
        "nota": "con el plan de pago normalmente tienes su mejor modelo", "fecha": "2026-11-30" }
    ]
  },
  "precios_url": "https://openai.com/chatgpt/pricing/"
}
```
- **Gratis** sale de `data/modelos-gratis.json`. Si una app no está allí, queda «por confirmar» y no entra en la columna Gratis.
- **Pagando** es el mejor modelo actual de la compañía en LMArena (por organización del modelo). El texto fijo es «con el plan de pago normalmente tienes su mejor modelo».
- Copilot queda «por confirmar» en Pagando (Microsoft mezcla modelos). Meta AI se escribe a mano.
- El RSS es solo un extra: si un anuncio **más nuevo** que la fecha guardada dice claro qué modelo usa el plan gratis, actualiza `data/modelos-gratis.json`. Nunca se acepta un anuncio más antiguo.
- Cada elemento tiene `nombre`, `id_lmarena`, `id_modelsdev`, `fuente`, `nota` corta y `fecha`.
- Si un modelo no se puede emparejar con LMArena o models.dev, su id queda en `null` y se avisa; nunca se inventa.
- `precios_url` es el enlace oficial a los precios. Se escribe una vez y **no se visita**.

## 10 bis. `data/modelos-gratis.json` — lo mantiene Claude
```json
{
  "version": 1,
  "actualizado": "2026-12-01",
  "nota": "Lo mantiene Claude. Cada app: nombre, id_lmarena, fuente, nota corta y fecha.",
  "apps": {
    "chatgpt": {
      "nombre": "GPT-5.6 Luna",
      "id_lmarena": "GPT-5.6 Luna",
      "fuente": "https://openai.com/news/rss.xml",
      "nota": "Anuncio oficial del 1 dic: es el modelo del plan gratis.",
      "fecha": "2026-12-01"
    }
  }
}
```
- Una entrada por app. Si falta una app, su plan gratis queda «por confirmar».
- El Verificador comprueba que cada `id_lmarena` existe en LMArena; si no, deja aviso y no se usa para las notas.
- El Verificador solo lo modifica cuando un anuncio del RSS es **más nuevo** que la fecha guardada.

## 11. `data/resultados/<tarea>.json` — Gratis / Pagando
```json
{
  "tarea": "programar", "titulo": "Programar", "fecha": "2026-12-01",
  "fecha_datos": "2026-11-22", "fuente_ranking": "lmarena",
  "fuentes": [{ "nombre": "LMArena", "url": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
    "licencia": "CC BY 4.0", "fecha_datos": "2026-11-22" }],
  "gratis": [
    { "slug": "chatgpt", "nombre": "ChatGPT", "modelo": "GPT-5.6 Luna", "posicion": 3,
      "nota": 1542.78, "votos": 4152, "categoria": "text:coding", "fecha_datos": "2026-11-22",
      "licencia": "CC BY 4.0", "fuente": "https://…", "nota_plan": "…", "cita": "…" }
  ],
  "pagando": [
    { "slug": "chatgpt", "nombre": "ChatGPT", "modelo": "GPT-6 Astra (Max)", "posicion": 6,
      "nota": 1500.12, "categoria": "text:coding",
      "nota_plan": "con el plan de pago normalmente tienes su mejor modelo" }
  ],
  "apoyo_epoch": [],
  "aviso": null
}
```
- Lo calcula **código, sin IA**: en **Gratis** usa el modelo confirmado de `data/modelos-gratis.json`; en **Pagando** toma el mejor modelo actual de la compañía en LMArena para las categorías de esa tarea. Copilot queda fuera de Pagando y Meta AI va a mano.
- `nota` = puntuación de LMArena; `posicion` = puesto en esa categoría. Ordenado por puesto y luego por nota.
- Si una columna no tiene apps confirmadas, va vacía. Nunca se rellena con estimaciones.
- `fecha_datos` = fecha real de los datos de ranking (no la del día en que se ejecuta el agente). La web la usa para la pegatina «Datos del…».
- `fuente_ranking` = `"lmarena"` normalmente. Si para esa tarea no hay **ningún** dato de LMArena (ni de hoy ni de los últimos días), y la tarea tiene benchmarks en `tarea.epoch`, se ordena con Epoch AI y se pone `"epoch"`. En ese caso `fuentes` solo lleva Epoch AI, `nota` va en tanto por uno (0-1) y `categoria` es el id del benchmark de Epoch.
- Respaldo Epoch AI (solo mates, ciencia y programación, y solo si LMArena está vacía): «Pagando» = mejor modelo de cada compañía en los benchmarks de `tarea.epoch`; «Gratis» solo si el modelo de `data/modelos-gratis.json` tiene nota en esos benchmarks. Las posiciones y notas las calcula el código, nunca la IA. La relación app ↔ organización de Epoch está en `agentes/equivalencias.json` (`epoch_orgs`).
- Si no hay datos nuevos y el archivo anterior tenía datos, el agente **no lo machaca** con columnas vacías: conserva el anterior y lo marca con `"preservado": true`.

## 12. `data/resultados/portada.json` — resumen de portada
```json
{
  "fecha": "2026-12-01", "fecha_datos": "2026-11-22", "fuente_ranking": "lmarena",
  "tarea": "programar", "titulo": "Programar",
  "descripcion": "Escribir, revisar y arreglar código.",
  "gratis": [{ "slug": "chatgpt", "nombre": "ChatGPT", "modelo": "…", "posicion": 3, "nota": 1542.78 }],
  "pagando": [],
  "mas_usadas": { "fuente": "OpenRouter", "cita": "Source: …", "modelos": [] },
  "fuentes": []
}
```
- La tarea destacada rota cada día entre las que tienen resultados.
- `fecha_datos` y `fuente_ranking` vienen de la tarea destacada (así la portada puede enseñar la fecha real y decir si el ranking es de LMArena o de Epoch AI).
- `data/resultados/indice.json` lista las 18 tareas y cuántas apps tiene cada columna; cada fila lleva también `fecha_datos` y `fuente_ranking`.

## 13. `data/guias/<tarea>.json` — una guía por tarea
```json
{
  "tarea": "programar", "titulo": "¿Qué IA uso para programar?",
  "fecha": "2026-12-01", "actualizado": "2026-12-01", "fuente_ranking": "lmarena", "firma": "…",
  "aviso": null,
  "resumen": "Para programar, la mejor opción gratis es …",
  "gratis": [{ "slug": "chatgpt", "nombre": "ChatGPT", "modelo": "…", "posicion": 3, "nota": 1542.78 }],
  "pagando": [],
  "que_sabe_hacer": { "chatgpt": ["Lee archivos y PDFs", "Razona paso a paso"] },
  "por_que": ["ChatGPT está en el puesto 3 con …", "Los datos son del 2026-11-22."],
  "fuentes": [{ "nombre": "LMArena", "licencia": "CC BY 4.0", "fecha_datos": "2026-11-22", "url": "…" }]
}
```
- Plantilla fija, frases cortas y sin jerga. **Los números, posiciones y fechas los inserta el código** desde `data/resultados/`.
- Si `fuente_ranking` es `"epoch"`, el texto dice «según los exámenes de Epoch AI» (no «según los votos de LMArena»).
- Si no hay ningún número de LMArena, el «por qué» dice: «Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.».
- Se regenera solo cuando cambian los resultados (`firma`). Pasa por el Revisor y el Publicador antes de llegar a `data/guias/`.
- `aviso` es obligatorio para `papeles-y-tramites` (no sustituye a un abogado) y `temas-de-salud` (no sustituye al médico).

## 14. `data/historico/tareas/<tarea>.json` — historial por tarea
```json
[
  {
    "fecha": "2026-12-01",
    "tarea": "programar",
    "apps": {
      "chatgpt": {
        "gratis": { "posicion": 3, "nota": 1542.78, "modelo": "GPT-5.6 Luna" },
        "pagando": { "posicion": 2, "nota": 1550.1, "modelo": "GPT-6 Sol" }
      }
    }
  }
]
```
- Array por fecha, **solo cuando cambia algo**. Lo escribe el Archivista.
- El histórico antiguo de precios (`data/historico/<slug>.json`) se deja como está y ya no se actualiza.

## 15. `data/trucos-gente.json` — «Trucos de la gente»
Un array con los trucos publicados, del más nuevo al más viejo. Máximo 30 a la vez. Fuente: **prompts.chat** (`f/awesome-chatgpt-prompts`), prompts en **dominio público (CC0 1.0 Universal)**.
```json
[
  {
    "fecha": "2026-12-05",
    "titulo": "Escribe un correo difícil sin ponerte nervioso",
    "para_que": "Sirve para pedir algo incómodo por escrito sin sonar brusco.",
    "prompt": "Actúa como un compañero de trabajo...",
    "como_usarlo": "Copia el prompt, cambia lo que va entre corchetes y pégalo en tu IA.",
    "autor": null,
    "nombre_original": "Write a letter",
    "url_original": "https://github.com/f/awesome-chatgpt-prompts/blob/main/prompts.csv",
    "licencia": "dominio público (CC0 1.0 Universal)"
  }
]
```
- `titulo`: 10-100 caracteres. `para_que`: una frase de 4-30 palabras. `como_usarlo`: 5-45 palabras.
- `prompt`: la traducción al castellano del prompt original, sin cambiar lo que hace. Puede llevar huecos entre corchetes.
- `autor`: nombre si el original lo trae; si no, `null`.
- `nombre_original`: el nombre del prompt original en el repositorio (`act`), para poder citarlo.
- `url_original`: el archivo `prompts.csv` del repositorio (todos los prompts están ahí).
- `licencia`: siempre `"dominio público (CC0 1.0 Universal)"`.
- Cada pasada se vuelve a comprobar en el README del repositorio que los prompts siguen siendo CC0. Si cambia o no se puede leer, **no se publica nada** y se avisa.
- Se descartan los prompts técnicos o de programadores, los de médico, abogado o asesor financiero, los que imitan a personas reales, el contenido sexual o violento, los que buscan saltarse normas y los que no se entienden fuera de su contexto.
- Flujo: Redactor → `agentes/borradores/trucos-gente/propuesta.json` → Revisor → `agentes/revisor/estado/trucos-gente.json` → Publicador → `data/trucos-gente.json`.
- Los usados se guardan en `agentes/redactor/estado/trucos-gente-usados.json` para no repetir.

## Cómo se publica
Los agentes hacen commit de `data/` en GitHub → Cloudflare Pages reconstruye la web sola (`npm run build`, carpeta `dist`).

