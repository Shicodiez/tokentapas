// «La escuela de la casa» (decidido 3 dic 2026): guía a fondo para pedirle cosas a la IA y sacarle partido.
// La escribe Claude a mano. Cuando una página está terminada, se pone `lista: true` y sale en el menú de la escuela y en el sitemap.
export interface LeccionEscuela { slug: string; titulo: string; descripcion: string; lista: boolean }

export const lecciones: LeccionEscuela[] = [
  { slug: 'el-prompt-perfecto', titulo: 'El prompt perfecto', lista: true,
    descripcion: 'Cómo pedirle las cosas a una IA para que te entienda a la primera. Con plantilla para copiar.' },
  { slug: 'instrucciones-y-memoria', titulo: 'Instrucciones personalizadas y memoria', lista: true,
    descripcion: 'Dile una vez quién eres y cómo quieres las respuestas. Y mira qué recuerda de ti.' },
  { slug: 'proyectos', titulo: 'Proyectos y espacios de trabajo', lista: true,
    descripcion: 'Carpetas con tus documentos e instrucciones fijas para no repetirte.' },
  { slug: 'asistentes-a-medida', titulo: 'Asistentes a medida', lista: true,
    descripcion: 'GPTs, Gems, skills y compañía: qué son, qué ha cambiado en 2026 y cómo crear el tuyo.' },
  { slug: 'conectores', titulo: 'Conectar la IA con tus apps', lista: false,
    descripcion: 'Correo, calendario, documentos… Qué gana la IA, qué ve y cómo quitarle el acceso.' },
  { slug: 'en-tu-ordenador', titulo: 'La IA en tu ordenador y en el navegador', lista: false,
    descripcion: 'Apps de escritorio, extensiones y la IA que hace clics por ti. Con sus precauciones.' },
  { slug: 'agentes-y-tareas', titulo: 'Agentes y tareas automáticas', lista: false,
    descripcion: 'Tareas programadas, búsquedas a fondo y agentes que trabajan solos.' },
  { slug: 'imagenes-voz-y-video', titulo: 'Imágenes, voz y vídeo', lista: false,
    descripcion: 'Cómo pedir una imagen, hablar con la IA y pasarle fotos o documentos.' },
  { slug: 'quien-tiene-que', titulo: 'Quién tiene qué', lista: false,
    descripcion: 'Tabla resumen: qué funciones trae cada IA, gratis o pagando.' },
];

export const leccionesListas = lecciones.filter((l) => l.lista);
