const ENDPOINT = 'https://api.deepseek.com/chat/completions';
const MODELO = 'deepseek-chat';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function limpiarJson(texto) {
  let t = String(texto ?? '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const inicio = t.indexOf('{');
  const fin = t.lastIndexOf('}');
  if (inicio === -1 || fin === -1 || fin <= inicio) throw new Error('La respuesta no contiene un objeto JSON');
  return JSON.parse(t.slice(inicio, fin + 1));
}

export async function preguntarDeepSeek({ sistema, usuario, maxTokens = 3000, modelo = MODELO, espera = 120000, temperatura = 0 }) {
  const clave = process.env.DEEPSEEK_API_KEY;
  if (!clave) throw new Error('Falta DEEPSEEK_API_KEY');

  let ultimoError = null;

  for (let intento = 1; intento <= 2; intento += 1) {
    try {
      const respuesta = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${clave}`,
        },
        body: JSON.stringify({
          model: modelo,
          messages: [
            { role: 'system', content: sistema },
            { role: 'user', content: usuario },
          ],
          temperature: temperatura,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          stream: false,
        }),
        signal: AbortSignal.timeout(espera),
      });

      if (!respuesta.ok) {
        const cuerpo = (await respuesta.text()).slice(0, 400);
        const error = new Error(`DeepSeek respondió ${respuesta.status}: ${cuerpo}`);
        if ([429, 500, 502, 503, 504].includes(respuesta.status) && intento < 2) {
          ultimoError = error;
          await esperar(5000 * intento);
          continue;
        }
        throw error;
      }

      const datos = await respuesta.json();
      const contenido = datos?.choices?.[0]?.message?.content;
      if (!contenido) throw new Error('DeepSeek devolvió una respuesta vacía');

      try {
        return { json: limpiarJson(contenido), uso: datos.usage ?? null };
      } catch (errorJson) {
        if (intento < 2) {
          ultimoError = errorJson;
          await esperar(2000 * intento);
          continue;
        }
        throw new Error(`DeepSeek no devolvió un JSON válido: ${errorJson.message}`);
      }
    } catch (error) {
      ultimoError = error;
      if (intento < 2 && /fetch failed|timeout|network|EAI_AGAIN|ECONN/i.test(String(error.message))) {
        await esperar(5000 * intento);
        continue;
      }
      throw error;
    }
  }

  throw ultimoError ?? new Error('No se pudo hablar con DeepSeek');
}
