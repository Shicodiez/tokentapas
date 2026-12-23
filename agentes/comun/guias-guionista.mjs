// Qué guías son del Guionista (23 dic 2026). En data/guias-fondo/ conviven las
// suyas con las de Claude (comparativas, empresas, «¿Se te ha atascado?»…).
// Las suyas son solo las que él marca como publicadas en temas.json.
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function ultimaGuiaDelGuionista(temas, hoy) {
  let mejor = null;
  for (const t of Array.isArray(temas) ? temas : []) {
    const fecha = t?.fecha_publicada;
    if (t?.estado !== 'publicada' || !ES_FECHA.test(fecha ?? '') || fecha > hoy) continue;
    if (!mejor || fecha > mejor.fecha) mejor = { fecha, slug: t.slug, titulo: t.titulo ?? t.tema ?? t.slug };
  }
  return mejor;
}
