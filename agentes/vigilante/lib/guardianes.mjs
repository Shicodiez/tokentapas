// Guardianes (23 dic 2026): cada fallo reparado en los agentes deja aquí su prueba, y el Vigilante las pasa todos los días.
// Solo pruebas rápidas, sin internet, sin claves y sin paquetes instalados.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { diasEntre } from './comun.mjs';

const DIR_PRUEBAS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'pruebas');
export const GUARDIANES = [
  { fichero: 'analista-seo.mjs', fallo: 'el Analista toma el antirrobots de Cloudflare por páginas rotas' },
  { fichero: 'serie-openrouter.mjs', fallo: 'se pierden los datos diarios de OpenRouter' },
  { fichero: 'ficha-y-guia.mjs', fallo: 'la ficha y la guía de una IA cuentan lo mismo y se pisan en Google' },
  { fichero: 'modelos-app.mjs', fallo: 'las tareas confunden el modelo del ranking con el de la app gratis' },
  { fichero: 'marcas-redes.mjs', fallo: 'no se cuenta quién llega desde Instagram y TikTok' },
  { fichero: 'test-ia.mjs', fallo: 'en el test «¿Qué IA te pega?» sale casi siempre la misma IA, o alguna casi nunca' },
  { fichero: 'guionista.mjs', fallo: 'el Guionista cuenta como suyas las guías de Claude y se salta su semana, o se atasca repitiendo una frase calcada' },
  { fichero: 'seguridad.mjs', fallo: 'La cocina deja probar contraseñas sin límite' },
  { fichero: 'ideas.mjs', fallo: 'las ideas de artículos se repiten o pisan la cola de Sergio' },
];

export function pasarGuardianes(lista = GUARDIANES) {
  const avisos = [];
  for (const g of lista) {
    const r = spawnSync(process.execPath, [path.join(DIR_PRUEBAS, g.fichero)], { encoding: 'utf8', timeout: 60000 });
    if (r.status !== 0) avisos.push(`Puede haber vuelto un fallo ya reparado: ${g.fallo}. No pasa la prueba ${g.fichero}.`);
  }
  return avisos;
}

// Lo que el Analista encuentra grave en su revisión. Solo el día del informe y el siguiente.
export function avisosAnalistaSeo(analista, hoy) {
  const dias = analista?.fecha ? diasEntre(analista.fecha, hoy) : null;
  const seo = analista?.seo;
  if (!seo || dias === null || dias > 1) return [];
  const avisos = [];
  const sinPaso = (seo.google?.paginas ?? []).filter((p) => p.entra === false);
  if (sinPaso.length) avisos.push(`Google no puede entrar en ${sinPaso.map((p) => p.ruta).join(', ')} (lo dice Search Console).`);
  if (seo.puerta?.estado === 'fallo') avisos.push(`La web publicada no contestó bien al Analista el ${analista.fecha}.`);
  if (!seo.paginas?.length) avisos.push('El Analista no ha podido revisar las páginas: la web no se compiló en su pasada.');
  return avisos;
}
