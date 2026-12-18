// Demo para pedir el acceso «Standard» de Pinterest (Sergio + Claude, 18 dic 2026).
// Con «Trial», Pinterest solo deja crear Pines en su sandbox (zona de pruebas) y ahí no acepta vídeos.
// Así que esta demo hace la autorización completa contra el sandbox y crea un Pin de IMAGEN
// (la imagen para compartir del truco), visible solo para la cuenta tokentapas.
// La clave que sale de la autorización se usa en el momento y NO se guarda en ningún sitio.
// Se lanza a mano desde GitHub: workflow «Pinterest demo», con el código que sale detrás de «code=».
import { APP_ID, VUELTA } from './lib/pinterest.mjs';

// En el sandbox no se puede repetir el nombre del tablero de verdad («Trucos de IA»).
const TABLERO = 'Trucos de IA - pruebas';

const BASE = 'https://api-sandbox.pinterest.com/v5';
const PIN = {
  title: 'Cómo guardar respuestas en proyectos de ChatGPT',
  description: 'Guarda cualquier respuesta útil de ChatGPT en las fuentes de tu proyecto para reutilizarla en próximos chats. Más trucos, y qué IA usar para cada cosa, en tokentapas.com.',
  link: 'https://tokentapas.com/trucos/guarda-una-respuesta-de-chatgpt-en-tu-proyecto-para-reutilizarla/',
  alt_text: 'Tarjeta de TokenTapas con el truco para guardar respuestas de ChatGPT en un proyecto.',
  imagen: 'https://tokentapas.com/trucos/guarda-una-respuesta-de-chatgpt-en-tu-proyecto-para-reutilizarla/og.png',
};

const codigo = (process.env.PINTEREST_DEMO_CODE ?? '').trim().replace(/^.*code=/, '').replace(/&.*$/, '');
const secreto = process.env.PINTEREST_APP_SECRET;
if (!codigo) throw new Error('Falta el código: pega lo que sale detrás de «code=» al lanzar el workflow.');
if (!secreto) throw new Error('Falta el secreto PINTEREST_APP_SECRET.');

const limpiar = (s, token) => [token, codigo, secreto].filter(Boolean).reduce((t, x) => t.replaceAll(x, '***'), String(s));

async function api(token, camino, { metodo = 'GET', cuerpo, params = {} } = {}) {
  const url = new URL(`${BASE}/${camino}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(limpiar(`Pinterest (sandbox), ${metodo} ${camino}: ${r.status} ${d.message ?? ''}`, token));
  return d;
}

// 1. Cambiar el código de la autorización por una clave del sandbox (flujo OAuth).
console.log('1. Autorización (OAuth): cambio el código por una clave del sandbox…');
const r = await fetch(`${BASE}/oauth/token`, {
  method: 'POST',
  headers: {
    Authorization: `Basic ${Buffer.from(`${APP_ID}:${secreto}`).toString('base64')}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  },
  body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo, redirect_uri: VUELTA }).toString(),
  signal: AbortSignal.timeout(60000),
});
const claves = await r.json().catch(() => ({}));
if (!r.ok || !claves.access_token) throw new Error(limpiar(`No se ha podido sacar la clave: ${r.status} ${claves.message ?? claves.error ?? ''}`));
const token = claves.access_token;
console.log(`   Hecho. Permisos concedidos: ${claves.scope ?? '(no indicados)'}. La clave no se guarda.`);

// 2. Cuenta.
const yo = await api(token, 'user_account');
console.log(`2. Cuenta conectada: ${yo.username}`);

// 3. Tablero (en el sandbox los tableros son aparte de los de verdad; si no está, se crea).
let tablero = null;
let bookmark;
for (let i = 0; i < 40 && !tablero; i++) {
  const d = await api(token, 'boards', { params: { page_size: 250, ...(bookmark ? { bookmark } : {}) } });
  tablero = d.items?.find((b) => b.name === TABLERO) ?? null;
  bookmark = d.bookmark;
  if (!bookmark) break;
}
if (!tablero) tablero = await api(token, 'boards', { metodo: 'POST', cuerpo: { name: TABLERO, description: 'Trucos para sacar partido a las IAs, de tokentapas.com', privacy: 'PUBLIC' } });
console.log(`3. Tablero: «${tablero.name}» (${tablero.id})`);

// 4. Crear el Pin.
const pin = await api(token, 'pins', {
  metodo: 'POST',
  cuerpo: {
    board_id: tablero.id,
    title: PIN.title,
    description: PIN.description,
    link: PIN.link,
    alt_text: PIN.alt_text,
    media_source: { source_type: 'image_url', url: PIN.imagen },
  },
});
console.log(`4. PIN CREADO: ${pin.id} — https://www.pinterest.com/pin/${pin.id}/`);
console.log('   (Sandbox: solo lo ve la cuenta tokentapas.) No se ha guardado ninguna clave.');
