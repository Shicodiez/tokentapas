// Bloques «**Actualización del …:**» que ya tenía una novedad publicada
// (9 dic 2026). El Revisor, el filtro de calidad y la herramienta de rehacer
// tienen que verlos igual: son contenido viejo que se conserva tal cual y no
// forma parte de las secciones del reportaje.

export const RE_ACTUALIZACION = /^\*\*Actualización del .+?:\*\*/i;

export function esActualizacion(texto) {
  return RE_ACTUALIZACION.test(String(texto ?? '').trim());
}

// Devuelve el cuerpo sin los bloques de actualización y la lista de bloques,
// en el mismo orden y con su texto original.
export function separarActualizaciones(cuerpo) {
  const bloques = String(cuerpo ?? '').split(/\n{2,}/);
  const actualizaciones = [];
  const resto = [];
  for (const bloque of bloques) {
    const limpio = bloque.trim();
    if (!limpio) continue;
    if (esActualizacion(limpio)) actualizaciones.push(limpio);
    else resto.push(bloque);
  }
  return { cuerpo: resto.join('\n\n').trim(), actualizaciones };
}
