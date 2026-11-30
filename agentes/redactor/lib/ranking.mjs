export const TIPOS = [
  'sube-precio',
  'baja-precio',
  'cambio-planes',
  'oferta',
  'gratis',
  'funcion-nueva',
  'modelo-nuevo',
  'privacidad',
  'otra',
];

export const PRIORIDAD = {
  'sube-precio': 1,
  'baja-precio': 1,
  'modelo-nuevo': 2,
  'cambio-planes': 3,
  oferta: 4,
  gratis: 5,
  privacidad: 6,
  'funcion-nueva': 7,
  otra: 8,
};

const ORIGEN = { robot: 0, blog: 1, github: 2 };

export const prioridadDe = (tipo) => PRIORIDAD[tipo] ?? 99;

export function esTipoValido(tipo) {
  return TIPOS.includes(tipo);
}

export function ordenarCandidatos(candidatos) {
  return [...candidatos].sort((a, b) => {
    return (
      prioridadDe(a.tipo) - prioridadDe(b.tipo) ||
      (ORIGEN[a.origen] ?? 9) - (ORIGEN[b.origen] ?? 9) ||
      String(b.fecha ?? '').localeCompare(String(a.fecha ?? '')) ||
      (a.orden ?? 99) - (b.orden ?? 99) ||
      String(a.titulo ?? '').localeCompare(String(b.titulo ?? ''))
    );
  });
}

export function candidatoUtil(candidato) {
  if (!candidato || !esTipoValido(candidato.tipo)) return false;
  if (!Array.isArray(candidato.urls) || candidato.urls.length === 0) return false;
  if (typeof candidato.textoFuente !== 'string' || candidato.textoFuente.trim().length < 100) return false;
  if (candidato.tipo === 'otra' && candidato.origen !== 'robot') return false;
  return true;
}
