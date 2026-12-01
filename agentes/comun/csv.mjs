export function leerCSV(texto) {
  const crudo = String(texto ?? '').replace(/^\uFEFF/, '');
  const filas = [];
  let fila = [];
  let campo = '';
  let entreComillas = false;
  let i = 0;

  while (i < crudo.length) {
    const c = crudo[i];

    if (entreComillas) {
      if (c === '"') {
        if (crudo[i + 1] === '"') {
          campo += '"';
          i += 2;
          continue;
        }
        entreComillas = false;
        i += 1;
        continue;
      }
      campo += c;
      i += 1;
      continue;
    }

    if (c === '"') {
      entreComillas = true;
      i += 1;
      continue;
    }
    if (c === ',') {
      fila.push(campo);
      campo = '';
      i += 1;
      continue;
    }
    if (c === '\r') {
      i += 1;
      continue;
    }
    if (c === '\n') {
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = '';
      i += 1;
      continue;
    }
    campo += c;
    i += 1;
  }

  if (campo.length > 0 || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }

  if (filas.length === 0) return { columnas: [], filas: [] };
  const columnas = filas[0].map((c) => c.trim());
  const salida = [];
  for (const linea of filas.slice(1)) {
    if (linea.every((c) => String(c).trim() === '')) continue;
    const objeto = {};
    columnas.forEach((col, idx) => {
      objeto[col] = linea[idx] ?? '';
    });
    salida.push(objeto);
  }
  return { columnas, filas: salida };
}
