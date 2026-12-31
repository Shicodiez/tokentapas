// Datos del responsable de la web (los pide la ley: LSSI y RGPD).
// NO se escriben aquí para que no salgan en GitHub: se ponen como variables en Cloudflare Pages
// (Ajustes > Variables): TITULAR_NOMBRE, TITULAR_NIF, TITULAR_EMAIL y TITULAR_LOCALIDAD.
// Para probar en tu ordenador, ponlas en un archivo .env (no se sube a GitHub).
const v = (x: string | undefined) => (x && x.trim() ? x.trim() : null);
export const titular = {
  nombre: v(import.meta.env.TITULAR_NOMBRE),       // Nombre y apellidos
  nif: v(import.meta.env.TITULAR_NIF),             // NIF
  email: v(import.meta.env.TITULAR_EMAIL),         // Correo de contacto
  domicilio: v(import.meta.env.TITULAR_LOCALIDAD), // Localidad
};
export const titularCompleto = Object.values(titular).every(Boolean);
export const anunciosActivos = false; // Pasará a true cuando AdSense y el banner de cookies certificado estén listos
export const ACTUALIZADO_LEGAL = '22 de diciembre de 2026';

// Autor de los artículos para Google: TokenTapas (Sergio, 31 dic 2026; antes iba su nombre).
// Su nombre queda solo en las páginas legales, donde lo pide la ley.
export const autorArticulo = (site: URL | undefined) =>
  ({ '@type': 'Organization', name: 'TokenTapas', url: new URL('/', site).href });
