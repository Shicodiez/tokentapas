// Freno de gasto del Traductor y del Revisor de idiomas: la clave de DeepSeek es la de todos los agentes y no se puede quedar sin saldo.
export const RESERVA = 1; // dólares que nunca se tocan con trabajos grandes
export const GRANDE = 800; // más textos que esto es un trabajo grande (abrir un idioma): solo en horas baratas y por encima de la reserva
const ahora = new Date();
export const horaPunta = ahora.getUTCDay() % 6 !== 0 && [1, 2, 3, 6, 7, 8, 9].includes(ahora.getUTCHours()); // tarifa de DeepSeek: el doble
export const gastoDe = (uso) => ((uso.entrada * 0.15 + uso.salida * 0.6) / 1e6) * (horaPunta ? 2 : 1);

// Saldo en dólares, o null si no se puede saber. No se escribe nunca en el registro (el repositorio es público).
export async function saldo() {
  if (process.env.TRADUCTOR_FALSO) return Number(process.env.SALDO_FALSO || 5);
  try {
    const r = await fetch('https://api.deepseek.com/user/balance', { headers: { Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` }, signal: AbortSignal.timeout(20000) });
    const d = await r.json();
    if (d.is_available === false) return 0;
    if (!Array.isArray(d.balance_infos)) return null;
    return d.balance_infos.reduce((n, b) => n + Number(b.total_balance) / (b.currency === 'CNY' ? 7.2 : 1), 0);
  } catch { return null; }
}
