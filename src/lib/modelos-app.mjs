// Modelo del ranking frente al de la app gratis (fallo 5, 23 dic 2026). Código puro: lo usan la web y el Vigilante.
const limpio = (s) => String(s ?? '').replace(/\([^)]*\)/g, ' ').replace(/[\s_-]+/g, ' ').trim().toLowerCase();

// Une cada fila del ranking de hoy con lo que se sabe de su app. estado: «igual», «otro» o «confirmar».
export function compararConApp(datos, tarea, filas) {
  const tipo = datos?.tareas?.[tarea];
  if (!tipo) return null;
  return filas.map((f) => {
    const app = datos[tipo]?.[f.slug] ?? null;
    const estado = !app?.modelo ? 'confirmar' : (app.mismos ?? []).some((m) => limpio(m) === limpio(f.modelo)) ? 'igual' : 'otro';
    return { slug: f.slug, ranking: f.modelo, app, estado };
  });
}
