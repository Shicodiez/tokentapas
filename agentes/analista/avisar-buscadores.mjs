// Avisa a Bing (y a los demás buscadores de IndexNow: indexnow.org) de las páginas que han cambiado. Claude, 1 ene 2027.
// Google no usa IndexNow: a Google no le llega nada de aquí. Solo se avisa de lo que está en el sitemap y ha cambiado de fecha desde el último aviso.
// La clave es pública por diseño: está en la raíz de la web para demostrar que el aviso es nuestro.
// Uso: node agentes/analista/avisar-buscadores.mjs [--prueba]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirJson, leerJson } from '../comun/util.mjs';

export const CLAVE = '028cf35867094e46a55547c2c28e33eb';
const WEB = 'https://tokentapas.com'; const RUTA = 'control/indexnow.json'; export const TOPE = 300;

export const delMapa = (xml) => Object.fromEntries([...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, b]) => [b.match(/<loc>([^<]+)<\/loc>/)?.[1], b.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? '']).filter(([u]) => u?.startsWith(`${WEB}/`)));
export const cambiadas = (mapa, avisadas) => Object.keys(mapa).filter((u) => !(u in avisadas) || avisadas[u] !== mapa[u]).slice(0, TOPE);

export async function avisar({ raiz, prueba = false, pedir = fetch }) {
  const r = await pedir(`${WEB}/sitemap.xml`, { headers: { 'user-agent': 'TokenTapas (aviso a buscadores)' } });
  if (!r.ok) throw new Error(`El sitemap contesta ${r.status}`);
  const mapa = delMapa(await r.text()); if (!Object.keys(mapa).length) throw new Error('El sitemap no trae direcciones');
  const k = await pedir(`${WEB}/${CLAVE}.txt`); if (!k.ok || (await k.text()).trim() !== CLAVE) throw new Error('La clave no está publicada en la web');
  const antes = await leerJson(path.join(raiz, RUTA), {}); const avisadas = antes.avisadas ?? {}; const lista = cambiadas(mapa, avisadas);
  if (!lista.length || prueba) return { avisadas: 0, pendientes: lista.length };
  const s = await pedir('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: 'tokentapas.com', key: CLAVE, urlList: lista }) });
  if (![200, 202].includes(s.status)) throw new Error(`IndexNow contesta ${s.status}: ${(await s.text()).slice(0, 200)}`);
  // se olvida lo que ya no está en el sitemap, para que el archivo no crezca
  const nuevas = Object.fromEntries(Object.keys(mapa).filter((u) => u in avisadas || lista.includes(u)).map((u) => [u, lista.includes(u) ? mapa[u] : avisadas[u]]));
  await escribirJson(path.join(raiz, RUTA), { fecha: new Date().toISOString().slice(0, 16), respuesta: s.status, ultimo_aviso: lista.length, avisadas: nuevas });
  return { avisadas: lista.length, respuesta: s.status };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await avisar({ raiz: process.cwd(), prueba: process.argv.includes('--prueba') })));
