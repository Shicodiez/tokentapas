import assert from 'node:assert/strict'; import { contar, tipoDe } from '../analista/personas.mjs';
const d = (o) => ({ date: '2027-01-01', requestPath: '/', refererHost: '', countryName: 'DE', deviceType: 'desktop', userAgentBrowser: 'Chrome', ...o });
assert.equal(tipoDe(d({ countryName: 'CN' })), 'robot'); assert.equal(tipoDe(d({ userAgentBrowser: 'Unknown', countryName: 'ES' })), 'robot'); assert.equal(tipoDe(d({})), 'dudosa');
assert.equal(tipoDe(d({ countryName: 'ES' })), 'persona'); assert.equal(tipoDe(d({ deviceType: 'mobile' })), 'persona'); assert.equal(tipoDe(d({ refererHost: 'm.facebook.com' })), 'persona'); assert.equal(tipoDe(d({ refererHost: 'tokentapas.com' })), 'dudosa');
const c = contar([{ sum: { visits: 3 }, dimensions: d({ countryName: 'MX', requestPath: '/ig/trucos/x/' }) }, { sum: { visits: 9 }, dimensions: d({ countryName: 'CN' }) }]);
assert.equal(c.personas, 3); assert.equal(c.robots, 9); assert.deepEqual(c.origenes, [['instagram', 3]]); console.log('OK   los robots no cuentan como visitas');
