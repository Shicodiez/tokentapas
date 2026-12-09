import { normalizarTexto, esFecha, limpiar } from './comun.mjs';
import { motivosDePago } from '../../comun/sin-pago.mjs';

function valorYaml(bruto) {
  const t = String(bruto ?? '').trim();
  if (!t) return null;
  if (t.startsWith('"') || t.startsWith('[') || t.startsWith('{')) {
    try {
      return JSON.parse(t);
    } catch {
      /* sigue */
    }
  }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1);
  return t;
}

export function leerFrontmatter(crudo) {
  const texto = String(crudo ?? '').replace(/^\uFEFF/, '');
  const lineas = texto.split(/\r?\n/);
  if (lineas[0]?.trim() !== '---') return null;
  let cierre = -1;
  for (let i = 1; i < lineas.length; i += 1) {
    if (lineas[i].trim() === '---') {
      cierre = i;
      break;
    }
  }
  if (cierre === -1) return null;
  const datos = {};
  for (const linea of lineas.slice(1, cierre)) {
    const m = linea.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!m) continue;
    datos[m[1]] = valorYaml(m[2]);
  }
  const fuentes = Array.isArray(datos.fuentes)
    ? datos.fuentes.map((u) => String(u).trim()).filter(Boolean)
    : typeof datos.fuentes === 'string'
      ? datos.fuentes.split(/[,\s]+/).filter(Boolean)
      : [];
  return {
    titulo: datos.titulo ? String(datos.titulo) : '',
    fecha: datos.fecha ? String(datos.fecha) : '',
    resumen: datos.resumen ? String(datos.resumen) : '',
    ia: datos.ia ? String(datos.ia) : null,
    tipo: datos.tipo ? String(datos.tipo) : null,
    fuentes,
    indexar: datos.indexar !== false,
  };
}

export function leerCitas(crudoJson) {
  try {
    const datos = JSON.parse(String(crudoJson ?? '').replace(/^\uFEFF/, ''));
    return Array.isArray(datos?.citas) ? datos.citas : [];
  } catch {
    return [];
  }
}

export function yaPublicado({ base, frontmatter, existentes }) {
  const claveTitulo = normalizarTexto(frontmatter.titulo);
  for (const existente of existentes) {
    if (!existente) continue;
    if (existente.base === base) return 'ya existe una novedad con ese nombre';
    if (existente.titulo && normalizarTexto(existente.titulo) === claveTitulo) return 'ya hay una novedad con ese título';
  }
  return null;
}

export function publicadasHoy(estado, hoy) {
  const lista = Array.isArray(estado?.publicadas) ? estado.publicadas : [];
  return lista.filter((p) => p?.fecha_publicacion === hoy).length;
}

const PESO_TAPA = {
  'funcion-nueva': 10,
  'modelo-nuevo': 7,
  privacidad: 5,
};

const TECNICO = /\b(api|sdk|par[aá]metro|par[aá]metros|benchmark|gpu|tarjeta gr[aá]fica|open-weight|pesos|empresa|empresas|programador|programadores|desarrollador|desarrolladores|servidor|servidores|tokens?|vpc|latencia|modelo abierto)\b/gi;

export function puntuarTapa(frontmatter) {
  const tipo = frontmatter?.tipo;
  if (!PESO_TAPA[tipo]) return -1;
  const texto = `${frontmatter.titulo ?? ''} ${frontmatter.resumen ?? ''}`;
  if (motivosDePago(texto).length > 0) return -1;
  const penalizacion = (texto.match(TECNICO) ?? []).length * 3;
  return PESO_TAPA[tipo] - penalizacion;
}

export function elegirTapa({ candidatos, servidas, hoy }) {
  const vistas = new Set((Array.isArray(servidas) ? servidas : []).map((t) => normalizarTexto(t?.titulo)));
  const validos = [];
  for (const c of candidatos) {
    if (!c?.frontmatter) continue;
    if (!esFecha(hoy)) continue;
    if (!c.frontmatter.fuentes?.length) continue;
    if (c.frontmatter.indexar === false) continue;
    if (vistas.has(normalizarTexto(c.frontmatter.titulo))) continue;
    const puntos = puntuarTapa(c.frontmatter);
    if (puntos < 4) continue;
    validos.push({ ...c, puntos });
  }
  if (validos.length === 0) return null;
  validos.sort((a, b) => {
    return (
      b.puntos - a.puntos ||
      String(b.frontmatter.fecha ?? '').localeCompare(String(a.frontmatter.fecha ?? '')) ||
      normalizarTexto(a.frontmatter.titulo).localeCompare(normalizarTexto(b.frontmatter.titulo))
    );
  });
  const mejor = validos[0];
  return {
    fecha: hoy,
    titulo: limpiar(mejor.frontmatter.titulo, 120),
    texto: limpiar(mejor.frontmatter.resumen, 300),
    enlace: mejor.frontmatter.fuentes[0] ?? null,
    fuentes: mejor.frontmatter.fuentes.slice(0, 4),
  };
}
