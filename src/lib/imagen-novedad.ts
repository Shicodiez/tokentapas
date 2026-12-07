// Imagen de cada novedad (1200x630, PNG): pizarra con la ilustración de su tipo,
// y encima, con letra de tiza, el título y el nombre de la IA. Sirve en la página y al compartir.
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

// Solo 4 tipos (4 dic 2026, web sin nada de pago). Los antiguos de precios y planes ya no existen.
export const TIPOS = ['funcion-nueva', 'modelo-nuevo', 'privacidad', 'otra'] as const;
export type Tipo = (typeof TIPOS)[number];

const dibujos = import.meta.glob<string>('./tipos/*.svg', { eager: true, query: '?raw', import: 'default' });
const dibujo = (tipo: Tipo) => dibujos[`./tipos/${tipo}.svg`] ?? dibujos['./tipos/otra.svg'];

const fuente = (f: string) => fs.readFileSync(path.join(process.cwd(), 'node_modules/@fontsource/kalam/files', f));
let fuentes: any[] | null = null;
const cargarFuentes = () => (fuentes ??= [
  { name: 'Kalam', data: fuente('kalam-latin-700-normal.woff'), weight: 700, style: 'normal' },
  { name: 'Kalam', data: fuente('kalam-latin-400-normal.woff'), weight: 400, style: 'normal' },
]);

const TIZA = '#F1EFE6', ALBERO = '#E8B23A', PIZARRA = '#23302A';

function tamTitulo(t: string) {
  const n = t.length;
  return n <= 34 ? 66 : n <= 52 ? 58 : n <= 72 ? 50 : 44;
}

const el = (type: string, style: any, children?: any) => ({ type, props: { style, children } });

export async function imagenNovedad(opc: { titulo: string; ia?: string | null; tipo: Tipo; fecha?: string }): Promise<Buffer> {
  const ilustracion = 'data:image/svg+xml;base64,' + Buffer.from(dibujo(opc.tipo)).toString('base64');
  const arbol = el('div', {
    width: 1200, height: 630, display: 'flex', padding: 26, background: '#8A5A33',
  }, [
    el('div', {
      flex: 1, display: 'flex', borderRadius: 10, padding: '44px 40px 40px 56px',
      background: `radial-gradient(ellipse at 20% 15%, #34433B 0%, ${PIZARRA} 55%, #1C2722 100%)`,
      fontFamily: 'Kalam', color: TIZA,
    }, [
      el('div', { display: 'flex', flexDirection: 'column', flex: 1, paddingRight: 24 }, [
        el('div', { display: 'flex', fontSize: 28, color: '#C9C6B8', fontWeight: 400 }, 'TokenTapas · Novedades'),
        el('div', { display: 'flex', borderTop: '3px dashed rgba(241,239,230,.35)', marginTop: 10, marginBottom: 26, width: 260 }),
        el('div', { display: 'flex', flex: 1, alignItems: 'center' },
          el('div', { display: 'flex', fontSize: tamTitulo(opc.titulo), fontWeight: 700, lineHeight: 1.12 }, opc.titulo)),
        opc.ia ? el('div', { display: 'flex', fontSize: 40, fontWeight: 700, color: ALBERO, marginTop: 18 }, opc.ia) : el('div', { display: 'flex' }),
      ]),
      el('div', { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 420 },
        { type: 'img', props: { src: ilustracion, width: 400, height: 400 } }),
    ]),
  ]);
  const svg = await satori(arbol as any, { width: 1200, height: 630, fonts: cargarFuentes() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
