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

// Lo ha intentado hoy y no ha salido: miércoles y jueves es info (mañana repite);
// el viernes, ojo, porque la semana se queda sin guía.
export function avisoGuionistaSinPublicar(registro, hoy) {
  if (registro?.fecha_dia !== hoy || registro.publicada || !(registro.intentos?.length > 0)) return null;
  const ultimo = new Date(`${hoy}T00:00:00Z`).getUTCDay() === 5;
  const motivo = String(registro.intentos.at(-1)?.errores?.[0] ?? 'sin motivo apuntado').slice(0, 140);
  return {
    nivel: ultimo ? 'ojo' : 'info',
    texto: `El Guionista no ha podido publicar su guía (${registro.intentos.at(-1).slug}): ${motivo}. ${ultimo ? 'Esta semana se queda sin guía.' : 'Mañana lo vuelve a intentar.'}`,
  };
}
