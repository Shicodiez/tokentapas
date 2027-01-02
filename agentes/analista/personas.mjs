// Cuántas visitas son de personas. Claude, 2 ene 2027.
// Cloudflare cuenta como visita a muchos robots aunque se le pida quitarlos: del 28 dic al 2 ene, casi todas eran de China y sin navegador conocido.
// Aquí solo cuenta como persona la visita que da alguna señal de serlo. Se queda corto a propósito: mejor contar de menos que engañarnos.
// Uso: node agentes/analista/personas.mjs   → escribe control/personas.json (solo sumas; nada de nadie en concreto)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirJson, leerJson } from '../comun/util.mjs';
import { redDe } from './lib/cloudflare.mjs';

const ESPANOL = new Set(['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'EC', 'VE', 'UY', 'PY', 'BO', 'CR', 'PA', 'DO', 'GT', 'HN', 'SV', 'NI', 'CU', 'PR']);
const PROPIOS = /(^|\.)tokentapas\.(com|pages\.dev)$/;
const BUSCADOR = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|ecosia\.org|chatgpt\.com|perplexity\.ai|claude\.ai|copilot\.microsoft\.com)$/;
export function tipoDe(d) {
  const nav = String(d.userAgentBrowser ?? ''), pais = String(d.countryName ?? ''), de = String(d.refererHost ?? '').toLowerCase();
  if (!nav || /unknown|bot|crawl|headless/i.test(nav) || pais === 'CN' || /(^|\.)baidu\.com$/.test(de)) return 'robot';
  if (/(^|\.)facebook\.com$/.test(de) && !ESPANOL.has(pais)) return 'robot';   // los revisores de enlaces de Facebook: Estados Unidos, Irlanda y Suecia
  if (nav === 'ChromeDerivative') return 'dudosa';   // así sale el navegador con el que trabaja Claude
  if (/mobile|tablet/i.test(String(d.deviceType ?? '')) || ESPANOL.has(pais) || BUSCADOR.test(de)) return 'persona';
  return 'dudosa';   // ordenador, de fuera y sin decir de dónde viene: casi siempre un robot que se hace pasar por Chrome
}
export function contar(filas) {
  const t = { persona: 0, dudosa: 0, robot: 0 }, dias = {}, origenes = {}, paginas = {}, paises = {};
  const suma = (o, k, n) => { o[k] = (o[k] ?? 0) + n; };
  for (const f of filas) {
    const d = f.dimensions, n = Number(f.sum?.visits ?? 0), tipo = tipoDe(d); if (!n) continue; t[tipo] += n;
    if (tipo !== 'persona') continue;
    suma(dias, d.date, n); suma(paginas, d.requestPath, n); suma(paises, d.countryName, n);
    suma(origenes, redDe(f) ?? (d.refererHost && !PROPIOS.test(d.refererHost) ? d.refererHost : 'directo'), n);
  }
  const top = (o, c = 15) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, c);
  return { personas: t.persona, dudosas: t.dudosa, robots: t.robot, por_dia: Object.entries(dias).sort(), origenes: top(origenes), paginas: top(paginas), paises: top(paises) };
}
async function pedir({ token, account, siteTag, desde, hasta }) {
  const query = `query($a: String!, $f: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) { viewer { accounts(filter: {accountTag: $a}) { rumPageloadEventsAdaptiveGroups(limit: 10000, filter: $f) { sum { visits } dimensions { date requestPath refererHost countryName deviceType userAgentBrowser } } } } }`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { a: account, f: { siteTag, date_geq: desde, date_leq: hasta, bot: 0 } } }) });
  const j = await r.json(); if (j.errors?.length) throw new Error(j.errors.map((e) => e.message).join('; '));
  return j.data.viewer.accounts[0].rumPageloadEventsAdaptiveGroups;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const token = process.env.CF_API_TOKEN, account = process.env.CF_ACCOUNT_ID, dia = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const siteTag = process.env.CF_SITE_TAG; if (!siteTag) throw new Error('Falta CF_SITE_TAG');
  // De día en día: así Cloudflare no corta ni redondea los números.
  const filas = []; for (let n = -30; n <= -1; n++) filas.push(...await pedir({ token, account, siteTag, desde: dia(n), hasta: dia(n) }));
  const ruta = path.join(process.cwd(), 'control/personas.json'); const antes = await leerJson(ruta, {});
  const mes = contar(filas), semana = contar(filas.filter((f) => f.dimensions.date >= dia(-7)));
  const historia = { ...(antes.historia ?? {}), [dia(0)]: mes.personas };
  await escribirJson(ruta, { fecha: dia(0), objetivo: { personas_al_mes: 1000, para: '2027-02-02' }, ultimos_30_dias: mes, ultimos_7_dias: semana, historia });
  console.log(JSON.stringify({ mes, semana: { ...semana, paginas: undefined } }, null, 1));
  const cruce = {}; for (const f of filas) { const d = f.dimensions, k = [tipoDe(d), d.countryName, d.deviceType, d.userAgentBrowser, d.refererHost || '-'].join(' | '); cruce[k] = (cruce[k] ?? 0) + Number(f.sum?.visits ?? 0); }
  console.log(Object.entries(cruce).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, n]) => `${n}\t${k}`).join('\n'));
}
