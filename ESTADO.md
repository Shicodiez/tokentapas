# TokenTapas — ESTADO DEL PROYECTO

**Última actualización: 30 nov 2026.**
Este archivo es la referencia del estado del proyecto. Léelo entero antes de proponer nada.

**⚠️ SOLO CLAUDE EDITA ESTE ARCHIVO (decisión de Sergio, 30 nov 2026). Kilo puede leerlo, pero NUNCA lo modifica ni lo sobrescribe.** Si Kilo cambia algo importante, lo cuenta en su respuesta y Claude lo apunta aquí.

## Qué es
TokenTapas (tokentapas.com) es la web «La IA, en raciones pequeñas»: lo que cuesta de verdad cada IA, según la propia compañía (precio oficial tal cual, normalmente en dólares; los impuestos dependen del país), lo que dan gratis, ofertas y novedades. Todo con datos reales y actualizada sola por agentes de IA. Sergio solo pone sus datos y toma las decisiones importantes. El objetivo es que genere ingresos con anuncios (AdSense) y afiliados.

## Ya está HECHO
- **Web publicada** en **https://tokentapas.pages.dev** (27 nov 2026).
- **Código en GitHub:** `Shicodiez/tokentapas` (**público** desde el 30 nov 2026, para que GitHub Actions sea gratis y sin límite; los secretos siguen ocultos). Se subió a mano desde la web de GitHub («uploading an existing file»).
- **Cloudflare Pages conectado al repositorio** (con el flujo «heredado» de Pages): preset Astro, comando `npm run build`, salida `dist` y variable `NODE_VERSION=22`. **Cada cambio subido a GitHub se publica solo.**
- **Base de la web en Astro** (unas 19 páginas): portada, La carta, fichas de las 10 IAs (`/ia/<slug>/`), Novedades, Por temática, Guías (en preparación), aviso legal, privacidad, cookies, 404, sitemap.xml y robots.txt.
- **Diseño aprobado por Sergio:** estilo de bar con toque humano. Lleva una pizarra con las 10 IAs y sus precios, un toldo verde y blanco arriba y un zócalo de azulejos azules antes del pie. Letras: Kalam (escrita a mano) y Atkinson Hyperlegible. Textos cercanos.
- **Logo aprobado:** una gilda. Está en `public/logo.svg`, `public/favicon.svg` y `public/og.png` (la imagen para compartir en redes **ya está hecha**).
- **«La tapa del día»** en la portada: escrita a mano en una hoja de libreta cuadriculada arrancada. Solo aparece si existe `data/tapa-del-dia.json`.
- **Contrato de datos para los agentes:** `docs/FORMATO-DATOS.md`.
- **Panel «La cocina» terminado** en `cocina/index.html` (28 nov 2026). Sigue en modo ejemplo (`MODO_EJEMPLO = true`): falta conectarlo a `control/agentes.json` (lo hace Claude cuando haya agentes funcionando).
- **Explorador probado en GitHub (30 nov 2026)** con Claude: funciona (plan gratis y privacidad). Los precios salieron vacíos porque desde EE. UU. se ven en dólares → resuelto con la decisión de precios oficiales (ver abajo).
- **Agente Explorador (27 nov 2026):** primer agente de los 8. Una vez al día (GitHub Actions, 06:10) visita las páginas oficiales de precios, plan gratis, ofertas y privacidad de las 10 IAs. Usa DeepSeek y un navegador sin pantalla para las webs que cargan con JavaScript. **No escribe en `data/`**: deja lo encontrado en `agentes/bandeja/<slug>.json`, con la URL exacta y una cita literal de cada dato, para que el Verificador lo revise. Su parte del panel «La cocina» está en `control/agentes.json` y su registro en `agentes/registro/explorador.json`. Freno de emergencia: si existe `agentes/PARADA`, no hace nada.

## PENDIENTE (en orden)
1. **Agentes (los hace Kilo).** El Explorador ya está (1 de 8). Faltan: Verificador, Redactor, Revisor, Publicador, Vigilante, Archivista y Analista.
2. **Comprar tokentapas.com el martes 1 dic 2026** en Cloudflare Registrar y conectarlo al proyecto de Pages «tokentapas».
3. **Rellenar los datos del titular** en `src/lib/titular.ts` (nombre, NIF, correo y localidad) antes de usar el dominio definitivo. Los pide la ley.
4. **Cloudflare Web Analytics:** crear el token y ponerlo como variable `PUBLIC_CF_ANALYTICS_TOKEN` en Cloudflare Pages.
5. **Google Search Console**, cuando ya esté el dominio.
6. **AdSense**, cuando haya dominio y contenido real.
7. **Tarea programada de Claude para el Vigilante** (avisos al móvil), cuando ya existan los agentes.

## Pendiente de decidir (Sergio)
- Nada por ahora.

## Ojo con GitHub Actions
Los 2.000 minutos gratis al mes se comparten entre todos los repos **privados** de Sergio. En noviembre se agotaron (bolets-catalunya, signal-bot, hidden-barcelona). Por eso: tokentapas pasó a público, se desactivaron las Actions de signal-bot y de bolets-catalunya (esta hasta la próxima temporada, cuando además hay que actualizar sus APIs) y se borró crypto-regime-mcp.

## Decisiones de Sergio (no cambiar sin preguntarle)
- Nombre TokenTapas, logo de la gilda y estilo de bar con toque humano: **que no parezca hecha con IA**.
- **No usar la palabra «España» en la web.** La web es para cualquiera que hable español (también Sudamérica).
- **Precios tal cual los da la compañía (30 nov 2026):** precio oficial con su moneda (normalmente dólares) y la nota fija «Los impuestos dependen de tu país». Nada de pasar a euros ni sumar IVA español. Hay que adaptar `docs/FORMATO-DATOS.md` (hoy pide `precio_eur_mes`), la web (Claude) y el Explorador (Kilo).
- Las 10 IAs: ChatGPT, Claude, Gemini, Copilot, Perplexity, DeepSeek, Mistral (Le Chat), Meta AI, Qwen y Kimi. Grok está descartado. Claude lleva un apartado extra, «Claude a fondo» (Skills y conectores).
- Estructura: La carta (10 IAs), Novedades, Por temática (solo enlaces con una frase y la etiqueta gratis/de pago) y Guías.
- Reparto: **Kilo hace los agentes y Claude hace la web.** Claude no tiene permiso de escritura en el GitHub de Sergio: deja los cambios en esta carpeta y se suben al repositorio.
- Todo gratis siempre que se pueda. Descartado WordPress.
- Avisos del Vigilante **solo por Claude** (tarea programada con notificación al móvil). Ni Telegram ni correo.
- Agente Analista: tráfico, de dónde vienen las visitas, qué páginas funcionan, SEO y mejoras.
- **Analista con consulta (27 nov 2026, sustituye a «sin supervisión»):** no aplica cambios solo. Consulta a Sergio cada cambio, le explica el porqué y Sergio decide.
- **Panel de control «La cocina» (27 nov 2026):** mesa de control total, separada de la web pública pero online. Los agentes son autónomos (trabajan solos, sin órdenes de Sergio). En el panel Sergio solo los ve: **sin botones por agente**, con **un único botón de emergencia** para pararlos todos. Sí puede aprobar o rechazar las propuestas (con su explicación) y ver las visitas y los avisos del Vigilante. Sin enlaces desde la web y protegido con acceso privado. El panel lo hace Claude; la conexión de los agentes con el panel, Kilo.
- **Portada: de momento no se añade nada más** (27 nov 2026). Descartadas por ahora «El chivato de precios», «Gratis hoy», «La oferta de la casa» y «Pregúntale al camarero».
- Descartados: «¿está caída tal IA?», versión en catalán, fichas medias, directorio automático de IAs y basar temas en el oficio de Sergio.
- Nunca inventar datos: si algo no está comprobado, la web pone «por confirmar».

## Agentes previstos (GitHub Actions, con DeepSeek como cerebro; los hace Kilo)
Explorador, Verificador, Redactor, Revisor, Publicador, Vigilante, Archivista (guarda el historial) y Analista. La tapa del día la eligen el Explorador y el Redactor.

## Publicidad
La web necesita **AdSense** (anuncios en webs). AdMob es solo para apps. Se usa la misma cuenta de Google que en Hidden Barcelona, pero AdSense se aprueba aparte y con dominio propio. Se pueden reutilizar las reglas para que los anuncios no molesten de `C:\Users\safer\Desktop\hidden-barcelona\app\www\ads.js` y el consentimiento RGPD de Google. Para activar los anuncios en la web: `anunciosActivos` en `src/lib/titular.ts`.

## Cómo funciona por dentro
- `src/` → la web (la hace Claude). `data/` → los datos (los escriben los agentes). `public/` → logo, favicon, og.png y robots.
- `agentes/` → los agentes (los hace Kilo): código en `agentes/explorador/`, lo que encuentran en `agentes/bandeja/`, su registro en `agentes/registro/` y el freno en `agentes/PARADA`. Las tareas programadas están en `.github/workflows/`.
- Probar en tu ordenador: `npm install` y después `npm run dev` → http://localhost:4321
- `src/components/IaCard.astro` ya no se usa (se puede borrar).

## Memoria
También hay una nota «Proyecto: TokenTapas» en el cuaderno «Claude» de Gemini Notebook, con la misma información.
