// «¿Y con otra IA?» y categoría de los trucos que escribe el Redactor (bloque 5, 16 dic 2026).
// El Redactor no puede leer la ayuda de las demás compañías, así que no se le pide: sale del banco data/otra-ia.json, comprobado a mano.
import banco from '../../data/otra-ia.json';
interface Opcion { ia: string; texto: string; enlace: string; comprobado: string }
interface Funcion { id: string; categoria: string; pista: string; opciones: Opcion[] }
const funciones = (banco.funciones as Funcion[]).map((f) => ({ ...f, re: new RegExp(f.pista) }));
const llano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const funcionDe = (titulo: string) => funciones.find((f) => f.re.test(llano(titulo)));
export const categoriaDe = (titulo: string) => funcionDe(titulo)?.categoria ?? '';
// Hasta 2, nunca la propia IA. Cuál va primero depende del truco, para que no salgan siempre las mismas.
export function otrasIasDe(titulo: string, ia?: string | null) {
  const ops = (funcionDe(titulo)?.opciones ?? []).filter((o) => o.ia !== ia);
  const giro = ops.length ? titulo.length % ops.length : 0;
  return [...ops.slice(giro), ...ops.slice(0, giro)].slice(0, 2).map(({ ia, texto, enlace }) => ({ ia, texto, enlace }));
}
