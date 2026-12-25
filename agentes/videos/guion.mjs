// Elige un tema de la web (trucos, guías, comparativas, novedades, escuela…: lib/temas.mjs) y escribe el guion del vídeo con Gemini. Uso: node agentes/videos/guion.mjs trabajo/guion.json
// Cuatro guiones por vuelta; el código tira los que no cumplen y otra lectura, con la fuente delante, elige el mejor o los rechaza todos.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerJson, escribirJson, hoyMadrid, hash } from '../comun/util.mjs';
import { pedirJson } from './lib/gemini.mjs';
import { decisionesVideos } from '../redes/cola.mjs';
import { FRASES, ICONOS, FINALES, INVITACIONES, REMATES, debeNombrar, fallosGuion, fallosRitmo, fuenteTruco, ordenar, slugDe, textosRedes } from './lib/reglas.mjs';
import { ejemplosAprobados, leerEscritos, reservados, siguienteEscrito } from './lib/escritos.mjs';
import { TIPOS, elegirTema, seriesDe, todosLosTemas } from './lib/temas.mjs';

const VUELTAS = 4;
const GENTE = {
  'cliente-01': ['El del periódico', 'hombre, jubilado, no levanta la vista del periódico, seco como un palo'],
  'cliente-02': ['El del chándal', 'hombre joven, uniceja, cadena de oro, se cree muy listo'],
  'cliente-03': ['El de la obra', 'hombre, chaleco naranja, práctico, siempre con prisa y con hambre'],
  'cliente-04': ['El de la camiseta de tirantes', 'hombre, barrigón, todo le parece una tontería moderna'],
  'cliente-05': ['El del mullet', 'hombre, chupa de cuero, anclado en otra época, presume de todo'],
  'cliente-06': ['El abuelo de la boina', 'hombre mayor, bigote blanco, lo arregla todo a su manera desde hace sesenta años'],
  'cliente-07': ['El de la oficina', 'hombre, corbata y gomina, agobiado por su jefe y por las reuniones'],
  'cliente-08': ['El motero', 'hombre, barba, gafas de sol, pinta de duro y más blando que el pan de molde'],
  'clienta-01': ['La de los rulos', 'mujer mayor, en bata, se entera de la vida de todo el edificio'],
  'clienta-02': ['La de los aros', 'mujer joven, chándal rosa, chicle, sin paciencia ninguna'],
  'clienta-03': ['La de la oficina', 'mujer, bolso caro, lleva el trabajo de tres personas'],
  'clienta-04': ['La del leopardo', 'mujer, permanente rubia, dramática, todo le pasa a ella'],
  'clienta-05': ['La del gorro de lana', 'mujer joven, estudiante, lo deja todo para la última noche'],
  'clienta-06': ['La del puesto de la plaza', 'mujer, delantal, grita aunque estés a un palmo'],
  'clienta-07': ['La peluquera', 'mujer, pelo rojo, sabe los secretos de todo el barrio'],
};
export const ESPEJO = [['NO SE ADMITEN', 'QUEJAS'], ['HOY NO,', 'MAÑANA TAMPOCO'], ['EL JEFE', 'NO ESTÁ'], ['PROHIBIDO', 'CANTAR BIEN'], ['SONRÍA,', 'O NO'], ['RECIÉN PINTADO', '(HACE AÑOS)'], ['COCINA', 'CERRADA (CREO)'], ['NO TOCAR', 'EL JAMÓN'], ['SE LIMPIA', 'LOS MARTES'], ['CUIDADO:', 'CAMARERO SUELTO'], ['LA TORTILLA', 'ES DE ALGUIEN'], ['SI TIENE PRISA,', 'HABER VENIDO AYER']];
export const PUERTA = [['WC', 'AVERIADO'], ['WC', 'OCUPADO'], ['WC', 'SIN PAPEL'], ['PUERTA', 'ATASCADA'], ['EMPUJE', 'O TIRE'], ['SALIDA', '(CREO)'], ['WC', 'PIDA LA LLAVE'], ['NO', 'APOYARSE'], ['CERRADO', 'POR DENTRO']];
export const TAPAS = ['(de ayer)', '(quedan dos)', '(casi todas)', '(no mirar)', '(según el día)', '(las de siempre)', '(a veces)', '(recalentadas)'];

const azar = (semilla) => { let n = 0; return (lista) => lista[parseInt(hash(`${semilla}|${n++}`, 8), 16) % lista.length]; };
// no repite lo de los últimos vídeos, salvo que no quede otra cosa
const nuevo = (toca, lista, usados) => toca(lista.filter((x) => !usados.includes(JSON.stringify(x))).length ? lista.filter((x) => !usados.includes(JSON.stringify(x))) : lista);

export function repartir(registro, semilla, voces, fijo = {}) {
  const toca = azar(semilla); const ult = registro.hechos.slice(-5); const ya = (f) => ult.map((h) => JSON.stringify(f(h)));
  const ids = Object.keys(GENTE); const gente = ult.flatMap((h) => [JSON.stringify(h.cliente), JSON.stringify(h.tercero)]).slice(-8);
  const alAzar = nuevo(toca, ids, gente); const cliente = fijo.cliente ?? alAzar;
  const tercero = nuevo(toca, ids.filter((x) => x !== cliente && voces[x] !== voces[cliente]), gente);
  return { cliente, tercero, gag: nuevo(toca, REMATES, ya((h) => h.gag)), decorado: { espejo: nuevo(toca, ESPEJO, ya((h) => h.decorado?.espejo)), puerta: nuevo(toca, PUERTA, ya((h) => h.decorado?.puerta)), tapas: nuevo(toca, TAPAS, ya((h) => h.decorado?.tapas)) },
    invita: fijo.final ?? nuevo(toca, Object.keys(INVITACIONES), ya((h) => h.invita).slice(-3)) };   // con cuatro, no repite hasta que han salido todas
}

export const fuenteDe = (t) => t.fuente ?? fuenteTruco(t);
const tipoDe = (t) => TIPOS[t.tipo ?? 'truco'] ?? TIPOS.truco;
// Qué nombres van en la solución, según el tema
function reglaNombres(t) {
  const n = debeNombrar(t);
  if (n.length > 1) return `nombra las dos, ${n.join(' y ')}`;
  if (n.length) return `y en qué IA (${n[0]})`;
  return t.permite?.length ? `y con qué herramienta (una de estas: ${t.permite.join(', ')})` : 'y dilo con las palabras «la inteligencia artificial» o «tu inteligencia artificial» (con las siglas, la voz no se entiende). El consejo vale para cualquiera: no nombres ninguna marca';
}

const EJEMPLOS = `EJEMPLO 1 (aprobado por el jefe)
gancho (La de los aros): ¡Camarero! Tengo el correo, la agenda y el mapa abiertos y no me aclaro.
pulla: Vas de app en app como yo de mesa en mesa.
repregunta: ¿Y no hay un atajo?
solucion: Truco de la casa: en Gemini escribes arroba, eliges la app y va él a buscarlo.
reaccion (El del periódico): Yo escribo arroba y me traen otra caña.
remate: Esa app se llama camarero. Y cobra.
Por qué funciona: la pulla compara el problema con el bar; el tercero entiende el truco al revés, a su manera; el remate le da la vuelta a LO QUE ÉL HA DICHO en cinco palabras.

EJEMPLO 2 (el tono, con más mala leche)
gancho (El de la oficina): ¡Camarero! Dos horas de reunión grabadas y no sé ni quién hablaba.
pulla: Como la comunión de mi sobrino.
repregunta: ¿Y me la trago entera?
solucion: Ni loco. Le subes el audio a Gemini y te lo escribe todo, con quién habla y en qué minuto.
reaccion (La de los rulos): Mi marido sale en todos los minutos.
remate: Señora, a su marido no hay IA que lo resuma.`;

// Los mismos ejemplos, con el ritmo nuevo
const EJEMPLOS_RITMO = `EJEMPLO 1
gancho (La de los aros): Tres apps abiertas y no me aclaro.
pulla: Como yo con tres mesas.
repregunta: ¿Y no hay atajo?
solucion: En Gemini escribes arroba, eliges la app y va él a buscarlo.
reaccion (El del periódico): Yo escribo arroba y me traen otra caña.
remate: Esa app se llama camarero. Y cobra.
Por qué funciona: con las cuatro primeras palabras ya sabes qué le pasa; la pulla es un golpe rápido; la repregunta deja con las ganas; la solución empieza por lo que hay que hacer.

EJEMPLO 2 (el tono, con más mala leche)
gancho (El de la oficina): Dos horas de reunión grabadas. ¿Quién hablaba?
pulla: Como la comunión de mi sobrino.
repregunta: ¿Me la trago entera?
solucion: Ni loco. Le subes el audio a Gemini y te lo escribe todo, con quién habla y en qué minuto.
reaccion (La de los rulos): Mi marido sale en todos los minutos.
remate: Señora, a su marido no hay IA que lo resuma.`;

const REGLAS_RITMO = `
EL RITMO, LO MÁS IMPORTANTE
Quien mira tiene el dedo puesto para pasar al siguiente. No intentes que vea el vídeo entero: cada frase tiene que darle un motivo para quedarse tres segundos más.
- Las CUATRO primeras palabras del gancho ya son el problema o el desastre. Prohibido empezar por «¡Camarero!», «Oye», «Mira» o un saludo: el personaje ya está en el bar.
- Tiene que ser algo que le haya pasado a quien mira. Que piense: «eso me pasa a mí».
- Pulla y repregunta son dos golpes rápidos que dejan con las ganas de saber cómo se arregla. No adelantan la solución ni se van por las ramas.
- La solución empieza por lo que hay que HACER, sin preámbulos como «truco de la casa».
- Después de la solución, la reacción llega enseguida y con sorpresa.
`;

// El cuñado es siempre el mismo personaje, con su papel y no con el de los demás días
const quienEs = (t, r, id) => (id === r.cliente && tipoDe(t).papel) || GENTE[id];

// Lo que Sergio cambió a mano en La cocina antes de rehacer un vídeo: qué puso Gemini y cómo lo dejó él (las 8 frases más recientes)
export function correccionesDe(hechos = []) {
  return hechos.filter((h) => h.original && h.guion).flatMap((h) => ['gancho', 'pulla', 'repregunta', 'solucion', 'reaccion', 'remate']
    .filter((k) => h.original[k] && h.guion[k] && h.original[k] !== h.guion[k]).map((k) => ({ frase: k, antes: h.original[k], despues: h.guion[k] }))).slice(-8);
}

// La fórmula que le gusta a Sergio (26 dic 2026). Los ejemplos son suyos o los ha aprobado él.
const EJEMPLOS_SOLO = [`gancho: La IA dice que soy un genio.
pulla: ¿Y qué le has preguntado?
repregunta: Que si soy un genio.
solucion: Te da la razón en todo. Pídele que te lleve la contraria.
reaccion: Ahora dice que soy un cenutrio.
remate: ¿Ves? Ya funciona.`, `gancho: La IA me ha hecho el informe entero.
pulla: ¿Y te lo has leído?
repregunta: ¿Yo? Para eso está ella.
solucion: Pues repásalo, que a veces se inventa cosas.
reaccion: Si mi jefe tampoco se lo lee.
remate: Entonces ya sois dos cobrando por calentar la silla.`];
const FORMULA_SOLO = (truco) => `LA FÓRMULA, LO MÁS IMPORTANTE
UNA sola situación que va creciendo de la primera frase a la última. Nada de chistes sueltos ni de comparaciones con otra cosa: cada frase contesta a la anterior y no se cambia de tema.
1. gancho (cliente): cuenta tan tranquilo un estropicio o presume de algo. En las primeras palabras ya se sabe qué ha pasado. Sin saludar ni llamar al camarero. De 4 a 10 palabras.
2. pulla (camarero): una pregunta corta y normal que lo pone en evidencia. De 2 a 7 palabras.
3. repregunta (cliente): contesta y se retrata él solo. De 2 a 7 palabras.
4. solucion (camarero): el consejo, en serio, corto y sin adornos, para que quien lo oiga sepa QUÉ hacer; ${reglaNombres(truco)}. SOLO lo que dice la fuente. De 7 a 18 palabras.
5. reaccion (el MISMO cliente): no aprende, pone una excusa o insiste con su caso. De 2 a 9 palabras.
6. remate (camarero): le suelta una fresca en la cara, sobre LO QUE ACABA DE DECIR. Mala leche con cariño, y la palabra que pica, la última. De 2 a 11 palabras.
Solo hablan el cliente y el camarero.`;

// Las reglas de antes, con un tercero que se mete en la conversación (config.json: solo_cliente en false)
const antiguas = (truco, ritmo) => `${ritmo ? REGLAS_RITMO : ''}
LAS SEIS FRASES, en este orden
1. gancho (cliente): su problema, concreto y reconocible, en primera persona. Una situación con detalle (quién, cuánto, dónde), nada de «necesito ayuda con mis documentos». De ${ritmo ? '4 a 9' : '6 a 14'} palabras.
2. pulla (camarero): le contesta con una comparación inesperada. De 3 a ${ritmo ? 8 : 11} palabras.
3. repregunta (cliente): corta, da pie a la solución. De 2 a ${ritmo ? 5 : 8} palabras.
4. solucion (camarero): lo que de verdad ayuda, para que quien lo oiga sepa QUÉ hacer; ${reglaNombres(truco)}. SOLO lo que dice la fuente. Con su gracia, pero que se entienda a la primera. De 11 a 24 palabras, en frases cortas. Que nadie pueda entenderla mal: un chiste ahí que parezca una instrucción no vale.
5. reaccion (el tercero): entiende la solución a su manera, desde su propia vida y su personaje. De 3 a 11 palabras.
6. remate (camarero): le da la vuelta a lo que acaba de decir el tercero. Es el golpe final: la palabra graciosa va LA ÚLTIMA. De 2 a 9 palabras.
Entre las seis, ${ritmo ? 54 : 62} palabras como mucho: el vídeo tiene que ir ligero.

${ritmo ? EJEMPLOS_RITMO : EJEMPLOS}`;

function promptGuion(truco, r, anteriores, quejas, pegas = [], correcciones = [], ritmo = false, aprobados = []) {
  const g = (id) => `${quienEs(truco, r, id)[0]} (${quienEs(truco, r, id)[1]})`;
  return `Escribes los diálogos de una serie de vídeos verticales de 25 segundos hechos con muñecos de papel recortado, cutres a propósito, como una comedia casposa de barrio. Un bar viejo. Un CAMARERO calvo, con bigote y palillo, de vuelta de todo, que contesta con mala leche y cariño. Un cliente llega con un problema del día a día y el camarero se lo resuelve. Hoy le cuenta ${tipoDe(truco).que}. Público: adultos que no saben de tecnología.

HOY SALEN
- Cliente: ${g(r.cliente)}
${r.solo ? '' : `- Un tercero que se mete donde no le llaman: ${g(r.tercero)}\n`}
LA FUENTE (lo único cierto que puedes contar)
${fuenteDe(truco)}
${tipoDe(truco).regla ? `\nQUÉ CONTAR HOY\n${tipoDe(truco).regla}\n` : ''}
${r.solo ? `${FORMULA_SOLO(truco)}

ASÍ LOS QUIERE EL DUEÑO (copia el tono y la forma, nunca las frases ni la situación)
${[...EJEMPLOS_SOLO, ...aprobados].join('\n\n')}` : antiguas(truco, ritmo)}

CÓMO SE CONSIGUE LA GRACIA
- Se habla como se habla en un bar: frases cortas, palabras de la calle («no me entero», nunca «debo contestar»), sin explicar el chiste, sin «¡qué maravilla!» ni tono de anuncio.
- Cada chiste sale de algo concreto: un cuñado, una comunidad de vecinos, una suegra, una tortilla fría, una boda, un grupo de la familia, el jefe, el ascensor roto. Busca algo que NO sea lo primero que se te ocurre.
- Prohibido el chiste de pagar, de la cuenta, de la propina, de la cartera y de «otra caña»: ya están hechos.
${r.solo ? '- Nada de comparar con el bar ni con una boda o una suegra porque sí: la gracia sale de la situación.' : '- Comparar con el bar vale una vez por guion, no en todas las frases.'}
- El camarero se ríe de la situación, nunca del aspecto, el origen, la edad ni la salud de nadie. Sin tacos, insultos, sexo, política, religión, alcoholismo ni muertos.

REGLAS FIJAS
- Números con letras. Sin paréntesis, emojis, comillas ni signos raros: se va a leer en voz alta. «PDF», «IA» y el nombre de la IA sí valen.
- Sin países, ciudades, gentilicios ni otras marcas, tampoco en rótulo, título o alt. ${tipoDe(truco).gratis ? 'Hoy sí se puede decir «gratis», pero nada de precios, cifras de dinero, monedas, ofertas ni nombres de planes' : 'Nada de precios, planes, «gratis» ni dinero'}.
- No prometas nada que la fuente no diga: ni cifras, ni «siempre», ni «al instante». Si hay un límite importante para lo que cuenta el cliente, no pongas al cliente en ese caso.
- No mandes a nadie copiar órdenes o dar claves. Si la fuente avisa de no meter datos personales o papeles privados, el caso del cliente no puede ser un correo, un contrato ni nada privado o del trabajo: busca una etiqueta, una receta, un cartel, la letra pequeña de un cacharro.

ADEMÁS
- rotulo: la pregunta del vídeo en DOS líneas de 14 letras como mucho cada una, contando espacios y signos. Ejemplo: ["¿SALTAS DE", "APP EN APP?"]
- pizarra: el tema en DOS líneas de 14 letras como mucho. Ejemplo: ["CONECTORES", "DE GEMINI"]
- cartones: 2 o 3 cartones que salen mientras se cuenta la solución. «texto»: una palabra de 10 letras como mucho. «palabra»: la palabra EXACTA de la solución en la que aparece, sin repetir.
- coge: true si tiene sentido que una mano se lleve el último cartón; si no, false.
- icono: «id» de esta lista: ${ICONOS.join(', ')}. «palabra»: la palabra EXACTA de la solución en la que baja.
- titulo: para YouTube, de 15 a 80 letras, ${debeNombrar(truco).length ? `con ${debeNombrar(truco).join(' y ')}` : 'diciendo que va de IA'}, sin exagerar.
- entradilla: qué te cuenta el vídeo, en una o dos frases, de 40 a 170 letras, hablando de tú. Solo con la fuente.
- alt: describe el vídeo a quien no lo ve (dibujos de papel recortado en un bar, quién habla, qué consejo da y cómo acaba), de 80 a 480 letras.
${anteriores.length ? `\nYA USADO EN OTROS VÍDEOS (no repitas ni el chiste ni el tema del chiste)\n${anteriores.slice(-12).map((h) => `- ${['gancho', 'pulla', 'reaccion', 'remate'].map((k) => h.guion?.[k]).filter(Boolean).join(' / ')}`).join('\n')}\n` : ''}${correcciones.length ? `\nASÍ CORRIGE EL DUEÑO LOS GUIONES (lo que se escribió y cómo lo dejó él: fíjate en su gusto, no copies las frases)\n${correcciones.map((c) => `- ${c.frase}: «${c.antes}» → «${c.despues}»`).join('\n')}\n` : ''}${pegas.length ? `\nLO QUE NO LE GUSTÓ AL DUEÑO EN OTROS VÍDEOS (son opiniones sobre el humor y el tono; las reglas fijas mandan)\n${pegas.map((q) => `- ${q.replace(/\s+/g, ' ')}`).join('\n')}\n` : ''}${quejas.length ? `\nLOS ANTERIORES NO VALIERON POR ESTO, no caigas en lo mismo\n${quejas.slice(-12).map((q) => `- ${q}`).join('\n')}\n` : ''}
Escribe CUATRO guiones muy distintos entre sí: otra situación, otros chistes. Antes de dar cada uno, léelo en voz alta por dentro: si alguna frase no contesta a la anterior, el remate no pega con la reacción o suena a chiste de calendario, cámbialo.
Devuelve SOLO este JSON: {"guiones":[{"gancho":"","pulla":"","repregunta":"","solucion":"","reaccion":"","remate":"","rotulo":["",""],"pizarra":["",""],"cartones":[{"texto":"","palabra":""}],"coge":false,"icono":{"id":"","palabra":""},"titulo":"","entradilla":"","alt":""}]}`;
}

const promptLectura = (truco, r, lista, ritmo = false) => `Eres el jefe de guion de una serie de vídeos cortos de humor de bar de barrio y además compruebas que no se diga nada falso. No has escrito estos guiones.

PARA MEDIR LA GRACIA: este guion ya se publicó, gustó mucho y vale un 7 justo. Puntúa los demás comparándolos con él: 7 si hacen la misma gracia, 8 o más si hacen más, 6 o menos si hacen menos.
${r.solo ? '«La IA dice que soy un genio.» «¿Y qué le has preguntado?» «Que si soy un genio.» «Te da la razón en todo. Pídele que te lleve la contraria.» «Ahora dice que soy un cenutrio.» «¿Ves? Ya funciona.»' : '«Tengo el correo, la agenda y el mapa abiertos y no me aclaro.» «Vas de app en app como yo de mesa en mesa.» «¿Y no hay un atajo?» «En Gemini escribes arroba, eliges la app y va él a buscarlo.» «Yo escribo arroba y me traen otra caña.» «Esa app se llama camarero. Y cobra.»'}

FUENTE
${fuenteDe(truco)}

PERSONAJES: cliente, ${quienEs(truco, r, r.cliente).join(', ')}${r.solo ? ' (dice gancho, repregunta y reaccion)' : `; tercero, ${GENTE[r.tercero].join(', ')}`}; y el camarero, que dice pulla, solucion y remate.

GUIONES
${lista.map((g, i) => `[${i}]\n${FRASES.map((k) => `${k}: ${g[k]}`).join('\n')}\nrótulo: ${g.rotulo.join(' ')}\ntítulo: ${g.titulo}\nentradilla: ${g.entradilla}`).join('\n\n')}

De cada guion di:
- "mentiras": lista de lo que AFIRMA o da a entender (en serio, no en los chistes) (en solucion, título, entradilla, o porque el caso del cliente no se pueda resolver así o vaya contra un aviso de la fuente, como pegar algo privado en una página pública) y no está en la fuente o la contradice. Comprueba uno a uno los números y los nombres: cuánto y DE QUÉ («noventa y dos idiomas» no son «noventa y dos dialectos»). Que se deje cosas sin contar no es mentira.${['comparativa', 'duelo'].includes(truco.tipo) ? ' Decir que una es mejor, que gana o que va primera SÍ es mentira: cambia cada día.' : ''} Los chistes no son afirmaciones. Vacía si no hay.
- "se_entiende": de 1 a 10, si alguien que no sabe nada sale sabiendo qué hacer. Lee la solución como el más despistado del bar: si una frase se puede tomar al pie de la letra y acabar haciendo otra cosa (por ejemplo «escribe la respuesta al revés» para decir «haz lo mismo en el otro sentido»), pon un 4 o menos.
- "gracia": de 1 a 10.
- "habla": de 1 a 10, si suena a español de la calle, bien dicho y sin frases raras («Traduces lo recibido» es un 4).
- "encaja": de 1 a 10, si cada frase contesta a la anterior y el remate da la vuelta a la reacción.
${ritmo ? '- "engancha": de 1 a 10. Lee solo las cinco primeras palabras del gancho: 7 o más si ya se sabe qué problema hay y dan ganas de saber cómo se arregla; 4 o menos si aún no ha pasado nada.\n' : ''}- "ofende": true si se ríe del aspecto, el origen, la edad o la salud de alguien, o si una red social podría retirarlo.
- "lugar": true si nombra cualquier país, ciudad, región, barrio real o gentilicio.
- "pega": una frase con lo peor del guion.
Devuelve SOLO: {"notas":[{"guion":0,"mentiras":[],"se_entiende":0,"gracia":0,"habla":0,"encaja":0,${ritmo ? '"engancha":0,' : ''}"ofende":false,"lugar":false,"pega":""}]}`;

export async function escribir({ truco, r, anteriores, pegas = [], ritmo = false, aprobados = [], pedir = pedirJson, avisar = console.log }) {
  const correcciones = correccionesDe(anteriores);
  const quejas = []; let reserva = null;
  for (let v = 1; v <= VUELTAS; v++) {
    const { datos, modelo } = await pedir(promptGuion(truco, r, anteriores, quejas, pegas, correcciones, ritmo, aprobados), { temperatura: 1.1 });
    const todos = (datos.guiones ?? []).map(ordenar); const buenos = [];
    for (const g of todos) { const f = [...fallosGuion(g, { ...truco, solo: r.solo }, anteriores), ...(ritmo && !r.solo ? fallosRitmo(g) : [])]; if (f.length) quejas.push(...f.slice(0, 3)); else buenos.push(g); }
    avisar(`Vuelta ${v} (${modelo}): ${todos.length} guiones, ${buenos.length} cumplen.${todos.length > buenos.length ? ` Fallos: ${quejas.slice(-6).join('; ')}` : ''}`);
    if (!buenos.length) continue;
    const { datos: l } = await pedir(promptLectura(truco, r, buenos, ritmo), { temperatura: 0.2 });
    const notas = (l.notas ?? []).filter((n) => buenos[n.guion]).map((n) => ({ ...n, g: buenos[n.guion], total: n.gracia * 2 + n.encaja + n.se_entiende + (ritmo ? n.engancha ?? 0 : 0) }));
    for (const n of notas) avisar(`  [${n.guion}] gracia ${n.gracia}, encaja ${n.encaja}, se entiende ${n.se_entiende}${n.mentiras?.length ? `, MENTIRAS: ${n.mentiras.join('; ')}` : ''} · ${n.g.reaccion} / ${n.g.remate}`);
    const sirven = notas.filter((n) => !n.mentiras?.length && !n.ofende && !n.lugar && n.se_entiende >= 7 && n.encaja >= 7 && (n.habla ?? 10) >= 7 && (!ritmo || (n.engancha ?? 10) >= 7)).sort((a, b) => b.total - a.total);
    if (sirven[0]?.gracia >= 8 || (v > 1 && sirven[0]?.gracia >= 7)) return { ...sirven[0].g, nota: { gracia: sirven[0].gracia, encaja: sirven[0].encaja, se_entiende: sirven[0].se_entiende, vuelta: v, modelo } };
    if (sirven[0]?.gracia >= 7 && (!reserva || sirven[0].total > reserva.total)) reserva = { ...sirven[0], v, modelo };
    quejas.push(...notas.map((n) => n.mentiras?.[0] ?? (n.lugar ? 'nombra un lugar: no digas países, ciudades ni gentilicios' : n.pega)).filter(Boolean));
  }
  if (reserva) return { ...reserva.g, nota: { gracia: reserva.gracia, encaja: reserva.encaja, se_entiende: reserva.se_entiende, vuelta: reserva.v, modelo: reserva.modelo } };
  throw new Error(`Ningún guion ha dado la talla en ${VUELTAS} vueltas. Lo último: ${quejas.slice(-3).join('; ')}`);
}

export async function hacerGuion({ raiz, salida, pedido = null, pedir, avisar }) {
  const registro = { hechos: [], fallos: {}, ...(await leerJson(path.join(raiz, 'agentes/registro/videos.json'), {})) };
  const dichas = decisionesVideos(await leerJson(path.join(raiz, 'control/decisiones.json'), []));
  const pegas = [...dichas.values()].filter((d) => d.orden === 'no' && d.mensaje).slice(-6).map((d) => d.mensaje);
  const hoy = hoyMadrid();
  const config = await leerJson(path.join(raiz, 'agentes/videos/config.json'), {}); const series = seriesDe(config, hoy); const ritmo = config.ritmo_nuevo === true;
  // Primero, un guion de los que ha aprobado Sergio en La cocina (sin Gemini). Si en esta misma pasada las voces no han podido con uno, se salta.
  const antes = await leerJson(salida, {}).catch(() => ({})); const escritos = await leerEscritos(raiz); const temas = await todosLosTemas(raiz, hoy);
  const mal = { ...(antes.escritos_mal ?? {}) };
  if (antes.escrito) mal[antes.escrito] = { fecha: escritos.find((g) => g.id === antes.escrito)?.fecha, motivo: 'la voz no dice bien alguna frase: prueba a cambiar las palabras raras' };
  const duda = temas.some((t) => t.tipo === 'publico' && !registro.hechos.some((h) => h.truco === t.titulo)) && !series[String(new Date(`${hoy}T12:00:00Z`).getUTCDay() || 7)];
  const suyo = pedido || duda ? { elegido: null, mal: {} } : siguienteEscrito({ escritos, temas, registro, hoy, series, saltar: Object.keys(mal) });
  Object.assign(mal, suyo.mal); const conMal = Object.keys(mal).length ? { escritos_mal: mal } : {};
  const guardados = reservados(escritos, registro);
  const truco = suyo.elegido?.tema ?? elegirTema(pedido ? temas : temas.filter((t) => !guardados.has(t.titulo) && !guardados.has(`El cuñado: ${t.titulo}`) && !guardados.has(t.base)), registro, pedido, dichas, hoy, series);
  if (!truco) return null;
  const { voces } = await leerJson(path.join(raiz, 'agentes/videos/reparto.json'));
  const semilla = parseInt(hash(`${hoy}|${truco.titulo}|${registro.hechos.length}|${registro.fallos[truco.titulo] ?? 0}`, 8), 16) % 100000;
  const solo = Boolean(suyo.elegido) || config.solo_cliente === true;   // la fórmula de Sergio: un cliente y el camarero, sin un tercero
  const r = repartir(registro, semilla, voces, { ...tipoDe(truco), ...(suyo.elegido && GENTE[suyo.elegido.g.cliente] && { cliente: suyo.elegido.g.cliente }) });
  if (solo) { delete r.tercero; r.solo = true; }
  (avisar ?? console.log)(`Tema (${truco.tipo}): ${truco.titulo}. ${suyo.elegido ? `Guion aprobado por Sergio (${suyo.elegido.g.id}). ` : ''}Sale ${GENTE[r.cliente][0]}${r.tercero ? ` y ${GENTE[r.tercero][0]}` : ''}; remate, ${r.gag}.`);
  await escribirJson(salida, { truco: truco.titulo, ...conMal });   // si no sale ningún guion, que conste de qué tema era
  const g = suyo.elegido ? { ...suyo.elegido.listo, nota: { modelo: 'Claude, con el Vale de Sergio' } } : await escribir({ truco, r, anteriores: registro.hechos, pegas, ritmo, aprobados: ejemplosAprobados(escritos), pedir, avisar });
  const quien = { gancho: r.cliente, pulla: 'camarero', repregunta: r.cliente, solucion: 'camarero', reaccion: r.tercero ?? r.cliente, remate: 'camarero' };
  const guion = {
    id: `camarero-${hoy}-${slugDe(truco.titulo).slice(0, 40).replace(/-+$/, '')}`, fecha: hoy, semilla, truco: truco.titulo, tipo: truco.tipo, ia: truco.ia, nombra: truco.nombra, pagina: truco.pagina, fuente: fuenteDe(truco), ...(ritmo ? { ritmo: 2 } : {}), ...(suyo.elegido ? { escrito: suyo.elegido.g.id } : {}), ...conMal, ...r,
    rotulo: g.rotulo, pizarra: [tipoDe(truco).rotulo, ...g.pizarra], cartones: g.cartones, coge: g.coge, icono: g.icono, nota: g.nota,
    frases: [...FRASES.map((id) => ({ id, personaje: quien[id], texto: g[id] })), { id: 'cierre', personaje: 'camarero', texto: FINALES[r.invita].frase }],
    cartel: [FINALES[r.invita].cartel, 'tokentapas.com'],
    alt: g.alt, textos: textosRedes(g, truco, r.invita),
  };
  await escribirJson(salida, guion);
  return guion;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const g = await hacerGuion({ raiz: process.cwd(), salida: process.argv[2], pedido: process.env.VIDEO_TRUCO || null });
  if (!g) { console.log('No queda ningún tema nuevo para hacer un vídeo.'); process.exitCode = 4; } else console.log(g.frases.map((f) => `${f.personaje}: ${f.texto}`).join('\n'), JSON.stringify(g.nota));
}
