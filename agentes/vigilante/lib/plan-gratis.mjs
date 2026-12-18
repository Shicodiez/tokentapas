// Vigilancia de data/plan-gratis.json (regla de Sergio del 18 dic 2026: la web
// dice qué IAs tienen plan gratis y sus límites, y si tienen plan de pago, sin
// decir cuánto cuesta). Lo escribe solo Claude desde la ayuda oficial; los
// límites cambian a menudo, así que el Vigilante avisa cuando un dato se queda
// viejo para que Claude lo vuelva a comprobar. Código puro, sin red.

import { motivosDePago } from '../../comun/sin-pago.mjs';

export const IAS_PLAN_GRATIS = ['chatgpt', 'claude', 'gemini', 'copilot', 'grok', 'deepseek', 'mistral', 'meta-ai', 'qwen', 'kimi'];
export const DIAS_PARA_REVISAR = 35;

function diasEntre(desde, hasta) {
  const a = Date.parse(`${desde}T00:00:00Z`);
  const b = Date.parse(`${hasta}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

// Devuelve avisos { nivel, texto, agente, tipo } para el Vigilante.
export function avisosPlanGratis(datos, hoy) {
  const avisos = [];
  const anadir = (nivel, texto) => avisos.push({ nivel, texto, agente: 'vigilante', tipo: 'plan-gratis' });
  const ias = datos?.ias;
  if (!ias || typeof ias !== 'object') {
    anadir('urgente', 'data/plan-gratis.json no existe o está roto: las fichas no enseñan el plan gratis.');
    return avisos;
  }
  const viejas = [];
  for (const slug of IAS_PLAN_GRATIS) {
    const p = ias[slug];
    if (!p) { anadir('info', `Plan gratis de ${slug}: falta en data/plan-gratis.json.`); continue; }
    if (!p.fuente || !p.comprobado || !Array.isArray(p.limites) || p.limites.length === 0) {
      anadir('urgente', `Plan gratis de ${slug}: le falta la fuente, la fecha o los límites. No sale en la ficha.`);
      continue;
    }
    for (const t of p.limites) {
      const m = motivosDePago(t);
      if (m.length) anadir('urgente', `Plan gratis de ${slug}: «${t}» habla de precios o de un plan con nombre («${m[0].texto}»). La web no compila hasta quitarlo.`);
    }
    const dias = diasEntre(p.comprobado, hoy);
    if (dias !== null && dias > DIAS_PARA_REVISAR) viejas.push(`${slug} (${p.comprobado})`);
  }
  if (viejas.length) {
    anadir('info', `Límites del plan gratis sin comprobar hace más de ${DIAS_PARA_REVISAR} días: ${viejas.join(', ')}. Claude tiene que volver a mirarlos en la ayuda oficial.`);
  }
  return avisos;
}
