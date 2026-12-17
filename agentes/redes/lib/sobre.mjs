// El repositorio es público y los comentarios son de la gente: van cifrados. Cada navegador donde se abre La cocina tiene su propia llave,
// que no sale de él; aquí solo llega la parte pública (control/llaves-cocina.json), que sirve para cerrar el sobre, no para abrirlo.
const s = globalThis.crypto.subtle; const b64 = (b) => Buffer.from(b).toString('base64');
export async function cerrar(objeto, llaves) {
  const aes = await s.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']); const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const datos = await s.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(objeto))); const cruda = await s.exportKey('raw', aes);
  const para = {};
  for (const l of llaves) para[l.id] = b64(await s.encrypt({ name: 'RSA-OAEP' }, await s.importKey('jwk', l.clave, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']), cruda));
  return { iv: b64(iv), datos: b64(datos), para };
}
