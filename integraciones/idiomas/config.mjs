// Idiomas de TokenTapas (Sergio, 15 dic 2026). Para añadir uno: su bloque aquí + src/idiomas/<código>.json
// (textos fijos, los escribe Claude) + data/i18n/<código>.json (textos de cada día, los escribe el agente traductor).
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ordinalEn = (n) => { const d = n % 100; return n + (d > 10 && d < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'); };

export const ORIGEN = { codigo: 'es', nombre: 'Español', etiqueta: 'Idiomas' };

export const IDIOMAS = [
  {
    codigo: 'en', html: 'en', og: 'en_US', nombre: 'English', etiqueta: 'Languages',
    formato: {
      fecha: (d, m, a) => `${d} ${EN[m]} ${a}`, fechaCorta: (d, m) => `${d} ${EN[m].slice(0, 3)}`, ordinal: ordinalEn,
      numero: (n) => (/^\d+,\d+$/.test(n) ? n.replace(',', '.') : n), // 1,05 → 1.05
    },
    // Primer tramo de la dirección. Las tareas y las clases van en `paginas`; los trucos y novedades salen de su título traducido.
    secciones: { 'que-ia-uso': 'which-ai', ias: 'ai-list', ia: 'ai', tematicas: 'by-topic', novedades: 'news', trucos: 'tips', escuela: 'school', 'lo-que-se-cuece': 'whats-cooking', fuentes: 'sources', 'como-lo-hacemos': 'how-we-work', legal: 'legal' },
    paginas: {
      'que-ia-uso/dudas-del-dia-a-dia': 'everyday-questions', 'que-ia-uso/escribir-correos-cartas-cv': 'write-emails-letters-resume', 'que-ia-uso/escritura-creativa': 'creative-writing',
      'que-ia-uso/mates-y-deberes': 'math-and-homework', 'que-ia-uso/ciencia-e-historia': 'science-and-history', 'que-ia-uso/programar': 'coding', 'que-ia-uso/crear-web-o-app': 'build-a-website-or-app',
      'que-ia-uso/crear-imagenes': 'create-images', 'que-ia-uso/retocar-fotos': 'edit-photos', 'que-ia-uso/crear-videos': 'create-videos', 'que-ia-uso/leer-pdfs-y-documentos': 'read-pdfs-and-documents',
      'que-ia-uso/entender-fotos-y-capturas': 'understand-photos-and-screenshots', 'que-ia-uso/buscar-en-internet': 'search-the-web', 'que-ia-uso/traducir-e-idiomas': 'translation-and-languages',
      'que-ia-uso/trabajo-y-negocio': 'work-and-business', 'que-ia-uso/papeles-y-tramites': 'paperwork', 'que-ia-uso/temas-de-salud': 'health-topics', 'que-ia-uso/ocio-deportes-cine-musica': 'sports-movies-music',
      'escuela/el-prompt-perfecto': 'the-perfect-prompt', 'escuela/instrucciones-y-memoria': 'instructions-and-memory', 'escuela/proyectos': 'projects', 'escuela/asistentes-a-medida': 'custom-assistants', 'escuela/conectores': 'connectors',
      'escuela/en-tu-ordenador': 'on-your-computer', 'escuela/agentes-y-tareas': 'agents-and-tasks', 'escuela/imagenes-voz-y-video': 'images-voice-and-video', 'escuela/quien-tiene-que': 'who-has-what',
      'legal/aviso-legal': 'legal-notice', 'legal/privacidad': 'privacy', 'legal/cookies': 'cookies',
    },
    og_secciones: { 'que-ia-uso': 'Which AI should I use?', ia: 'The menu', ias: 'The menu', escuela: 'The school', trucos: 'House tips', tematicas: 'By topic', novedades: 'News', 'lo-que-se-cuece': 'What’s cooking', legal: 'Legal' },
  },
  {
    codigo: 'pt', html: 'pt-BR', og: 'pt_BR', nombre: 'Português', etiqueta: 'Idiomas',
    formato: {
      fecha: (d, m, a) => `${d} de ${PT[m]} de ${a}`, fechaCorta: (d, m) => `${d} ${PT[m].slice(0, 3)}`, ordinal: (n) => `${n}.º`, numero: (n) => n,
    },
    secciones: { 'que-ia-uso': 'qual-ia-usar', ias: 'ias', ia: 'ia', tematicas: 'por-tema', novedades: 'novidades', trucos: 'truques', escuela: 'escola', 'lo-que-se-cuece': 'no-fogo', fuentes: 'fontes', 'como-lo-hacemos': 'como-fazemos', legal: 'legal' },
    paginas: {
      'que-ia-uso/dudas-del-dia-a-dia': 'duvidas-do-dia-a-dia', 'que-ia-uso/escribir-correos-cartas-cv': 'escrever-emails-cartas-curriculo', 'que-ia-uso/escritura-creativa': 'escrita-criativa',
      'que-ia-uso/mates-y-deberes': 'matematica-e-licao-de-casa', 'que-ia-uso/ciencia-e-historia': 'ciencia-e-historia', 'que-ia-uso/programar': 'programar', 'que-ia-uso/crear-web-o-app': 'criar-site-ou-app',
      'que-ia-uso/crear-imagenes': 'criar-imagens', 'que-ia-uso/retocar-fotos': 'editar-fotos', 'que-ia-uso/crear-videos': 'criar-videos', 'que-ia-uso/leer-pdfs-y-documentos': 'ler-pdfs-e-documentos',
      'que-ia-uso/entender-fotos-y-capturas': 'entender-fotos-e-capturas', 'que-ia-uso/buscar-en-internet': 'pesquisar-na-internet', 'que-ia-uso/traducir-e-idiomas': 'traducao-e-idiomas',
      'que-ia-uso/trabajo-y-negocio': 'trabalho-e-negocios', 'que-ia-uso/papeles-y-tramites': 'documentos-e-burocracia', 'que-ia-uso/temas-de-salud': 'temas-de-saude', 'que-ia-uso/ocio-deportes-cine-musica': 'esportes-cinema-musica',
      'escuela/el-prompt-perfecto': 'o-prompt-perfeito', 'escuela/instrucciones-y-memoria': 'instrucoes-e-memoria', 'escuela/proyectos': 'projetos', 'escuela/asistentes-a-medida': 'assistentes-sob-medida', 'escuela/conectores': 'conectores',
      'escuela/en-tu-ordenador': 'no-seu-computador', 'escuela/agentes-y-tareas': 'agentes-e-tarefas', 'escuela/imagenes-voz-y-video': 'imagens-voz-e-video', 'escuela/quien-tiene-que': 'quem-tem-o-que',
      'legal/aviso-legal': 'aviso-legal', 'legal/privacidad': 'privacidade', 'legal/cookies': 'cookies',
    },
    og_secciones: { 'que-ia-uso': 'Qual IA usar?', ia: 'O cardápio', ias: 'O cardápio', escuela: 'A escola', trucos: 'Truques da casa', tematicas: 'Por tema', novedades: 'Novidades', 'lo-que-se-cuece': 'O que está no fogo', legal: 'Legal' },
  },
];
