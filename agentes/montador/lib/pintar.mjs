import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { ajustarTexto, quitarTraduccion } from './texto.mjs';

export const ANCHO = 1080;
export const ALTO = 1920;
export const FPS = 30;

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const TIZA = '#F1EFE6';
const ALBERO = '#E8B23A';
const PIZARRA = '#23302A';
const MADERA = '#8A5A33';
const GRIS = '#CFCBBD';

let fuentes = null;
function cargarFuentes() {
  if (!fuentes) {
    const dir = path.join(RAIZ, 'node_modules', '@fontsource', 'kalam', 'files');
    const leer = (f) => fs.readFileSync(path.join(dir, f));
    fuentes = [
      { name: 'Kalam', data: leer('kalam-latin-700-normal.woff'), weight: 700, style: 'normal' },
      { name: 'Kalam', data: leer('kalam-latin-400-normal.woff'), weight: 400, style: 'normal' },
    ];
  }
  return fuentes;
}

const el = (type, style, children) => ({ type, props: { style, children } });

const bloqueTexto = (texto, tam, maxAncho, extra = {}) =>
  el(
    'div',
    {
      display: 'flex',
      width: maxAncho,
      justifyContent: 'center',
      textAlign: 'center',
      fontSize: tam,
      fontWeight: 700,
      lineHeight: 1.2,
      ...extra,
    },
    texto,
  );

const pizarra = (hijos) =>
  el('div', { width: ANCHO, height: ALTO, display: 'flex', padding: 34, background: MADERA }, [
    el(
      'div',
      {
        width: 1012,
        height: 1852,
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        borderRadius: 16,
        overflow: 'hidden',
        padding: '250px 90px 350px 90px',
        background: `radial-gradient(ellipse at 22% 12%, #34433B 0%, ${PIZARRA} 55%, #1C2722 100%)`,
        fontFamily: 'Kalam',
        color: TIZA,
      },
      hijos,
    ),
  ]);

function portada(escena) {
  const titulo = ajustarTexto(escena.titulo, {
    maxAncho: 832,
    maxAlto: 760,
    tamMax: 100,
    tamMin: 58,
    cortarFrases: false,
  });
  return pizarra([
    el('div', { display: 'flex', fontSize: 46, fontWeight: 400, color: GRIS }, 'Truco del día'),
    el('div', { display: 'flex', borderTop: '3px dashed rgba(241,239,230,.35)', marginTop: 16, width: 220 }),
    el(
      'div',
      { display: 'flex', flex: 1, justifyContent: 'center', alignItems: 'center' },
      bloqueTexto(titulo.texto, titulo.tam, 832, { lineHeight: 1.16 }),
    ),
    el('div', { display: 'flex', justifyContent: 'center', fontSize: 60, fontWeight: 700, color: ALBERO }, 'TokenTapas'),
  ]);
}

function paso(escena) {
  const esFinal = escena.tipo === 'mas';
  const texto = quitarTraduccion(escena.texto ?? '');
  const ajuste = ajustarTexto(texto, {
    maxAncho: 832,
    maxAlto: 1040,
    tamMax: esFinal ? 96 : 92,
    tamMin: 58,
  });
  const etiqueta = esFinal ? 'Sigue en la web' : `Paso ${escena.numero} de ${escena.total}`;
  return pizarra([
    el('div', { display: 'flex', fontSize: 46, fontWeight: 400, color: GRIS }, etiqueta),
    el('div', { display: 'flex', borderTop: '3px dashed rgba(241,239,230,.35)', marginTop: 16, width: 220 }),
    el(
      'div',
      { display: 'flex', flex: 1, justifyContent: 'center', alignItems: 'center' },
      bloqueTexto(ajuste.texto, ajuste.tam, 832, { lineHeight: 1.22 }),
    ),
  ]);
}

function cierre() {
  return pizarra([
    el(
      'div',
      {
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      },
      [
        el('div', { display: 'flex', fontSize: 56, fontWeight: 400, color: TIZA, textAlign: 'center' }, 'Más trucos cada día en'),
        el('div', { display: 'flex', fontSize: 100, fontWeight: 700, color: ALBERO, marginTop: 24 }, 'tokentapas.com'),
      ],
    ),
  ]);
}

function arbolDe(escena) {
  if (escena.tipo === 'portada') return portada(escena);
  if (escena.tipo === 'cierre') return cierre();
  return paso(escena);
}

export async function dibujarPng(escena) {
  const svg = await satori(arbolDe(escena), { width: ANCHO, height: ALTO, fonts: cargarFuentes() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: ANCHO } }).render().asPng();
}
