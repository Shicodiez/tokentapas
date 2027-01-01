# Idiomas

Las páginas se escriben una sola vez, en español. Al acabar `npm run build`, `integraciones/idiomas.mjs` genera las demás versiones (`/en/`, `/pt/`…).

## De dónde salen las traducciones
| Archivo | Qué lleva | Quién lo escribe |
|---|---|---|
| `src/idiomas/lista.json` | Los idiomas que hay | Claude o Kilo |
| `src/idiomas/rutas/<código>.json` | Direcciones de las secciones y páginas fijas. No se cambian una vez publicadas | El Traductor (la primera vez) |
| `src/idiomas/<código>.json` | Textos revisados a mano. Si una frase está en los dos, manda este | Claude |
| `data/i18n/<código>.json` | Todo lo demás | El Traductor |
| `src/idiomas/patrones.mjs` | El resumen de cada guía, que siempre tiene la misma forma: se arma por código | Claude |

Las memorias son un objeto `{ "frase en español": "frase traducida" }`.

## El agente Traductor (`agentes/traductor/`, workflow `traductor.yml`)
Corre dentro de la Cadena (después del Publicador y antes del Vigilante), con cada cambio de la web que se sube a `main` y a mano. Compila, lee `pendientes-idiomas/<código>.json` (no se sube), traduce por tandas, una segunda pasada corrige, el código comprueba (`lib/control.mjs`: marcas, números, webs, saltos de línea, longitud y restos de español), guarda y vuelve a compilar. Lo que falla tres veces se queda sin publicar y el Vigilante avisa. Motor: DeepSeek, con la clave de los demás agentes.

## El Revisor de idiomas (`agentes/traductor/revisor.mjs`, mismo workflow)
Otra IA con el encargo contrario: leer cada texto en uso y buscar fallos. Lo bueno recibe un sello en `data/i18n/revisados/<código>.json`; lo malo se corrige y se vuelve a leer, hasta 4 vueltas. Si cambia el español o la traducción, el sello deja de valer.

## Filtro para Google (`integraciones/idiomas.mjs`)
Llevan `noindex` y no salen en el sitemap ni en hreflang: las páginas traducidas con algún texto sin sello, las noticias y trucos de menos de 200 palabras (también en español; no cuentan los enlaces de «Sigue por aquí») y «Lo que se cuece» en los demás idiomas (es una recopilación traducida). Se siguen viendo en la web.

**Solo para Google (1 ene 2027):** lleva `<meta name="googlebot" content="noindex">` todo lo que no sea español o inglés, y las noticias sueltas. El 21 dic Google pasó de 928 apariciones al día a unas 5, sin castigo manual: 1.441 direcciones en tres semanas, casi todas traducciones. La web sigue entera en los 12 idiomas para la gente y para Bing. Para volver a enseñar un idioma: añadir su código a `EN_GOOGLE` en `integraciones/idiomas.mjs`. De uno en uno, y solo cuando `control/indexacion.json` mejore.

## Títulos para Google (16 dic 2026)
Google enseña unas 65 letras. El `<title>` (y el título al compartir) puede ser distinto del titular de la página; el titular y la dirección no se tocan.
- En español: `src/data/titulos-google.ts` (clave: la dirección de la página).
- En los demás idiomas, si la traducción del título pasa de 65 letras: versión corta en `src/idiomas/titulos-cortos.json` (a mano, manda) o en `data/i18n/titulos/<código>.json` (la escribe el Traductor, con una segunda lectura). Las que faltan salen en `pendientes-idiomas/<código>-titulos.json`.

## RSS
`src/pages/rss.xml.ts` hace el español (solo lo que se le enseña a Google) e `integraciones/idiomas.mjs` saca el de cada idioma (`/en/rss.xml`…).

## Marcas que hay que respetar
- `<1>…</1>` y `<1/>`: enlaces, negritas o nombres que no se tocan.
- `{n1}` número, `{o1}` puesto, `{d1}` fecha larga, `{c1}` fecha corta. El idioma ya les da su formato.

La traducción tiene que llevar exactamente las mismas marcas (en el orden que pida el idioma) y ningún otro `<` o `>`. Si no, se descarta como si faltara. Los saltos de línea de las plantillas se conservan.

## Reglas
- Nunca sale una página a medias. Si falta algo en un recuadro marcado con `data-idioma="completa"`, se quita el recuadro; si falta fuera, esa página no existe en ese idioma y los enlaces van a la española.
- `data-idioma="con-hijos"`: se quita si se han quitado todos los recuadros de dentro. `data-idioma="imprescindible"`: en ese caso no sale la página.
- `translate="no"`: nombres de IAs, modelos, citas obligatorias y datos del titular.
- Siguen valiendo las reglas de la web: nada de países, nada de precios ni nombres de planes de pago (sí «gratis» y «de pago», 18 dic 2026), nombres de IAs y de botones sin traducir, tono de bar.

## Glosario
| Español | Inglés | Portugués (de Brasil) |
|---|---|---|
| ¿Qué IA uso? | Which AI? | Qual IA usar? |
| La carta / fuera de la carta | The menu / off the menu | O cardápio / fora do cardápio |
| La escuela | The school | A escola |
| Trucos de la casa | House tips | Truques da casa |
| Novedades | News | Novidades |
| Por temática | By topic | Por tema |
| Lo que se cuece | What’s cooking | O que está no fogo |
| La tapa del día | Tapa of the day | O petisco do dia («tapa» es bofetada) |
| Ojo | Watch out | Atenção |
| por confirmar | to be confirmed | a confirmar |

## Publicar una página nueva sin que se esconda de Google
Si se sube una página nueva de golpe, sus versiones traducidas no salen (o salen con `noindex`) hasta que pasan el Traductor y el Revisor. Para evitarlo: (1) compilar en local y copiar los textos nuevos de `pendientes-idiomas/en.json` a `integraciones/idiomas/adelantos.json`; (2) subir solo ese archivo y las direcciones nuevas (`src/idiomas/rutas/`); (3) cuando el workflow «Traductor» acabe, repasar las traducciones y corregirlas en `src/idiomas/<código>.json`; (4) subir la página y dejar `adelantos.json` en `[]`. Las páginas que solo sirven para compartir (`/que-ia-te-pega/<ia>/`) llevan `noindex` siempre.

## Añadir un idioma
Una línea en `src/idiomas/lista.json` y subirla. El Traductor pone las direcciones y los textos, y el idioma sale solo en la web cuando su portada está entera.
- `codigo`: el de la dirección (`fr`). `html`: el de la página (`pt-BR`). `og`: `fr_FR`. `nombre`: en su idioma. `en_espanol`: para la IA. `notas`: tono y manías del idioma.
- `"latino": false` si no usa nuestro alfabeto (direcciones en inglés e imagen de compartir general). `"dir": "rtl"` si se escribe de derecha a izquierda.
- «Pregunta en la barra» busca palabras en lo que escribe la gente. Cada idioma lleva las suyas en `src/lib/barra/claves/<código>.json` (las escribe Claude; el formato está en `src/lib/barra-buscar.mjs`) y unas frases de prueba en `agentes/pruebas/datos/barra-frases.json`. Control: `node agentes/pruebas/barra.mjs`. Si faltan, la página prueba con el inglés y el español.
