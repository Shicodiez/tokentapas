// Seguridad (31 dic 2026): límite de intentos de La cocina y aviso de paquetes con fallos. Uso: node agentes/pruebas/seguridad.mjs
import assert from 'node:assert/strict';
import { avisosPaquetes } from '../vigilante/lib/paquetes.mjs';

const guardado = new Map(); let hora = Date.now();
globalThis.caches = { default: { match: async (u) => guardado.get(u)?.clone(), put: async (u, r) => { guardado.set(u, r); } } };
Date.now = () => hora;
const esperar = globalThis.setTimeout; globalThis.setTimeout = (f) => esperar(f, 0);
const { default: cocina } = await import('../../cocina/online/puerta.mjs');
const env = { CLAVE: 'una-clave-de-mentira' }, URL_ = 'https://cocina-tokentapas.pages.dev/';
const entrar = (clave, ip) => cocina.fetch(new Request(URL_, { method: 'POST', body: new URLSearchParams({ clave }), headers: { 'CF-Connecting-IP': ip } }), env);

const buena = await entrar(env.CLAVE, '1.1.1.1');
assert.equal(buena.status, 303);
const galleta = buena.headers.get('Set-Cookie').split(';')[0];
for (let i = 0; i < 5; i++) assert.equal((await entrar('mala', '1.1.1.1')).status, 401);
assert.equal((await entrar('mala', '1.1.1.1')).status, 429, 'al sexto intento se cierra');
assert.equal((await entrar(env.CLAVE, '1.1.1.1')).status, 429, 'cerrada también para la buena: si no, se podría seguir probando');
assert.equal((await entrar(env.CLAVE, '2.2.2.2')).status, 303, 'a otra conexión no le afecta');
const dentro = await cocina.fetch(new Request(URL_, { headers: { Cookie: galleta, 'CF-Connecting-IP': '1.1.1.1' } }), env);
assert.ok(!(await dentro.text()).includes('type="password"'), 'quien ya está dentro sigue dentro');
hora += 901_000;
assert.equal((await entrar(env.CLAVE, '1.1.1.1')).status, 303, 'a los 15 minutos se vuelve a abrir');
for (let i = 0; i < 6; i++) await entrar('mala', `2001:db8:1:2::${i}`);
assert.equal((await entrar('mala', '2001:db8:1:2::ff')).status, 429, 'cambiar el final de una IPv6 no sirve');
for (let i = 0; i < 60; i++) await entrar('mala', `9.9.9.${i}`);
assert.equal((await entrar('mala', '8.8.8.8')).status, 429, 'muchas conexiones a la vez tampoco');

const json = (h, m) => JSON.stringify({ vulnerabilities: h + m ? { malo: {} } : {}, metadata: { vulnerabilities: { high: h, moderate: m } } });
const con = (t) => avisosPaquetes([{ nombre: 'la web', carpeta: '.' }], () => t);
assert.deepEqual(con(json(0, 0)), []);
assert.equal(con(json(1, 0))[0].nivel, 'ojo'); assert.equal(con(json(0, 2))[0].nivel, 'info');
assert.match(con('')[0].texto, /no se ha podido/);
console.log('bien: seguridad');
