// Comprueba que la clave gratis de Gemini (secreto GEMINI_API_KEY) entra y escribe. Nunca enseña la clave.
// Deja el resultado en agentes/registro/videos-gemini.json.
import { writeFile } from 'node:fs/promises';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/';
const clave = process.env.GEMINI_API_KEY?.trim() ?? '';
const tapar = (s) => (clave ? String(s).replaceAll(clave, '***') : String(s));
const r = { fecha: new Date().toISOString(), estado: 'error', resumen: '', modelos: [], pruebas: [] };

async function llamar(camino, cuerpo) {
  const res = await fetch(BASE + camino, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' },
    body: cuerpo && JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(90000),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${d.error?.status ?? ''} ${d.error?.message ?? ''}`.slice(0, 400));
  return d;
}

try {
  if (!clave) throw new Error('Falta el secreto GEMINI_API_KEY en GitHub.');
  const { models = [] } = await llamar('models?pageSize=1000');
  r.modelos = models.filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', ''));
  const flash = r.modelos.filter((n) => /^gemini-[\d.]+-flash$/.test(n)).sort((a, b) => parseFloat(b.split('-')[1]) - parseFloat(a.split('-')[1]));
  const probar = [...new Set([...flash.slice(0, 3), 'gemini-flash-latest'])].filter((n) => r.modelos.includes(n));
  for (const modelo of probar) {
    try {
      const d = await llamar(`models/${modelo}:generateContent`, {
        contents: [{ parts: [{ text: 'Escribe una sola frase de un camarero de bar, seca y con guasa, sobre un cliente que tiene veinte pestañas abiertas.' }] }],
      });
      const texto = d.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
      r.pruebas.push({ modelo, bien: Boolean(texto), texto: texto?.slice(0, 300) ?? null });
    } catch (e) {
      r.pruebas.push({ modelo, bien: false, fallo: tapar(e.message) });
    }
  }
  const bien = r.pruebas.filter((p) => p.bien).map((p) => p.modelo);
  r.estado = bien.length ? 'ok' : 'error';
  r.resumen = bien.length ? `La clave funciona. Escriben: ${bien.join(', ')}.` : 'La clave entra, pero ningún modelo ha escrito nada.';
} catch (e) {
  r.resumen = tapar(e.message);
}
await writeFile('agentes/registro/videos-gemini.json', `${JSON.stringify(r, null, 2)}\n`);
console.log(r.resumen);
