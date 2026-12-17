// Llamadas a Gemini con la clave gratis (secreto GEMINI_API_KEY). La clave nunca sale en los mensajes.
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
export const MODELOS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-flash-latest'];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Devuelve el JSON que escribe el modelo. Si uno está saturado o sin cuota, espera y prueba con el siguiente.
export async function pedirJson(partes, { clave = process.env.GEMINI_API_KEY?.trim(), temperatura = 1, pedir = fetch, espera = 20000 } = {}) {
  if (!clave) throw new Error('Falta el secreto GEMINI_API_KEY en GitHub.');
  const fallos = [];
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    for (const modelo of MODELOS) {
      try {
        const r = await pedir(`${BASE}${modelo}:generateContent`, {
          method: 'POST',
          headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: typeof partes === 'string' ? [{ text: partes }] : partes }],
            generationConfig: { temperature: temperatura, responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(180000),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(`${r.status} ${d.error?.message ?? ''}`);
        const texto = (d.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
        return { modelo, datos: JSON.parse(texto.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '')) };
      } catch (e) {
        console.error(`  (${modelo}: ${e.message})`.replaceAll(clave, '***').slice(0, 200));
        fallos.push(`${modelo}: ${e.message}`.replaceAll(clave, '***').slice(0, 160));
      }
    }
    if (vuelta === 0) await dormir(espera);
  }
  throw new Error(`Gemini no contesta bien. ${fallos.slice(-4).join(' | ')}`);
}
