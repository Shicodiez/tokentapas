// Dibujo de las imágenes para compartir (1200x630, PNG): marco de madera, pizarra y letra de tiza.
// Lo usan las novedades (src/lib/imagen-novedad.ts) y el resto de páginas (integraciones/og-paginas.mjs).
// JavaScript normal (sin cosas de Vite) para poder usarlo en los dos sitios.
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const fuente = (f) => fs.readFileSync(path.join(process.cwd(), 'node_modules/@fontsource/kalam/files', f));
let fuentes = null;
const cargarFuentes = () => (fuentes ??= [
  { name: 'Kalam', data: fuente('kalam-latin-700-normal.woff'), weight: 700, style: 'normal' },
  { name: 'Kalam', data: fuente('kalam-latin-400-normal.woff'), weight: 400, style: 'normal' },
  // Letras de otros idiomas (ş, ğ, ł, ő…)
  { name: 'Kalam ext', data: fuente('kalam-latin-ext-700-normal.woff'), weight: 700, style: 'normal' },
  { name: 'Kalam ext', data: fuente('kalam-latin-ext-400-normal.woff'), weight: 400, style: 'normal' },
]);

const TIZA = '#F1EFE6', ALBERO = '#E8B23A', PIZARRA = '#23302A';
const tamTitulo = (t) => { const n = t.length; return n <= 34 ? 66 : n <= 52 ? 58 : n <= 72 ? 50 : 44; };
const el = (type, style, children) => ({ type, props: { style, children } });

/** @param {{ titulo: string, etiqueta: string, destacado?: string|null, dibujoSvg?: string, dibujoPng?: Buffer }} o  dibujoPng: 840x1040, apoyado abajo (tarjetas del test) */
export async function pizarraOg(o) {
  const ilustracion = o.dibujoPng ? `data:image/png;base64,${o.dibujoPng.toString('base64')}` : 'data:image/svg+xml;base64,' + Buffer.from(o.dibujoSvg).toString('base64');
  const arbol = el('div', { width: 1200, height: 630, display: 'flex', padding: 26, background: '#8A5A33' }, [
    el('div', {
      width: 1148, height: 578, boxSizing: 'border-box', display: 'flex', borderRadius: 10, padding: '44px 40px 40px 56px', overflow: 'hidden',
      background: `radial-gradient(ellipse at 20% 15%, #34433B 0%, ${PIZARRA} 55%, #1C2722 100%)`,
      fontFamily: 'Kalam, Kalam ext', color: TIZA,
    }, [
      el('div', { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, paddingRight: 24 }, [
        el('div', { display: 'flex', fontSize: 28, color: '#C9C6B8', fontWeight: 400 }, o.etiqueta),
        el('div', { display: 'flex', borderTop: '3px dashed rgba(241,239,230,.35)', marginTop: 10, marginBottom: 26, width: 260 }),
        el('div', { display: 'flex', flex: 1, alignItems: 'center' },
          el('div', { display: 'flex', fontSize: tamTitulo(o.titulo) + (o.dibujoPng ? 14 : 0), fontWeight: 700, lineHeight: 1.12 }, o.titulo)),
        o.destacado ? el('div', { display: 'flex', fontSize: 40, fontWeight: 700, color: ALBERO, marginTop: 18 }, o.destacado) : el('div', { display: 'flex' }),
      ]),
      o.dibujoPng
        ? el('div', { display: 'flex', width: 450, height: 557, marginTop: -23, marginRight: -24 }, { type: 'img', props: { src: ilustracion, width: 450, height: 557 } })
        : el('div', { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 420 }, { type: 'img', props: { src: ilustracion, width: 400, height: 400 } }),
    ]),
  ]);
  const svg = await satori(arbol, { width: 1200, height: 630, fonts: cargarFuentes() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
