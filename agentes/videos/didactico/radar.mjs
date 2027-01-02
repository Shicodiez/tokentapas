// Radar de lo recién salido (Sergio, 1 ene 2027: «quiero ser de los primeros en publicar utilidades que acaban de salir, repos, etc.»).
// Mira en GitHub los programas de IA nacidos hace 45 días o menos que más crecen, y las novedades oficiales de la web de los últimos 10 días.
// Solo deja una lista en control/radar-videos.json. NO recomienda nada: antes de hacer un vídeo hay que leer la página del proyecto
// y comprobar quién está detrás (las estrellas se compran). Uso: node agentes/videos/didactico/radar.mjs
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirJson, hoyMadrid, leerJson, sumarDias } from '../../comun/util.mjs';
const TEMAS = ['ai', 'llm', 'claude-code', 'ai-agents', 'mcp', 'chatgpt', 'local-ai', 'generative-ai', 'ollama'];
const LIBRES = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'GPL-3.0', 'AGPL-3.0', 'LGPL-3.0', 'MPL-2.0', 'ISC', 'Unlicense', 'CC0-1.0']);
// Lo que no se enseña nunca, aunque esté de moda
const NO = /uncensor|jailbreak|破甲|越狱|crack|bypass|undetect|anti-?detect|反检测|解锁|unlock|pirat|cheat|nsfw|porn|deepfake|face-?swap|keygen|account[- ]?(generator|creator)|free api key|reverse proxy|中转|卡网|downloader|scrap|trading|casino|betting|hack|exploit|malware|spam|fuck|f-ck/i;
// Lo que se puede enseñar, pero mirándolo con lupa
const CUIDADO = [[/control(s|ling)? your|computer[- ]use|it clicks|desktop (agent|control)|screen agent|remote control/i, 'maneja el ordenador por ti'], [/browser extension|extension/i, 'es una extensión: mirar qué permisos pide'], [/alpha|experimental|be careful|prototype/i, 'sus autores dicen que está verde']];
export function clasificar(r, hoy) {
  const txt = `${r.full_name} ${r.description ?? ''} ${(r.topics ?? []).join(' ')}`; const dias = Math.max(1, Math.round((Date.parse(hoy) - Date.parse(r.created_at)) / 864e5)); const motivos = [];
  if (NO.test(txt)) motivos.push('tema que no enseñamos'); if (!LIBRES.has(r.license?.spdx_id)) motivos.push('sin licencia libre'); if (r.fork || r.archived) motivos.push('copia o archivado');
  if (!/[a-z]{3}/i.test(r.description ?? '')) motivos.push('sin descripción'); if (/[\u4e00-\u9fff]{6}/.test(r.description ?? '')) motivos.push('solo en chino'); if ((Date.parse(hoy) - Date.parse(r.pushed_at)) / 864e5 > 14) motivos.push('parado más de 14 días');
  const forks = r.forks_count ?? 0; const cuidado = CUIDADO.filter(([re]) => re.test(txt)).map(([, m]) => m);
  if (r.stargazers_count > 2000 && forks < r.stargazers_count * .01) cuidado.push('muchas estrellas y casi nadie lo copia: pueden ser compradas');
  return { ok: !motivos.length, motivos, ficha: { nombre: r.full_name, url: `https://github.com/${r.full_name}`, que: String(r.description).slice(0, 200), nacio: r.created_at.slice(0, 10), estrellas: r.stargazers_count, al_dia: Math.round(r.stargazers_count / dias), copias: forks, licencia: r.license?.spdx_id, de: r.owner?.type === 'Organization' ? 'organización' : 'una persona', ...(cuidado.length && { cuidado }) } };
}
export async function radar({ raiz, token, pedir = fetch, hoy = hoyMadrid(), esperar = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const antes = await leerJson(path.join(raiz, 'control/radar-videos.json'), {}); const vistos = antes.vistos ?? {}; const todos = new Map(); const fallos = [];
  for (const t of TEMAS) {
    const q = encodeURIComponent(`topic:${t} created:>${sumarDias(hoy, -45)} stars:>200`);
    try {
      const r = await pedir(`https://api.github.com/search/repositories?q=${q}&sort=stars&per_page=50`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'tokentapas-radar', ...(token && { authorization: `Bearer ${token}` }) } });
      if (!r.ok) throw new Error(`GitHub ${r.status}`); for (const x of (await r.json()).items ?? []) todos.set(x.full_name, x);
    } catch (e) { fallos.push(`${t}: ${e.message}`); }
    await esperar(2500);
  }
  // Lo nacido hoy o ayer, sobre cualquier tema y con menos estrellas: un vídeo de novedad tiene que salir en 24 horas.
  const nacidos = new Map();
  for (const q of ['ai in:name,description,topics', 'llm in:name,description,topics', 'agent in:name,description,topics']) {
    try {
      const r = await pedir(`https://api.github.com/search/repositories?q=${encodeURIComponent(`${q} created:>=${sumarDias(hoy, -1)} stars:>20`)}&sort=stars&per_page=30`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'tokentapas-radar', ...(token && { authorization: `Bearer ${token}` }) } });
      if (!r.ok) throw new Error(`GitHub ${r.status}`); for (const x of (await r.json()).items ?? []) nacidos.set(x.full_name, x);
    } catch (e) { fallos.push(`nacidos: ${e.message}`); }
    await esperar(2500);
  }
  if (!todos.size) throw new Error(`El radar no ha encontrado nada. ${fallos.join('; ')}`);
  const c = [...todos.values()].map((x) => clasificar(x, hoy)); const repos = c.filter((x) => x.ok).map((x) => ({ ...x.ficha, ...(vistos[x.ficha.nombre] ? {} : { nuevo: true }) })).sort((a, b) => b.al_dia - a.al_dia).slice(0, 25);
  for (const r of repos) vistos[r.nombre] ??= hoy;
  const carpeta = path.join(raiz, 'data/novedades'); const novedades = [];
  for (const f of (await readdir(carpeta)).filter((x) => x.slice(0, 10) >= sumarDias(hoy, -10)).sort().reverse()) { const t = await readFile(path.join(carpeta, f), 'utf8'); novedades.push({ fecha: f.slice(0, 10), titulo: t.match(/^titulo: "?(.*?)"?$/m)?.[1], resumen: t.match(/^resumen: "?(.*?)"?$/m)?.[1], pagina: `/novedades/${f.replace(/\.md$/, '')}/` }); }
  const sal = { nota: 'Lista para elegir, no para recomendar: antes de un vídeo, leer la página del proyecto y mirar quién está detrás.', fecha: hoy, de_hoy_o_ayer: [...nacidos.values()].filter((x) => x.created_at?.slice(0, 10) >= sumarDias(hoy, -1)).map((x) => clasificar(x, hoy)).filter((x) => x.ok).map((x) => x.ficha).sort((a, b) => b.estrellas - a.estrellas).slice(0, 15), repos, novedades, descartados: c.filter((x) => !x.ok).length, ...(fallos.length && { fallos }), vistos: Object.fromEntries(Object.entries(vistos).filter(([, f]) => f >= sumarDias(hoy, -90))) };
  await escribirJson(path.join(raiz, 'control/radar-videos.json'), sal); return sal;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const s = await radar({ raiz: process.cwd(), token: process.env.GITHUB_TOKEN }); console.log(`${s.repos.length} programas (${s.repos.filter((r) => r.nuevo).length} nuevos), ${s.descartados} descartados, ${s.novedades.length} novedades.`); }
