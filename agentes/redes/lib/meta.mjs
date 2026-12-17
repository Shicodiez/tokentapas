// Lo común a Instagram y Threads: las dos son de Meta y publican igual.
// 1) se crea un «contenedor» con la dirección pública del vídeo; 2) Meta lo baja y lo prepara; 3) se publica.
// El contenedor no lo ve nadie y caduca solo a las 24 horas.

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Los fallos salen con la operación y el motivo de Meta, nunca con la clave.
export async function llamar({ pedir, red, base, token }, camino, { params = {}, cuerpo } = {}) {
  const url = new URL(`${base}/${camino}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const opciones = { method: cuerpo ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(90000) };
  if (cuerpo) opciones.body = new URLSearchParams(cuerpo);
  const r = await pedir(url, opciones);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) {
    const que = camino.split('/').pop().replace(/^\d+$/, 'consulta');
    const motivo = [d.error?.message, d.error?.error_user_msg].filter(Boolean).join(' ').replaceAll(token, '***');
    const e = new Error(`${red}, ${que}: ${r.status} ${motivo}`.trim());
    e.codigo = d.error?.code;
    throw e;
  }
  return d;
}

export function leerClave(claves, nombre) {
  const t = claves[nombre]?.trim();
  if (!t) throw new Error(`Falta el secreto ${nombre} en GitHub.`);
  if (/\s/.test(t)) throw new Error(`${nombre} tiene espacios en medio: se ha copiado mal.`);
  return t;
}

// Espera a que Meta termine de preparar el vídeo. `campo` es status_code en Instagram y status en Threads.
export async function esperarContenedor(sesion, id, { campo, detalle }, { espera = 10000, intentos = 60 } = {}) {
  for (let i = 0; i < intentos; i++) {
    const d = await llamar(sesion, id, { params: { fields: `${campo},${detalle}` } });
    if (d[campo] === 'FINISHED') return;
    if (d[campo] !== 'IN_PROGRESS') throw new Error(`${sesion.red} no ha podido preparar el vídeo: ${d[campo]} ${d[detalle] ?? ''}`.trim());
    await dormir(espera);
  }
  throw new Error(`${sesion.red} tarda demasiado en preparar el vídeo.`);
}

// Lo mismo para las dos: mira lo último publicado para no repetir.
export async function yaPublicado(sesion, lista, campoTexto, texto) {
  const { data = [] } = await llamar(sesion, lista, { params: { fields: `id,permalink,${campoTexto}`, limit: 50 } });
  const igual = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const p = data.find((x) => igual(x[campoTexto]) === igual(texto));
  return p ? { id: p.id, enlace: p.permalink ?? '(sin enlace)', repetido: true } : null;
}

// Publica el contenedor ya preparado y busca su enlace. Si el enlace falla, el vídeo ya está publicado: no es un error.
export async function publicarContenedor(sesion, camino) {
  const { id } = await llamar(sesion, camino, { cuerpo: { creation_id: sesion.contenedor } });
  const d = await llamar(sesion, id, { params: { fields: 'permalink' } }).catch(() => ({}));
  return { id, enlace: d.permalink ?? `${sesion.red} (publicado, sin enlace)`, repetido: false };
}

// Meta contesta 10 o 200-299 cuando la clave no tiene ese permiso.
export const sinPermiso = (e) => e.codigo === 10 || (e.codigo >= 200 && e.codigo <= 299);

// Las estadísticas vienen como [{ name, values: [{ value }] }] o [{ name, total_value: { value } }]. Lo que no venga queda sin saber (null), nunca a cero.
export async function estadisticas(sesion, id, nombres) {
  const { data = [] } = await llamar(sesion, `${id}/insights`, { params: { metric: nombres.join(',') } });
  return Object.fromEntries(nombres.map((n) => {
    const m = data.find((x) => x.name === n);
    const v = m?.values?.[0]?.value ?? m?.total_value?.value;
    return [n, Number.isFinite(v) ? v : null];
  }));
}
