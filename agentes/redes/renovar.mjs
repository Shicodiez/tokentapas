// Renueva las claves que caducan (Threads, a los 60 días; Pinterest, a los 30) y guarda las nuevas en los secretos de GitHub.
// Lo lanza redes-claves.yml cada lunes. Para guardar usa REDES_LLAVERO: un permiso que solo sirve para los secretos de este repo.
// Nunca escribe una clave en pantalla ni en el registro, solo las fechas.

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { leerJson, escribirJson, fechaHoraMadrid, hoyMadrid } from '../comun/util.mjs';
import * as pinterest from './lib/pinterest.mjs';
import * as threads from './lib/threads.mjs';

const REPO = 'Shicodiez/tokentapas';
const REDES = {
  threads: { red: threads, secreto: 'THREADS_TOKEN', base: 'https://graph.threads.com', prefijo: 'th', app: 'THREADS_APP_SECRET', renovarla: renovarUna, puesta: (c) => c.THREADS_TOKEN?.trim() },
  pinterest: { renovarla: renovarPinterest, puesta: (c) => c.PINTEREST_APP_SECRET?.trim() && (c.PINTEREST_REFRESH_TOKEN?.trim() || c.PINTEREST_CODE?.trim()) },
};

function gh(args, llavero, entrada) {
  const r = spawnSync('gh', args, { input: entrada, encoding: 'utf8', env: { ...process.env, GH_TOKEN: llavero } });
  return r.status === 0;
}
export const llaveroGitHub = {
  sirve: (llavero) => gh(['api', `repos/${REPO}/actions/secrets/public-key`, '--silent'], llavero),
  guardar: (llavero, nombre, valor) => gh(['secret', 'set', nombre, '--repo', REPO], llavero, valor),
};

async function pedirClave(pedir, base, camino, params, secretos) {
  const url = new URL(`${base}/${camino}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await pedir(url, { signal: AbortSignal.timeout(60000) });
  const d = await r.json().catch(() => ({}));
  if (r.ok && d.access_token && d.expires_in > 0) return { nueva: d.access_token, segundos: d.expires_in };
  let motivo = `${r.status} ${d.error?.message ?? ''}`.trim();
  for (const s of secretos) motivo = motivo.replaceAll(s, '***');
  return { motivo };
}

async function renovarUna({ red, secreto, base, prefijo, app }, { claves, pedir, llavero, antes }) {
  const actual = claves[secreto].trim();
  const secretoApp = claves[app]?.trim();
  await red.entrar({ claves, pedir }); // tiene que ser nuestra cuenta
  const ocultar = [actual, secretoApp].filter(Boolean);
  let r = await pedirClave(pedir, base, 'refresh_access_token', { grant_type: `${prefijo}_refresh_token`, access_token: actual }, ocultar);
  if (!r.nueva && secretoApp) {
    // Puede ser una clave recién sacada, de las que duran 1 hora: se cambia por una de 60 días.
    const c = await pedirClave(pedir, base, 'access_token', { grant_type: `${prefijo}_exchange_token`, client_secret: secretoApp, access_token: actual }, ocultar);
    r = c.nueva ? c : { motivo: `${r.motivo} / ${c.motivo}` };
  }
  if (!r.nueva) return { ...antes, estado: 'pendiente', desde: antes?.estado === 'pendiente' ? antes.desde : hoyMadrid(), motivo: r.motivo };
  if (!llavero.guardar(claves.REDES_LLAVERO.trim(), secreto, r.nueva)) throw new Error(`no se ha podido guardar ${secreto} en GitHub.`);
  return alDia(r.segundos);
}

const alDia = (segundos) => ({ estado: 'ok', renovada: hoyMadrid(), caduca: new Date(Date.now() + segundos * 1000).toISOString().slice(0, 10) });

// Pinterest da dos claves: la de publicar (30 días) y la de renovar (60 días), y las dos cambian cada vez.
// La primera vez, o si se pierde el permiso, se entra con PINTEREST_CODE: el código que da Pinterest al autorizar la app.
async function renovarPinterest(_, { claves, pedir, llavero }) {
  const secreto = claves.PINTEREST_APP_SECRET.trim();
  const refresco = claves.PINTEREST_REFRESH_TOKEN?.trim();
  const codigo = claves.PINTEREST_CODE?.trim();
  let r = refresco ? await pinterest.pedirClaves({ pedir, secreto, refresco }) : { motivo: 'sin clave de renovar' };
  if (!r.token && codigo) {
    const c = await pinterest.pedirClaves({ pedir, secreto, codigo });
    r = c.token ? c : { motivo: `${r.motivo} / ${c.motivo}` };
    if (r.token) await pinterest.entrar({ claves: { PINTEREST_TOKEN: r.token }, pedir }); // tiene que ser nuestra cuenta
  }
  if (!r.token) throw new Error(`Pinterest no da claves nuevas: ${r.motivo}.`);
  // Primero la de renovar: es la que no se puede perder.
  for (const [nombre, valor] of [['PINTEREST_REFRESH_TOKEN', r.refresco], ['PINTEREST_TOKEN', r.token]]) {
    if (valor && !llavero.guardar(claves.REDES_LLAVERO.trim(), nombre, valor)) throw new Error(`no se ha podido guardar ${nombre} en GitHub.`);
  }
  if (!r.refresco && !refresco) throw new Error('Pinterest no ha dado la clave de renovar.');
  if (r.faltan.length) throw new Error(`a la clave de Pinterest le faltan permisos: ${r.faltan.join(', ')}.`);
  return alDia(r.segundos);
}

export async function renovar({ raiz, claves = {}, pedir = fetch, llavero = llaveroGitHub }) {
  const ruta = path.join(raiz, 'agentes/registro/redes-claves.json');
  const registro = await leerJson(ruta, { claves: {} });
  const puestas = Object.entries(REDES).filter(([, c]) => c.puesta(claves));
  const lineas = [];
  let mal = false;
  if (!puestas.length) return { estado: 'ok', resumen: 'Todavía no hay claves que renovar.' };
  // Antes de pedir claves nuevas, que se puedan guardar.
  const sirve = Boolean(claves.REDES_LLAVERO?.trim()) && llavero.sirve(claves.REDES_LLAVERO.trim());
  for (const [nombre, c] of puestas) {
    const antes = registro.claves[nombre];
    try {
      if (!sirve) throw new Error('el permiso REDES_LLAVERO falta o ha caducado.');
      registro.claves[nombre] = await c.renovarla(c, { claves, pedir, llavero, antes });
    } catch (e) {
      registro.claves[nombre] = { ...antes, estado: 'error', desde: antes?.estado === 'error' ? antes.desde : hoyMadrid(), motivo: e.message };
    }
    const f = registro.claves[nombre];
    if (f.estado === 'error') mal = true;
    lineas.push(f.estado === 'ok' ? `${nombre}: renovada, dura hasta el ${f.caduca}.` : `${nombre}: ${f.estado} (${f.motivo})`);
  }
  const resultado = { estado: mal ? 'error' : 'ok', resumen: lineas.join(' ') };
  await escribirJson(ruta, { ...registro, fecha: fechaHoraMadrid(), ...resultado });
  return resultado;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await renovar({ raiz: process.cwd(), claves: process.env });
  console.log(r.resumen);
  if (r.estado === 'error') process.exitCode = 1;
}
