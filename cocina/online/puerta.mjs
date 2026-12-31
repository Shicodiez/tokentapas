// La cocina de TokenTapas, en internet y con contraseña. Vive en Cloudflare Pages (proyecto «cocina-tokentapas»); desde el 18 dic 2026 se sube sola desde GitHub (.github/workflows/cocina.yml).
// La contraseña es el secreto CLAVE del proyecto: la pone Sergio y no está en ningún archivo. Si falta o tiene menos de 12 letras, no entra nadie.
// Al entrar se guarda una cookie firmada que dura 30 días. Cambiar CLAVE echa a todo el mundo.
const DIAS = 30, GALLETA = '__Host-cocina', cod = new TextEncoder();
const PAGINA = /*PAGINA*/'';
const CAB = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function firma(clave, texto) {
  const k = await crypto.subtle.importKey('raw', cod.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, cod.encode(texto)));
}
// compara siempre entero, para que el tiempo que tarda no dé pistas
const igual = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function dentro(req, clave) {
  const c = (req.headers.get('Cookie') ?? '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${GALLETA}=`));
  const [hasta, f] = (c ?? '').slice(GALLETA.length + 1).split('.');
  return /^\d{10}$/.test(hasta ?? '') && Number(hasta) > Date.now() / 1000 && igual(f ?? '', await firma(clave, `sesion|${hasta}`));
}
const puerta = (aviso = '', estado = 200) => new Response(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>La cocina · TokenTapas</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#15110E;color:#F5E9D8;font:18px/1.5 system-ui,sans-serif}form{width:min(340px,88vw);background:#241A14;border:1px solid #3A2B21;border-radius:14px;padding:24px;box-sizing:border-box}h1{margin:0 0 4px;font-size:1.6rem;color:#FFB45E}p{margin:0 0 16px;color:#B8A894}label{display:block;margin-bottom:6px;font-weight:700}input,button{font:inherit;width:100%;box-sizing:border-box;padding:12px;border-radius:10px;min-height:48px}input{border:1px solid #B8A894;background:#FFF8EC;color:#2A1E15}button{margin-top:14px;border:0;background:#7A8F3A;color:#fff;font-weight:700;cursor:pointer}.mal{color:#FF9C88;margin:12px 0 0}</style></head>
<body><form method="post" action="/"><h1>La cocina</h1><p>Solo personal autorizado.</p><label for="c">Contraseña</label><input id="c" name="clave" type="password" autocomplete="current-password" required autofocus><button>Entrar</button>${aviso ? `<p class="mal" role="alert">${aviso}</p>` : ''}</form></body></html>`,
  { status: estado, headers: { ...CAB, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });

// Intentos fallidos (31 dic 2026): 5 por conexión o 60 entre todas y se cierra 15 minutos, también para la contraseña buena.
// Se apuntan en la caché de Cloudflare (una por centro de datos) y en la memoria. Quien ya está dentro no se entera.
const ESPERA = 900, TOPE = 5, TOPE_TODOS = 60, memoria = new Map();
const quien = (req) => { const ip = req.headers.get('CF-Connecting-IP') ?? 'nadie'; return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; };
const hoja = (n) => `https://cocina-tokentapas.pages.dev/__intentos/${encodeURIComponent(n)}`;
async function fallos(n) {
  const ahora = Date.now() / 1000, m = memoria.get(n);
  let c = null; try { c = await (await caches.default.match(hoja(n)))?.json(); } catch { /* sin caché vale la memoria */ }
  return Math.max(...[m, c].map((x) => (x && x.hasta > ahora ? x.n : 0)));
}
async function apuntar(n) {
  const x = { n: (await fallos(n)) + 1, hasta: Date.now() / 1000 + ESPERA };
  if (memoria.size > 500) memoria.clear();
  memoria.set(n, x);
  try { await caches.default.put(hoja(n), new Response(JSON.stringify(x), { headers: { 'Cache-Control': `max-age=${ESPERA}` } })); } catch { /* sin caché vale la memoria */ }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url); const clave = String(env.CLAVE ?? '');
    if (u.pathname !== '/') return new Response('No hay nada aquí.', { status: 404, headers: { ...CAB, 'Content-Type': 'text/plain; charset=utf-8' } });
    if (clave.length < 12) return puerta('La cocina está cerrada: falta poner una contraseña de 12 letras o más en Cloudflare.', 503);
    if (req.method === 'POST') {
      const yo = quien(req);
      if ((await fallos(yo)) >= TOPE || (await fallos('todos')) >= TOPE_TODOS) return puerta('Demasiados intentos. Espera 15 minutos y vuelve a probar.', 429);
      const dicha = String((await req.formData().catch(() => new FormData())).get('clave') ?? '').slice(0, 200);
      if (!igual(await firma('cocina', dicha), await firma('cocina', clave))) { await apuntar(yo); await apuntar('todos'); await new Promise((r) => setTimeout(r, 1500)); return puerta('Esa no es. Prueba otra vez.', 401); }
      const hasta = Math.floor(Date.now() / 1000) + DIAS * 86400;
      return new Response(null, { status: 303, headers: { ...CAB, Location: '/', 'Set-Cookie': `${GALLETA}=${hasta}.${await firma(clave, `sesion|${hasta}`)}; Path=/; Max-Age=${DIAS * 86400}; HttpOnly; Secure; SameSite=Lax` } });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: CAB });
    return (await dentro(req, clave)) ? new Response(PAGINA, { headers: { ...CAB, 'Content-Security-Policy': "frame-ancestors 'none'" } }) : puerta();
  },
};
