# Formato de los datos de TokenTapas (contrato web ↔ agentes)

La web **solo lee** la carpeta `data/`. Los agentes (los hace Kilo) **solo escriben** en `data/`.
Si un archivo no cumple este formato, la web no se publica (el build falla): el Revisor debe validarlo antes.

## Reglas de oro
1. **Nunca inventar datos.** Si no se ha podido comprobar algo, se deja `null` o la lista vacía. La web muestra «comprobando…».
2. **Todo dato lleva fecha y fuente** (`actualizado` = `AAAA-MM-DD`, `fuente` = URL oficial).
3. **Sin precios (decisión de Sergio, 18 dic 2026; sustituye a «nada de pago» del 4 dic).** La web SÍ dice qué IAs tienen plan gratis, con sus límites, y si tienen plan de pago, pero nunca cuánto cuesta. Prohibido: cifras de dinero, monedas, precios, «cuánto cuesta», tarifas, ofertas, descuentos, pruebas gratis, enlaces a páginas de precios y nombres de planes de pago (Plus, Pro, Max, Go, Team, Premium, Ultra, Business, SuperGrok…): se dice solo «tiene plan de pago». Todo texto que vaya a la web pasa por el filtro común `agentes/comun/sin-pago.mjs`. Lo que se dice del plan gratis de cada IA sale SOLO de `data/plan-gratis.json` (ver abajo); los textos de las fichas que escriben los agentes siguen sin poder hablar de gratis ni de pago (`agentes/comun/fichas.mjs`).
4. Textos en castellano, lenguaje sencillo. Si hace falta un término técnico, se explica en pocas palabras. Nada se descarta solo por ser técnico o avanzado: se cuenta para todos los niveles y se marca el nivel.
5. No tocar `slug` ni `orden` (los decide Sergio).

## 0. Filtro «sin precios»
`agentes/comun/sin-pago.mjs` detecta precios, dinero, ofertas y nombres de planes de pago en un texto («gratis», «de pago» y los límites ya pasan desde el 18 dic 2026). Lo usan el Redactor, el Revisor, el Despensero, el Publicador y el Vigilante.
- Detecta: cifras con moneda (`20 €`, `20 USD`), símbolos (`€`, `$`, `£`), palabras (`precio`, `cuesta`, `gratis`, `free`, `pago`, `suscripción`, `oferta`, `descuento`…), planes con nombre (`plan Pro`, `planes Plus`, `ChatGPT Plus`) y ofertas.
- No marca falsos positivos como «programa», «problema», «profesional» ni «plan de estudios».
- Si un texto incumple el filtro, el Revisor lo rechaza y el Vigilante avisa con nivel urgente.
- Si una noticia útil viene dentro de un anuncio de planes, se cuenta **solo la función**, sin decir en qué plan está ni cuánto cuesta.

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
  "modelos": {
    "mejor": [
      { "nombre": "Claude Sonnet 5", "id_lmarena": "Claude Sonnet 5", "id_modelsdev": "anthropic/claude-sonnet-5",
        "fuente": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset", "licencia": "CC BY 4.0",
        "fecha": "2026-11-30" }
    ]
  },
  "privacidad": {
    "actualizado": "2026-12-01", "fuente": "https://… (política de privacidad oficial)",
    "resumen": "Qué hace con tus conversaciones, en una o dos frases.",
    "puntos": ["¿Entrena con tus chats? …", "¿Se puede desactivar? …"]
  },
  "especialidades": {
    "actualizado": "2026-12-01", "fuente": "https://… (página oficial donde la compañía cuenta para qué sirve)",
    "puntos": ["Escribir y corregir textos largos", "Programar"]
  }
}
```
- **`modelos.mejor`**: el mejor modelo actual de la compañía según LMArena. Se escribe solo con código (nunca una IA). Cada entrada lleva `nombre`, `id_lmarena`, `id_modelsdev`, `fuente`, `licencia` y `fecha`; sin notas de plan.
- `especialidades` (opcional; decisión de Sergio, 30 nov 2026): **para qué destaca cada IA según su propia compañía**, nunca opinión propia ni rankings de terceros. **3 puntos** cortos, en lenguaje sencillo. Si la web oficial no da para 3, se ponen solo los que se puedan comprobar; nunca se rellena inventando. Lo busca el Explorador con cita literal y lo comprueba el Verificador; `cita` solo va en la bandeja, no en `data/`. Si no se ha comprobado, el campo no se pone.
- `antes_se_llamaba` (opcional; decisión de Sergio, 30 nov 2026): si la IA cambia de nombre **en su web oficial**, `nombre` pasa a ser el nuevo y aquí va el anterior (ej.: `"nombre": "Mistral Vibe"`, `"antes_se_llamaba": "Le Chat"`). Lo mismo con `empresa` si cambia de dueño. **Nunca se cambia el `slug`**. Los agentes deben **conservar** este campo y cualquier otro que no conozcan al reescribir la ficha.

## 2. `data/novedades/AAAA-MM-DD-titulo-corto.md` — un archivo por novedad
```markdown
---
titulo: "Gemini enseña a resumir documentos largos"
fecha: "2026-12-02"
resumen: "Una o dos frases que se ven en la portada."
ia: "gemini"            # opcional: slug de una de las 10 IAs
tipo: "funcion-nueva"   # obligatorio: uno de los 4 tipos de abajo
formato: "reportaje"    # las nuevas piezas en formato reportaje lo llevan
fuentes: ["https://…"]  # obligatorio: al menos una fuente oficial
---
Texto de la novedad (3-6 párrafos cortos, explicado fácil, con tus propias palabras: nunca copiar la noticia).
```
- `tipo` decide la ilustración de bar de la novedad. Solo puede ser uno de estos **4** (decisión de Sergio, 4 dic 2026):
  `funcion-nueva` (la IA hace algo nuevo), `modelo-nuevo` (sale una versión nueva de la IA), `privacidad` (cambia qué hacen con tus conversaciones), `otra` (lo que no encaje).
- Una noticia que solo hable de dinero o de planes se descarta. Si dentro hay una función nueva útil, se cuenta solo la función.
- La imagen de cada novedad la genera la web (ilustración del tipo + título y nombre de la IA con letra de pizarra). El Redactor **no** pone imágenes.
- Fuentes del Redactor: cambios que detectan los robots, blogs y páginas de novedades oficiales de las 10 compañías y su GitHub oficial. Nada de prensa ni repos de terceros. **Máximo 3 novedades al día.**
- Mientras no existan el Revisor y el Publicador, el Redactor **no escribe en `data/novedades/`**: deja cada novedad, con este mismo formato, en `agentes/borradores/novedades/`.
- El texto, el título y el resumen pasan por el filtro «sin pago».
- **Formato reportaje (9 dic 2026).** Las novedades nuevas llevan `formato: "reportaje"` y se escriben como un artículo: una entradilla, 2–4 párrafos de «qué es y qué trae» (aprovechando todo el texto de la fuente, hasta 16.000 caracteres) y estas secciones con títulos exactos: `## Qué cambia para ti`, `## Cómo probarlo`, `## Lo que no se sabe todavía` (opcional), `## Para quién es` y `## Cómo encaja con lo que ya había` (opcional). Objetivo orientativo: 450–800 palabras cuando la fuente dé para ello; si es corta, la pieza sale corta y el filtro de calidad la deja con `indexar: false`. Prohibido alargar con relleno o repitiendo lo mismo.
- **«Cómo encaja» sale solo de nuestros datos.** El código prepara un bloque `CONTEXTO DE TOKENTAPAS` con novedades anteriores de la misma IA, la guía «¿Qué IA uso?» de la tarea y trucos de la casa relacionados. El texto solo puede usar esos datos y sus enlaces internos (`/novedades/…/`, `/que-ia-uso/…/`, `/trucos/…/`). El Revisor rechaza cifras o enlaces de esa sección que no estén en el contexto.
- **Ayuda oficial de Google.** Si la novedad es de Gemini u otro producto de Google, el Redactor puede leer como segunda fuente una página de `support.google.com` (el centro de ayuda ya permitido, respetando robots.txt y sin añadir dominios). Para las demás compañías, no.
- **Rehacer novedades antiguas.** `node agentes/herramientas/rehacer-novedades.mjs [--max=3] [--solo=slug]` reescribe como reportaje las novedades publicadas que no lo son, sin cambiar su fecha ni su slug, releyendo la fuente oficial y pasando por el Revisor y el filtro de calidad. Como mucho 3 intentos al día. Si la fuente ya no está o no da para más, la pieza se deja como está.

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
        "fuente": "https://suno.com",
        "cita": "Suno is an AI music generator that turns your ideas into songs",
        "alta": "2026-12-05",
        "comprobado": "2026-12-05"
      }
    ]
  }
]
```
- **No hay etiqueta de precio.** Se eliminaron `precio` y `fuente_precio`.
- `frase`: una sola frase en castellano sencillo, de 20 palabras como mucho, con palabras propias. Sin cifras, sin dinero, sin planes y sin nombrar países, regiones ni ciudades.
- `fuente`: la web oficial de la propia herramienta (mismo sitio que `url`) o su página de Wikidata si lleva `wikidata`. Es donde se comprueba la cita.
- `cita`: 4-25 palabras **literales** de `fuente` que digan qué hace la herramienta. Sin puntos suspensivos y sin hablar de dinero ni de planes. Si la fuente es Wikidata, la cita no es obligatoria; si es la web oficial, sin cita la herramienta no entra.
- `alta`: fecha `AAAA-MM-DD` del día en que entró. `comprobado`: última comprobación. Los dos los pone el código, nunca la IA.
- `wikidata` (opcional): identificador `Q…` de la ficha de Wikidata. Se añade sin tocar `frase`, `fuente` ni `cita` si ya eran válidas. Si `fuente` es la página de Wikidata, no hace falta `cita`; si `fuente` es la web oficial, se mantiene la cita.
- `revisado_a_mano` (opcional; 10 dic 2026): fecha `AAAA-MM-DD` de la última revisión manual de Claude. Si está, el Despensero **no propone** cambiar `nombre`, `frase`, `cita`, `fuente` ni `url`: como mucho pone al día `comprobado`. El Revisor rechaza un cambio que borre una `cita` que ya estaba o que sustituya una fuente oficial válida por Wikidata (pasar a Wikidata solo añade `wikidata`). Está puesto en Runway, Pika, Gamma, Napkin AI, Elicit y Gemini Notebook con fecha `2026-12-09`.
- **Regla de exclusividad (Sergio, 4 dic 2026):** solo entran herramientas pensadas exclusivamente para esa temática. No entran chats generales, las 10 IAs de la carta ni suites que hacen de todo. Si hay duda, no entra: se deja como propuesta en `control/`.
- **Máximo 3 altas al día.** No se repite una herramienta por su dominio oficial.
- Las herramientas con más de 30 días sin `comprobado` se revisan por turnos. Una baja solo se acepta tras **dos comprobaciones seguidas** en las que la web ya no existe (dos fechas distintas), y el Revisor lo comprueba.
- **Nunca** se añaden temáticas nuevas ni se cambia `slug`, `nombre` o `emoji` sin permiso de Sergio.
- El flujo es: Despensero → `agentes/borradores/tematicas.json` (+ `tematicas-detalle.json`) → Revisor → `agentes/revisor/estado/tematicas.json` → Publicador → `data/tematicas.json`. Desde el 10 dic 2026 el Revisor da un veredicto por herramienta (alta, baja, cambio o puesta al día); el Publicador parte de `data/tematicas.json` tal como está y aplica solo lo aprobado. Lo rechazado se queda como estaba en la web.

## 4. `data/tapa-del-dia.json` — La tapa del día (portada)
Una sola cosa al día, **novedosa e interesante**: una IA nueva que sorprende, un uso curioso, una función recién salida que merece la pena probar… No vale repetir una ya servida (guardar las anteriores en `data/tapas-servidas.json` para no repetir), ni algo de relleno, ni nada de precios o planes.
```json
{
  "fecha": "2026-12-02",
  "titulo": "Título corto y con gancho",
  "texto": "Dos o tres frases, en lenguaje sencillo y con tus propias palabras: qué es y por qué te puede interesar.",
  "enlace": "https://… (dónde probarlo; null si no hay)",
  "fuentes": ["https://… (al menos una)"]
}
```
Si un día no hay nada que de verdad lo merezca, se deja la del día anterior. Si el archivo no existe, la sección no aparece. `titulo` y `texto` pasan por el filtro «sin pago».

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

### `data/historico/openrouter.json` — la serie, día a día
```json
{ "fuente": "OpenRouter", "url": "…", "licencia": "CC BY 4.0", "cita": "Source: …", "as_of": "…",
  "dias": [{ "fecha": "2026-12-02", "modelos": { "deepseek/deepseek-v4.1-flash-20261017": 123456 } }] }
```
- La escribe el Verificador en cada pasada (`agentes/comun/serie-openrouter.mjs`): un día completo (UTC) por entrada, hasta 50 modelos, desde el 1 nov 2026 (`INICIO_SERIE`; OpenRouter tiene datos desde 2025 por si un día hacen falta más).
- Vuelve a pedir los 7 últimos días y, si falta alguno antes, desde el primero que falte: los huecos se rellenan solos. Nunca borra un día.
- El Vigilante avisa si se para o si queda un hueco. La portada suma los 7 últimos días.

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
- `indice` traduce el nombre normalizado del modelo en LMArena al id de models.dev. Se usa para rellenar `id_modelsdev` en `modelos.mejor`.
- Se guardan las capacidades de los modelos que salen en `modelos.mejor` y en las guías. Si cambia la licencia MIT, no se publica.

## 10. Modelos de la ficha (`modelos.mejor`)
```json
{
  "modelos": {
    "mejor": [
      { "nombre": "GPT-6 Astra (Max)", "id_lmarena": "GPT-6 Astra (Max)", "id_modelsdev": "openai/gpt-6-astra",
        "fuente": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
        "licencia": "CC BY 4.0", "fecha": "2026-11-30" }
    ]
  }
}
```
- **`mejor`** es el mejor modelo actual de la compañía en LMArena (por organización del modelo). Sin planes ni notas de pago.
- Copilot queda «por confirmar» si Microsoft mezcla modelos. Meta AI se escribe a mano conservando lo anterior.
- Si un modelo no se puede emparejar con LMArena o models.dev, su id queda en `null` y se avisa; nunca se inventa.

## 11. `data/resultados/<tarea>.json` — ranking único
```json
{
  "tarea": "programar", "titulo": "Programar", "fecha": "2026-12-01",
  "fecha_datos": "2026-11-22", "fuente_ranking": "lmarena",
  "fuentes": [{ "nombre": "LMArena", "url": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
    "licencia": "CC BY 4.0", "fecha_datos": "2026-11-22" }],
  "ranking": [
    { "slug": "chatgpt", "nombre": "ChatGPT", "empresa": "OpenAI", "modelo": "GPT-6 Astra (Max)",
      "posicion": 6, "nota": 1500.12, "votos": 4152, "categoria": "text:coding",
      "fecha_datos": "2026-11-22", "licencia": "CC BY 4.0",
      "fuente": "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset", "cita": null }
  ],
  "apoyo_epoch": [],
  "aviso": null
}
```
- Lo calcula **código, sin IA**: una sola lista `ranking` con el mejor modelo actual de cada compañía en LMArena para las categorías de esa tarea.
- Se quitaron `nombre_plan`, `nota_plan`, `fuente_plan` y `fecha_plan`. Ningún resultado habla de planes ni de precios.
- `nota` = puntuación de LMArena; `posicion` = puesto en esa categoría. Ordenado por puesto y luego por nota.
- Si no hay apps confirmadas, la lista va vacía. Nunca se rellena con estimaciones.
- `fecha_datos` = fecha real de los datos de ranking (no la del día en que se ejecuta el agente).
- **Un solo ranking por tarea (23 dic 2026):** `lmarena` lleva una sola clave en `agentes/tareas.json`; si hubiera varias, solo se usa la primera con datos. El histórico (`data/historico/tareas/`) guarda en `categoria` de qué ranking sale cada foto y la web solo compara fotos del mismo.
- `fuente_ranking` = `"lmarena"` normalmente. Si para esa tarea no hay **ningún** dato de LMArena y la tarea tiene benchmarks en `tarea.epoch`, se ordena con Epoch AI y se pone `"epoch"`. En ese caso `fuentes` solo lleva Epoch AI, `nota` va en tanto por uno (0-1) y `categoria` es el id del benchmark de Epoch.
- Respaldo Epoch AI (solo mates, ciencia y programación, y solo si LMArena está vacía): mejor modelo de cada compañía en los benchmarks de `tarea.epoch`. Las posiciones y notas las calcula el código, nunca la IA. La relación app ↔ organización de Epoch está en `agentes/equivalencias.json` (`epoch_orgs`).
- Si no hay datos nuevos y el archivo anterior tenía datos, el agente **no lo machaca** con listas vacías: conserva el anterior y lo marca con `"preservado": true`.

## 12. `data/resultados/portada.json` — resumen de portada
```json
{
  "fecha": "2026-12-01", "fecha_datos": "2026-11-22", "fuente_ranking": "lmarena",
  "tarea": "programar", "titulo": "Programar",
  "descripcion": "Escribir, revisar y arreglar código.",
  "ranking": [{ "slug": "chatgpt", "nombre": "ChatGPT", "modelo": "…", "posicion": 6, "nota": 1500.12 }],
  "mas_usadas": { "fuente": "OpenRouter", "cita": "Source: …", "modelos": [] },
  "fuentes": []
}
```
- La tarea destacada rota cada día entre las que tienen resultados.
- `fecha_datos` y `fuente_ranking` vienen de la tarea destacada.
- `data/resultados/indice.json` lista las 18 tareas y cuántas apps tiene el ranking; cada fila lleva también `fecha_datos` y `fuente_ranking`.

## 13. `data/guias/<tarea>.json` — una guía por tarea
```json
{
  "tarea": "programar", "titulo": "¿Qué IA uso para programar?",
  "fecha": "2026-12-01", "actualizado": "2026-12-01", "fuente_ranking": "lmarena", "firma": "…",
  "aviso": null,
  "resumen": "Para programar, la que va mejor ahora es ChatGPT con GPT-6 Astra (Max), en el puesto 6. Le siguen …",
  "ranking": [{ "slug": "chatgpt", "nombre": "ChatGPT", "modelo": "…", "posicion": 6, "nota": 1500.12 }],
  "que_sabe_hacer": { "chatgpt": ["Lee archivos y PDFs", "Razona paso a paso"] },
  "fuentes": [{ "nombre": "LMArena", "licencia": "CC BY 4.0", "fecha_datos": "2026-11-22", "url": "…" }]
}
```
- El Redactor ya **no genera `por_que`** (decisión del 9 dic 2026): la web no lo enseña y el resumen se escribe con otra forma de empezar en cada guía.
- `fecha` es la de creación y `actualizado` solo cambia cuando cambia el ranking. `generado` guarda el último día en que se reescribió el borrador (aunque el ranking siga igual).
- Plantilla fija, frases cortas y sin jerga. **Los números, posiciones y fechas los inserta el código** desde `data/resultados/`.
- El texto no habla de dinero ni de planes. La frase es «la que va mejor ahora es…».
- Si `fuente_ranking` es `"epoch"`, el texto dice «según los exámenes de Epoch AI» (no «según los votos de LMArena»).
- Si no hay ningún número de LMArena, el resumen dice: «Hoy no han llegado los datos de LMArena; salen en cuanto vuelvan.».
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
        "ranking": { "posicion": 6, "nota": 1500.12, "modelo": "GPT-6 Astra (Max)" }
      }
    }
  }
]
```
- Array por fecha, **solo cuando cambia algo**. Lo escribe el Archivista.
- Cada app guarda solo `ranking` (posición, nota y modelo). No se guardan planes ni precios.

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
    "nivel": "facil",
    "autor": null,
    "nombre_original": "Write a letter",
    "url_original": "https://github.com/f/awesome-chatgpt-prompts/blob/main/prompts.csv",
    "licencia": "dominio público (CC0 1.0 Universal)"
  }
]
```
- `titulo`: 10-100 caracteres. `para_que`: una frase de 4-30 palabras. `como_usarlo`: 5-45 palabras.
- `prompt`: la traducción al castellano del prompt original, sin cambiar lo que hace. Puede llevar huecos entre corchetes.
- `nivel` (opcional; encargo 8 dic 2026): `"facil"`, `"medio"` o `"avanzado"`. `"facil"` si lo puede hacer cualquiera desde la app; `"medio"` si hay que activar opciones o preparar algo; `"avanzado"` si hace falta usar código, la terminal, la API o herramientas de programador. Los trucos antiguos sin `nivel` siguen valiendo.
- `autor`: nombre si el original lo trae; si no, `null`.
- `nombre_original`: el nombre del prompt original en el repositorio (`act`), para poder citarlo.
- `url_original`: el archivo `prompts.csv` del repositorio (todos los prompts están ahí).
- `licencia`: siempre `"dominio público (CC0 1.0 Universal)"`.
- Cada pasada se vuelve a comprobar en el README del repositorio que los prompts siguen siendo CC0. Si cambia o no se puede leer, **no se publica nada** y se avisa.
- Se descartan los prompts que no se pueden pasar a castellano sencillo sin romperlos (YAML, JSON, XML, «frontmatter», «system prompt», las líneas `---` y los campos `role:` / `task:` / `output_schema`…), los de médico, abogado o asesor financiero, los que imitan a personas reales, el contenido sexual o violento, los que buscan saltarse normas y los que no se entienden fuera de su contexto. Los prompts de programación u oficios técnicos **sí entran**: se traducen y se marcan con `nivel: "avanzado"` cuando hace falta.
- **Reparto de temas:** como mucho **1 de cada 3** trucos publicados puede ser de imagen (prompts de generar fotos, ilustraciones o escenas). El resto tiene que servir para tareas de texto del día a día: escribir, resumir, organizarse, aprender o decidir. El código comprueba el reparto con la lista de publicados y, si toca uno de texto, descarta los de imagen en esa pasada.
- El título, el «para qué», el «cómo se usa» y el prompt pasan por el filtro «sin pago».
- Flujo: Redactor → `agentes/borradores/trucos-gente/propuesta.json` → Revisor → `agentes/revisor/estado/trucos-gente.json` → Publicador → `data/trucos-gente.json`.
- Los usados se guardan en `agentes/redactor/estado/trucos-gente-usados.json` para no repetir. Cada entrada lleva `estado`: `propuesto` (esperando al Revisor), `aprobado` (aprobado, esperando al Publicador), `publicado` o `rechazado` (con `motivo`). La propuesta que se está revisando **no cuenta como repetida de sí misma**: solo cuentan los demás `usados` y todo lo publicado.
- **Aviso del Vigilante:** si pasan **3 días seguidos** sin publicar nada en «Trucos de la gente», «Lo que monta la gente» ni «Complementos», avisa con nivel `ojo`.

## 16. `data/montajes.json` — «Lo que monta la gente»
Un array con los proyectos publicados, del más nuevo al más viejo. Máximo **30** a la vez (sale el más viejo). Fuente: **API de Hacker News**, solo publicaciones «Show HN» de los últimos **14 días** con al menos **20 puntos**. No se usan los comentarios ni se publica el nombre de usuario del autor.
```json
[
  {
    "fecha": "2026-12-08",
    "titulo": "Un asistente que ordena las fotos del móvil por temas",
    "que_es": "…",
    "por_que_mola": "…",
    "idea_para_ti": "…",
    "nivel": "facil",
    "hilo_hn": "https://news.ycombinator.com/item?id=123",
    "repo": "https://github.com/usuario/proyecto",
    "puntos_hn": 120,
    "fecha_hn": "2026-12-06",
    "fuente": "Hacker News (Show HN)"
  }
]
```
- `titulo`: 10-90 caracteres, qué es, en castellano.
- `que_es`: una frase de 8-35 palabras. `por_que_mola`: 8-35 palabras. `idea_para_ti`: 8-40 palabras, con una idea que el lector pueda copiar con su IA de siempre.
- `nivel` (opcional; encargo 8 dic 2026): `"facil"`, `"medio"` o `"avanzado"`. Sale `"avanzado"` si el proyecto es técnico (código, terminal, API…); si no, `"facil"` o `"medio"` según lo decida la IA con el README. Los montajes antiguos sin `nivel` siguen valiendo.
- `hilo_hn`: enlace al hilo de Hacker News. `repo`: solo si el enlace original era un repositorio de `github.com` comprobado (existe y no está archivado); si no, `null`. No se guarda ningún otro enlace al proyecto.
- `puntos_hn` y `fecha_hn` son los del momento de elegirlo. `fuente` siempre `"Hacker News (Show HN)"`.
- **Descartes:** cripto, trading, apuestas, contenido adulto, consejos médicos, legales o de dinero, espiar o vigilar a personas, robots para spam, saltarse normas o límites, imitar a personas reales y herramientas de ataque o «hacking». Los proyectos técnicos (librerías, SDK, terminal, API…) **sí entran**: se explican en una frase y se marcan con `nivel: "avanzado"`.
- **Comprobaciones de código:** ninguna secuencia de **8 o más palabras seguidas** igual al texto original; filtro «sin pago»; filtro de países; sin cifras de dinero; sin promesas de ganar dinero. No se abre ninguna web del proyecto salvo `api.github.com` cuando el enlace es un repositorio.
- **Ritmo:** como mucho **1 al día**. El Redactor deja la propuesta en `agentes/borradores/montajes/propuesta.json`; el Revisor la comprueba (código + segunda opinión de DeepSeek, que solo puede rechazar); el Publicador la pasa a `data/montajes.json`.
- Los usados se guardan en `agentes/redactor/estado/montajes-usados.json` con `estado` (`propuesto`, `aprobado`, `publicado`, `rechazado`) para no repetir ni el mismo hilo ni el mismo enlace. La propuesta en revisión no cuenta como repetida de sí misma.

## 17. `data/complementos.json` — «Complementos»
Un array con las extensiones y programas pequeños publicados, del más nuevo al más viejo. Máximo **40** a la vez. Fuente: **API de GitHub** (búsqueda de repositorios + ficha + README + licencia). Nada de tiendas de extensiones ni otras webs.
```json
[
  {
    "fecha": "2026-12-08",
    "nombre": "…",
    "donde": "navegador",
    "que_hace": "…",
    "para_quien": "…",
    "ojo": "…",
    "nivel": "facil",
    "repo": "https://github.com/usuario/proyecto",
    "licencia": "MIT",
    "estrellas": 1520,
    "ultimo_cambio": "2026-12-01",
    "comprobado": "2026-12-08",
    "fuente": "GitHub"
  }
]
```
- `nombre`: el nombre del proyecto tal cual. `donde`: uno de `navegador`, `vscode`, `obsidian`, `movil`, `ordenador`, `otro`.
- `que_hace`: 8-35 palabras. `para_quien`: 4-20 palabras. `ojo`: 6-30 palabras con la precaución que toque (permisos, instalación a mano, modelo en tu ordenador…).
- `nivel` (opcional; encargo 8 dic 2026): `"facil"`, `"medio"` o `"avanzado"`. Sale `"avanzado"` si el complemento es técnico (código, terminal, API…); si no, `"facil"` o `"medio"` según lo decida la IA con el README. Los complementos antiguos sin `nivel` siguen valiendo.
- **Cómo se elige (código):** búsquedas por temas configurables en `agentes/redactor/complementos/fuentes.json`; al menos **200 estrellas**, cambios en los últimos **90 días**, **no archivado** y **licencia libre** comprobada en la API (MIT, Apache-2.0, BSD, GPL, LGPL, MPL, ISC). Sin licencia no entra.
- **Solo si funciona sin clave de API**, o si admite modelos en tu propio ordenador (Ollama, LM Studio…). Si el README pide sí o sí una clave o una cuenta para usarlo, no entra.
- **Descartes:** los mismos de «Lo que monta la gente» y además los que dicen saltarse los límites de una IA, usar sus webs «sin cuenta» o «gratis sin límite», robar o leer las sesiones del navegador, y los de las 10 compañías de la carta (esta sección es de la gente, no oficial).
- **Comprobaciones de código:** mismas que en el apartado 16 (8 palabras, sin pago, países, sin cifras de dinero ni promesas), aplicadas a los textos escritos; el README solo se usa para entender el proyecto.
- **Ritmo:** como mucho **1 nuevo al día**. **Repaso cada 30 días**: si el repositorio desaparece, se archiva, cambia a una licencia no libre o lleva más de **180 días** sin cambios, se quita y se apunta en el registro del Publicador.
- **Flujo:** Redactor → `agentes/borradores/complementos/propuesta.json` → Revisor → `agentes/revisor/estado/complementos.json` → Publicador → `data/complementos.json`. Usados en `agentes/redactor/estado/complementos-usados.json`, con los mismos estados que en el apartado 16.

## 18. Filtro de calidad para Google (9 dic 2026)
Todas las piezas (novedades, trucos de la casa, trucos de la gente, montajes y complementos) llevan dos campos nuevos:
- `indexar`: `true` o `false`. Si falta, cuenta como `true`. Con `false`, la página se ve pero lleva `noindex` y no entra en el sitemap.
- `motivo_no_indexar`: solo cuando `indexar` es `false`. Frase corta en castellano sencillo con el motivo.

El filtro está en `agentes/comun/calidad.mjs` (`evaluarCalidad`). Solo da `indexar: true` si se cumple todo:
1. La fuente está comprobada por el Revisor.
2. No hay otra pieza del mismo producto en 14 días y el texto no se parece más de un 40 % a otra publicada (grupos de 5 palabras).
3. Aporta algo propio: los campos de abajo tienen contenido real, sin copiar frases de la fuente ni relleno.
4. Llega a la extensión mínima: novedad ≥ 220 palabras; truco ≥ 180 con los pasos.
5. La segunda opinión de DeepSeek no ha dicho `aporta: false`.

Las **novedades** llevan en el cuerpo estas tres secciones obligatorias con títulos exactos:
`## Qué cambia para ti`, `## Cómo probarlo` y `## Para quién es`.
Además, el formato reportaje permite dos secciones opcionales: `## Lo que no se sabe todavía` (solo si de verdad falta algo que un lector se preguntaría) y `## Cómo encaja con lo que ya había` (solo con datos del contexto de TokenTapas; sus únicos enlaces son internos).
En «Cómo probarlo», si la fuente oficial no explica los pasos, se escribe: «La compañía no ha explicado todavía cómo activarlo. Mira su ayuda oficial.» No se inventan menús.
El Revisor rechaza una pieza si dos párrafos dicen lo mismo (repetición interna): el motivo es «repite lo mismo para alargar».

Reglas de agrupación:
- Si un producto ya tiene novedad en los últimos 14 días, no se crea otra: se añade al final `**Actualización del D de mes de AAAA:** qué hay de nuevo` (por ejemplo, «8 de diciembre de 2026») y se suma la fuente al frontmatter.
- Como mucho **2 novedades indexables al día**. Las demás se publican con `indexar: false`.
- El Publicador escribe `indexar` y `motivo_no_indexar` en cada pieza.
- Las piezas con `indexar: false` de los últimos 14 días se listan en `control/calidad-pendiente.json`. Si Sergio pulsa «Vale», se escribe `control/decisiones/calidad-<slug>.json` con `{"decision":"si"}` y el Publicador vuelve a poner `indexar: true`. Es opcional: sin decisión no pasa nada.

## 19. `data/trucos.json` — Trucos de la casa
Un array con los trucos publicados, del más nuevo al más viejo. Cada truco tiene su página `/trucos/<slug>/`. Fuente: una página de ayuda oficial de la propia IA (o un README oficial de su GitHub cuando la ficha lo permite), siempre respetando robots.txt.
```json
[
  {
    "fecha": "2026-12-08",
    "titulo": "Pide a Gemini un gráfico con los datos de tu hoja de cálculo",
    "texto": "Adjunta una hoja de cálculo y pide un gráfico con tus datos. Luego puedes cambiar el tipo o las etiquetas y actualizarlo.",
    "para_que_te_sirve": "Te sirve para enseñar tus números sin montar el gráfico a mano. Por ejemplo, cuando presentas las ventas del mes.",
    "categoria": "Otro",
    "dificultad": "Fácil",
    "ia": "gemini",
    "enlace": "https://support.google.com/gemini/answer/14903178?hl=en",
    "fuentes": ["https://support.google.com/gemini/answer/14903178?hl=en"],
    "pasos": ["Abre Gemini y ten la sesión iniciada.", "Adjunta la hoja de cálculo desde la caja de texto.", "Pide el gráfico y ajusta lo que quieras."],
    "necesitas": ["Tener la sesión iniciada en Gemini."],
    "ojo_con": ["Hasta 10 archivos por mensaje y de 100 MB cada uno."],
    "respaldo": { "tipo": "web", "url": "https://support.google.com/gemini/answer/14903178?hl=en", "fecha": null }
  }
]
```
- `titulo`: 10-100 caracteres; tiene que decir qué consigues y nombrar la IA. `titulo_google` (opcional, 15-65 letras) es el título para Google. `texto`: 25-320 caracteres y como mucho dos frases. `para_que_te_sirve`: un caso real en 2 o 3 frases. `pasos`: 3-7 pasos concretos. `necesitas`: 0-4 requisitos o avisos. Extensión total orientativa: 220-350 palabras (mínimo 180 para publicar; si no llega, el candidato se descarta y se prueba el siguiente).
- `categoria`: `Skills`, `GPTs`, `Gems`, `GitHub`, `Agentes`, `Proyectos`, `Conectores` u `Otro`. `dificultad`: `Fácil`, `Medio` o `Avanzado`. `ia`: slug de una de las 10 IAs.
- `ojo_con` (opcional; encargo 9 dic 2026): de 1 a 3 errores típicos o límites **que diga la ayuda oficial**, en castellano sencillo y frases de 10-200 caracteres. Si la ayuda no los dice, se deja como lista vacía (`[]`) o no se pone. El Redactor exige una cita literal de la página para cada aviso; si no puede citarlo, no lo pone.
- `con_otra_ia` (opcional; Claude, 16 dic 2026): 1 o 2 formas de hacer lo mismo con otra de las 10 IAs: `[{ "ia": "chatgpt", "texto": "2-4 frases", "enlace": "https://…" }]`. El enlace es siempre la ayuda o web oficial de esa otra IA, comprobada. Si falta o está mal, el recuadro «¿Y con otra IA?» no sale.
- El título, el texto, el «para qué sirve», los pasos y los avisos pasan por el filtro «sin pago», el de países y el de copias.
- Flujo: Redactor → `data/trucos.json` (con `indexar` y `motivo_no_indexar` del filtro de calidad). Las piezas con `indexar: false` se ven pero llevan `noindex`.

## Cómo se publica
Los agentes hacen commit de `data/` en GitHub → Cloudflare Pages reconstruye la web sola (`npm run build`, carpeta `dist`).

## Guías a fondo (`data/guias-fondo/<slug>.json`, 16 dic 2026)
Respuesta larga a una pregunta que la gente busca en Google. Sale en `/guias/<slug>/`, en el índice `/guias/`, en el sitemap y en el RSS; si lleva `ia`, también se enlaza desde su ficha. No confundir con `data/guias/` (texto de las 18 tareas). Las 5 primeras las escribió Claude y son el modelo: copiar su forma y su tono.

| Campo | Qué es |
|---|---|
| `slug` | Igual que el nombre del archivo. No se cambia una vez publicado |
| `ia` | Slug de la IA de la que habla, o `null`. Una guía como mucho por IA. La guía cuenta qué es y para qué sirve; lo gratis y sus límites, la ficha: la palabra «gratis» no puede salir (la web no la enseñaría), salvo en las guías con `practica` |
| `publicado`, `comprobado` | `AAAA-MM-DD`. `comprobado` solo cambia si se han vuelto a mirar las fuentes |
| `titulo` | La pregunta, como la haría una persona. Es el titular |
| `titulo_google` | Hasta 65 letras, con las palabras que se buscan |
| `descripcion` | De 70 a 160 letras |
| `respuesta` | La respuesta entera en 2-4 frases. Va arriba del todo |
| `bloques` | En orden. Cada uno: `rotulo`, `titulo`, `oliva` (opcional) y uno o varios de: `parrafos`, `puntos`, `pasos`, `prompts`, `tarjetas` (`t`, `d`), `preguntas` (`p`, `r`) |
| `comparar` | Solo en las comparativas (17 dic 2026): las dos IAs, `["chatgpt", "gemini"]`, con `ia: null`. Salen en «Cara a cara» del índice y enlazadas desde las dos fichas. Si una de las dos no sale en los rankings (Copilot, Meta AI: `SIN_RANKING` en `agentes/comun/guia-fondo-validacion.mjs`), va SIN el bloque `cara-a-cara`. El Vigilante avisa si `comprobado` pasa de 35 días. El `slug` es `<una>-o-<otra>` y su dirección en cada idioma va en `src/idiomas/rutas/` |
| `atasco` | Solo en las páginas de «¿Se te ha atascado?» (17 dic 2026): el slug de la IA que falla, con `ia: null`. Puede haber varias por IA. Todo sale de la ayuda oficial de esa IA; los mensajes de error se copian tal cual salen en pantalla |
| `empresa_de` | Solo en las guías sobre la empresa que hace una IA (23 dic 2026): el slug de la IA, con `ia: null`. La ficha de esa IA la enlaza en «¿Quién está detrás?» |
| `practica` | `true` solo en las guías «cómo hacer X con IA» (26 dic 2026), con `ia: null`. Son las únicas que pueden decir «gratis», «de pago» y «suscripción», porque enseñan el camino gratis: cada paso comprobado como gratis en la ayuda oficial y, si algo pide pagar, se dice. Sin precios ni nombres de planes. Salen en «Manos a la obra» del índice |
| `bloques[].especial` | Datos que pone el código: `puestos` (los de su `ia`), `tabla-tareas`, `mas-primeras`, `cara-a-cara` (marcador y tabla de las dos IAs de `comparar`). Los puestos NUNCA se escriben en el texto: cambian cada día |
| `fuentes` | `nombre` y `url`. Todo dato de una IA sale de una de ellas, a ser posible su ayuda oficial |
| `tareas`, `clases`, `trucos` | Slugs para «Sigue por aquí» |

En los textos solo vale `**negrita**` y `[enlace](url)`. Tiene que llevar: un paso a paso, ejemplos para copiar, un bloque «Ojo con esto» y al menos 3 dudas rápidas. Comprobar antes de publicar: `node agentes/pruebas/guias-fondo.mjs` (largo, pago, lugares, muletillas y enlaces internos).

## `titulo_google` en trucos y novedades (16 dic 2026)
Opcional. En `data/trucos.json` es un campo más; en las novedades, una línea del frontmatter. De 15 a 65 letras, como lo buscaría la gente. Solo cambia el título que enseña Google: el titular y la dirección siguen igual. Si falta o no cabe, se usa `titulo`.

## `data/otra-ia.json`: «¿Y con otra IA?» y categorías (16 dic 2026)
Lo escribe y lo repasa Claude (revisión mensual). Si un truco no trae `con_otra_ia`, la web busca en el título la primera función cuya `pista` encaje y pone sola el recuadro; si la categoría es «Otro», también la saca de ahí. Los agentes no tienen que rellenar ninguno de los dos campos.

## 20. `control/mensual.json` — hoja mensual del Analista (16 dic 2026)
La escribe el Analista en su primera pasada de cada mes (cuando falta el mes anterior) y guarda los 12 últimos meses, del más viejo al más nuevo. Es un archivo interno de control; la web no lo lee.
```json
{
  "version": 1,
  "actualizado": "2026-12-01T10:05",
  "meses": [
    {
      "mes": "2026-11",
      "periodo": { "desde": "2026-11-01", "hasta": "2026-11-30", "mes_anterior": "2026-10" },
      "visitas": { "total": 1200, "anterior": 1000, "diferencia": 200, "porcentaje": 20 } ,
      "paginas": [{ "ruta": "/", "visitas": 700 }],
      "origenes": [{ "origen": "google.com", "visitas": 900 }],
      "search_console": {
        "estado": "ok",
        "por_idioma": { "es": { "clics": 50, "impresiones": 500, "ctr": 0.1 } },
        "paginas": [{ "url": "https://tokentapas.com/", "ruta": "/", "clics": 50, "impresiones": 500 }],
        "busquedas": [{ "consulta": "chatgpt", "clics": 20, "impresiones": 200 }]
      },
      "guias_publicadas": [{ "slug": "que-es-grok", "titulo": "…", "publicado": "2026-11-12" }],
      "ideas_guias": [{ "busqueda": "cómo ordenar fotos viejas", "impresiones": 80, "clics": 1 }],
      "frases": ["Han subido las visitas un 20 %…", "Lo que más trae gente es…", "Yo miraría…"],
      "generado": "2026-12-01T10:05"
    }
  ]
}
```
- `visitas`, `paginas` y `origenes` van a `null` si ese mes no hay datos de Cloudflare; `search_console.por_idioma`, `paginas` y `busquedas` van a `null` si no hay Search Console (`estado: "sin-acceso"` o `"sin-datos"`), y `ideas_guias` también. La frase correspondiente dice que no hay datos.
- `paginas` (Cloudflare) son las 10 más vistas; `origenes`, de dónde vienen. En `search_console.paginas` van las 10 con más impresiones y en `busquedas` las 20 con más impresiones (ya sin datos personales ni lugares).
- `ideas_guias`: búsquedas con impresiones que no contesta ninguna guía, clase ni ficha; son para que Claude las convierta en temas. El Guionista no las usa directamente.
- No existe ningún campo de usuarios que vuelven: medirlo pediría aviso de cookies.

## 21. `agentes/guionista/temas.json` y registros del Guionista (16 dic 2026)
Lo escribe Claude; el Guionista solo lee los temas `pendiente` y, en ejecución real, cambia su estado y añade la fecha o el motivo. No se toca a mano desde el agente.
```json
{
  "temas": [
    {
      "slug": "que-es-mistral-vibe",
      "titulo": "¿Qué es Mistral Vibe y cómo se usa?",
      "buscan": ["qué es mistral vibe", "mistral vibe"],
      "ia": "mistral",
      "especial": "puestos",
      "dossier": ["/ia/mistral/", "/escuela/quien-tiene-que/#mistral"],
      "ayuda_google": ["https://support.google.com/gemini/answer/…"],
      "nota": "Indicaciones de Claude para esta guía.",
      "tareas": ["programar"],
      "clases": ["quien-tiene-que"],
      "estado": "pendiente",
      "motivo_descarte": null,
      "fecha_publicada": null
    }
  ]
}
```
- `estado`: `pendiente` (por escribir), `publicada` (ya está en `data/guias-fondo/`) o `descartado` (el dossier no da para una guía honrada; lleva `motivo_descarte`). Al publicar se añade `fecha_publicada` (`AAAA-MM-DD`).
- `especial`: `"puestos"` si la guía lleva el bloque de puestos; `null` o ausente si no.
- `agentes/registro/guionista.json`: registro de la pasada (intentos, temas descartados, publicada, avisos y duración).
- `agentes/registro/guionista-respaldo-<slug>.json`: el `respaldo` que devuelve la IA (afirmación + cita literal del dossier), la segunda opinión, las fuentes y el parecido máximo. **No va dentro de la guía**.
- `data/guias-fondo/<slug>.json` sigue el formato de «Guías a fondo»; el Guionista usa la misma validación que `node agentes/pruebas/guias-fondo.mjs` (`agentes/comun/guia-fondo-validacion.mjs`) más sus controles propios (650-950 palabras, respaldo, cifras, menús, sin puestos/nombres de modelos, parecido y copias).
- `fallos` (número, lo pone el agente): veces que el tema no ha pasado los controles. Cuantos más, más atrás en la cola.


## Plan gratis de cada IA (`data/plan-gratis.json`, 18 dic 2026)
Solo lo toca Claude, dato a dato desde la ayuda oficial de cada IA. Lo enseña la ficha (`src/pages/ia/[slug].astro`, recuadro «Lo que da gratis») a través de `planGratisDe()` de `src/lib/data.ts`, que hace fallar la compilación si un texto habla de precios, nombra un plan de pago o un lugar.
```json
{ "ias": { "chatgpt": {
  "gratis": true,
  "tiene_pago": true,            // true, false o null (= por confirmar)
  "limites": ["Frase corta en lenguaje sencillo.", "…"],
  "fuente": "https://help.openai.com/…",
  "fuente_nombre": "Ayuda de OpenAI: …",
  "comprobado": "2026-12-18"
} } }
```
- Si la ayuda oficial no da cifras, se dice tal cual («no publica cuántos mensajes…») o «por confirmar». Nunca cifras sacadas de prensa o blogs.
- El Vigilante (`agentes/vigilante/lib/plan-gratis.mjs`) avisa si falta una IA, si un texto habla de precios o si un dato lleva más de 35 días sin comprobar. Al volver a comprobarlo, Claude cambia `comprobado`.
- Prueba: `node agentes/pruebas/sin-pago-transicion.mjs`.

## Modelo de la app gratis (`data/modelos-app.json`, 23 dic 2026)
Solo lo toca Claude, desde la ayuda o la web oficial de cada compañía. Lo enseña cada tarea de la lista `tareas` (`src/components/ModeloApp.astro`).
- `tareas`: qué tareas llevan el recuadro y con qué grupo se comparan (`chat` o `imagenes`). Para sumar una tarea, basta una línea.
- `modelo`: el que toca de entrada en la app gratis; `null` si la compañía no lo dice claro (sale «Por confirmar»).
- `mismos`: cómo se llama ese modelo en LMArena, sin lo que va entre paréntesis. Con eso el código decide cada día «El mismo modelo» u «Otro modelo».
- `nota`: una o dos frases sencillas que no dependan del ranking del día. Ni precios, ni nombres de planes de pago, ni lugares. Al cambiarla hay que traducirla (`docs/IDIOMAS.md`).
- `fuente` y `comprobado`: página oficial y día en que se miró. El Vigilante avisa a los 35 días o si entra en el ranking una IA sin mirar.
- Prueba: `node agentes/pruebas/modelos-app.mjs`.
