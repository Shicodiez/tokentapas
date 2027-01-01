// Pruebas de la alarma de Google (1 ene 2027). Sin internet. Usa la caída real del 21 dic 2026.
import assert from 'node:assert/strict';
import { avisosGoogle } from '../vigilante/lib/google.mjs';

const real = [['2026-12-12', 0, 60], ['2026-12-13', 0, 80], ['2026-12-14', 0, 100], ['2026-12-15', 0, 120], ['2026-12-16', 0, 160], ['2026-12-17', 0, 262], ['2026-12-18', 0, 490],
  ['2026-12-19', 1, 692], ['2026-12-20', 3, 928], ['2026-12-21', 0, 34], ['2026-12-22', 0, 14], ['2026-12-23', 0, 8], ['2026-12-24', 0, 7], ['2026-12-25', 0, 5]];
const claves = (hoy, extra = {}, hasta = hoy) => avisosGoogle({ busquedas: { dia: real.filter(([f]) => f < hasta) }, busquedas_fecha: hoy, ...extra }, hoy).map((a) => a.clave);
let fallos = 0;
const prueba = (n, fn) => { try { fn(); console.log(`OK   ${n}`); } catch (e) { fallos++; console.log(`MAL  ${n}: ${e.message}`); } };

prueba('Mientras sube no avisa', () => assert.deepEqual(claves('2026-12-22'), []));
prueba('La caída del 21 dic se ve el 25, no diez días después', () => assert.ok(claves('2026-12-25').includes('google:caida')));
prueba('Un día sin fila cuenta como cero', () => assert.ok(avisosGoogle({ busquedas: { dia: real.filter(([f]) => f < '2026-12-21') }, busquedas_fecha: '2026-12-26' }, '2026-12-26').some((a) => a.clave === 'google:caida')));
prueba('Con cifras muy bajas no da la lata', () => assert.deepEqual(avisosGoogle({ busquedas: { dia: [['2026-12-30', 0, 2], ['2026-12-24', 0, 7]] }, busquedas_fecha: '2027-01-01' }, '2027-01-01'), []));
prueba('Si los datos son viejos, lo dice', () => assert.deepEqual(claves('2026-12-30', { busquedas_fecha: '2026-12-25' }), ['google:sin-datos']));
prueba('Sin archivo, lo dice', () => assert.equal(avisosGoogle(null, '2027-01-01')[0].clave, 'google:sin-datos'));
prueba('Avisa si se enseñan muchas direcciones de golpe', () => assert.ok(claves('2026-12-22', { historia: [{ total: 219, guardadas: 100 }, { total: 459, guardadas: 100 }] }).includes('google:salto')));
prueba('Avisa si Google suelta páginas', () => assert.ok(claves('2026-12-22', { historia: [{ total: 219, guardadas: 100 }, { total: 219, guardadas: 50 }] }).includes('google:expulsa')));
prueba('Los textos caben en el aviso (240 letras)', () => { for (const a of avisosGoogle({ busquedas: { dia: real }, busquedas_fecha: '2026-12-25' }, '2026-12-25')) assert.ok(a.texto.length <= 240, a.texto.length); });
process.exit(fallos ? 1 : 0);
