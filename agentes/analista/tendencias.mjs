// Paso diario del Despensero: lee el feed RSS oficial de «Tendencias del
// momento» de Google Trends en unos pocos países y guarda solo las búsquedas
// que tienen que ver con IA. Sin DeepSeek: todo es código.
//
// Data source: Google Trends (https://www.google.com/trends)

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirJson, fechaHoraMadrid, hoyMadrid, leerJson } from '../comun/util.mjs';
import { pedir } from '../comun/red.mjs';
import { corto } from './lib/comun.mjs';
import {
  CITA_GOOGLE_TRENDS,
  URL_GOOGLE_TRENDS,
  actualizarTendencias,
  crearFiltroIA,
  estadoTendenciasVacio,
  filtrarItemsIA,
  leerEstadoTendencias,
  palabrasDeEquivalencias,
  parsearFeedTendencias,
} from './lib/tendencias.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.TOKENTAPAS_RAIZ
  ? path.resolve(process.env.TOKENTAPAS_RAIZ)
  : path.resolve(AQUI, '..', '..');
const CONFIG = path.join(RAIZ, 'agentes', 'analista', 'tendencias', 'fuentes.json');
const ESTADO = path.join(RAIZ, 'agentes', 'analista', 'estado', 'tendencias.json');

const SIN_RED = /^(1|true|si|sí)$/i.test(String(process.env.ANALISTA_SIN_RED ?? '').trim());
const ESPERA_MS = 300;
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  if (SIN_RED) {
    console.log('[tendencias] lectura saltada (ANALISTA_SIN_RED).');
    return 0;
  }

  const config = await leerJson(CONFIG, null);
  if (!config) {
    console.error('[tendencias] falta agentes/analista/tendencias/fuentes.json');
    return 1;
  }

  const paises = Array.isArray(config.paises) ? config.paises : [];
  const maxDias = Math.max(1, Math.min(365, Number(config.max_dias) || 60));
  const filtro = crearFiltroIA({ palabrasExtra: await palabrasDeEquivalencias(RAIZ) });

  const porPais = {};
  const errores = [];
  let paisesOk = 0;

  for (const entrada of paises) {
    const codigo = String(entrada?.codigo ?? entrada ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(codigo)) continue;
    const url = `${URL_GOOGLE_TRENDS}?geo=${encodeURIComponent(codigo)}`;
    const respuesta = await pedir(url, {
      headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' },
      timeoutMs: 30000,
    });
    if (!respuesta?.ok) {
      errores.push(`${codigo}: ${corto(respuesta?.motivo ?? `respondió ${respuesta?.estado ?? 'sin estado'}`, 160)}`);
      continue;
    }
    const feed = parsearFeedTendencias(respuesta.texto);
    porPais[codigo] = filtrarItemsIA(feed.items, filtro);
    paisesOk += 1;
    await esperar(ESPERA_MS);
  }

  const hoy = hoyMadrid();
  const existente = await leerEstadoTendencias({ raiz: RAIZ });
  const estado = paisesOk > 0
    ? actualizarTendencias({ existente, porPais, hoy, maxDias })
    : existente ?? estadoTendenciasVacio(maxDias);

  estado.version = 1;
  estado.fuente = 'Google Trends';
  estado.cita = CITA_GOOGLE_TRENDS;
  estado.max_dias = maxDias;
  estado.actualizado = fechaHoraMadrid();
  estado.ultimo_intento = {
    fecha: fechaHoraMadrid(),
    paises_ok: paisesOk,
    paises_total: paises.length,
    errores: errores.slice(0, 20),
  };
  await escribirJson(ESTADO, estado);

  const nuevas = Object.values(porPais).reduce((total, items) => total + items.length, 0);
  const guardados = Object.keys(estado.terminos ?? {}).length;
  console.log(
    `[tendencias] ${paisesOk}/${paises.length} países; ${nuevas} búsquedas de IA hoy; ${guardados} términos guardados.`,
  );
  if (errores.length > 0) {
    console.log(`[tendencias] avisos: ${errores.slice(0, 5).join(' | ')}`);
  }

  return paisesOk === 0 && paises.length > 0 ? 1 : 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('[tendencias] Error grave:', error);
    process.exitCode = 1;
  });
