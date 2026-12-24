// El análisis de las redes, solo con cuentas (sin IA). Entra lo publicado y lo medido; sale control/redes.json, que pinta La cocina.
//
// Cómo se compara sin engañarse:
// - Cada vídeo se mira a las 72 horas de salir, para que todos tengan la misma edad.
// - Cada red se compara consigo misma: 1 = lo normal en esa red por esas fechas; 2 = el doble. Luego se hace la media de las redes.
// - Un grupo (una hora, un tema…) cuenta con 4 vídeos o más, y hacen falta dos grupos.
// - Antes de decir que algo funciona mejor se baraja: se reparten los vídeos al azar 4.000 veces y se mira cuántas
//   veces sale una ventaja igual de grande por pura suerte. «Claro» es menos de 1 de cada 100.

const EDAD = 72;
const MIN_GRUPO = 4;
const MIN_NORMAL = 5; // vídeos para saber qué es «lo normal» en una red
const VUELTAS = 4000;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MATERIAL = { gratis: 'Lo gratis (el abuelo)', truco: 'Trucos', comparativa: 'Comparativas', guia: 'Guías', novedad: 'Novedades', tarea: '¿Qué IA uso?', privacidad: 'Privacidad', escuela: 'La escuela', tematica: 'Por temática', cuece: 'Lo que se cuece', error: 'No le pidas esto', cunado: 'El cuñado', duelo: 'Duelos', publico: 'Dudas del público', recopilatorio: 'Recopilatorios' };
const IAS = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', copilot: 'Copilot', grok: 'Grok', deepseek: 'DeepSeek', mistral: 'Mistral Vibe', 'meta-ai': 'Meta AI', qwen: 'Qwen', kimi: 'Kimi' };

const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const mediana = (a) => { const s = [...a].sort((x, y) => x - y); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };

// Cuánto llevaba un vídeo a las `h` horas, a partir de las medidas de antes y de después. Si aún no ha llegado, o hay un hueco de más de dos días, null.
export function valorA(puntos, h, campo) {
  const p = [{ h: 0, [campo]: 0 }, ...(puntos ?? []).filter((x) => Number.isFinite(x[campo]))];
  const i = p.findIndex((x) => x.h >= h);
  if (i < 1) return null;
  const [a, b] = [p[i - 1], p[i]];
  if (b.h - a.h > 48 && b.h - h > 1) return null;
  return Math.round((a[campo] + ((b[campo] - a[campo]) * (h - a.h)) / (b.h - a.h)) * 10) / 10;
}

export function franja(hora) {
  const h = Number(hora.slice(0, 2));
  return h < 6 ? 'De madrugada (0 a 6)' : h < 12 ? 'Por la mañana (6 a 12)' : h < 18 ? 'Por la tarde (12 a 18)' : 'Por la noche (18 a 24)';
}
const tramo = (s) => (s < 25 ? 'Menos de 25 segundos' : s <= 30 ? 'De 25 a 30 segundos' : 'Más de 30 segundos');

// Nota de cada vídeo frente a lo normal, en logaritmo: 0 = normal. Lo normal es la mediana de los vídeos más cercanos en el tiempo.
export function indices(videos, medidas, redes) {
  const notas = new Map();
  for (const red of redes) {
    const con = videos.map((v) => ({ id: v.id, n: valorA(medidas[`${v.id}|${red}`], EDAD, 'vistas') })).filter((x) => x.n !== null);
    if (con.length < MIN_NORMAL) continue;
    con.forEach((x, i) => {
      const normal = mediana(con.slice(Math.max(0, i - 10), i + 11).map((y) => y.n));
      if (!notas.has(x.id)) notas.set(x.id, []);
      notas.get(x.id).push(Math.log((x.n + 1) / (normal + 1)));
    });
  }
  return new Map([...notas].map(([id, l]) => [id, media(l)]));
}

// Azar siempre igual: con los mismos datos sale el mismo veredicto.
function azar(semilla) {
  let t = semilla;
  return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

// filas: [{ grupo, nota }]. Devuelve los grupos, de mejor a peor, y qué se puede decir de ellos.
export function comparar(que, filas) {
  const por = new Map();
  for (const f of filas) if (f.grupo) por.set(f.grupo, [...(por.get(f.grupo) ?? []), f]);
  const grupos = [...por].map(([nombre, l]) => {
    const notas = l.map((f) => f.nota).filter((n) => n !== undefined);
    return { nombre, videos: l.length, con_datos: notas.length, veces: notas.length >= MIN_GRUPO ? Math.round(Math.exp(media(notas)) * 100) / 100 : null };
  }).sort((a, b) => (b.veces ?? -1) - (a.veces ?? -1) || b.videos - a.videos || a.nombre.localeCompare(b.nombre, 'es'));
  const listos = grupos.filter((g) => g.veces !== null);
  if (listos.length < 2) return { que, grupos, veredicto: 'faltan', texto: `Aún no se puede saber: hacen falta al menos dos grupos con ${MIN_GRUPO} vídeos de tres días o más.` };

  const vale = new Set(listos.map((g) => g.nombre));
  const usados = filas.filter((f) => vale.has(f.grupo) && f.nota !== undefined);
  const notas = usados.map((f) => f.nota);
  const ventaja = (n) => {
    const s = new Map();
    usados.forEach((f, i) => { const x = s.get(f.grupo) ?? [0, 0]; x[0] += n[i]; x[1]++; s.set(f.grupo, x); });
    const medias = [...s.values()].map(([a, b]) => a / b);
    return Math.max(...medias) - media(medias);
  };
  const real = ventaja(notas); const r = azar(notas.length * 7919 + 1); const b = [...notas];
  let iguales = 0;
  for (let k = 0; k < VUELTAS; k++) {
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    if (ventaja(b) >= real - 1e-12) iguales++;
  }
  const suerte = (iguales + 1) / (VUELTAS + 1);
  const mejor = listos[0].nombre;
  const [veredicto, texto] = suerte < 0.01 ? ['claro', `Funciona mejor: ${mejor}. La diferencia es clara.`]
    : suerte < 0.05 ? ['parece', `Parece que funciona mejor: ${mejor}. Aún puede ser suerte; hay que esperar a tener más vídeos.`]
      : ['nada', 'De momento no se nota diferencia: lo que se ve puede ser suerte.'];
  return { que, grupos, veredicto, suerte: Math.round(suerte * 1000) / 1000, texto };
}

// ¿Aguanta más la gente con el ritmo nuevo de los guiones (24 dic 2026)? Solo Instagram, que es quien da los segundos, y con un día de vida.
export function aguante(videos) {
  const grupo = (l) => {
    const con = l.map((v) => v.redes.instagram).filter((x) => x && x.h >= 24 && Number.isFinite(x.segundos) && x.segundos > 0);
    const m = (c) => { const n = con.map((x) => x[c]).filter(Number.isFinite); return n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10 : null; };
    return { videos: con.length, segundos: m('segundos'), abandono: m('abandono'), vistas: m('vistas') };
  };
  return { antes: grupo(videos.filter((v) => !v.ritmo)), nuevo: grupo(videos.filter((v) => v.ritmo)) };
}

export function analizar({ publicados, hechos, personajes = [], activas, horario = null, medido }) {
  const { medidas, seguidores = {}, redes: estados = {} } = medido;
  const ultima = (id, red) => medidas[`${id}|${red}`]?.at(-1) ?? null;
  const suma = (l) => { const n = l.filter((x) => Number.isFinite(x)); return n.length ? Math.round(n.reduce((a, b) => a + b, 0)) : null; };

  const videos = [...new Set(publicados.map((p) => p.video))].map((id) => {
    const salidas = publicados.filter((p) => p.video === id); const f = hechos.find((h) => h.id === id) ?? {};
    const fecha = salidas.map((p) => p.fecha).sort()[0];
    return {
      id, titulo: f.truco ?? id, fecha, hora: franja(fecha.slice(11)), dia: DIAS[new Date(`${fecha.slice(0, 10)}T12:00:00Z`).getUTCDay()],
      tema: IAS[f.ia] ?? f.ia ?? null, material: MATERIAL[f.tipo ?? 'truco'] ?? f.tipo, personaje: personajes.find((p) => p.id === f.cliente)?.nombre ?? f.cliente ?? null, segundos: f.dur ?? null, ritmo: f.ritmo ?? null,
      redes: Object.fromEntries(salidas.map((p) => [p.red, { enlace: p.enlace, ...(ultima(id, p.red) ?? {}) }])),
      vistas: suma(salidas.map((p) => ultima(id, p.red)?.vistas)),
      reacciones: suma(salidas.flatMap((p) => { const u = ultima(id, p.red) ?? {}; return [u.gusta, u.comentarios, u.compartidos, u.guardados]; })),
    };
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));

  // El recopilatorio es otra cosa (largo y solo en YouTube): se enseña, pero no se compara con los demás.
  const cortos = videos.filter((v) => v.material !== MATERIAL.recopilatorio);
  const notas = indices(cortos, medidas, activas);
  for (const v of videos) v.veces = notas.has(v.id) ? Math.round(Math.exp(notas.get(v.id)) * 100) / 100 : null;
  const por = (que, grupo) => comparar(que, cortos.map((v) => ({ grupo: grupo(v), nota: notas.get(v.id) })));

  return {
    actualizado: medido.fecha,
    horario: horario ? { horas: horario.horas, desde: horario.desde } : null,
    redes: activas.map((red) => {
      const u = videos.filter((v) => v.redes[red]).map((v) => v.redes[red]); const s = seguidores[red] ?? [];
      return {
        red, videos: u.length, ...Object.fromEntries(['vistas', 'gusta', 'comentarios', 'compartidos', 'guardados'].map((c) => [c, suma(u.map((x) => x[c]))])),
        seguidores: s.at(-1)?.[1] ?? null, seguidores_antes: s.length > 7 ? { dia: s.at(-8)[0], cuantos: s.at(-8)[1] } : null,
        falta_permiso: estados[red]?.falta_permiso ?? null, fallo: estados[red]?.fallo ?? null, bien: estados[red]?.bien ?? null,
      };
    }),
    comparaciones: [
      por('Hora', (v) => v.hora), por('Día', (v) => v.dia), por('Tema', (v) => v.tema), por('Material', (v) => v.material),
      por('Personaje', (v) => v.personaje), por('Duración', (v) => (v.segundos ? tramo(v.segundos) : null)),
    ],
    aguante: aguante(cortos),
    videos: videos.slice(-40).reverse(),
  };
}
