# TokenTapas — estado

Web: Astro (páginas estáticas, buenas para Google). Estilo cálido «de tapas».
- `src/` → la web (la hace Claude)
- `data/` → los datos (los rellenan los agentes que hace Kilo). Formato: `docs/FORMATO-DATOS.md`
- `src/lib/titular.ts` → datos legales del titular (rellenar antes del dominio definitivo) y `anunciosActivos`.

Probar en local: `npm install` y luego `npm run dev` → http://localhost:4321
Publicar: Cloudflare Pages, comando `npm run build`, carpeta de salida `dist`.
Estadísticas: variable de entorno `PUBLIC_CF_ANALYTICS_TOKEN` en Cloudflare Pages.

## Hecho (27 nov 2026)
- Base de la web: portada, las 10 IAs (ficha de cada una), novedades, por temática, guías (en preparación), aviso legal, privacidad, cookies, 404, sitemap y robots.

## Pendiente
- Subir a GitHub y conectar con Cloudflare Pages.
- Agentes (Kilo).
- Dominio tokentapas.com (martes 1 dic 2026).
- Imagen para compartir en redes (`public/og.png`).
