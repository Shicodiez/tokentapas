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
];

function normalizar(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PATRON = new RegExp(
  `(^|[^a-z0-9])(${NOMBRES.map((n) => normalizar(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|')})([^a-z0-9]|$)`,
  'i',
);

const NOMBRES_NORMALIZADOS = new Set(NOMBRES.map(normalizar));

export function paisMencionado(texto) {
  const limpio = normalizar(texto);
  if (!limpio) return null;
  const m = PATRON.exec(limpio);
  if (m) return m[2];
  for (const nombre of NOMBRES_NORMALIZADOS) {
    if (!nombre.includes(' ')) continue;
    if (limpio.includes(nombre)) return nombre;
  }
  return null;
}

export function sinPais(texto) {
  return paisMencionado(texto) === null;
}
