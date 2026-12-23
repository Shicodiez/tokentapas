// «Cómo encaja con lo que ya había» (9 dic 2026). Todo lo que el modelo puede
// decir en esa sección sale de aquí: novedades anteriores de la misma IA, la
// guía de «¿Qué IA uso?» de la tarea y trucos de la casa relacionados. El
// código prepara los datos y los enlaces internos; el modelo no inventa nada.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { diasEntre, leerJson, leerTexto, normalizarTexto, slugificar } from '../../comun/util.mjs';
import { parsearFrontmatter } from '../../comun/calidad-archivo.mjs';
import { listaNumeros } from '../../comun/numeros.mjs';

const PALABRAS_VACIAS = new Set(
  [
    'para', 'como', 'con', 'por', 'los', 'las', 'una', 'uno', 'unos', 'unas', 'del', 'que',
    'ahora', 'puedes', 'puede', 'desde', 'donde', 'cuando', 'sobre', 'entre', 'esta', 'este',
    'esto', 'estos', 'estas', 'todo', 'toda', 'todos', 'todas', 'mas', 'muy', 'sin', 'sus',
    'tambien', 'solo', 'hace', 'tiene', 'tienen', 'nueva', 'nuevo', 'nuevas', 'nuevos',
    'funcion', 'funciones', 'herramienta', 'herramientas', 'usuarios', 'usuario', 'app',
    'aplicacion', 'modelo', 'modelos', 'version', 'versiones', 'google', 'gemini', 'chatgpt',
    'claude', 'microsoft', 'openai', 'anthropic', 'meta', 'mistral', 'qwen', 'kimi', 'deepseek',
    'grok', 'copilot', 'gracias', 'ahora', 'cada', 'otra', 'otro', 'otras', 'otros',
  ],
);

const CLAVES_TAREA = {
  'crear-imagenes': ['imagen', 'imagenes', 'dibujo', 'dibujos', 'ilustracion', 'ilustraciones', 'foto', 'fotos', 'estilo', 'estilos', 'crear imagenes', 'generar imagenes', 'image', 'images', 'illustration', 'illustrations', 'photo', 'photos', 'style', 'styles'],
  'retocar-fotos': ['retocar', 'editar imagen', 'editar imagenes', 'fondo', 'fondos', 'borrar cosas', 'quitar cosas', 'mejorar una foto', 'edit image', 'edit images', 'background', 'backgrounds', 'retouch', 'remove objects'],
  'crear-videos': ['video', 'videos', 'clip', 'clips', 'pelicula', 'peliculas', 'animacion', 'animation'],
  programar: ['codigo', 'programar', 'programacion', 'desarrollador', 'desarrolladores', 'api', 'sdk', 'github', 'repositorio', 'terminal', 'compilar', 'code', 'coding', 'developer', 'developers', 'repository', 'compile'],
  'crear-web-o-app': ['web', 'webs', 'app', 'apps', 'aplicacion', 'aplicaciones', 'pagina web', 'interfaz', 'website', 'websites', 'application', 'applications', 'web page', 'interface'],
  'leer-pdfs-y-documentos': ['pdf', 'pdfs', 'documento', 'documentos', 'resumir', 'resumen', 'archivo', 'archivos', 'document', 'documents', 'summarize', 'summary', 'file', 'files'],
  'entender-fotos-y-capturas': ['captura', 'capturas', 'entender fotos', 'leer una foto', 'leer fotos', 'imagen que', 'screenshot', 'screenshots', 'understand photos', 'read a photo', 'read photos'],
  'buscar-en-internet': ['buscar', 'busqueda', 'busquedas', 'internet', 'datos recientes', 'comprobar datos', 'search', 'recent data', 'fact check'],
  'traducir-e-idiomas': ['traducir', 'traduccion', 'idioma', 'idiomas', 'ingles', 'frances', 'aleman', 'chino', 'japones', 'translate', 'translation', 'language', 'languages', 'english', 'french', 'german', 'chinese', 'japanese'],
  'escribir-correos-cartas-cv': ['correo', 'correos', 'carta', 'cartas', 'cv', 'curriculum', 'email', 'emails', 'letter', 'letters', 'resume'],
  'escritura-creativa': ['cuento', 'cuentos', 'poema', 'poemas', 'historia', 'historias', 'relato', 'relatos', 'creativa', 'story', 'stories', 'poem', 'poems', 'creative'],
  'mates-y-deberes': ['matematicas', 'mates', 'problema', 'problemas', 'deberes', 'calculo', 'ecuacion', 'ecuaciones', 'math', 'maths', 'homework', 'calculus', 'equation', 'equations'],
  'ciencia-e-historia': ['ciencia', 'ciencias', 'historia', 'cientifico', 'cientifica', 'explicacion', 'science', 'history', 'scientific', 'explanation'],
  'temas-de-salud': ['salud', 'medico', 'medica', 'sintoma', 'sintomas', 'bienestar', 'health', 'medical', 'symptom', 'symptoms', 'wellness'],
  'papeles-y-tramites': ['contrato', 'contratos', 'tramite', 'tramites', 'ley', 'leyes', 'legal', 'formulario', 'formularios', 'contract', 'contracts', 'paperwork', 'form', 'forms'],
  'trabajo-y-negocio': ['empresa', 'negocio', 'negocios', 'presupuesto', 'presupuestos', 'informe', 'informes', 'ventas', 'business', 'budget', 'budgets', 'report', 'reports', 'sales'],
  'ocio-deportes-cine-musica': ['cancion', 'canciones', 'musica', 'cine', 'pelicula', 'peliculas', 'serie', 'series', 'deporte', 'deportes', 'song', 'songs', 'music', 'movie', 'movies', 'sport', 'sports'],
  'dudas-del-dia-a-dia': ['chat', 'charla', 'conversacion', 'asistente', 'dudas', 'recetas', 'planes', 'conversation', 'assistant', 'questions', 'recipes', 'plans'],
};

function palabrasClave(texto) {
  return normalizarTexto(texto)
    .split(' ')
    .filter((p) => p.length >= 4 && !PALABRAS_VACIAS.has(p));
}

function palabrasDe(texto) {
  return new Set(normalizarTexto(texto).split(' ').filter(Boolean));
}

// Compara palabras enteras (o frases completas), nunca trozos: así «api» no
// activa «rapid» ni «app» activa «happy».
function contieneTermino(texto, tokens, termino) {
  const buscado = normalizarTexto(termino);
  if (!buscado) return false;
  if (buscado.includes(' ')) return ` ${texto} `.includes(` ${buscado} `);
  return tokens.has(buscado);
}

async function leerNovedadesPublicadas(raiz) {
  const dir = path.join(raiz, 'data', 'novedades');
  let ficheros = [];
  try {
    ficheros = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  } catch {
    return [];
  }
  const salida = [];
  for (const fichero of ficheros) {
    const crudo = await leerTexto(path.join(dir, fichero));
    if (!crudo) continue;
    const { datos } = parsearFrontmatter(crudo);
    salida.push({
      archivo: fichero,
      slug: fichero.replace(/\.md$/, ''),
      titulo: datos.titulo ? String(datos.titulo) : fichero.replace(/\.md$/, ''),
      fecha: datos.fecha ? String(datos.fecha) : null,
      ia: datos.ia ? String(datos.ia) : null,
      resumen: datos.resumen ? String(datos.resumen) : '',
    });
  }
  return salida;
}

export function tareasRelacionadas({ candidato, tareas, max = 2 }) {
  const texto = normalizarTexto(`${candidato?.titulo ?? ''} ${String(candidato?.textoFuente ?? '').slice(0, 6000)}`);
  if (!texto) return [];
  const tokens = palabrasDe(texto);
  const puntuadas = [];
  for (const tarea of Array.isArray(tareas) ? tareas : []) {
    if (!tarea?.slug) continue;
    let puntos = 0;
    for (const clave of CLAVES_TAREA[tarea.slug] ?? []) {
      if (contieneTermino(texto, tokens, clave)) puntos += 3;
    }
    const propias = new Set(palabrasClave(`${tarea.titulo ?? ''} ${tarea.descripcion ?? ''}`));
    for (const palabra of propias) {
      if (tokens.has(palabra)) puntos += 1;
    }
    if (puntos > 0) puntuadas.push({ tarea, puntos });
  }
  puntuadas.sort((a, b) => b.puntos - a.puntos || String(a.tarea.slug).localeCompare(String(b.tarea.slug)));
  return puntuadas.slice(0, max).map((p) => p.tarea);
}

function filaDe(resultado, slug) {
  const filas = Array.isArray(resultado?.ranking) ? resultado.ranking : [];
  const fila = filas.find((f) => f?.slug === slug);
  if (!fila) return null;
  return {
    posicion: Number.isFinite(Number(fila.posicion)) ? Number(fila.posicion) : null,
    total: filas.length,
    modelo: fila.modelo ? String(fila.modelo) : null,
    nota: Number.isFinite(Number(fila.nota)) ? Number(fila.nota) : null,
    categoria: fila.categoria ? String(fila.categoria) : null,
  };
}

function lineaFecha(fecha) {
  return fecha ? ` (${fecha})` : '';
}

export async function construirContextoTokenTapas({ raiz, candidato, hoy = null, excluirArchivo = null }) {
  const vacio = { resumen: '', enlaces: [], numeros: [], referencias: [], vacio: true, novedades: [], guias: [], trucos: [] };
  const slug = candidato?.slug ? String(candidato.slug) : null;
  if (!raiz) return vacio;

  const tareasCrudo = await leerJson(path.join(raiz, 'data', 'tareas.json'), null);
  const tareas = Array.isArray(tareasCrudo) ? tareasCrudo : tareasCrudo?.tareas ?? [];
  const relacionadas = tareasRelacionadas({ candidato, tareas });
  // Solo cuenta lo que trata de la MISMA tarea (10 dic 2026: el modelo citaba
  // novedades de Nano Banana en una sobre un agente solo por ser de Gemini).
  const tareasCandidato = new Set(relacionadas.map((t) => t.slug));
  const mismaTarea = (texto) =>
    tareasCandidato.size > 0 &&
    tareasRelacionadas({ candidato: { titulo: texto }, tareas, max: 3 }).some((t) => tareasCandidato.has(t.slug));

  const novedades = await leerNovedadesPublicadas(raiz);
  const previas = novedades
    .filter((n) => n.archivo !== excluirArchivo)
    .filter((n) => mismaTarea(`${n.titulo} ${n.resumen ?? ''}`))
    .filter((n) => (slug && n.ia === slug) || (!slug && n.ia === null))
    .filter((n) => (hoy ? (diasEntre(n.fecha, hoy) ?? 0) >= 0 : true))
    .sort((a, b) => String(b.fecha ?? '').localeCompare(String(a.fecha ?? '')))
    .slice(0, 3)
    .map((n) => ({ ...n, enlace: `/novedades/${n.slug}/` }));

  const guias = [];
  for (const tarea of relacionadas) {
    if (!tarea?.slug) continue;
    const resultado = await leerJson(path.join(raiz, 'data', 'resultados', `${tarea.slug}.json`), null);
    if (!resultado) continue;
    const fila = slug ? filaDe(resultado, slug) : null;
    const guia = await leerJson(path.join(raiz, 'data', 'guias', `${tarea.slug}.json`), null);
    if (!fila && !guia) continue;
    guias.push({
      tarea: tarea.slug,
      titulo: tarea.titulo ?? guia?.titulo ?? tarea.slug,
      enlace: `/que-ia-uso/${tarea.slug}/`,
      posicion: fila?.posicion ?? null,
      total: fila?.total ?? null,
      modelo: fila?.modelo ?? null,
    });
  }

  const trucosCrudo = await leerJson(path.join(raiz, 'data', 'trucos.json'), []);
  const trucos = (Array.isArray(trucosCrudo) ? trucosCrudo : [])
    .filter((t) => t?.titulo)
    .filter((t) => (slug ? t.ia === slug : false))
    .filter((t) => mismaTarea(`${t.titulo} ${t.texto ?? ''}`))
    .slice(0, 2)
    .map((t) => ({
      titulo: String(t.titulo),
      enlace: `/trucos/${slugificar(String(t.titulo), 80)}/`,
      fecha: t.fecha ? String(t.fecha) : null,
    }));

  // Lo que da gratis esa IA, de su ficha (data/plan-gratis.json, lo revisa Claude en la ayuda oficial).
  // Es dato propio de TokenTapas: con él la novedad aporta algo que no está en el anuncio (23 dic 2026).
  const planes = await leerJson(path.join(raiz, 'data', 'plan-gratis.json'), {});
  const plan = slug ? (planes?.ias ?? planes)?.[slug] ?? null : null;
  const ficha = plan ? { enlace: `/ia/${slug}/`, gratis: plan.gratis, limites: (plan.limites ?? []).slice(0, 3).map(String) } : null;

  const bloques = [];
  if (ficha) {
    bloques.push('LO QUE DA GRATIS ESTA IA (su ficha en TokenTapas):');
    bloques.push(`- ${ficha.gratis ? 'Se puede usar gratis' : 'No tiene uso gratis'} → enlace interno ${ficha.enlace}`);
    for (const l of ficha.limites) bloques.push(`- ${l}`);
    bloques.push('');
  }
  if (previas.length > 0) {
    bloques.push('NOVEDADES ANTERIORES DE LA MISMA IA:');
    for (const n of previas) {
      bloques.push(`- «${n.titulo}»${lineaFecha(n.fecha)} → enlace interno ${n.enlace}`);
    }
  }
  if (guias.length > 0) {
    bloques.push('');
    bloques.push('GUÍAS «¿QUÉ IA USO PARA…?» RELACIONADAS:');
    for (const g of guias) {
      const puesto =
        g.posicion !== null
          ? `; esta IA va en el puesto ${g.posicion}${g.modelo ? ` con ${g.modelo}` : ''}${
              g.total !== null ? ` y aparece entre las ${g.total} aplicaciones de la guía` : ''
            }`
          : '; no aparece en el ranking de esta tarea';
      bloques.push(`- «${g.titulo}» → enlace interno ${g.enlace}${puesto}`);
    }
  }
  if (trucos.length > 0) {
    bloques.push('');
    bloques.push('TRUCOS DE LA CASA RELACIONADOS:');
    for (const t of trucos) {
      bloques.push(`- «${t.titulo}»${lineaFecha(t.fecha)} → enlace interno ${t.enlace}`);
    }
  }

  const resumen = bloques.join('\n');
  if (!resumen) return vacio;

  const enlaces = [...new Set([
    ...(ficha ? [ficha.enlace] : []),
    ...previas.map((n) => n.enlace),
    ...guias.map((g) => g.enlace),
    ...trucos.map((t) => t.enlace),
  ])];
  const numeros = listaNumeros(
    [
      resumen,
      ...previas.map((n) => `${n.fecha ?? ''}`),
      ...guias.map((g) => `${g.posicion ?? ''} ${g.total ?? ''}`),
      ...trucos.map((t) => t.fecha ?? ''),
    ].join(' '),
  );
  const referencias = [
    ...previas.map((n) => n.titulo),
    ...guias.flatMap((g) => [g.titulo, g.modelo].filter(Boolean)),
    ...trucos.map((t) => t.titulo),
  ];

  return { resumen, enlaces, numeros, referencias, vacio: false, novedades: previas, guias, trucos };
}
