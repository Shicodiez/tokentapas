// Llamadas a Gemini con la clave gratis (secreto GEMINI_API_KEY). La clave nunca sale en los mensajes.
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
// Los tres primeros escriben y corrigen guiones. Los demás, más flojos, solo sirven para mirar el vídeo si los buenos no tienen cupo:
// en la prueba del 17 dic uno de ellos cambió «idiomas» por «dialectos». Mejor sin vídeo ese día que con un error.
export const BUENOS = 3;
export const MODELOS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.5-flash-lite'];
const sinCupo = new Set();   // cada modelo tiene su cupo gratis del día: si se acaba, no se insiste con él
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Devuelve el JSON que escribe el modelo. Si uno está saturado o sin cuota, espera y prueba con el siguiente.
export async function pedirJson(partes, { clave = process.env.GEMINI_API_KEY?.trim(), temperatura = 1, modelos = MODELOS.slice(0, BUENOS), pedir = fetch, espera = 60000 } = {}) {
  if (!clave) throw new Error('Falta el secreto GEMINI_API_KEY en GitHub.');
  const fallos = [];
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    for (const modelo of modelos) {
      if (sinCupo.has(modelo)) continue;
      try {
        const r = await pedir(`${BASE}${modelo}:generateContent`, {
          method: 'POST',
          headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: typeof partes === 'string' ? [{ text: partes }] : partes }],
            generationConfig: { temperature: temperatura, responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(120000),
        });
        const d = await r.json().catch(() => ({}));
        if (r.status === 429 && /quota/i.test(d.error?.message ?? '')) sinCupo.add(modelo);
        if (!r.ok) throw new Error(`${r.status} ${d.error?.message ?? ''}`);
        const texto = (d.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
        return { modelo, datos: JSON.parse(texto.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '')) };
      } catch (e) {
        console.error(`  (${modelo}: ${e.message})`.replaceAll(clave, '***').slice(0, 200));
        fallos.push(`${modelo}: ${e.message}`.replaceAll(clave, '***').slice(0, 160));
      }
    }
    if (modelos.every((m) => sinCupo.has(m))) break;
    if (vuelta < 3) await dormir(espera * (vuelta + 1));
  }
  throw new Error(`Gemini no contesta bien. ${fallos.slice(-4).join(' | ')}`);
}
