// Webs oficiales de herramientas que salen «Fuera de la carta» (Sergio, 9 dic 2026: cada nombre lleva
// directo a la IA). SOLO las que confirma Wikidata (propiedad P856, CC0) y comprobadas a mano por Claude.
// Si una herramienta no está aquí, sale sin enlace: nunca se inventa una dirección.
// `prefijo`: cómo empieza el nombre del modelo en LMArena (sin mayúsculas ni signos).
export const WEBS_FUERA_CARTA: { prefijo: string; url: string; wikidata: string; comprobado: string }[] = [
  { prefijo: 'kling', url: 'https://klingai.com/', wikidata: 'Q133141218', comprobado: '2026-12-09' },
  { prefijo: 'krea', url: 'https://www.krea.ai', wikidata: 'Q135906383', comprobado: '2026-12-09' },
  { prefijo: 'seedream', url: 'https://seed.bytedance.com/en/seedream5_0_lite', wikidata: 'Q135102853', comprobado: '2026-12-09' },
  { prefijo: 'dreaminaseedance25', url: 'https://seed.bytedance.com/en/seedance2_5', wikidata: 'Q141136321', comprobado: '2026-12-10' },
  { prefijo: 'dreaminaseedance20', url: 'https://seed.bytedance.com/en/seedance2_0', wikidata: 'Q138274786', comprobado: '2026-12-10' },
  { prefijo: 'minimax', url: 'https://www.minimax.io/', wikidata: 'Q130263208', comprobado: '2026-12-10' },
];
