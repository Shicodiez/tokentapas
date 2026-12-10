// Segunda fuente para las novedades de Google (9 dic 2026). Si la novedad es de
// Gemini u otro producto de Google y el centro de ayuda que ya está permitido
// (support.google.com) tiene una página de esa función, se lee como segunda
// fuente. Se respeta robots.txt porque se abre con `cargarPagina`, igual que
// los trucos. Para las demás compañías no se hace nada.

import { contarPalabras, normalizarTexto } from './comun.mjs';

// Palabras que no sirven para decidir si la página es de la misma función.
const PALABRAS_VACIAS = new Set(
  [
    'para', 'como', 'with', 'from', 'this', 'that', 'your', 'you', 'the', 'and', 'for', 'are',
    'have', 'has', 'can', 'will', 'new', 'now', 'more', 'about', 'using', 'use', 'also',
    'gemini', 'google', 'users', 'user', 'feature', 'features', 'available', 'learn', 'help',
    'create', 'creates', 'creating', 'edit', 'edits', 'editing', 'image', 'images', 'photo',
    'photos', 'video', 'videos', 'style', 'styles', 'pack', 'packs', 'text', 'texts', 'tool',
    'tools', 'control', 'controls', 'precision', 'precise', 'workflow', 'workflows',
    'experience', 'app', 'apps', 'mobile', 'phone', 'web', 'version', 'page', 'pages',
    'support', 'answer', 'article', 'launch', 'launches', 'announce', 'announced',
    'introducing', 'bring', 'brings', 'let', 'lets', 'start', 'starts', 'open', 'opens',
    'read', 'reads', 'check', 'checks', 'try', 'tries', 'work', 'works', 'again', 'later',
    'answer', 'answers', 'end', 'ends', 'out', 'loud', 'have', 'make', 'makes', 'made',
    'texto', 'fuente', 'fuentes', 'https', 'http', 'www', 'blog', 'blogs', 'news', 'article',
    'articles', 'products', 'platforms', 'read', 'more', 'source', 'sources', 'official',
    'generate', 'generates', 'generating', 'generated', 'share', 'shares', 'sharing', 'settings',
    'setting', 'account', 'accounts', 'model',
    'gemini', 'google', 'apps', 'help', 'android', 'phone', 'phones', 'tablet', 'tablets', 'iphone', 'ipad',
    'computer', 'desktop', 'mobile', 'workspace', 'notebooklm',
    'models', 'today', 'update', 'updates', 'nuevo', 'nueva', 'llega', 'estrena', 'ahora',
  ],
);

function palabras(texto) {
  return [
    ...new Set(
      normalizarTexto(texto)
        .split(' ')
        .filter((p) => p.length >= 4 && !PALABRAS_VACIAS.has(p)),
    ),
  ];
}

export function esProductoGoogle(candidato) {
  const ia = String(candidato?.slug ?? '').toLowerCase();
  const empresa = String(candidato?.empresa ?? '').toLowerCase();
  const nombre = String(candidato?.nombre ?? '').toLowerCase();
  return ia === 'gemini' || empresa.includes('google') || nombre.includes('gemini');
}

export function solapeConAyuda(candidato, textoPagina) {
  const propias = palabras(`${candidato?.titulo ?? ''} ${String(candidato?.textoFuente ?? '').slice(0, 6000)}`);
  const pagina = new Set(palabras(textoPagina));
  let comunes = 0;
  for (const palabra of propias) if (pagina.has(palabra)) comunes += 1;
  return comunes;
}

function evaluarPagina(candidato, pagina, minimoComunes = 4) {
  const tituloPagina = String(pagina?.titulo ?? '');
  const propias = palabras(`${candidato?.titulo ?? ''} ${String(candidato?.textoFuente ?? '').slice(0, 6000)}`);
  if (propias.length === 0) return { valida: false, comunes: 0, tituloComunes: 0, propias: 0 };

  const texto = new Set(palabras(pagina?.texto ?? ''));
  const titulo = new Set(palabras(tituloPagina));
  let comunes = 0;
  for (const palabra of propias) if (texto.has(palabra)) comunes += 1;
  // El término del título de la página tiene que estar en el TÍTULO de la
  // novedad (el nombre de la función o del producto), no en cualquier parte
  // del texto de la fuente.
  let tituloComunes = 0;
  for (const palabra of palabras(candidato?.titulo ?? '')) if (titulo.has(palabra)) tituloComunes += 1;

  // Coincidencia fuerte: un término específico en el título, o bastante
  // solape de términos poco comunes en el texto. Cuatro palabras genéricas no
  // bastan.
  const porTitulo = tituloComunes >= 1 && comunes >= 3;
  // 10 dic 2026: sin un término del título de la novedad en el título de la
  // página, no vale (se colaba la página de «notebooks» en la del agente).
  const porTexto =
    tituloComunes >= 1 && propias.length >= 5 && comunes >= Math.max(minimoComunes, Math.ceil(propias.length * 0.25));
  return {
    valida: porTitulo || porTexto,
    comunes,
    tituloComunes,
    propias: propias.length,
    motivo: porTitulo
      ? `${tituloComunes} término(s) específico(s) en el título y ${comunes} en el texto`
      : porTexto
        ? `${comunes} términos específicos en el texto`
        : `solo ${comunes} término(s) común(es) de ${propias.length}`,
  };
}

export async function ampliarConAyudaGoogle({ candidato, cfg, abrir, minimoComunes = 4 }) {
  if (!candidato || !esProductoGoogle(candidato)) return { candidato, ayuda: null };
  const paginas = Array.isArray(cfg?.trucos?.paginas) ? cfg.trucos.paginas : [];
  if (paginas.length === 0) return { candidato, ayuda: null };

  const yaEstan = new Set((candidato.urls ?? []).map((u) => String(u).trim().toLowerCase()));
  let mejor = null;

  for (const url of paginas) {
    if (typeof url !== 'string' || !/^https:\/\/support\.google\.com\//i.test(url)) continue;
    if (yaEstan.has(url.trim().toLowerCase())) continue;
    let pagina;
    try {
      pagina = await abrir(url);
    } catch {
      pagina = null;
    }
    if (!pagina?.ok || typeof pagina.texto !== 'string' || pagina.texto.length < 300) continue;
    const evaluacion = evaluarPagina(candidato, pagina, minimoComunes);
    if (!evaluacion.valida) continue;
    if (!mejor || evaluacion.comunes > mejor.comunes) {
      mejor = {
        url,
        texto: pagina.texto,
        titulo: String(pagina.titulo ?? ''),
        comunes: evaluacion.comunes,
        tituloComunes: evaluacion.tituloComunes,
        motivo: evaluacion.motivo,
      };
    }
  }

  if (!mejor) return { candidato, ayuda: null };

  const textoFuente = `${String(candidato.textoFuente ?? '')}\n\nTEXTO DE LA AYUDA OFICIAL DE GOOGLE (${mejor.url}):\n${mejor.texto}`;
  const datosAyuda = {
    url: mejor.url,
    titulo: mejor.titulo,
    palabras_en_comun: mejor.comunes,
    terminos_en_titulo: mejor.tituloComunes,
    motivo: mejor.motivo,
  };
  const ampliado = {
    ...candidato,
    urls: [...new Set([...(candidato.urls ?? []), mejor.url])],
    textoFuente,
    fuentesAyuda: [{ url: mejor.url, texto: mejor.texto }],
    datos: {
      ...(candidato.datos ?? {}),
      ayuda_google: datosAyuda,
    },
  };
  return {
    candidato: ampliado,
    ayuda: { ...datosAyuda, palabras: contarPalabras(mejor.texto) },
  };
}
