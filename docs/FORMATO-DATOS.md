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

## 3. `data/tematicas.json` — IAs por temática (solo enlaces)
Lista de temáticas. Los agentes solo rellenan `herramientas`:
```json
{ "nombre": "Suno", "url": "https://suno.com", "frase": "Crea canciones con letra y voz a partir de una descripción.", "precio": "gratis con límites" }
```
`precio` solo puede ser: `"gratis"`, `"gratis con límites"` o `"de pago"`.
No añadir temáticas nuevas ni cambiar `slug` sin permiso de Sergio.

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

## 5. `data/trucos.json` — Trucos de la casa (lo primero de la portada)
Trucos prácticos para sacar más partido a las IAs: Skills, GPTs, Gems, GitHub, agentes… Cosas que una persona normal pueda hacer, explicadas fácil. Sale una lista; el más reciente es «el truco del día» (grande) y los 4 siguientes van al lado.
```json
[
  {
    "fecha": "2026-12-02",
    "titulo": "Título corto que diga qué consigues",
    "texto": "Una o dos frases sencillas: qué es y para qué te sirve.",
    "categoria": "Skills",
    "dificultad": "Fácil",
    "ia": "claude",
    "enlace": "https://… (guía oficial o dónde hacerlo; null si no hay)",
    "fuentes": ["https://… (al menos una, oficial)"]
  }
]
```
- `categoria`: `Skills`, `GPTs`, `Gems`, `GitHub`, `Agentes`, `Proyectos`, `Conectores` u `Otro`.
- `dificultad`: `Fácil`, `Medio` o `Avanzado`.
- `ia`: el `slug` de la IA (opcional; vacío si vale para varias).
- Nada inventado: cada truco sale de una fuente oficial (ayuda, blog o GitHub de la compañía) y se cuenta con palabras propias. Si el archivo no existe o está vacío, la sección no aparece.

## Cómo se publica
Los agentes hacen commit de `data/` en GitHub → Cloudflare Pages reconstruye la web sola (`npm run build`, carpeta `dist`).
