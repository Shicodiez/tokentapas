// Cambia el permiso de YouTube por uno nuevo con los permisos que pida el código (Sergio + Claude, 18 dic 2026).
// Lo lanza a mano youtube-permiso.yml con el código que sale detrás de «code=» al autorizar en Google.
// Comprueba que trae subir, leer y contestar comentarios, y que es del canal TokenTapas; solo entonces
// guarda la clave nueva en el secreto YOUTUBE_REFRESH_TOKEN (con REDES_LLAVERO). Nunca la escribe en pantalla.
import { llaveroGitHub } from './renovar.mjs';

const VUELTA = 'https://tokentapas.com/';
const CANAL_NOMBRE = /tokentapas/i;
const HACEN_FALTA = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtube.force-ssl',
];

const e = process.env;
const codigo = decodeURIComponent((e.YOUTUBE_CODE ?? '').trim().replace(/^.*[?&]code=/, '').replace(/&.*$/, ''));
for (const k of ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'REDES_LLAVERO']) if (!e[k]?.trim()) throw new Error(`Falta el secreto ${k}.`);
if (!codigo) throw new Error('Falta el código: pega lo que sale detrás de «code=».');
const ocultar = (s) => [codigo, e.YOUTUBE_CLIENT_SECRET, e.YOUTUBE_CLIENT_ID].reduce((t, x) => t.replaceAll(x, '***'), String(s));

const r = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ code: codigo, client_id: e.YOUTUBE_CLIENT_ID.trim(), client_secret: e.YOUTUBE_CLIENT_SECRET.trim(), redirect_uri: VUELTA, grant_type: 'authorization_code' }).toString(),
  signal: AbortSignal.timeout(60000),
});
const d = await r.json().catch(() => ({}));
if (!r.ok) throw new Error(ocultar(`Google no ha aceptado el código: ${r.status} ${d.error ?? ''} ${d.error_description ?? ''}`));
if (!d.refresh_token) throw new Error('Google no ha dado clave de larga duración (falta access_type=offline y prompt=consent en el enlace).');
const tiene = String(d.scope ?? '').split(' ');
const faltan = HACEN_FALTA.filter((p) => !tiene.includes(p));
if (faltan.length) throw new Error(`Faltan permisos (no se ha cambiado nada): ${faltan.map((p) => p.split('/').pop()).join(', ')}. Al autorizar hay que marcar todas las casillas.`);

const c = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${d.access_token}` } }).then((x) => x.json());
const canal = c.items?.[0]?.snippet?.title ?? '';
if (!CANAL_NOMBRE.test(canal)) throw new Error(`El permiso es de otro canal («${canal || 'ninguno'}»), no se ha cambiado nada. Entra con tokentapas@gmail.com.`);

if (!llaveroGitHub.sirve(e.REDES_LLAVERO.trim())) throw new Error('REDES_LLAVERO no sirve: no se ha guardado nada.');
if (!llaveroGitHub.guardar(e.REDES_LLAVERO.trim(), 'YOUTUBE_REFRESH_TOKEN', d.refresh_token)) throw new Error('No se ha podido guardar YOUTUBE_REFRESH_TOKEN.');
console.log(`Hecho: canal «${canal}», permisos ${HACEN_FALTA.map((p) => p.split('/').pop()).join(', ')}. YOUTUBE_REFRESH_TOKEN guardado en GitHub (no se ha escrito en ningún sitio más).`);
