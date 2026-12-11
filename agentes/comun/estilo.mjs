// Estilo humano para todo lo que escribe la IA (9 dic 2026).
// La lista de muletillas se comparte entre los prompts y el control del Revisor.

export const MULETILLAS = [
  { id: 'se-trata-de', texto: 'Se trata de', re: /\bse trata de\b/gi },
  { id: 'con-estos-cambios', texto: 'Con estos cambios', re: /\bcon estos cambios\b/gi },
  { id: 'en-resumen', texto: 'En resumen', re: /\ben resumen\b/gi },
  { id: 'cabe-destacar', texto: 'Cabe destacar', re: /\bcabe destacar\b/gi },
  { id: 'en-conclusion', texto: 'En conclusión', re: /\ben conclusi[oó]n\b/gi },
  { id: 'es-importante-senalar', texto: 'Es importante señalar', re: /\bes importante (?:se[ñn]alar|destacar)\b/gi },
  { id: 'sin-duda', texto: 'Sin duda', re: /\bsin duda\b/gi },
  { id: 'en-el-mundo-de', texto: 'En el mundo de', re: /\ben el mundo de\b/gi },
  { id: 'revolucionario', texto: 'Revolucionario', re: /\brevolucionari[oa]s?\b/gi },
  { id: 'un-antes-y-un-despues', texto: 'Un antes y un después', re: /\bun antes y un despu[eé]s\b/gi },
  { id: 'ademas-inicio', texto: 'Además, al empezar', re: /(?:^|\n)\s*adem[aá]s\s*,/gi },
];

export function muletillasEn(texto) {
  const valor = String(texto ?? '');
  const salida = [];
  for (const muletilla of MULETILLAS) {
    muletilla.re.lastIndex = 0;
    let m;
    while ((m = muletilla.re.exec(valor)) !== null) {
      salida.push({ id: muletilla.id, texto: muletilla.texto, muestra: m[0].trim() });
      if (m[0].length === 0) muletilla.re.lastIndex += 1;
    }
  }
  return salida;
}

// Una sola muletilla basta para rechazar el texto. El Redactor reintenta una
// vez con el aviso y, si sigue apareciendo, el Revisor lo tumba (11 dic 2026).
export function motivoEstilo(texto) {
  const encontradas = muletillasEn(texto);
  if (encontradas.length < 1) return null;
  const nombres = [...new Set(encontradas.map((m) => m.texto))].slice(0, 4);
  return `estilo: reescribe las frases con muletillas de IA (${nombres.map((n) => `«${n}»`).join(', ')})`;
}

export const BLOQUE_ESTILO = `ESTILO (obligatorio)
- Habla de tú al lector, como un camarero que sabe del tema: cercano, directo y con algún toque de humor suave. Sin exagerar y sin chistes forzados.
- Frases cortas y con verbos de acción. Varía cómo empiezan las frases y los párrafos: nada de plantillas iguales en todas las piezas.
- Un ejemplo concreto vale más que una explicación general.
- Si algo no se sabe, se dice: «la compañía no lo ha contado».
- Prohibidas estas muletillas de IA: «Se trata de», «Con estos cambios», «En resumen», «Cabe destacar», «En conclusión», «Es importante señalar», «sin duda», «en el mundo de», «revolucionario», «un antes y un después», «Además,» al empezar un párrafo y las listas de tres adjetivos.
- Las reglas de siempre siguen: sin nada de pago, sin lugares y sin cifras inventadas.`;
