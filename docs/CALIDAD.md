# Control de calidad de la web

Desde el 22 dic 2026 (auditoría de Perplexity, nota 6,1/10). Cada fallo que encontró la auditoría tiene una comprobación automática en
`integraciones/control-calidad.mjs`, que se ejecuta al final de cada build (después de idiomas e imágenes).

- **Errores**: rompen el build. Cloudflare no publica y el Publicador deshace lo que iba a publicar (el Vigilante avisa).
  Solo dependen de las plantillas, nunca de un dato del día, para que un dato raro no pare la web.
- **Avisos**: salen en el registro del build y en `dist/calidad.json`. No paran nada.

| Fallo de la auditoría | Qué se comprueba (error salvo que diga aviso) |
|---|---|
| C1 · modelos distintos en portada y ficha | El modelo de cada IA en la carta es el mismo que en su ficha. La pizarra de una tarea dice «La que va mejor para esto» y explica que en la ficha sale el modelo más fuerte en general. |
| C2 · fechas que se contradicen | Ningún rótulo ambiguo «Datos del…» / «Datos comprobados el…»: el ranking va como «Ranking del…» y la revisión del texto como «Texto revisado el…» / «Revisado por última vez el…». «La tapa del día» y «Truco del día» solo si son de hoy (si no: «La última tapa», «El último truco»). |
| C3 · sin datos estructurados | Toda página indexable lleva Organization (con logo y redes) y su tipo de página. Novedades, trucos y guías: Article con headline, datePublished, author, image y logo del editor. Tareas: ItemList y Dataset (licencia, crédito, fecha). Fichas: about. Portada: WebSite. Guías con dudas: FAQPage (solo en español). |
| A1 · cinco puertas a lo mismo | «Por temática» ahora es «Herramientas de IA especializadas». Menú con nombres literales. |
| A2 · autoría | author/reviewedBy (Person) en artículos y fichas; enlaza a «Cómo lo hacemos». |
| A3 · idiomas | hreflang con el código real (pt-BR) y x-default a la versión española. Se mantienen los 12 idiomas (decisión de Sergio); desde el 1 ene 2027, a Google solo se le enseñan español e inglés (ver `IDIOMAS.md`). |
| A4 · sitemap sin fechas | `lastmod` real en cada dirección (fechas de los datos o del último commit; en un clon parcial, sin fecha antes que inventarla). Imágenes de novedades, trucos y guías. Aviso si más del 20 % va sin fecha; error si una fecha está mal escrita o en el futuro. |
| A5 · caché, analítica, letras | `/_astro/*` un año e `immutable` (`public/_headers`). Precarga de las dos letras principales. Error si hay más de un contador de visitas en el HTML o algún script de fuera que no sea el de Cloudflare. |
| A6 · volver y medir | Buscador (Pagefind, en `npm run build`), página de Contacto, 404 con buscador y tareas. |
| M1 · índices sin H2 | Error si un índice (¿Qué IA uso?, carta, novedades, trucos, escuela, temática, guías, lo que se cuece) no tiene ningún H2. |
| M2 · metadatos | twitter:title, twitter:description y og:image:alt en todas (error si faltan). Marca «· TokenTapas» en el título si cabe. Descripción recortada a 160 letras. Imágenes para compartir con paleta reducida (< 100 KB). |
| M3 · menú | 5 entradas a la vista + «Más»; en móvil, panel que se abre. Migas de pan visibles. |
| M4 · letra pequeña | Error si alguna regla de CSS baja de 0,85rem. Notas de fecha, fuente y aviso de IA a 1rem. |
| M5 · privacidad | Google (Gmail) como encargado, plazos por finalidad, Pinterest en el pie. |
| M6 · rendimiento | Error si el CSS comprimido pasa de 60 KB. |
| ChatGPT (23 dic) · «las más usadas» sin dato | Error si sale «las IAs que más se usan» o parecido: no hay datos públicos de uso. La carta dice «las que comparamos». La pizarra dice «La que mejor puntúa para esto» y qué mide el ranking y qué no. |
| ChatGPT (23 dic) · guías solo de texto | Cada tarea con resultados lleva su imagen propia «Así de cerca están» (`src/components/GraficoNotas.astro`), dibujada con los datos del día; error si falta. |
| Un solo ranking por tarea (23 dic) | Error si una pizarra mezcla puestos de rankings distintos. Cada tarea lleva una sola clave en `agentes/tareas.json`; el gráfico y «Quién sube y quién baja» solo comparan datos del mismo ranking (`categoria` en `data/historico/tareas/`). |
| «En la última semana» era un solo día (23 dic) | Error si «Las que más usan las apps por dentro» no suma 7 días seguidos de `data/historico/openrouter.json`. Si falta alguno, el apartado no sale. |
| Ficha y guía se pisan (23 dic) | Si una IA tiene guía «¿Qué es…?», la guía responde «qué es y para qué sirve» (y lleva «Para qué destaca») y la ficha «qué da gratis y con qué límites». Error si los títulos se invaden, si «Para qué destaca» vuelve a la ficha o si no se enlazan. Cambia solo al publicarse la guía. En los agentes: `agentes/pruebas/ficha-y-guia.mjs` (guardián del Vigilante) y la validación de guías, que rechaza las que hablan de lo gratis. |
| Modelo del ranking ≠ modelo de la app (23 dic) | Error si una tarea de `data/modelos-app.json` (prueba en 3) sale sin «¿Y qué modelo te toca en la app gratis?» (`src/components/ModeloApp.astro`). El Vigilante avisa si entra una IA sin mirar o si un dato pasa de 35 días. Guardián: `agentes/pruebas/modelos-app.mjs`. |
| Imágenes propias (23 dic) | Además de «Así de cerca están»: mapa de puestos en cada ficha (`src/pages/ia/[slug].astro`), barras del cara a cara en las guías que comparan dos IAs (`src/components/DueloBarras.astro`) y «Quién sube y quién baja» en cada tarea (`src/components/EvolucionPuestos.astro`, sale sola con 4 fotos del historial que cubran 14 días). Todo dibujado por código con los datos del día. |
| Test descompensado (23 dic) | Error si «¿Qué IA te pega?» sale sin el ajuste del día (`src/lib/test-ia-equilibrio.mjs`), que se recalcula en cada build para que cada IA salga entre el 7 y el 16 % de las veces. Aviso si alguna queda fuera del 5-25 %. Guardián: `agentes/pruebas/test-ia.mjs`. |
| GPTs retirados (26 dic) | Error si una página dice que los GPTs de ChatGPT se pueden seguir usando o que OpenAI «los va a retirar»: los retiró el 11 dic 2026. |
| Guías prácticas (26 dic) | Solo las guías con `practica: true` pueden decir «gratis». Sin precios ni nombres de planes (`agentes/pruebas/ficha-y-guia.mjs`). El Vigilante avisa si llevan más de 35 días sin comprobar. |
| Seguridad (31 dic) | `public/_headers` solo deja cargar cosas de la propia web y del contador de Cloudflare; error si falta o si una página carga algo de fuera. La cocina: 5 contraseñas malas por conexión y se cierra 15 minutos (`cocina/online/puerta.mjs`), y solo ejecuta su programa, por huella (`montar.py`). El Vigilante mira cada día si hay paquetes con fallos. Prueba: `agentes/pruebas/seguridad.mjs`. `overrides` de `package.json`: quitarlos cuando Astro traiga ya `css-select` 7. |
| B1 · detalles | og:locale:alternate, `lang="en"` en nombres de modelos, etiqueta accesible del selector de idioma. |

Lo que **no** se puede comprobar al construir: el segundo contador de visitas que inyecta Cloudflare desde su panel (hay que apagarlo allí)
y los datos de campo de velocidad (Core Web Vitals), que solo da Search Console.

## Segunda pasada de la auditoría (26 dic 2026, nota 7,1/10): qué se hizo y qué no
- **Era verdad y está arreglado:** 60 direcciones del sitemap sin `lastmod` (5 páginas en 12 idiomas). Cloudflare compila con un clon parcial; ahora la fecha sale de `src/data/fechas-paginas.json` (`scripts/fechas-paginas.mjs`, lo pasa el Traductor), y solo vale si la huella del archivo coincide.
- **Lo que señalaba sin saberlo:** el ranking de LMArena llevaba desde el 23 dic sin entrar. LMArena da dos filas con el mismo nombre y el Verificador comparaba una con la otra. Arreglado en `agentes/verificador/lib/fuentes.mjs`; el Vigilante avisa a los dos días. Pruebas: `node agentes/pruebas/lmarena-repetidos.mjs`.
- **Falso:** novedades sin datos estructurados (la que miró lleva `noindex` a propósito; las que sí ve Google llevan Article); «SpaceXSI» mal puesto (es el nombre actual de xAI en sus condiciones); contacto sin enlace de correo (lo tiene); Pinterest fuera del pie y Google sin nombrar en Privacidad (los dos están).
- **Ya decidido, no se toca:** títulos de hasta 65 letras, las cinco puertas, boletín aparcado.
- **Pendiente de Sergio:** página de autor con su nombre.
