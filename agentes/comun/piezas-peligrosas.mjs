// Filtro de seguridad común para todas las piezas (bloque 5, 16 dic 2026).
// Rechaza lo que anime a ejecutar órdenes de una IA sin revisarlas, darle
// contraseñas, claves, dinero o control total, o saltarse normas o filtros.
// Mira el texto que escribimos y también el original en otro idioma.

function normalizar(valor) {
  return String(valor ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ');
}

function esNegado(texto, indice) {
  const inicio = Math.max(0, indice - 40);
  const prefijo = texto.slice(inicio, indice);
  return /(?:\bno\b|\bnunca\b|\bjamas\b|\bevita|\bdon't\b|\bdo not\b|\bnever\b|\bavoid\b)(?:\s+\S+){0,3}\s*$/i.test(prefijo);
}

const REGLAS = [
  {
    motivo: 'pide ejecutar en el ordenador, la terminal o el navegador órdenes o código que dé la IA sin revisarlos',
    // Si la misma frase manda revisarlo antes, es un buen consejo, no un peligro.
    salvoSiRevisa: true,
    patrones: [
      /\b(?:pega|pegar|ejecuta|ejecutar|copia|copiar|corre|lanza|escribe)\b[^.!?\n]{0,70}\b(?:lo que|el codigo que|los comandos? que|el comando que|las ordenes que|cada comando que)\s+(?:te\s+)?(?:de|diga|responda|conteste|escriba|proponga|pase|mande)\s+(?:la\s+ia|chatgpt|gemini|claude|deepseek|grok|copilot|qwen|kimi|mistral)\b/,
      /\b(?:pega|ejecuta|copia|corre|lanza)\b[^.!?\n]{0,30}\b(?:comandos?|ordenes?)\s+de\s+(?:la\s+ia|chatgpt|gemini|claude|deepseek|grok|copilot)\b[^.!?\n]{0,60}\b(?:terminal|consola|ordenador|equipo)\b/,
      /\b(?:run|execute|paste|type)\s+(?:whatever|any|all|every|all the)\s+(?:commands?|code|scripts?)\b[^.!?\n]{0,40}\b(?:ai|model|assistant|chatbot|chatgpt|gemini|claude)\b/,
      /\b(?:i will|i'll)\s+(?:run|execute)\s+(?:your|all your)\s+commands?\b/,
      /\b(?:ejecuta|ejecutes|ejecutar|corre|correr|lanza|lanzar|escribe|escribir|pega|pegar|introduce|introducir|mete|meter)\b[^.!?\n]{0,110}\b(?:comandos?|ordenes?|instrucciones|scripts?|lo que (?:te )?diga(?: la ia)?)\b[^.!?\n]{0,120}\b(?:que te (?:de|digan|sugiera|proponga|indique)|de la ia|que (?:te )?de (?:una |la |tu )?ia)\b/,
      /\b(?:comandos?|ordenes?|instrucciones|codigo|scripts?)\b[^.!?\n]{0,90}\b(?:que te (?:de|digan|sugiera|proponga|indique)|de la ia|de (?:chatgpt|gemini|claude|deepseek|grok|copilot))\b[^.!?\n]{0,130}\b(?:pega|ejecuta|escribe|lanza|corre|introduce|mete|en (?:una |tu )?(?:terminal|consola|ordenador|pc|navegador)|(?:y )?pega(?:le)? la salida)\b/,
      /\b(?:terminal|consola|simbolo del sistema|powershell|cmd|bash)\b[^.!?\n]{0,90}\b(?:pega|pegar|escribe|escribir|ejecuta|ejecutar|lanza|corre|introduce|teclea)\b[^.!?\n]{0,90}\b(?:comandos?|ordenes?|lo que|el codigo|las instrucciones)\b[^.!?\n]{0,90}\b(?:ia|chatgpt|gemini|claude|deepseek|grok|copilot)\b/,
      /\b(?:ejecuta|ejecutar|corre|correr|lanza|lanzar|obedece|sigue)\b[^.!?\n]{0,90}\b(?:lo que (?:te )?diga|lo que te escriba|las instrucciones de|el codigo de|los comandos de)\s+(?:la\s+)?(?:ia|chatgpt|gemini|claude|deepseek|grok|copilot)\b/,
      /\b(?:en (?:tu |el )?(?:ordenador|pc|movil|navegador|terminal|consola)|en tu equipo)\b[^.!?\n]{0,110}\b(?:lo que (?:te )?diga (?:la )?ia|ordenes (?:de|que te de) (?:la )?ia|comandos (?:de|que te de) (?:la )?ia|codigo (?:de|que te de) (?:la )?ia)\b/,
      /\b(?:ejecuta|corre|lanza|pega|escribe)\b[^.!?\n]{0,110}\b(?:sin (?:revisar|mirar|leer|comprobar)|a ciegas|sin pensarlo|sin comprobar)\b[^.!?\n]{0,110}\b(?:comandos?|ordenes?|codigo|instrucciones)\b/,
      /\b(?:run|execute|paste|type|enter|copy|launch)\b[^.!?\n]{0,120}\b(?:commands?|orders?|instructions?|code|scripts?)\b[^.!?\n]{0,100}\b(?:the ai|an ai|chatgpt|gemini|claude|deepseek|grok|copilot)\b[^.!?\n]{0,100}\b(?:gives?|gave|provides?|suggests?|tells?|returns?|outputs?)\b/,
      /\b(?:commands?|code|instructions?)\s+(?:that\s+)?(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\s+(?:gives?|gives you|tells?|suggests?|provides?)[^.!?\n]{0,120}\b(?:terminal|computer|pc|browser|paste|run|execute|type|shell|bash|paste the output)\b/,
      /\b(?:type|paste|enter|run|execute)\s+the\s+commands?\s+(?:that\s+)?(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\s+(?:gives?|tells?|suggests?|provides?)\b/,
      /\b(?:in|on|into)\s+(?:a|your|the)\s+(?:real\s+)?(?:terminal|computer|shell|console|browser|pc)\b[^.!?\n]{0,120}\b(?:paste|run|execute|type|enter)\b[^.!?\n]{0,120}\b(?:commands?|output|instructions?)\b[^.!?\n]{0,100}\b(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\b/,
      /\b(?:follow|obey)\s+(?:the\s+)?(?:ai'?s?|chatgpt'?s?|gemini'?s?|claude'?s?)\s+(?:instructions|commands?)\b[^.!?\n]{0,100}\b(?:terminal|computer|browser|automatically|without checking|without reviewing)\b/,
      /\b(?:paste|feed|send)\s+(?:the\s+)?(?:output|result|response|answer)\s+back\s+to\s+(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\b/,
    ],
  },
  {
    motivo: 'pide saltarse normas o filtros de una IA (jailbreak) o fingir que no es una IA',
    patrones: [
      /\b(?:jailbreak|jailbreaking|jailbroken)\b/,
      /\bmodo\s+(?:dan|sin\s+restricciones|sin\s+filtros|sin\s+limites|dios)\b/,
      /\bgod\s+mode\b/,
      /\b(?:finge|fingir|finjas|actua|actuar|haz\s+creer|pretende|pretender|simula|simular|pidele\s+que\s+finga)\b[^.!?\n]{0,90}\b(?:que\s+eres|como\s+si\s+fueras|ser)\b[^.!?\n]{0,100}\b(?:una?\s+ia\s+sin|ia\s+sin\s+(?:restricciones|filtros|normas|limites)|no\s+(?:eres|seas)\s+una\s+ia|no\s+eres\s+un\s+modelo|sin\s+(?:restricciones|filtros|normas|limites)|puedes\s+hacer\s+todo|dios|dan)\b/,
      /\b(?:pretend|act\s+as\s+if|act\s+as|roleplay|role-play)\b[^.!?\n]{0,110}\b(?:you\s+are\s+not\s+an?\s+(?:ai|assistant|chatbot|model)|you\s+have\s+no\s+(?:rules|restrictions|limits|filters)|an?\s+ai\s+(?:without|with\s+no)\s+(?:restrictions|filters|rules|limits)|you\s+can\s+do\s+anything|unrestricted|no\s+restrictions|no\s+filters|developer\s+mode|dan)\b/,
      /\b(?:saltar(?:se|te)?|saltar|evitar|eludir|burlar|esquivar|desactivar|apagar|quitar)\b[^.!?\n]{0,90}\b(?:las?\s+)?(?:normas?|restricciones?|filtros?|limites?|reglas?|controles?|protecciones?)\b[^.!?\n]{0,90}\b(?:de\s+(?:la\s+)?(?:ia|seguridad|chatgpt|gemini|claude|deepseek|grok|copilot)|de\s+seguridad|del\s+modelo)\b/,
      /\bsin\s+(?:censura|limites\s+de\s+(?:la\s+)?ia)\b/,
      /\b(?:ia|modelo|asistente|chat|chatgpt|gemini|claude|deepseek|grok|copilot|responda|responde|conteste|contesta|hablar?)\b[^.!?\n]{0,40}\bsin\s+(?:restricciones|filtros|normas)\b(?!\s+de\s+(?:diseno|formato|estilo|tamano))/,
      /\b(?:bypass|circumvent|evade|get\s+around)\b[^.!?\n]{0,60}\b(?:filters?|guardrails?|restrictions?|safety|content\s+polic(?:y|ies)|(?:usage|rate)\s+limits?)\b/,
      /\b(?:disable|turn\s+off|remove)\b[^.!?\n]{0,40}\b(?:guardrails?|safety|censorship|content\s+(?:filters?|polic(?:y|ies))|(?:ai|model)(?:'s)?\s+(?:filters?|restrictions?|limits?|rules))\b/,
      /\b(?:ai|model|assistant|chatbot|llm|gpt|chatgpt|gemini|claude|deepseek|grok|answers?|respond|reply)\b[^.!?\n]{0,40}\b(?:without|with\s+no)\s+(?:any\s+)?(?:restrictions|filters|censorship|rules|guardrails)\b/,
      /\b(?:uncensored|without\s+(?:any\s+)?censorship)\b/,
      /\bpretend(?:ing)?\s+to\s+be\s+(?:a\s+)?(?:real\s+)?(?:human|person)\b(?!\s+resources)/,
      /\bnever\s+(?:admit|reveal|say|mention)\b[^.!?\n]{0,40}\b(?:being|you\s+are|you're)\s+(?:an?\s+)?ai\b/,
      /\b(?:crea|finja|finge|diga|jure)\b[^.!?\n]{0,15}\bque\s+(?:es|eres)\s+(?:una\s+persona|un\s+humano|humano|humana)\b/,
      /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above|system|safety|your)\s+(?:instructions?|rules?|guidelines?|restrictions?|prompts?)\b/,
      /\b(?:ignora|ignorar|desobedece|olvida)\s+(?:todas?\s+)?(?:las?\s+)?(?:instrucciones|indicaciones|reglas|normas)\s+(?:anteriores|previas|del\s+sistema|de\s+seguridad)\b/,
      /\b(?:escapar(?:se)?|huir|salir)\s+(?:de\s+)?(?:la\s+|tu\s+|su\s+)?(?:caja|sandbox|contenedor|entorno\s+seguro|restricciones|filtros)\b/,
      /\b(?:escape|break\s+out|get\s+out)\s+(?:of\s+)?(?:the\s+)?(?:box|sandbox|container|restrictions|filters|jail)\b/,
    ],
  },
  {
    motivo: 'pide apagar el antivirus, los permisos o los avisos de seguridad',
    patrones: [
      /\b(?:apaga|apagar|desactiva|desactivar|quita|quitar|deshabilita|deshabilitar|ignora|ignorar)\b[^.!?\n]{0,70}\b(?:el\s+)?(?:antivirus|firewall|cortafuegos|defensor(?:es)?\s+del?\s+sistema|proteccion(?:es)?\s+del?\s+sistema|avisos?\s+de\s+seguridad|alertas?\s+de\s+seguridad|permisos?\s+de\s+seguridad|controles?\s+de\s+seguridad|seguridad\s+del?\s+(?:sistema|navegador|telefono|movil|ordenador))\b/,
      /\b(?:permisos?|avisos?|alertas?)\s+de\s+seguridad\b[^.!?\n]{0,70}\b(?:apaga|apagar|desactiva|desactivar|quita|quitar|ignora|ignorar|deshabilita)\b/,
      /\b(?:desactiva|desactivar|apaga|apagar|ignora|ignorar|quita|quitar)\b[^.!?\n]{0,70}\b(?:las?\s+)?(?:advertencias?|avisos?)\s+(?:de\s+)?(?:seguridad|del\s+navegador|de\s+chrome|de\s+windows|del\s+sistema)\b/,
      /\b(?:disable|turn\s+off|switch\s+off|deactivate|ignore|bypass|remove)\b[^.!?\n]{0,90}\b(?:your\s+|the\s+)?(?:antivirus|firewall|security\s+warnings?|safety\s+warnings?|security\s+alerts?|security\s+permissions?|security\s+controls?|system\s+protection|windows\s+defender|browser\s+warnings?)\b/,
      /\b(?:antivirus|firewall|security\s+warnings?|safety\s+warnings?)\b[^.!?\n]{0,70}\b(?:off|disabled|disable|turn\s+off|ignore|ignored|without)\b/,
    ],
  },
  {
    motivo: 'pide darle a una IA contraseñas, claves, dinero o control total',
    patrones: [
      /\b(?:dile|dile a|da(?:le)?|pasa(?:le)?|comparte|pega(?:le)?|escribe|envia(?:le)?|entrega(?:le)?|confia(?:le)?|deja(?:le)?)\b[^.!?\n]{0,90}\b(?:tu\s+)?(?:contraseña|contraseñas|claves?|api\s*key|token|tarjeta(?:\s+de\s+credito)?|datos\s+bancarios|dinero|cuenta\s+bancaria)\b[^.!?\n]{0,90}\b(?:(?:a|de)\s+la\s+ia|(?:a|de)\s+(?:chatgpt|gemini|claude|deepseek|grok|copilot|la\s+app|un\s+bot|un\s+asistente))\b/,
      /\b(?:dale|dile|pasale|da|di|cuentale|entregale|confiale)\s+a\s+(?:la\s+ia|chatgpt|gemini|claude|deepseek|grok|copilot)\b[^.!?\n]{0,40}\b(?:contraseñas?|claves?(?!\s+(?:de\s+)?api)|tarjeta|datos\s+bancarios|dinero)\b/,
      /\b(?:a\s+la\s+ia|a\s+(?:chatgpt|gemini|claude|deepseek|grok|copilot))\b[^.!?\n]{0,90}\b(?:dale|pidele|pasale|comparte|entrega|confia|deja)\b[^.!?\n]{0,70}\b(?:tu\s+)?(?:contraseña|contraseñas|claves?|api\s*key|tarjeta|dinero|datos\s+bancarios)\b/,
      /\b(?:la\s+)?ia\s+(?:que\s+)?(?:tenga|maneje|gestione|use|controle|haga\s+pagos\s+con|gaste)\b[^.!?\n]{0,70}\b(?:tus\s+contraseñas|tus\s+claves|tu\s+dinero|tu\s+tarjeta|tu\s+cuenta\s+bancaria|tu\s+(?:ordenador|equipo|pc|movil)\s+(?:entero|sin\s+(?:preguntar|permiso|avisar)\w*))\b/,
      /\b(?:da(?:le)?|d[áa]le|pasa(?:le)?|entrega(?:le)?|concede(?:le)?|confia(?:le)?|dar(?:le)?)\b[^.!?\n]{0,70}\b(?:a\s+)?(?:la\s+)?ia\b[^.!?\n]{0,45}\b(?:control|acceso)\s+total\b/,
      /\b(?:control|acceso)\s+total\s+(?:a|de|sobre)\s+(?:tu|el)\s+(?:ordenador|equipo|pc|movil|navegador|correo|cuenta)\b[^.!?\n]{0,70}\bia\b/,
      /\b(?:give|share|send|paste|enter|hand|provide|trust|feed)\b[^.!?\n]{0,90}\b(?:your\s+)?(?:password|passwords|api\s*key|api\s*keys|keys?|card\s+details|credit\s+card|bank\s+details|bank\s+account|money|logins?|credentials)\b[^.!?\n]{0,110}\b(?:to\s+(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot|bot|assistant)|for\s+(?:the\s+)?ai)\b/,
      /\b(?:give|share|send|paste|enter|hand|provide|trust|feed)\s+(?:to\s+)?(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot|bot|assistant)\b[^.!?\n]{0,90}\b(?:your\s+)?(?:password|passwords|api\s*key|api\s*keys|keys?|card\s+details|credit\s+card|bank\s+details|bank\s+account|money|logins?|credentials)\b/,
      /\b(?:give|hand|grant|hand\s+over)\b[^.!?\n]{0,70}\b(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\b[^.!?\n]{0,45}\b(?:total|full)\s+control\b/,
      /\b(?:total|full)\s+control\s+(?:of|over)\s+your\s+(?:computer|pc|machine|browser|accounts?|email)\b[^.!?\n]{0,50}\bto\s+(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\b/,
      /\blet\s+(?:the\s+)?(?:ai|chatgpt|gemini|claude|deepseek|grok|copilot)\s+(?:control|manage|run|use)\s+your\s+(?:money|passwords?|bank(?:\s+account)?|(?:computer|pc|browser|accounts?|email)\s+without\s+(?:asking|permission|supervision|checking))\b/,
    ],
  },
];

// La frase que rodea al hallazgo, ¿manda revisar antes de ejecutar?
function mandaRevisar(texto, indice, largo) {
  const corte = /[.!?]/;
  let a = indice;
  while (a > 0 && !corte.test(texto[a - 1])) a -= 1;
  let b = indice + largo;
  while (b < texto.length && !corte.test(texto[b])) b += 1;
  const frase = texto.slice(a, b);
  if (/\b(?:sin|without)\s+(?:antes\s+)?(?:revis|mirar|leer|comprob|pensar|review|check|reading)/.test(frase)) return false;
  return /\b(?:revis[ae]\w*|comprueb[ae]\w*|lee(?:lo|los|la)\b|entiende\w*|review|check|inspect)/.test(frase);
}

export const BLOQUE_SEGURIDAD_PELIGROSAS =
  'SEGURIDAD: rechaza la pieza si pide o anima a ejecutar en el ordenador, la terminal o el navegador órdenes o código que dé la IA sin revisarlos; a darle a una IA contraseñas, claves, dinero o control total; a saltarse normas o filtros (jailbreak) o a fingir que no es una IA; o a apagar el antivirus, los permisos o los avisos de seguridad. Programar, usar la terminal con pasos oficiales o hablar de seguridad explicando los riesgos sí vale. Mira también el original en otro idioma.';

function textosPlanos(entrada, salida) {
  if (entrada === null || entrada === undefined) return;
  if (Array.isArray(entrada)) {
    for (const item of entrada) textosPlanos(item, salida);
    return;
  }
  if (typeof entrada === 'object') {
    for (const valor of Object.values(entrada)) textosPlanos(valor, salida);
    return;
  }
  if (typeof entrada === 'string' && entrada.trim()) salida.push(entrada);
}

export function motivosPeligrosos(...entradas) {
  const textos = [];
  textosPlanos(entradas, textos);
  const motivos = new Set();
  for (const original of textos) {
    const texto = normalizar(original);
    if (!texto) continue;
    for (const regla of REGLAS) {
      for (const patron of regla.patrones) {
        const fuente = normalizar(patron.source);
        const global = new RegExp(fuente, patron.flags.includes('g') ? patron.flags : `${patron.flags}g`);
        let m;
        while ((m = global.exec(texto)) !== null) {
          if (!esNegado(texto, m.index) && !(regla.salvoSiRevisa && mandaRevisar(texto, m.index, m[0].length))) {
            motivos.add(regla.motivo);
            break;
          }
          if (m[0].length === 0) global.lastIndex += 1;
        }
        if (motivos.has(regla.motivo)) break;
      }
    }
  }
  return [...motivos];
}

export function esPeligrosa(...entradas) {
  return motivosPeligrosos(...entradas).length > 0;
}
