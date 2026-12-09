import { defineConfig } from 'astro/config';

// Dirección de la web (dominio propio conectado el 9 dic 2026).
// Si cambia, cambiar también la línea «Sitemap:» de public/robots.txt.
export default defineConfig({
  site: 'https://tokentapas.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
