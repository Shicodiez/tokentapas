# Estilo de los textos escritos por la IA (9 dic 2026)

Estas reglas valen para todo lo que redacta un agente: novedades, trucos de la casa, guías,
trucos de la gente, montajes y complementos. El código las mete en el `SISTEMA` de cada prompt
y el Revisor rechaza un texto con una sola muletilla de la lista. El Redactor reintenta una vez
antes de descartar la pieza.

## Tono

- Habla de tú al lector, como un camarero que sabe del tema: cercano, directo y con algún toque
  de humor suave. Sin exagerar y sin chistes forzados.
- Frases cortas y con verbos de acción. Varía cómo empiezan las frases y los párrafos: nada de
  plantillas iguales en todas las piezas.
- Un ejemplo concreto vale más que una explicación general.
- Si algo no se sabe y la fuente es completa, se dice: «la compañía no lo ha contado».
  Con un extracto RSS sin ayuda oficial no se afirma que la compañía no lo haya contado: se enlaza al anuncio oficial.
- Las reglas de siempre siguen: sin precios (sí «gratis» y «de pago», desde el 18 dic 2026), sin lugares y sin cifras inventadas.

## Prohibidas (muletillas de IA)

- «Se trata de»
- «Con estos cambios»
- «En resumen»
- «Cabe destacar»
- «En conclusión»
- «Es importante señalar»
- «Sin duda»
- «En el mundo de»
- «Revolucionario» / «revolucionaria»
- «Un antes y un después»
- «Además,» al empezar un párrafo
- Las listas de tres adjetivos

La lista vive en `agentes/comun/estilo.mjs` para usarla en el Redactor y en el Revisor.

## El bar en la web (Sergio, 26 dic 2026)
- Dibujos de los vídeos pasados a SVG: `agentes/bar-web/dibujar-svg.py` (camarero, pared, jamón, cosas de la barra) y `agentes/bar-web/clientes.py` (clientes con su movimiento). No editar los SVG de `src/components/bar/` a mano.
- Personajes **sin perfil claro por fuera**. El camarero solo está detrás de una barra (portada, test y «Pregunta en la barra»): **nunca en la pizarra de resultados**.
- `Parroquia.astro` pone dos clientes en la cabecera de las páginas de dentro, según la dirección (tabla `REPARTO`). Son adorno: `alt` vacío, y no tapan texto.
- Todo movimiento va dentro de `prefers-reduced-motion:no-preference`. El texto está siempre en la página; las tarjetas entran con `animation-timeline` y, si el navegador no sabe, salen puestas.
- En `.cabeza-pagina` los colores se dan la vuelta (letra oscura sobre pared clara) cambiando las variables; dentro de `.tabla` vuelven a los de siempre.
- **Casposo a propósito, como los vídeos (Sergio, 26 dic 2026):** pared con lamparones, baldosas rotas, fluorescente que falla, restos en la barra, moscas, una cucaracha que cruza de vez en cuando, dientes picados y manchas en la ropa. La mugre va floja donde hay texto. Sin nombrar ninguna película ni copiar personajes o frases.
- Carteles de cartón: `Cartel.astro`; la frase de cada sección, en `CARTELES` de `Parroquia.astro`. Bromas cortas, sin países, precios ni marcas. Cada frase nueva hay que traducirla a mano con su gracia (no literal) antes de subirla.
- **Test y «Pregunta en la barra» (26 dic 2026):** `EnBarra.astro` pone al camarero; habla cuando la página lanza `document.dispatchEvent(new Event('camarero'))`. Estilos en `global.css`, «El camarero atiende». En el test, todas las preguntas ocupan la misma casilla (`visibility:hidden`) para que la página no pegue saltos; el resultado sale con dos clientes de `Parroquia.astro`.
