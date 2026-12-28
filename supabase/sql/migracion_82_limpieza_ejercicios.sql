-- =====================================================================
-- MIGRACIÓN 82 · Limpieza de la biblioteca de ejercicios
--
-- Aplícala DESPUÉS de la 81. Se puede repetir. No borra filas: los repetidos se marcan
-- como eliminados (exercises.eliminado, migración 77), así que rutinas e historial los conservan.
-- MODIFICA nombres, grupo, tipo e implemento de ejercicios existentes.
-- =====================================================================

-- 1. Repetidos o que ya no van
update public.exercises set eliminado = true where nombre in (
  'Plancha frontal (antiguo, por reps)',
  'Hiperextensión Isometrica',
  'Sentadilla con barra a una pierna (apoyo trasero)',
  'Push jerk (empuje con recepción)',
  'Jalón con agarre neutro (en V)'
);
-- El lanzamiento genérico solo sale si ya existen los específicos de la 81.
update public.exercises set eliminado = true
where nombre = 'Lanzamiento de balón medicinal'
  and exists (select 1 from public.exercises where nombre = 'Lanzamiento de balón al suelo (Slam)');

-- 2. Correcciones
update public.exercises set nombre = 'Hiperextensión isométrica', grupo_muscular = 'Espalda'
where nombre = 'Hiperextensiones (Isometricas)';
update public.exercises set nombre = 'Sentadilla búlgara unilateral en Smith', grupo_muscular = 'Piernas', tipo_ejercicio = 'compuesto'
where nombre = 'Sentadilla bulgara unilateral en smith';
update public.exercises set tipo_ejercicio = 'fuerza'
where nombre in ('Sentadilla frontal (Front Squat)', 'Press de banca inclinado');
update public.exercises set implemento = 'polea' where nombre = 'Extensión de tríceps con barra V';
update public.exercises set implemento = 'otro' where nombre = 'Balanceo de cuerdas (Battle Ropes)';

-- 3. Implemento de los que no lo tenían y se deduce del nombre (no pisa los ya puestos)
update public.exercises set implemento = 'barra' where implemento is null and nombre in (
  'Buenos días (Good Morning)',
  'Buenos días sentado',
  'JM Press',
  'Press detrás de la nuca',
  'Press Larsen',
  'Press Spoto',
  'Press Z (Z-Press)',
  'Press en suelo (Floor Press)',
  'Sentadilla a cajón (Box Squat)',
  'Sentadilla desde pines (Anderson Squat)',
  'Sentadilla Zercher'
);
update public.exercises set implemento = 'mancuernas' where implemento is null and nombre in (
  'Curl concentrado',
  'Curl martillo',
  'Curl martillo cruzado (Cross-body)',
  'Press Arnold'
);
update public.exercises set implemento = 'peso_corporal' where implemento is null and nombre in (
  'Abdominales bicicleta',
  'Abdominales en V (V-ups)',
  'Aducción de cadera acostado de lado',
  'Bird dog',
  'Caminata del oso (Bear Crawl)',
  'Crunch abdominal',
  'Crunch inverso',
  'Curl femoral deslizante (Slider Curl)',
  'Curl nórdico (Nordic Curl)',
  'Dead bug',
  'Escaladores (Mountain Climbers)',
  'Giros rusos (Russian Twist)',
  'Hollow hold',
  'Nórdico inverso (Reverse Nordic)',
  'Patada de glúteo en cuadrupedia',
  'Puente de glúteos',
  'Remo invertido',
  'Salto al cajón (Box Jump)',
  'Saltos de pantorrilla (Calf Jumps)',
  'Sentadilla a una pierna (Pistol Squat)',
  'Sentadilla en pared (isométrica)',
  'Sentadilla Sissy',
  'Superman (lumbar)',
  'Toes to bar',
  'Zancada cosaca (Cossack Squat)',
  'Zancada hacia atrás',
  'Zancada lateral',
  'Zancadas caminando'
);
update public.exercises set implemento = 'maquina' where implemento is null and nombre in (
  'Elevación de talones en prensa'
);
update public.exercises set implemento = 'disco' where implemento is null and nombre in (
  'Pellizco de disco (Plate Pinch)'
);
update public.exercises set implemento = 'otro' where implemento is null and nombre in (
  'Arrastre de trineo con arnés',
  'Arrastre de trineo hacia atrás',
  'Empuje de trineo (Sled Push)',
  'Curl femoral con pelota suiza',
  'Rueda abdominal (Ab Wheel)',
  'Rodillo de muñeca',
  'Wall ball (lanzamiento de balón a la pared)',
  'Zancada lateral con deslizador'
);
