import { defineConfig } from 'astro/config';

// Dirección definitiva. Mientras no esté el dominio, Cloudflare Pages sirve la web en *.pages.dev
export default defineConfig({
  site: 'https://tokentapas.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
