import { inflateRawSync } from 'node:zlib';

const FIRMA_EOCD = 0x06054b50;
const FIRMA_CENTRAL = 0x02014b50;
const FIRMA_LOCAL = 0x04034b50;

function buscarEOCD(buffer) {
  const minimo = Math.max(0, buffer.length - 0xffff - 22);
  for (let i = buffer.length - 22; i >= minimo; i -= 1) {
    if (buffer.readUInt32LE(i) === FIRMA_EOCD) return i;
  }
  return -1;
}

export function leerZip(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new Error('el archivo ZIP está vacío o no es válido');
  }
  const eocd = buscarEOCD(buffer);
  if (eocd < 0) throw new Error('no se ha encontrado el índice del ZIP');

  const total = buffer.readUInt16LE(eocd + 10);
  const inicioCentral = buffer.readUInt32LE(eocd + 16);
  if (inicioCentral <= 0 || inicioCentral >= buffer.length) {
    throw new Error('el índice del ZIP está fuera del archivo');
  }

  const entradas = new Map();
  let pos = inicioCentral;

  for (let i = 0; i < total; i += 1) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== FIRMA_CENTRAL) {
      throw new Error(`entrada ${i + 1} del ZIP dañada`);
    }
    const metodo = buffer.readUInt16LE(pos + 10);
    const comprimido = buffer.readUInt32LE(pos + 20);
    const sinComprimir = buffer.readUInt32LE(pos + 24);
    const largoNombre = buffer.readUInt16LE(pos + 28);
    const largoExtra = buffer.readUInt16LE(pos + 30);
    const largoComentario = buffer.readUInt16LE(pos + 32);
    const offsetLocal = buffer.readUInt32LE(pos + 42);
    const nombre = buffer.toString('utf8', pos + 46, pos + 46 + largoNombre);

    if (offsetLocal + 30 > buffer.length || buffer.readUInt32LE(offsetLocal) !== FIRMA_LOCAL) {
      throw new Error(`datos de «${nombre}» dañados`);
    }
    const nombreLocal = buffer.readUInt16LE(offsetLocal + 26);
    const extraLocal = buffer.readUInt16LE(offsetLocal + 28);
    const inicioDatos = offsetLocal + 30 + nombreLocal + extraLocal;
    const finDatos = inicioDatos + comprimido;
    if (finDatos > buffer.length) throw new Error(`datos de «${nombre}» cortados`);

    const datos = buffer.subarray(inicioDatos, finDatos);
    let salida;
    if (metodo === 0) {
      salida = Buffer.from(datos);
    } else if (metodo === 8) {
      salida = inflateRawSync(datos);
    } else {
      throw new Error(`«${nombre}» usa una compresión no soportada (${metodo})`);
    }
    if (Number.isFinite(sinComprimir) && sinComprimir > 0 && salida.length !== sinComprimir) {
      throw new Error(`«${nombre}» no se ha descomprimido bien`);
    }

    entradas.set(nombre, {
      nombre,
      bytes: salida.length,
      texto: () => salida.toString('utf8'),
      buffer: salida,
    });

    pos += 46 + largoNombre + largoExtra + largoComentario;
  }

  return {
    total,
    nombres: [...entradas.keys()],
    hay: (nombre) => entradas.has(nombre),
    leer: (nombre) => entradas.get(nombre) ?? null,
    texto: (nombre) => {
      const entrada = entradas.get(nombre);
      return entrada ? entrada.texto() : null;
    },
  };
}
