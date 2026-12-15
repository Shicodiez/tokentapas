# Idiomas (fase 1: inglés y portugués, 15 dic 2026)

Las páginas se escriben una sola vez, en español. Al acabar `npm run build`, `integraciones/idiomas.mjs` genera las demás versiones (`/en/`, `/pt/`…).

## De dónde salen las traducciones
| Archivo | Qué lleva | Quién lo escribe |
|---|---|---|
| `src/idiomas/<código>.json` | Textos fijos. Si una frase está en los dos, manda este | Claude |
| `data/i18n/<código>.json` | Textos de cada día y los que faltan (trucos, novedades, escuela, Lo que se cuece) | El agente traductor |
| `src/idiomas/patrones.mjs` | El resumen de cada guía, que siempre tiene la misma forma | Claude |

Los dos JSON son un objeto `{ "frase en español": "frase traducida" }`.

## Lista de trabajo del traductor
Cada build deja `pendientes-idiomas/<código>.json` (no se sube): `[{ "es": "…", "paginas": ["/trucos/…/"] }]`. El traductor compila, lee esa lista, traduce, añade a `data/i18n/<código>.json` y vuelve a compilar: la lista tiene que bajar.

## Marcas que hay que respetar
- `<1>…</1>` y `<1/>`: enlaces, negritas o nombres que no se tocan.
- `{n1}` número, `{o1}` puesto, `{d1}` fecha larga, `{c1}` fecha corta. El idioma ya les da su formato.

La traducción tiene que llevar exactamente las mismas marcas (en el orden que pida el idioma) y ningún otro `<` o `>`. Si no, se descarta como si faltara. Los saltos de línea de las plantillas se conservan.

## Reglas
- Nunca sale una página a medias. Si falta algo en un recuadro marcado con `data-idioma="completa"`, se quita el recuadro; si falta fuera, esa página no existe en ese idioma y los enlaces van a la española.
- `data-idioma="con-hijos"`: se quita si se han quitado todos los recuadros de dentro. `data-idioma="imprescindible"`: en ese caso no sale la página.
- `translate="no"`: nombres de IAs, modelos, citas obligatorias y datos del titular.
- Siguen valiendo las reglas de la web: nada de países, nada de pago, nombres de IAs y de botones sin traducir, tono de bar.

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

## Añadir un idioma
Un bloque en `integraciones/idiomas/config.mjs`, su `src/idiomas/<código>.json` y su parte en `src/idiomas/patrones.mjs`. Ojo con la letra de las imágenes para compartir (Kalam solo tiene alfabeto latino).
