import { leerJson, hostPermitido, claveURL } from './comun.mjs';

export async function cargarFuentes(ruta) {
  const datos = await leerJson(ruta, {});
  return datos && typeof datos === 'object' ? datos : {};
}

export function configDe(fuentes, slug) {
  return fuentes?.[slug] ?? null;
}

export function hostsDe(ia, cfg) {
  const hosts = new Set();
  for (const h of cfg?.hosts ?? []) if (h) hosts.add(String(h).toLowerCase());
  try {
    if (ia?.web) hosts.add(new URL(ia.web).hostname.toLowerCase());
  } catch {
    /* nada */
  }
  return [...hosts];
}

export function urlsDeNovedades(cfg) {
  const lista = Array.isArray(cfg?.novedades) ? cfg.novedades : [];
  return lista.filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
}

export function esURLDeNovedad(url, ia, cfg) {
  if (!url || !hostPermitido(url, hostsDe(ia, cfg))) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function reposDe(cfg) {
  const lista = Array.isArray(cfg?.github?.repos) ? cfg.github.repos : [];
  return lista
    .map((r) => {
      if (typeof r === 'string') return { repo: r, tipo: 'modelo' };
      if (r && typeof r.repo === 'string') {
        return { repo: r.repo, tipo: r.tipo === 'herramienta' ? 'herramienta' : 'modelo' };
      }
      return null;
    })
    .filter(Boolean);
}

export function esReleaseOficial(url, cfg) {
  if (typeof url !== 'string') return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.hostname.toLowerCase().replace(/^www\./, '') !== 'github.com') return false;
  const partes = u.pathname.split('/').filter(Boolean);
  if (partes.length < 2) return false;
  const repoCompleto = `${partes[0]}/${partes[1]}`.toLowerCase();
  return reposDe(cfg).some((r) => r.repo.toLowerCase() === repoCompleto);
}

export function etiquetaFuente(cfg, url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return cfg?.nombre ?? 'fuente';
  }
}

export function mismoRecurso(a, b) {
  return claveURL(a) === claveURL(b);
}
