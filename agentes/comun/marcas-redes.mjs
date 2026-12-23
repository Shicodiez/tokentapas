// Marca de las redes donde el enlace se copia o se escribe a mano (fallo 6, 23 dic 2026).
// Cloudflare Web Analytics no guarda lo que va detrás de «?», así que la marca va en la propia dirección:
// tokentapas.com/ig/trucos/x/ y tokentapas.com/tt/trucos/x/ enseñan la misma página que /trucos/x/ (reglas en public/_redirects, sin saltar de una a otra).
// La etiqueta canonical de la página sigue siendo la de siempre: para Google no hay páginas repetidas.
// Si se cambia una marca, los enlaces de los vídeos ya publicados dejan de funcionar: no cambiarlas ni borrarlas.
export const MARCAS = { instagram: 'ig', tiktok: 'tt' };
export const conPrefijo = (ruta, red) => `/${MARCAS[red]}${ruta.startsWith('/') ? ruta : `/${ruta}`}`;
// Separa la marca de la dirección: «/ig/trucos/x/» → { red: 'instagram', ruta: '/trucos/x/' }. «/ig/» a secas enseña /videos/.
export function sinPrefijo(ruta) {
  for (const [red, m] of Object.entries(MARCAS)) {
    if (ruta === `/${m}` || ruta === `/${m}/`) return { red, ruta: '/videos/' };
    if (ruta.startsWith(`/${m}/`)) return { red, ruta: ruta.slice(m.length + 1) };
  }
  return { red: null, ruta };
}
export const reglasDe = (m) => [`/${m} /${m}/ 301`, `/${m}/ /videos/ 200`, `/${m}/* /:splat 200`];
export const faltanReglas = (redirects) => {
  const hay = new Set(String(redirects ?? '').split('\n').map((l) => l.trim().replace(/\s+/g, ' ')));
  return Object.values(MARCAS).flatMap(reglasDe).filter((r) => !hay.has(r));
};
