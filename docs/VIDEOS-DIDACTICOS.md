# Vídeos didácticos (Sergio, 1 ene 2027)

Desde el 1 de enero de 2027 los vídeos enseñan a hacer algo. Arriba, una pantalla animada con los pasos; abajo, el camarero que lo explica. Los de chistes están parados (`agentes/videos/config.json`, `dias: []`).

## Normas de Sergio
- Empiezan por **«¿Sabías que…?»** y lo sorprendente va justo detrás. Solo si el vídeo va de algo que falla, `"sin_sabias": true`.
- Todos útiles, tipo guía, y **para todos los niveles** (fácil, medio, avanzado).
- **Primero, lo recién salido:** funciones nuevas y programas de GitHub. De ahí sale el radar.
- **Contar lo que la gente busca: novedad, ahorro o utilidad.** Cada guion lleva `busca` con una o más, y la promesa se oye en las dos primeras frases (lo comprueba `preparar.mjs`):
  - *novedad*: qué acaba de salir y desde cuándo. Solo si es cierto: hace 45 días o menos.
  - *ahorro*: de dinero o de tiempo. Decir «gratis» solo si la cuenta gratuita lo trae; las cifras de ahorro, con quién las da.
  - *utilidad*: un problema de verdad, resuelto al acabar el vídeo.
  Si un tema no da ninguna de las tres, no se hace.
- Todos esperan su Vale en La cocina.

## Cómo se hace uno
1. Elegir tema en `control/radar-videos.json` (programas nacidos hace 45 días o menos y novedades de 10 días) o en las guías. El radar **no recomienda**: las estrellas se compran.
2. **Comprobar en la fuente oficial** los pasos, el nombre de cada botón en español, si va en la cuenta gratis y qué puede salir mal. De un programa de GitHub: quién está detrás, licencia, qué permisos pide. Nada que maneje el ordenador o pida claves sin decirlo en el vídeo.
3. Que exista **una página nuestra con los mismos pasos** (guía, truco o novedad). Si no existe, se escribe antes.
4. Escribir `agentes/videos/didactico/guiones/<nombre>.json`. Copiar uno de los que hay.
5. `node agentes/pruebas/didacticos.mjs`, compilar y subir. `didacticos.yml` le pone voz, lo monta, lo controla y lo deja en La cocina (unos 15 minutos por vídeo).

## El guion
`id` (`didactico-…`), `nivel`, `busca`, `rotulo` (2 líneas), `pizarra` (2 líneas de 10 letras), `titulo`, `entradilla`, `alt`, `pagina`, `nombra`, `fuentes`, `comprobado`, `orden` (menor, antes) y `frases`. Entre 50 y 135 palabras; los números, con letras.

Cada frase lleva `id`, `personaje: "camarero"`, `texto` y `escena`:
- `gancho`: el camarero en grande y algo que cae en la barra (`cae`: papeles, foto, movil, ojo, programa, altavoz, lupa, robot, libro, sobre, musica, carpeta, mundo).
- `ventana`: la pantalla (`titulo`, `numero` del paso y `piezas`).
- `avisos`: `carteles` con lo que puede salir mal. Obligatorio.
- `final`: `titulo` y 3 `pasos`, para guardarlo.

Piezas: `etiquetas`, `boton` (`pulsa: true` saca el dedo), `campo` (texto que se escribe), `iconos` (`de` → `a`), `lista`, `terminal`, `barra`, `opcion` (desplegable), `audio`, `charla`, `fregar`, `retrato` (foto a la que se le va el fondo), `movil`, `compara` (barras) y `texto`. Cada una aparece con la palabra `en` de esa frase (`mas`: segundos de ajuste).

Ver un guion sin voz: montar.py con `--ver 1,2,3 hoja.jpg`. Si no caben las piezas, lo dice.
