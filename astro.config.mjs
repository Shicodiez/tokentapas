import { defineConfig } from 'astro/config';

// Dirección actual de la web. Cuando se compre el dominio, cambiar a 'https://tokentapas.com'
// (y también la línea «Sitemap:» de public/robots.txt).
export default defineConfig({
  site: 'https://tokentapas.pages.dev',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
