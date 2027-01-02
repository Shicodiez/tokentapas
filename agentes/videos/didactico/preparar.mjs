// Vídeos didácticos (Sergio, 1 ene 2027). Uso:
//   node preparar.mjs pendientes              -> los guiones de guiones/ que aún no son vídeo, uno por línea
//   node preparar.mjs guion <archivo> <salida> -> comprueba el guion y le pone los textos de las redes
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirJson, existe, hoyMadrid, leerJson } from '../../comun/util.mjs';
import { paisMencionado } from '../../comun/paises.mjs';
import { motivosPeligrosos } from '../../comun/piezas-peligrosas.mjs';
import { textosRedes } from '../lib/reglas.mjs';
const CARPETA = 'agentes/videos/didactico/guiones';
const PIEZAS = ['etiquetas', 'boton', 'campo', 'iconos', 'lista', 'terminal', 'barra', 'opcion', 'audio', 'charla', 'fregar', 'retrato', 'movil', 'compara', 'texto'];

// Lo que busca la gente. Sergio, 1 ene 2027 (noche): sin LAS TRES no se graba. Se oyen en las dos primeras frases, y la novedad lleva fecha y fuente (`salio`).
// Y desde el 2 ene 2027: sale el mismo día que la novedad o, como muy tarde, al siguiente (`hasta` en videos.json; lo cumple agentes/redes/cola.mjs).
const DIAS_NUEVO = 1;
const TARDE = new Set(['didactico-editor-fotos-bleed', 'didactico-quita-el-fondo-bleed']); // hecho antes de esta norma
const BUSCA = { novedad: /\bnuev[oa]s?\b|acaba de|ha sacado|\bya\b|estrena/i, ahorro: /gratis|gasta|ahorr|minutos|segundos|en un momento|sin (pagar|instalar)|de una vez/i, utilidad: null };

// Corto (2 ene 2027, mirando las cifras de los 16 primeros): en los didácticos largos la gente ve unos 6 segundos de 37 y el 45 % se va al empezar. Por eso: el resultado a la vista
// desde el primer fotograma, unos 20-25 segundos, y un motivo para mandárselo a alguien. Obligatorio en todos los nuevos.
const LARGOS = new Set(['didactico-pdf-en-charla', 'didactico-quitar-fondo-foto', 'didactico-chatgpt-ve-por-la-camara', 'didactico-nanolize-nvidia', 'didactico-editor-fotos-bleed']);
const MANDA = /\b(m[aá]ndaselo|p[aá]saselo|env[ií]aselo) a \p{L}+/iu;
// El examen (Sergio, 2 ene 2027: que enganche, que la gente se quede, que comente y que vaya a la web es «requisito indispensable»). Sin los cuatro no se graba.
// Una sola petición por vídeo: en Instagram, GILDA (comentar y recibir el enlace es lo mismo); en las demás, una pregunta fácil y lo que espera en la web.
export function examen(g, dicho = (g.frases ?? []).map((x) => x.texto)) {
  const f = []; const n = dicho.length; const palabras = (t) => String(t ?? '').split(/\s+/).filter(Boolean).length; const normal = (t) => String(t ?? '').toLowerCase();
  if (palabras(dicho[0]) > 11) f.push(`engancha: la primera frase tiene ${palabras(dicho[0])} palabras y como mucho van 11 (tres segundos)`);
  if (!/(?<!\p{L})(te|tu|tus|ti|puedes|tienes)(?!\p{L})/iu.test(dicho[0] ?? '')) f.push('engancha: la primera frase le habla a quien mira (te, tu, puedes…)');
  const { abre, cierra } = g.intriga ?? {}; const ia = abre ? dicho.findIndex((t) => normal(t).includes(normal(abre))) : -1; const ic = cierra ? dicho.findIndex((t) => normal(t).includes(normal(cierra))) : -1;
  if (ia < 0 || ia > 1) f.push('retiene: «intriga.abre», algo que se promete contar, dicho en las dos primeras frases');
  if (ic < n - 3 || ic <= ia) f.push('retiene: «intriga.cierra», la respuesta, en una de las tres últimas frases');
  if (!/^¿.{8,60}\?$/.test(g.pregunta ?? '') || !(dicho.at(-1) ?? '').includes(g.pregunta)) f.push('comenta: «pregunta», corta y fácil de contestar, y dicha en la última frase');
  if (!MANDA.test(g.mandar ?? '')) f.push('comparte: «mandar», a quién mandárselo (va en el texto, no en la voz)');
  if (!(g.premio?.dice?.length >= 10) || !(g.premio?.seccion?.length >= 10)) f.push('web: «premio», lo que solo está en la web: cómo se dice y el título del apartado');
  else for (const [q, t] of [['la última frase', dicho.at(-1)], ['final_instagram', g.final_instagram]]) if (!normal(t).includes(normal(g.premio.dice))) f.push(`web: el premio se dice en ${q}`);
  if (!/tokentapas\.com/.test(dicho.at(-1) ?? '')) f.push('web: la última frase nombra tokentapas.com');
  return f;
}
const DE_ANTES = new Set(['didactico-pdf-en-charla', 'didactico-quitar-fondo-foto', 'didactico-chatgpt-ve-por-la-camara', 'didactico-nanolize-nvidia']);

export async function pendientes(raiz) {
  const hechos = new Set((await leerJson(path.join(raiz, 'agentes/registro/videos.json'), { hechos: [] })).hechos.map((h) => h.id));
  const g = await Promise.all((await readdir(path.join(raiz, CARPETA))).filter((f) => f.endsWith('.json')).map(async (f) => ({ f, g: await leerJson(path.join(raiz, CARPETA, f)) })));
  return g.filter((x) => !hechos.has(x.g.id)).sort((a, b) => (a.g.orden ?? 50) - (b.g.orden ?? 50)).map((x) => `${CARPETA}/${x.f}`);
}
export function fallosDidactico(g, hoy = hoyMadrid()) {
  const f = []; const dicho = (g.frases ?? []).map((x) => x.texto); if (g.final_instagram) { if (!/\bGILDA\b/.test(g.final_instagram)) f.push('final_instagram: tiene que pedir que comenten GILDA'); if (/[\d@#/<>]/.test(g.final_instagram)) f.push('final_instagram: números y signos, con letras'); } const escrito = [g.titulo, g.entradilla, g.alt, ...(g.rotulo ?? []), ...(g.pizarra ?? [])].map(String);
  if (!/^didactico-[a-z0-9-]+$/.test(g.id ?? '')) f.push('id: tiene que empezar por «didactico-»');
  if (!['fácil', 'medio', 'avanzado'].includes(g.nivel)) f.push('nivel: fácil, medio o avanzado');
  if (!/^¿Sabías que /.test(dicho[0] ?? '') && !g.sin_sabias) f.push('la primera frase empieza por «¿Sabías que…?» (o «sin_sabias»: true si el vídeo va de algo que falla)');
  const b = g.busca ?? []; if (!b.length || b.some((x) => !(x in BUSCA))) f.push('busca: di qué le da a la gente (novedad, ahorro, utilidad)');
  if (!DE_ANTES.has(g.id)) {
    const faltan = Object.keys(BUSCA).filter((x) => !b.includes(x)); if (faltan.length) f.push(`no se graba: le falta ${faltan.join(' y ')} (hacen falta las tres)`);
    const d = (Date.parse(hoy) - Date.parse(g.salio?.fecha ?? '')) / 864e5; if (!(d >= 0 && (d <= DIAS_NUEVO || TARDE.has(g.id))) || !/^https:\/\//.test(g.salio?.fuente ?? '')) f.push('salio: fecha (de hoy o de ayer) y fuente oficial de la novedad');
    for (const x of ['ahorro', 'utilidad']) if (!(g.porque?.[x]?.length >= 15)) f.push(`porque.${x}: di en una frase qué se ahorra o qué resuelve`);
  }
  const corto = !LARGOS.has(g.id); if (corto) {
    if (g.corto !== true) f.push('corto: true (todos los nuevos son cortos)');
    if (!g.frases?.[0]?.muestra && !g.frases?.[0]?.antes) f.push('gancho: «muestra» (el resultado, a la vista desde el primer fotograma) o «antes» y «despues»');
    if (g.frases?.[0]?.muestra && !PIEZAS.includes(g.frases[0].muestra.tipo)) f.push(`gancho: no hay ninguna pieza «${g.frases[0].muestra.tipo}»`);
    f.push(...examen(g, dicho));
    if (!(g.etiquetas?.length >= 2 && g.etiquetas.length <= 4) || g.etiquetas.some((x) => !/^[\p{L}\p{N} ]{4,40}$/u.test(x))) f.push('etiquetas: de 2 a 4, con las palabras que la gente escribe al buscar');
  }
  const entrada = dicho.slice(0, 2).join(' '); for (const x of b) if (BUSCA[x] && !BUSCA[x].test(entrada)) f.push(`promete ${x}, pero no se oye en las dos primeras frases`);
  // Portada (1 ene 2027): «¿Sabías que…?» se dice; en grande va la promesa concreta. Los cuatro primeros son de antes de esta norma.
  if (/sab[ií]as que/i.test((g.rotulo ?? []).join(' ')) && !DE_ANTES.has(g.id)) f.push('rotulo: en grande va la promesa en 3 o 4 palabras, no «¿Sabías que…?»');
  if (g.frases?.[0]?.escena !== 'gancho' || g.frases?.at(-1)?.escena !== 'final') f.push('empieza con «gancho» y acaba con «final»');
  if (!g.frases?.some((x) => x.escena === 'avisos')) f.push('falta el aviso de lo que puede salir mal');
  if (!g.fuentes?.length || !g.fuentes.every((u) => /^https:\/\//.test(u))) f.push('fuentes: los enlaces oficiales donde se han comprobado los pasos');
  const dias = (Date.parse(hoy) - Date.parse(g.comprobado ?? '')) / 864e5; if (!(dias >= 0 && dias <= 30)) f.push('comprobado: hace más de 30 días, hay que volver a mirarlo');
  // Novedad = vídeo Y artículo (Sergio, 2 ene 2027): el vídeo lleva a su artículo de /novedades/, con qué es, qué se ahorra, los pasos y las pegas.
  if (!DE_ANTES.has(g.id) && !TARDE.has(g.id) && !/^\/novedades\/[a-z0-9-]+\/$/.test(g.pagina ?? '')) f.push('pagina: una novedad lleva a su artículo de /novedades/');
  if (!/^\/.*\/$/.test(g.pagina ?? '')) f.push('pagina: la dirección de nuestra web, con barras');
  for (const x of g.frases ?? []) for (const p of x.piezas ?? []) if (!PIEZAS.includes(p.tipo)) f.push(`${x.id}: no hay ninguna pieza «${p.tipo}»`);
  for (const t of dicho) if (/[\d@#/\\()[\]{}<>]|https?:|\p{Extended_Pictographic}/u.test(t)) f.push(`«${t.slice(0, 40)}»: números y signos, con letras`);
  for (const t of [...dicho, ...escrito]) { const l = paisMencionado(t); if (l) f.push(`nombra un lugar (${l})`); if (/[€$]|\b\d+ ?(euros?|d[oó]lares)\b/i.test(t)) f.push('habla de precios'); }
  const n = dicho.join(' ').split(/\s+/).length; const [de, a] = corto ? [45, 72] : [50, 135]; if (n < de || n > a) f.push(`tiene ${n} palabras y van de ${de} a ${a}`);
  if (g.titulo?.length < 15 || g.titulo?.length > 90) f.push('titulo: de 15 a 90 letras');
  if (g.entradilla?.length < 40 || g.entradilla?.length > 220) f.push('entradilla: de 40 a 220 letras'); if (g.alt?.length < 80 || g.alt?.length > 480) f.push('alt: de 80 a 480 letras');
  for (const m of motivosPeligrosos([...dicho, ...escrito])) f.push(`consejo peligroso: ${m}`);
  return [...new Set(f)];
}
// Instagram acaba distinto: el camarero pide que comenten GILDA, porque allí el enlace no se pulsa y el privado sale solo (agentes/redes/comentarios.mjs).
export const finalInstagram = (g) => ({ ...g.frases.at(-1), texto: g.final_instagram ?? 'Guárdatelo. Y si comentas GILDA, te paso el enlace.', comenta: 'GILDA' });
export async function preparar(raiz, archivo, salida) {
  const g = await leerJson(path.join(raiz, archivo)); const f = fallosDidactico(g); if (f.length) throw new Error(`${archivo}: ${f.join('; ')}`);
  if (await existe(path.join(raiz, 'dist')) && !(await existe(path.join(raiz, 'dist', g.pagina, 'index.html')))) throw new Error(`${archivo}: la página ${g.pagina} no existe`);
  if (g.premio) { const md = await readFile(path.join(raiz, 'data', `${g.pagina.replace(/^\/|\/$/g, '')}.md`), 'utf8').catch(() => ''); if (!md.includes(`## ${g.premio.seccion}`)) throw new Error(`${archivo}: el artículo no tiene el apartado «${g.premio.seccion}» que promete el vídeo`); }
  const textos = textosRedes(g, { titulo: g.truco, pagina: g.pagina, nombra: g.nombra ?? [] }, 'didactico');
  // En Instagram y TikTok el enlace no se pulsa: va la dirección corta, que enseña /videos/ con el último arriba. En las demás, la página del vídeo.
  for (const [red, m] of [['instagram', 'ig'], ['tiktok', 'tt']]) textos[red] = textos[red].replace(/Entero, paso a paso: \S+/, `Paso a paso y para copiar: tokentapas.com/${m}`);
  // las palabras que la gente busca, como etiquetas: #QuitarFondoFoto
  const hashtags = (g.etiquetas ?? []).map((x) => ` #${x.split(' ').map((p) => p[0].toUpperCase() + p.slice(1)).join('')}`).join('');
  for (const red of ['instagram', 'tiktok']) textos[red] = `${textos[red]}${hashtags}`; if (g.etiquetas) textos.youtube.etiquetas = [...textos.youtube.etiquetas, ...g.etiquetas];
  if (!LARGOS.has(g.id)) for (const red of ['instagram', 'tiktok']) textos[red] = textos[red].replace(/Guárdatelo para cuando te haga falta\.[^\n]*/, `${g.pregunta} ${g.mandar}`);
  const ig = finalInstagram(g); const todo = { ...g, fecha: hoyMadrid(), tipo: 'didactico', ia: null, cliente: 'camarero', invita: 'didactico', nota: { modelo: 'Claude' }, textos, instagram: true };
  await escribirJson(salida, todo);
  await escribirJson(salida.replace(/\.json$/, '-ig.json'), { ...todo, frases: [...g.frases.slice(0, -1), { ...ig, id: 'fin_ig' }] });
  await escribirJson(salida.replace(/\.json$/, '-voz.json'), { ...todo, frases: [...g.frases, { ...ig, id: 'fin_ig' }] });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [que, a, b] = process.argv.slice(2);
  if (que === 'pendientes') console.log((await pendientes(process.cwd())).join('\n')); else if (que === 'guion') await preparar(process.cwd(), a, b); else throw new Error('Uso: pendientes | guion');
}
