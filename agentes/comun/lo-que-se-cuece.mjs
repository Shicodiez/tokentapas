import { claveURL, contarPalabras, normalizarTexto } from './util.mjs';
import { paisMencionado } from './paises.mjs';
import { motivosDePago } from './sin-pago.mjs';
import { pedir } from './red.mjs';
import { motivoEstilo } from './estilo.mjs';
import { motivosPeligrosos } from './piezas-peligrosas.mjs';

export const MAX_MONTAJES = 30;
export const MAX_COMPLEMENTOS = 40;

export const DONDE = ['navegador', 'vscode', 'obsidian', 'movil', 'ordenador', 'otro'];

export const LICENCIAS_LIBRES = [
  'mit',
  'apache-2.0',
  'bsd-2-clause',
  'bsd-3-clause',
  'gpl-2.0',
  'gpl-3.0',
  'lgpl-2.1',
  'lgpl-3.0',
  'mpl-2.0',
  'isc',
  '0bsd',
];

const RE_IA =
  /\b(?:ia|ai|inteligencia artificial|artificial intelligence|llm|llms|agentes?|agents?|gpt|chatgpt|claude|gemini|llama|mistral|deepseek|qwen|kimi|copilot|modelo de lenguaje|language model|machine learning|aprendizaje autom[aá]tico)\b/i;

const RE_PROMESA =
  /\b(?:gana dinero|ganar dinero|hazte rico|hacerte rico|dinero f[aá]cil|ingresos pasivos|hazte millonario|hacerte millonario|sin esfuerzo|beneficios garantizados|rentabilidad garantizada)\b/i;

const DESCARTES_COMUNES = [
  /\b(?:criptomonedas?|crypto|bitcoin|ethereum|blockchain|nft|defi|web3|trading|trader|inversi[oó]n|inversiones|bolsa|acciones|apuestas?|apostar|apuestas deportivas|casino|p[oó]ker|ruleta|loter[ií]a|gambling|gamble|betting|bets?|wagers?|sportsbook|prediction markets?|mercados? de predicci[oó]n|slot machines?|tragaperras)\b/i,
  /\b(?:fuck|shit|bitch|asshole|bastard|puta|mierda|joder|gilipollas)\b/i,
  /\b(?:how i|why i|what i learned|lessons learned|my experience|rant|opinion|thoughts on|blog post)\b/i,
  /\b(?:porno|sexual|er[oó]tico|adulto|desnudo|onlyfans|nsfw)\b/i,
  /\b(?:m[eé]dico|diagn[oó]stico|receta|medicamento|s[ií]ntoma|enfermedad|tratamiento|dosis|abogad[oa]|demanda|asesor[ií]a legal|financier[oa]|hipoteca|impuestos)\b/i,
  /\b(?:espiar|esp[ií]a|vigilar|rastrear personas|stalker|surveillance|keylogger|grabar conversaciones ajenas)\b/i,
  /\b(?:spam|bots? de spam|mandar spam|env[ií]o masivo|mass dm)\b/i,
  /\b(?:saltarse|evadir|eludir|burlar)\s+(?:las?|los?)\s+(?:normas?|l[ií]mites?|filtros?|restricciones?|bloqueos?)\b/i,
  /\b(?:jailbreak|sin restricciones|bypass|scraping masivo|hackear|hacking|exploit|malware|ransomware|phishing|ddos|crackear|piratear)\b/i,
  /\b(?:imitar|clonar)\s+(?:la\s+)?(?:voz|voz de|la cara|el rostro|a una persona|a personas reales)\b/i,
  /\b(?:deepfake|deep fakes?|suplantar identidad)\b/i,
];

const DESCARTES_COMPLEMENTOS = [
  /\b(?:saltarse|eludir|burlar)\s+(?:los\s+)?l[ií]mites\s+(?:de\s+)?(?:la\s+)?(?:ia|chatgpt|claude|gemini|copilot)\b/i,
  /\b(?:chatgpt|claude|gemini|copilot)\b[^.\n]{0,80}\b(?:sin cuenta|sin l[ií]mite|gratis sin)\b/i,
  /\bgratis\s+sin\s+l[ií]mite\b/i,
  /\b(?:leer|robar|extraer|volcar)\s+(?:las\s+)?(?:sesiones|cookies|tokens?)\b/i,
  /\b(?:browser\s+session|session\s+token|cookie\s+stealer|robar cookies)\b/i,
];

const CLAVE_OBLIGATORIA = [
  /\bapi[ _-]?key\s+(?:is\s+)?(?:required|obligatoria|necesaria)\b/i,
  /\b(?:requires?|need|necesitas|necesita)\s+(?:an?\s+)?(?:api[ _-]?key|clave(?: de api)?)\b/i,
  /\b(?:set|enter|introduce|configura)\s+(?:your\s+|tu\s+)?(?:api[ _-]?key|clave(?: de api)?)\b/i,
  /\b(?:sign\s+in|log\s+in|inicia sesi[oó]n)\s+to\s+(?:use|continue|acceder)\b/i,
  /\b(?:create|make)\s+an?\s+account\s+to\s+use\b/i,
  /\b(?:requires?|necesitas)\s+(?:an?\s+)?(?:account|cuenta)\b/i,
];

const MODELO_LOCAL = /\b(?:ollama|lm\s*studio|llama\.cpp|local\s+model|modelo\s+local|offline|sin\s+conexi[oó]n)\b/i;

const NO_COMPLEMENTO = /\b(?:server|servidor|backend|infrastructure|infraestructura|runtime|harness|kubernetes|docker|operating system|sistema operativo|daemon|platform|plataforma|coding agent|ai client|chat client|management panel|wiki generator|ci\/cd|pull request|pr reviewer|code review|developer tool|repositorio|repository)\b/i;

const DESCARTES_TECNICOS = [
  /\b(?:librer[ií]a|librer[ií]as|library|libraries|sdk|framework|infraestructura|infrastructure|api for developers|developer tool|devtool|backend|frontend|servidor|server|cli|terminal|compilador|compiler|runtime|docker|kubernetes|devops|self-hosted|open source library|operating systems?|sistemas? operativos?|benchmarks?|coding agents?|agent skill|simuladores?|simulators?|code|coding|programming|programmer|software engineer)\b/i,
  /\b(?:json|yaml|yml|xml|graphql|rest api|webhook|webhooks|endpoint|http|tcp|udp|dns|ssh|git|github actions|regedit|kernel|driver)\b/i,
  /\b(?:plc|i\/o|io list|electrical drawing|schematic|function block|fbd|structured text|rack\/slot|wire-break|analog scaling)\b/i,
];

const ORGS_10 = new Set([
  'openai',
  'anthropics',
  'anthropic',
  'google',
  'google-deepmind',
  'google-ai-edge',
  'microsoft',
  'microsoftdocs',
  'xai',
  'xai-org',
  'deepseek-ai',
  'mistralai',
  'meta',
  'meta-llama',
  'facebookresearch',
  'alibaba',
  'qwenlm',
  'moonshotai',
]);

export function motivoDescarteComun(texto) {
  const valor = String(texto ?? '');
  if (paisMencionado(valor)) return 'nombra un país, región o ciudad';
  if (DESCARTES_COMUNES.some((re) => re.test(valor))) return 'es delicado o no apto para el público general';
  if (RE_PROMESA.test(valor)) return 'promete dinero o beneficios garantizados';
  if (motivosDePago(valor).length > 0) return 'habla de dinero o de planes';
  return null;
}

export function motivoDescarteTecnico(texto) {
  const valor = String(texto ?? '');
  if (DESCARTES_TECNICOS.some((re) => re.test(valor))) return 'es técnico o de programación';
  return null;
}

export const NIVELES = ['facil', 'medio', 'avanzado'];

export function nivelDeProyecto(texto, nivelDeclarado = null) {
  if (motivoDescarteTecnico(texto)) return 'avanzado';
  return normalizarTexto(nivelDeclarado) === 'medio' ? 'medio' : 'facil';
}

export function motivoDescarteCategoria(texto) {
  const valor = String(texto ?? '');
  if (DESCARTES_COMUNES.some((re) => re.test(valor))) return 'es delicado o no apto para el público general';
  if (DESCARTES_COMPLEMENTOS.some((re) => re.test(valor))) return 'busca saltarse límites o leer sesiones ajenas';
  return null;
}

export function motivoDescarteComplemento(texto) {
  return motivoDescarteCategoria(texto);
}

export function motivoNoComplemento(texto) {
  return NO_COMPLEMENTO.test(String(texto ?? '')) ? 'no es un complemento pequeño, sino un servidor o una infraestructura' : null;
}

export function pideClaveObligatoria(readme) {
  const texto = String(readme ?? '');
  if (!texto) return false;
  if (MODELO_LOCAL.test(texto)) return false;
  return CLAVE_OBLIGATORIA.some((re) => re.test(texto));
}

export function hablaDeIA(texto) {
  return RE_IA.test(String(texto ?? ''));
}

export function secuenciaCopiada(original, texto, largo = 8) {
  const a = normalizarTexto(original).split(' ').filter(Boolean);
  const b = normalizarTexto(texto).split(' ').filter(Boolean);
  if (a.length < largo || b.length < largo) return null;
  const trozos = new Set();
  for (let i = 0; i + largo <= a.length; i += 1) trozos.add(a.slice(i, i + largo).join(' '));
  for (let i = 0; i + largo <= b.length; i += 1) {
    const trozo = b.slice(i, i + largo).join(' ');
    if (trozos.has(trozo)) return trozo;
  }
  return null;
}

function limpiar(valor, max = 400) {
  if (typeof valor !== 'string') return null;
  const s = valor.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

function comprobacionesDeTexto(texto) {
  const errores = [];
  const valor = String(texto ?? '');
  if (paisMencionado(valor)) errores.push('nombra un país, región o ciudad');
  const pagos = motivosDePago(valor);
  if (pagos.length > 0) errores.push(`habla de dinero o planes («${pagos[0].texto}»)`);
  if (RE_PROMESA.test(valor)) errores.push('promete dinero o beneficios garantizados');
  // 10 dic 2026: se coló «Un mercado de apuestas…»; el texto final también se mira.
  if (DESCARTES_COMUNES[0].test(valor)) errores.push('habla de apuestas, inversión o cripto');
  if (/(?:https?:\/\/|www\.)/i.test(valor)) errores.push('lleva un enlace');
  return errores;
}

export function parsearRepoGitHub(url) {
  let u;
  try {
    u = new URL(String(url ?? '').trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'github.com') return null;
  const partes = u.pathname.split('/').filter(Boolean);
  if (partes.length < 2) return null;
  const owner = partes[0];
  const repo = partes[1].replace(/\.git$/i, '');
  if (!/^[a-z0-9_.-]+$/i.test(owner) || !/^[a-z0-9_.-]+$/i.test(repo)) return null;
  return { owner, repo, url: `https://github.com/${owner}/${repo}` };
}

export function licenciaLibre(spdx) {
  return LICENCIAS_LIBRES.includes(String(spdx ?? '').trim().toLowerCase());
}

export function esDeLas10Companias({ owner } = {}) {
  const org = String(owner ?? '').trim().toLowerCase();
  return Boolean(org) && ORGS_10.has(org);
}

export async function comprobarRepoGitHub({ owner, repo, token, pedirImpl = pedir }) {
  const cabecerasBase = {
    Accept: 'application/vnd.github+json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const fichaResp = await pedirImpl(`https://api.github.com/repos/${owner}/${repo}`, {
    timeoutMs: 45000,
    headers: cabecerasBase,
  });
  if (!fichaResp?.ok || typeof fichaResp.texto !== 'string') {
    return {
      ok: false,
      estado: fichaResp?.estado ?? null,
      motivo: fichaResp?.motivo ?? 'no se ha podido leer el repositorio',
    };
  }
  let datos;
  try {
    datos = JSON.parse(fichaResp.texto.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, motivo: 'la ficha del repositorio no es JSON' };
  }
  const licencia = await pedirImpl(`https://api.github.com/repos/${owner}/${repo}/license`, {
    timeoutMs: 45000,
    headers: cabecerasBase,
  });
  let spdx = datos?.license?.spdx_id ?? null;
  if (licencia?.ok && typeof licencia.texto === 'string') {
    try {
      const salida = JSON.parse(licencia.texto.replace(/^\uFEFF/, ''));
      spdx = salida?.license?.spdx_id ?? spdx;
    } catch {
      /* la ficha ya trae la licencia */
    }
  }
  const readmeResp = await pedirImpl(`https://api.github.com/repos/${owner}/${repo}/readme`, {
    timeoutMs: 45000,
    headers: { ...cabecerasBase, Accept: 'application/vnd.github.raw' },
  });
  let readme = '';
  if (readmeResp?.ok) {
    if (typeof readmeResp.texto === 'string' && readmeResp.texto.length > 0) {
      readme = readmeResp.texto;
    } else if (readmeResp.buffer) {
      readme = Buffer.from(readmeResp.buffer).toString('utf8');
    }
  }
  readme = readme.slice(0, 20000);
  return {
    ok: true,
    url: `https://github.com/${owner}/${repo}`,
    repo: {
      nombre: datos?.name ?? repo,
      owner: datos?.owner?.login ?? owner,
      full_name: datos?.full_name ?? `${owner}/${repo}`,
      descripcion: datos?.description ?? null,
      archivado: datos?.archived === true,
      estrellas: Number(datos?.stargazers_count ?? 0),
      ultimo_cambio: String(datos?.pushed_at ?? '').slice(0, 10) || null,
      creado: String(datos?.created_at ?? '').slice(0, 10) || null,
      licencia: spdx,
      url: datos?.html_url ?? `https://github.com/${owner}/${repo}`,
    },
    readme,
  };
}

export function validarMontaje({ salida, item, repo, hoy, cfg = {} }) {
  const errores = [];
  if (!salida || typeof salida !== 'object') return { ok: false, errores: ['la respuesta no es un objeto JSON'] };
  if (salida.descartar) {
    return {
      ok: false,
      descartado: true,
      motivo: limpiar(salida.motivo, 240) ?? 'la IA ha preferido no usar este proyecto',
    };
  }

  const titulo = limpiar(salida.titulo, 90);
  const queEs = limpiar(salida.que_es, 300);
  const porQue = limpiar(salida.por_que_mola, 300);
  const idea = limpiar(salida.idea_para_ti, 360);

  if (!titulo || titulo.length < 10) errores.push('el título es demasiado corto');
  if (titulo && titulo.length > 90) errores.push('el título tiene más de 90 caracteres');
  if (!queEs || contarPalabras(queEs) < 8) errores.push('«qué es» es demasiado corto');
  if (queEs && contarPalabras(queEs) > 35) errores.push('«qué es» es demasiado largo');
  if (!porQue || contarPalabras(porQue) < 8) errores.push('«por qué mola» es demasiado corto');
  if (porQue && contarPalabras(porQue) > 35) errores.push('«por qué mola» es demasiado largo');
  if (!idea || contarPalabras(idea) < 8) errores.push('«idea para ti» es demasiado corta');
  if (idea && contarPalabras(idea) > 40) errores.push('«idea para ti» es demasiado larga');

  const completo = `${titulo ?? ''} ${queEs ?? ''} ${porQue ?? ''} ${idea ?? ''}`;
  errores.push(...comprobacionesDeTexto(completo));
  const estiloMontaje = motivoEstilo(completo);
  if (estiloMontaje) errores.push(estiloMontaje);
  const original = `${item?.titulo ?? ''}\n${item?.texto ?? ''}`;
  const copia = secuenciaCopiada(original, completo, 8);
  if (copia) errores.push(`copia una secuencia de 8 palabras del original («${copia}»)`);
  if (motivoDescarteComun(original)) errores.push('el proyecto original no es apto para el público general');
  const peligros = motivosPeligrosos(completo, original, item?.texto, repo?.readme);
  if (peligros.length > 0) errores.push(`texto peligroso: ${peligros.join('; ')}`);

  if (errores.length > 0) return { ok: false, errores: [...new Set(errores)] };

  return {
    ok: true,
    datos: {
      fecha: hoy,
      titulo,
      que_es: queEs,
      por_que_mola: porQue,
      idea_para_ti: idea,
      nivel: nivelDeProyecto(original, salida.nivel),
      hilo_hn: `https://news.ycombinator.com/item?id=${item.id}`,
      repo: repo?.url ?? null,
      puntos_hn: Number(item.puntos ?? 0),
      fecha_hn: item.fecha ?? null,
      fuente: 'Hacker News (Show HN)',
      enlace: item.enlace || null,
    },
  };
}

export function validarComplemento({ salida, repo, readme, hoy }) {
  const errores = [];
  if (!salida || typeof salida !== 'object') return { ok: false, errores: ['la respuesta no es un objeto JSON'] };
  if (salida.descartar) {
    return {
      ok: false,
      descartado: true,
      motivo: limpiar(salida.motivo, 240) ?? 'la IA ha preferido no usar este complemento',
    };
  }

  const nombre = limpiar(salida.nombre, 80);
  const donde = String(salida.donde ?? '').trim().toLowerCase();
  const queHace = limpiar(salida.que_hace, 300);
  const paraQuien = limpiar(salida.para_quien, 220);
  const ojo = limpiar(salida.ojo, 260);

  if (!nombre) errores.push('falta el nombre');
  if (nombre && nombre.length > 80) errores.push('el nombre es demasiado largo');
  if (!DONDE.includes(donde)) errores.push('«dónde» no es uno de los valores permitidos');
  if (!queHace || contarPalabras(queHace) < 8) errores.push('«qué hace» es demasiado corto');
  if (queHace && contarPalabras(queHace) > 35) errores.push('«qué hace» es demasiado largo');
  if (!paraQuien || contarPalabras(paraQuien) < 4) errores.push('«para quién» es demasiado corto');
  if (paraQuien && contarPalabras(paraQuien) > 20) errores.push('«para quién» es demasiado largo');
  if (!ojo || contarPalabras(ojo) < 6) errores.push('«ojo» es demasiado corto');
  if (ojo && contarPalabras(ojo) > 30) errores.push('«ojo» es demasiado largo');

  const completo = `${nombre ?? ''} ${queHace ?? ''} ${paraQuien ?? ''} ${ojo ?? ''}`;
  errores.push(...comprobacionesDeTexto(completo));
  const estiloComplemento = motivoEstilo(completo);
  if (estiloComplemento) errores.push(estiloComplemento);
  const original = `${repo?.nombre ?? ''} ${repo?.descripcion ?? ''}`;
  const copia = secuenciaCopiada(readme, completo, 8);
  if (copia) errores.push(`copia una secuencia de 8 palabras del README («${copia}»)`);
  if (esDeLas10Companias({ owner: repo?.owner, repo: repo?.nombre, nombre, descripcion: repo?.descripcion })) {
    errores.push('es de una de las 10 compañías de la carta');
  }
  if (motivoNoComplemento(`${repo?.nombre ?? ''} ${repo?.descripcion ?? ''}`)) {
    errores.push('no es un complemento pequeño, sino un servidor o una infraestructura');
  }
  if (motivoDescarteCategoria(`${repo?.descripcion ?? ''}\n${readme ?? ''}`)) {
    errores.push('el proyecto no es apto para el público general');
  }
  const peligros = motivosPeligrosos(completo, readme, original);
  if (peligros.length > 0) errores.push(`texto peligroso: ${peligros.join('; ')}`);

  if (errores.length > 0) return { ok: false, errores: [...new Set(errores)] };

  return {
    ok: true,
    datos: {
      fecha: hoy,
      nombre,
      donde,
      que_hace: queHace,
      para_quien: paraQuien,
      ojo,
      nivel: nivelDeProyecto(original, salida.nivel),
      repo: repo.url,
      licencia: repo.licencia,
      estrellas: Number(repo.estrellas ?? 0),
      ultimo_cambio: repo.ultimo_cambio ?? null,
      comprobado: hoy,
      fuente: 'GitHub',
    },
  };
}

export function elegirPorFecha(lista, hoy) {
  if (!Array.isArray(lista) || lista.length === 0) return null;
  const semilla = String(hoy ?? '').split('-').reduce((n, x) => n + Number(x || 0), 0);
  return lista[Math.abs(semilla) % lista.length];
}

export function claveMontaje(valor) {
  return `${claveURL(valor?.hilo_hn ?? '')}|${claveURL(valor?.repo ?? valor?.enlace ?? '')}`;
}

export function claveComplemento(valor) {
  return claveURL(valor?.repo ?? '');
}

export function limpiarMontajePublicado(valor) {
  return {
    fecha: valor.fecha,
    titulo: valor.titulo,
    que_es: valor.que_es,
    por_que_mola: valor.por_que_mola,
    idea_para_ti: valor.idea_para_ti,
    ...(valor.nivel ? { nivel: valor.nivel } : {}),
    hilo_hn: valor.hilo_hn,
    repo: valor.repo ?? null,
    puntos_hn: Number(valor.puntos_hn ?? 0),
    fecha_hn: valor.fecha_hn ?? null,
    fuente: 'Hacker News (Show HN)',
  };
}

export function limpiarComplementoPublicado(valor) {
  return {
    fecha: valor.fecha,
    nombre: valor.nombre,
    donde: valor.donde,
    que_hace: valor.que_hace,
    para_quien: valor.para_quien,
    ojo: valor.ojo,
    ...(valor.nivel ? { nivel: valor.nivel } : {}),
    repo: valor.repo,
    licencia: valor.licencia,
    estrellas: Number(valor.estrellas ?? 0),
    ultimo_cambio: valor.ultimo_cambio ?? null,
    comprobado: valor.comprobado ?? valor.fecha,
    fuente: 'GitHub',
  };
}

export function normalizarItemHN(hit) {
  const id = String(hit?.objectID ?? hit?.id ?? '').trim();
  const titulo = String(hit?.title ?? hit?.story_title ?? '').trim();
  const texto = String(hit?.story_text ?? hit?.text ?? '').trim();
  const enlace = String(hit?.url ?? '').trim();
  const puntos = Number(hit?.points ?? hit?.score ?? 0);
  const creado = String(hit?.created_at ?? '').trim();
  const fecha = /^\d{4}-\d{2}-\d{2}/.test(creado) ? creado.slice(0, 10) : null;
  return { id, titulo, texto, enlace, puntos, fecha };
}

export function itemHNApto(item, { hoy, dias = 14, puntosMinimos = 20 } = {}) {
  if (!item?.id || !item?.titulo) return false;
  if (!item.texto && !parsearRepoGitHub(item.enlace)) return false;
  if (!Number.isFinite(item.puntos) || item.puntos < puntosMinimos) return false;
  if (!item.fecha) return false;
  const desde = new Date(`${hoy}T00:00:00Z`).getTime() - dias * 86400000;
  const creado = new Date(`${item.fecha}T00:00:00Z`).getTime();
  if (!Number.isFinite(creado) || creado < desde) return false;
  if (!hablaDeIA(`${item.titulo}\n${item.texto}`)) return false;
  if (motivoDescarteComun(`${item.titulo}\n${item.texto}`)) return false;
  return true;
}

export function diasDesde(fecha, hoy) {
  const a = new Date(`${fecha}T00:00:00Z`).getTime();
  const b = new Date(`${hoy}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}
