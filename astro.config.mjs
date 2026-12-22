import { defineConfig } from 'astro/config';
import idiomas from './integraciones/idiomas.mjs';
import ogPaginas from './integraciones/og-paginas.mjs';
import controlCalidad from './integraciones/control-calidad.mjs';

// Dirección de la web (dominio propio conectado el 9 dic 2026).
// Si cambia, cambiar también la línea «Sitemap:» de public/robots.txt.
export default defineConfig({
  site: 'https://tokentapas.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Primero las versiones en otros idiomas; después, la imagen propia de cada página al compartirla (plan de promoción, fase 1)
  // Al final, el control de calidad (auditoría del 22 dic 2026): si una plantilla se rompe, no se publica.
  integrations: [idiomas(), ogPaginas(), controlCalidad()],
});
