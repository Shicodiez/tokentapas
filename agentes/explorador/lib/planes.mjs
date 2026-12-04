// Emparejamiento de nombres de modelos con models.dev. Desde el 4 dic 2026 el
// Explorador ya no lee anuncios de planes ni páginas de precios: el mejor
// modelo de cada compañía sale de LMArena y lo escribe el Verificador.

import { normalizarTexto } from '../../comun/util.mjs';
import { restoEsVariante } from '../../comun/empresa.mjs';

function sufijos(equivalencias) {
  return new Set((equivalencias?.sufijos_ignorados ?? []).map((s) => normalizarTexto(s)));
}

export function normalizarModelo(nombre, equivalencias) {
  let t = normalizarTexto(nombre);
  t = t.replace(/\([^)]*\)/g, ' ');
  t = t.replace(/\b(?:v|version)\s*\d+(?:\.\d+)*\b/g, ' ');
  const ignorados = sufijos(equivalencias);
  const palabras = t.split(' ').filter(Boolean);
  while (palabras.length > 1 && ignorados.has(palabras[palabras.length - 1])) palabras.pop();
  return palabras.join(' ');
}

export function emparejarModelsdev({ nombre, app = null, equivalencias, datos }) {
  const appCfg = app ? equivalencias?.apps?.[app] ?? {} : null;
  const listaProviders = appCfg
    ? appCfg.modelsdev_providers ?? []
    : Object.values(equivalencias?.apps ?? {}).flatMap((cfg) => cfg?.modelsdev_providers ?? []);
  const providers = new Set(listaProviders.map((p) => normalizarTexto(p)));
  const candidato = normalizarModelo(nombre, equivalencias);
  if (!candidato) return { ok: false, motivo: 'nombre de modelo vacío' };

  const exactos = [];
  const variantes = [];
  for (const modelo of Object.values(datos?.modelos ?? {})) {
    if (providers.size > 0 && !providers.has(normalizarTexto(modelo.proveedor))) continue;
    const porId = normalizarModelo(modelo.id, equivalencias);
    const porNombre = normalizarModelo(modelo.nombre ?? '', equivalencias);
    if (porId === candidato || porNombre === candidato) {
      exactos.push(modelo);
      continue;
    }
    if (porId.startsWith(candidato) && restoEsVariante(porId.slice(candidato.length))) {
      variantes.push(modelo);
      continue;
    }
    if (porNombre.startsWith(candidato) && restoEsVariante(porNombre.slice(candidato.length))) {
      variantes.push(modelo);
    }
  }

  const elegir = (lista, tipo) => {
    if (lista.length === 1) return { ok: true, id: lista[0].id, tipo };
    if (lista.length > 1) {
      lista.sort((a, b) => String(a.id).length - String(b.id).length);
      return {
        ok: false,
        ambiguo: true,
        motivo: `«${nombre}» encaja con varios modelos de models.dev (${lista.slice(0, 3).map((m) => m.id).join(', ')})`,
      };
    }
    return null;
  };

  return (
    elegir(exactos, 'exacto') ??
    elegir(variantes, 'variante') ?? {
      ok: false,
      motivo: `sin equivalencia en models.dev para «${nombre}» (no se inventa)`,
    }
  );
}

