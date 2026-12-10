// Imagen de cada novedad (1200x630, PNG): pizarra con la ilustración de su tipo,
// y encima, con letra de tiza, el título y el nombre de la IA. Sirve en la página y al compartir.
// @ts-ignore (módulo JS)
import { pizarraOg } from './pizarra-og.mjs';

// Solo 4 tipos (4 dic 2026, web sin nada de pago). Los antiguos de precios y planes ya no existen.
export const TIPOS = ['funcion-nueva', 'modelo-nuevo', 'privacidad', 'otra'] as const;
export type Tipo = (typeof TIPOS)[number];

const dibujos = import.meta.glob<string>('./tipos/*.svg', { eager: true, query: '?raw', import: 'default' });
const dibujo = (tipo: Tipo) => dibujos[`./tipos/${tipo}.svg`] ?? dibujos['./tipos/otra.svg'];

export async function imagenNovedad(opc: { titulo: string; ia?: string | null; tipo: Tipo; fecha?: string }): Promise<Buffer> {
  return pizarraOg({ titulo: opc.titulo, etiqueta: 'TokenTapas · Novedades', destacado: opc.ia ?? null, dibujoSvg: dibujo(opc.tipo) });
}
