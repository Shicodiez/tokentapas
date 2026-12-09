// Regla fija de TokenTapas: en los textos de la web no se nombra ningún país,
// región, continente ni ciudad. Este módulo lo comprueba con una lista amplia.
// Se comparan las palabras completas y sin acentos, así que «India» no salta
// dentro de otra palabra y «Espana» también cuenta.

const NOMBRES = [
  // Países (castellano)
  'Afganistán', 'Albania', 'Alemania', 'Andorra', 'Angola', 'Antigua y Barbuda', 'Arabia Saudí',
  'Argelia', 'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaiyán', 'Bahamas', 'Bangladés',
  'Barbados', 'Baréin', 'Bélgica', 'Belice', 'Benín', 'Bielorrusia', 'Birmania', 'Bolivia',
  'Bosnia y Herzegovina', 'Botsuana', 'Brasil', 'Brunéi', 'Bulgaria', 'Burkina Faso', 'Burundi',
  'Bután', 'Cabo Verde', 'Camboya', 'Camerún', 'Canadá', 'Catar', 'Chad', 'Chequia', 'Chile',
  'China', 'Chipre', 'Colombia', 'Comoras', 'Corea del Norte', 'Corea del Sur', 'Costa de Marfil',
  'Costa Rica', 'Croacia', 'Cuba', 'Dinamarca', 'Dominica', 'Ecuador', 'Egipto', 'El Salvador',
  'Emiratos Árabes Unidos', 'Eritrea', 'Eslovaquia', 'Eslovenia', 'España', 'Estados Unidos',
  'Estonia', 'Etiopía', 'Filipinas', 'Finlandia', 'Fiyi', 'Francia', 'Gabón', 'Gambia', 'Georgia',
  'Ghana', 'Granada', 'Grecia', 'Guatemala', 'Guinea', 'Guinea Ecuatorial', 'Guinea-Bisáu',
  'Guyana', 'Haití', 'Honduras', 'Hungría', 'India', 'Indonesia', 'Irak', 'Irán', 'Irlanda',
  'Islandia', 'Islas Marshall', 'Islas Salomón', 'Israel', 'Italia', 'Jamaica', 'Japón', 'Jordania',
  'Kazajistán', 'Kenia', 'Kirguistán', 'Kiribati', 'Kuwait', 'Laos', 'Lesoto', 'Letonia', 'Líbano',
  'Liberia', 'Libia', 'Liechtenstein', 'Lituania', 'Luxemburgo', 'Macedonia del Norte', 'Madagascar',
  'Malasia', 'Malaui', 'Maldivas', 'Malí', 'Malta', 'Marruecos', 'Mauricio', 'Mauritania', 'México',
  'Micronesia', 'Moldavia', 'Mónaco', 'Mongolia', 'Montenegro', 'Mozambique', 'Namibia', 'Nauru',
  'Nepal', 'Nicaragua', 'Níger', 'Nigeria', 'Noruega', 'Nueva Zelanda', 'Omán', 'Países Bajos',
  'Pakistán', 'Palaos', 'Palestina', 'Panamá', 'Papúa Nueva Guinea', 'Paraguay', 'Perú', 'Polonia',
  'Portugal', 'Reino Unido', 'República Centroafricana', 'República del Congo',
  'República Democrática del Congo', 'República Dominicana', 'Ruanda', 'Rumanía', 'Rusia', 'Samoa',
  'San Cristóbal y Nieves', 'San Marino', 'San Vicente y las Granadinas', 'Santa Lucía',
  'Santo Tomé y Príncipe', 'Senegal', 'Serbia', 'Seychelles', 'Sierra Leona', 'Singapur', 'Siria',
  'Somalia', 'Sri Lanka', 'Suazilandia', 'Sudáfrica', 'Sudán', 'Sudán del Sur', 'Suecia', 'Suiza',
  'Surinam', 'Tailandia', 'Tanzania', 'Tayikistán', 'Timor Oriental', 'Togo', 'Tonga',
  'Trinidad y Tobago', 'Túnez', 'Turkmenistán', 'Turquía', 'Tuvalu', 'Ucrania', 'Uganda',
  'Uruguay', 'Uzbekistán', 'Vanuatu', 'Vaticano', 'Venezuela', 'Vietnam', 'Yemen', 'Yibuti',
  'Zambia', 'Zimbabue',
  // Países (inglés, por si la fuente viene así)
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Argentina', 'Armenia', 'Australia',
  'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgium',
  'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei',
  'Bulgaria', 'Burkina Faso', 'Burundi', 'Cambodia', 'Cameroon', 'Canada', 'Chad', 'Chile', 'China',
  'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 'Czechia', 'Denmark',
  'Djibouti', 'Dominica', 'Ecuador', 'Egypt', 'El Salvador', 'Eritrea', 'Estonia', 'Eswatini',
  'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia', 'Germany', 'Ghana',
  'Greece', 'Grenada', 'Guatemala', 'Guinea', 'Guyana', 'Haiti', 'Honduras', 'Hungary', 'Iceland',
  'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Jamaica', 'Japan', 'Jordan',
  'Kazakhstan', 'Kenya', 'Kiribati', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon',
  'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi',
  'Malaysia', 'Maldives', 'Mali', 'Malta', 'Mauritania', 'Mauritius', 'Mexico', 'Micronesia',
  'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique', 'Namibia', 'Nauru',
  'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea', 'Norway',
  'Oman', 'Pakistan', 'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru',
  'Philippines', 'Poland', 'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Samoa', 'Senegal',
  'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia', 'Solomon Islands',
  'Somalia', 'South Africa', 'South Korea', 'South Sudan', 'Spain', 'Sri Lanka', 'Sudan', 'Suriname',
  'Sweden', 'Switzerland', 'Syria', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste',
  'Togo', 'Tonga', 'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu', 'Uganda',
  'Ukraine', 'United Arab Emirates', 'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan',
  'Vanuatu', 'Vatican', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe',
  // Continentes y grandes regiones
  'África', 'América', 'América del Norte', 'América del Sur', 'América Central', 'Asia', 'Europa',
  'Oceanía', 'Antártida', 'Oriente Medio', 'Medio Oriente', 'Lejano Oriente', 'Unión Europea',
  'Espacio Económico Europeo', 'Caribe', 'Balkanes', 'Escandinavia', 'Magreb', 'Latinoamérica',
  'Africa', 'America', 'North America', 'South America', 'Central America', 'Asia', 'Europe',
  'Oceania', 'Antarctica', 'Middle East', 'European Union', 'Caribbean', 'Scandinavia',
  // Regiones y ciudades que la regla pone como ejemplo o que salen a menudo
  'Cataluña', 'Andalucía', 'Galicia', 'País Vasco', 'Comunidad Valenciana', 'Madrid', 'Barcelona',
  'Lisboa', 'Oporto', 'París', 'Londres', 'Berlín', 'Roma', 'Nueva York', 'San Francisco',
  'Los Ángeles', 'Tokio', 'Pekín', 'Shanghái', 'Bruselas', 'Ginebra', 'Zúrich', 'Dublín',
  'Ámsterdam', 'Copenhague', 'Estocolmo', 'Oslo', 'Helsinki', 'Viena', 'Praga', 'Varsovia',
  'Budapest', 'Atenas', 'El Cairo', 'Ciudad de México', 'Buenos Aires', 'Santiago de Chile',
  'Bogotá', 'Lima', 'São Paulo', 'Río de Janeiro', 'Toronto', 'Vancouver', 'Chicago', 'Boston',
  'Seattle', 'Austin', 'Miami', 'Washington', 'Seúl', 'Bombay', 'Bangalore', 'Sídney', 'Melbourne',
  'Catalonia', 'Andalusia', 'Galicia', 'Basque Country', 'Madrid', 'Barcelona', 'Lisbon', 'Porto',
  'Paris', 'London', 'Berlin', 'Rome', 'New York', 'San Francisco', 'Los Angeles', 'Tokyo',
  'Beijing', 'Shanghai', 'Brussels', 'Geneva', 'Zurich', 'Dublin', 'Amsterdam', 'Copenhagen',
  'Stockholm', 'Oslo', 'Helsinki', 'Vienna', 'Prague', 'Warsaw', 'Budapest', 'Athens', 'Cairo',
  'Mexico City', 'Buenos Aires', 'Santiago', 'Bogota', 'Lima', 'Sao Paulo', 'Rio de Janeiro',
  'Toronto', 'Vancouver', 'Chicago', 'Boston', 'Seattle', 'Austin', 'Miami', 'Washington', 'Seoul',
  'Mumbai', 'Bangalore', 'Sydney', 'Melbourne',
  // Gentilicios (masculino, femenino y plural). Se comparan como palabras
  // completas, así que «china» no salta dentro de «máquina».
  'afgano', 'afgana', 'afganos', 'afganas',
  'albanés', 'albanesa', 'albaneses', 'albanesas',
  'alemán', 'alemana', 'alemanes', 'alemanas',
  'americano', 'americana', 'americanos', 'americanas',
  'árabe', 'árabes',
  'argentino', 'argentina', 'argentinos', 'argentinas',
  'australiano', 'australiana', 'australianos', 'australianas',
  'austriaco', 'austriaca', 'austriacos', 'austriacas',
  'belga', 'belgas',
  'bengalí', 'bengalíes',
  'boliviano', 'boliviana', 'bolivianos', 'bolivianas',
  'brasileño', 'brasileña', 'brasileños', 'brasileñas',
  'británico', 'británica', 'británicos', 'británicas',
  'canadiense', 'canadienses',
  'checo', 'checa', 'checos', 'checas',
  'chileno', 'chilena', 'chilenos', 'chilenas',
  'chino', 'china', 'chinos', 'chinas',
  'colombiano', 'colombiana', 'colombianos', 'colombianas',
  'coreano', 'coreana', 'coreanos', 'coreanas',
  'cubano', 'cubana', 'cubanos', 'cubanas',
  'danés', 'danesa', 'daneses', 'danesas',
  'egipcio', 'egipcia', 'egipcios', 'egipcias',
  'emiratí', 'emiratíes',
  'escocés', 'escocesa', 'escoceses', 'escocesas',
  'eslovaco', 'eslovaca', 'eslovacos', 'eslovacas',
  'esloveno', 'eslovena', 'eslovenos', 'eslovenas',
  'español', 'española', 'españoles', 'españolas',
  'estadounidense', 'estadounidenses',
  'estonio', 'estonia', 'estonios', 'estonias',
  'europeo', 'europea', 'europeos', 'europeas',
  'filipino', 'filipina', 'filipinos', 'filipinas',
  'finlandés', 'finlandesa', 'finlandeses', 'finlandesas',
  'francés', 'francesa', 'franceses', 'francesas',
  'gallego', 'gallega', 'gallegos', 'gallegas',
  'griego', 'griega', 'griegos', 'griegas',
  'guatemalteco', 'guatemalteca', 'guatemaltecos', 'guatemaltecas',
  'holandés', 'holandesa', 'holandeses', 'holandesas',
  'húngaro', 'húngara', 'húngaros', 'húngaras',
  'indio', 'india', 'indios', 'indias',
  'indonesio', 'indonesia', 'indonesios', 'indonesias',
  'inglés', 'inglesa', 'ingleses', 'inglesas',
  'iraní', 'iraníes',
  'iraquí', 'iraquíes',
  'irlandés', 'irlandesa', 'irlandeses', 'irlandesas',
  'israelí', 'israelíes',
  'italiano', 'italiana', 'italianos', 'italianas',
  'japonés', 'japonesa', 'japoneses', 'japonesas',
  'keniano', 'keniana', 'kenianos', 'kenianas',
  'libanés', 'libanesa', 'libaneses', 'libanesas',
  'malasio', 'malasia', 'malasios', 'malasias',
  'marroquí', 'marroquíes',
  'mexicano', 'mexicana', 'mexicanos', 'mexicanas',
  'neerlandés', 'neerlandesa', 'neerlandeses', 'neerlandesas',
  'neozelandés', 'neozelandesa', 'neozelandeses', 'neozelandesas',
  'nigeriano', 'nigeriana', 'nigerianos', 'nigerianas',
  'norteamericano', 'norteamericana', 'norteamericanos', 'norteamericanas',
  'noruego', 'noruega', 'noruegos', 'noruegas',
  'paquistaní', 'paquistaníes',
  'paraguayo', 'paraguaya', 'paraguayos', 'paraguayas',
  'peruano', 'peruana', 'peruanos', 'peruanas',
  'polaco', 'polaca', 'polacos', 'polacas',
  'portugués', 'portuguesa', 'portugueses', 'portuguesas',
  'qatarí', 'qataríes',
  'rumano', 'rumana', 'rumanos', 'rumanas',
  'ruso', 'rusa', 'rusos', 'rusas',
  'saudí', 'saudíes',
  'singapurense', 'singapurenses',
  'sirio', 'siria', 'sirios', 'sirias',
  'sudafricano', 'sudafricana', 'sudafricanos', 'sudafricanas',
  'sueco', 'sueca', 'suecos', 'suecas',
  'suizo', 'suiza', 'suizos', 'suizas',
  'tailandés', 'tailandesa', 'tailandeses', 'tailandesas',
  'turco', 'turca', 'turcos', 'turcas',
  'ucraniano', 'ucraniana', 'ucranianos', 'ucranianas',
  'uruguayo', 'uruguaya', 'uruguayos', 'uruguayas',
  'venezolano', 'venezolana', 'venezolanos', 'venezolanas',
  'vietnamita', 'vietnamitas',
  // Uniones, regiones y formas abreviadas
  'UE', 'EEUU', 'Unión Europea', 'Eurozona', 'Espacio Schengen',
  'Latinoamérica', 'Sudamérica', 'Norteamérica', 'Centroamérica',
  'América Latina', 'Eurasia', 'Oriente Próximo', 'Asia Oriental',
  'Asia Occidental', 'Asia Meridional', 'Asia Central', 'Sudeste Asiático',
  'Europa Occidental', 'Europa Oriental', 'Europa del Este', 'Europa del Norte',
  'Europa del Sur', 'Escandinavia', 'Báltico', 'Balcanes', 'Magreb',
  'Mediterráneo', 'Caribe', 'Pacífico', 'Atlántico',
];

function normalizar(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Los nombres de idioma no son lugares cuando van como idioma: «en chino»,
// «en español», «en francés», «chino mandarín», «traducido al español» o
// «en japonés» (lo usan la escuela y los rankings).
const IDIOMAS = [
  'chino', 'espanol', 'frances', 'aleman', 'ingles', 'japones', 'coreano',
  'italiano', 'portugues', 'ruso', 'arabe', 'hindi', 'mandarin', 'catalan',
  'gallego', 'euskera', 'neerlandes', 'sueco', 'noruego', 'danes', 'finlandes',
  'polaco', 'checo', 'griego', 'rumano', 'hungaro', 'ucraniano', 'persa',
  'tailandes', 'vietnamita', 'indonesio', 'malayo', 'bengali', 'urdu', 'hebreo',
  'turco', 'eslovaco', 'esloveno', 'estonio', 'letón', 'lituano', 'búlgaro',
  'croata', 'serbio', 'ucraniano', 'georgiano', 'armenio', 'azerí',
];
const IDIOMAS_PATRON = IDIOMAS.map(normalizar).join('|');
// También las listas de idiomas: «en chino e inglés», «al alemán y al chino», «en inglés, francés o alemán».
const RE_IDIOMA = new RegExp(
  `\\b(?:en|al|del|de|idioma)\\s+(?:el\\s+)?(?:${IDIOMAS_PATRON})` +
    `(?:\\s*(?:,|\\by\\b|\\be\\b|\\bo\\b|\\bu\\b)\\s*(?:(?:en|al|del|de)\\s+)?(?:el\\s+)?(?:${IDIOMAS_PATRON}))*\\b`,
  'g',
);
const RE_MANDARIN = /\b(?:chino\s+)?mandarin\b/g;

function limpiarIdiomas(limpio) {
  return limpio
    .replace(/\bee\.?\s?uu\.?/g, ' eeuu ')
    .replace(RE_IDIOMA, ' ')
    .replace(RE_MANDARIN, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Primero los nombres más largos: «Unión Europea» antes que «Europa».
const NOMBRES_NORMALIZADOS = [...new Set(NOMBRES.map(normalizar))]
  .sort((a, b) => b.length - a.length);

const PATRON = new RegExp(
  `(^|[^a-z0-9])(${NOMBRES_NORMALIZADOS.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|')})([^a-z0-9]|$)`,
  'i',
);

const NOMBRES_CON_ESPACIO = NOMBRES_NORMALIZADOS.filter((n) => n.includes(' '));

export function paisMencionado(texto) {
  const limpio = limpiarIdiomas(normalizar(texto));
  if (!limpio) return null;
  const m = PATRON.exec(limpio);
  if (m) return m[2];
  for (const nombre of NOMBRES_CON_ESPACIO) {
    if (limpio.includes(nombre)) return nombre;
  }
  return null;
}

export function sinPais(texto) {
  return paisMencionado(texto) === null;
}

// Quita la frase (o el trozo entre comas) que nombra un lugar y devuelve null
// si no queda nada útil. Es la misma regla que aplica la web con `sinLugares`.
export function sinLugaresTexto(texto) {
  if (texto === null || texto === undefined) return null;
  const original = String(texto);
  if (!original.trim()) return null;

  const frases = original.replace(/EE\.\s?UU\.?/g, 'EEUU').split(/(?<=[.!?])\s+/).filter(Boolean);
  const quedan = frases
    .map((frase) => {
      if (paisMencionado(frase) === null) return frase.trim();
      const fin = (frase.match(/[.!?]+\s*$/) ?? ['.'])[0].trim() || '.';
      const trozos = frase
        .replace(/[.!?]+\s*$/, '')
        .split(/\s*[,;]\s*/)
        .filter((c) => c && paisMencionado(c) === null);
      const resto = trozos.join(', ').replace(/^(pero|y|aunque|mientras)\s+/i, '').trim();
      if (!resto) return '';
      const primera = resto.split(/\s+/)[0];
      const inicio = frase.trim().startsWith(primera) ? resto : resto.charAt(0).toUpperCase() + resto.slice(1);
      return resto.split(/\s+/).length >= 4 ? `${inicio}${fin}` : '';
    })
    .filter(Boolean);

  const resultado = quedan.join(' ').replace(/\s+/g, ' ').trim();
  return resultado || null;
}
