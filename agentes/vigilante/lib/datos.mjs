import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { clavesDePagoEnDatos } from '../../comun/sin-pago.mjs';

export async function listarJsonRecursivo(dir) {
  const salida = [];
  let entradas = [];
  try {
    entradas = await readdir(dir, { withFileTypes: true });
  } catch {
    return salida;
  }
  for (const entrada of entradas.sort((a, b) => a.name.localeCompare(b.name))) {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      salida.push(...(await listarJsonRecursivo(ruta)));
    } else if (entrada.isFile() && entrada.name.endsWith('.json')) {
      salida.push(ruta);
    }
  }
  return salida;
}

export function avisosDeCamposDePago(valor, origen) {
  const claves = clavesDePagoEnDatos(valor);
  if (claves.length === 0) return [];
  return [
    {
      nivel: 'urgente',
      texto: `${origen}: quedan campos viejos de pago («${claves.slice(0, 3).join('», «')}»). Hay que quitarlos antes de publicar.`,
      agente: 'vigilante',
      tipo: 'pago',
    },
  ];
}
