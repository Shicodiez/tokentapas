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

// Aviso si hace dos días o más que no entra una descarga buena de LMArena.
export function rankingParado(datos, hoy) {
  const dia = String(datos?.descargado ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return 'No se sabe cuándo se descargó el ranking de LMArena.';
  const dias = Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${dia}T12:00:00Z`)) / 86400000);
  return dias >= 2 ? `El ranking de LMArena lleva ${dias} días sin actualizarse. El motivo está en los avisos del Verificador.` : null;
}
