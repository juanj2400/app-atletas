-- =====================================================================
-- Migración 37 — Músculo «Aductores», más ejercicios de musculación y alimentos elaborados
--
-- Qué hace (solo datos; no cambia ninguna tabla, función ni política):
--   1. Agrega el grupo muscular `aductores` a `muscle_groups` (orden 13, justo después de
--      glúteos) y corre una posición a pantorrillas (14) y core (15). Como la app lee el
--      catálogo desde la base, el músculo aparece solo en Biblioteca de ejercicios > Músculos,
--      en Volumen muscular y en Objetivos de volumen. No requiere cambios de código.
--   2. Agrega 71 ejercicios nuevos a `exercises` (aductores, pecho, espalda, hombros, brazos,
--      piernas, glúteos, pantorrillas, core y funcionales) con su tipo y descripción corta.
--      Regla de récords (invariante 12): los aislados nunca estiman 1RM (lo decide `tipo_ejercicio`)
--      y todos los accesorios nuevos quedan con `calcula_1rm = false`. Solo 7 levantamientos
--      principales bilaterales (sumo con barra, pendular, variantes en Smith, jalón neutro y
--      press neutro con mancuernas) conservan `calcula_1rm = true`.
--   3. Asigna los músculos de cada ejercicio nuevo en `exercise_muscles`
--      (factor 1 = principal, 0.5 = secundario), igual que la migración 27.
--   4. Suma `aductores` (factor 0.5, secundario) a 3 ejercicios que ya existen y los trabajan
--      de forma clara: peso muerto sumo, sentadilla sumo con mancuerna y zancada lateral.
--      Efecto: su volumen semanal de aductores empieza a contar en las rutinas que los usen.
--      Si esos ejercicios no existen (migración 27 sin aplicar) simplemente no se toca nada.
--   5. Agrega 50 alimentos compuestos o elaborados a `foods` (hamburguesas, pizza, empanadas,
--      sándwiches, platos colombianos, sopas, pastas, desayunos y postres) con sus macros por
--      100 g y una porción genérica (`porcion_g` + `porcion_nombre`, migración 28).
--
-- Decisiones:
--   * No pisa nada: `on conflict do nothing` en todo (ejercicios por nombre, músculos por
--     clave primaria y alimentos por nombre + estado). Se puede ejecutar de nuevo sin duplicar.
--   * Los platos ya preparados van con estado `n/a` (no hay versión «cruda»), igual que el
--     huevo frito o las papas a la francesa del catálogo. Los que no tienen un tipo claro
--     (mezclas de carbohidrato, proteína y grasa) van en la categoría `otro`.
--   * Los valores nutricionales son de REFERENCIA APROXIMADOS (tipo USDA/ICBF) y cambian mucho
--     según la receta, la marca y el tamaño. El entrenador puede ajustarlos desde /admin/alimentos.
--   * Los ejercicios se crean con `restringido = false` y sin enlace de video.
--
-- Requiere: migraciones 06 (muscle_groups, exercise_muscles), 15 (tipo_ejercicio), 25 (foods),
--           28 (porcion_g / porcion_nombre) y 35 (calcula_1rm). La 27 es recomendable (para el
--           punto 4); sin ella todo lo demás funciona.
-- Orden: aplicar este SQL cuando quieras; no requiere subir código nuevo.
-- Sin sentencias destructivas (ningún drop ni delete). Solo 2 UPDATE con WHERE que cambian el
-- campo `orden` de pantorrillas y core (y solo si todavía tienen el orden antiguo).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Músculo «Aductores»
-- ---------------------------------------------------------------------
insert into public.muscle_groups (codigo, nombre, orden) values
  ('aductores', 'Aductores', 13)
on conflict (codigo) do nothing;

-- Corre una posición a pantorrillas y core para que aductores quede después de glúteos.
-- Solo actúa si aún tienen el orden de la migración 06 (13 y 14), así que repetirla no los mueve de nuevo.
update public.muscle_groups set orden = 14 where codigo = 'pantorrillas' and orden = 13;
update public.muscle_groups set orden = 15 where codigo = 'core' and orden = 14;


-- ---------------------------------------------------------------------
-- 2. Ejercicios nuevos (nombre, grupo muscular, tipo, descripción, video, restringido, calcula 1RM)
-- ---------------------------------------------------------------------
insert into public.exercises (nombre, grupo_muscular, tipo_ejercicio, descripcion, video_url, restringido, calcula_1rm) values
  -- Aductores
  ('Aducción de cadera en máquina', 'Aductores', 'aislado', 'Sentado en la máquina, junta los muslos contra la resistencia y vuelve lento sin dejar caer las pesas.', null, false, false),
  ('Aducción de cadera en polea baja', 'Aductores', 'aislado', 'De pie con la tobillera en la pierna de trabajo, cruza esa pierna por delante de la otra sin balancear el torso.', null, false, false),
  ('Aducción de cadera con banda elástica', 'Aductores', 'aislado', 'Banda anclada abajo y atada al tobillo; acerca la pierna a la otra con control y vuelve despacio.', null, false, false),
  ('Aducción de cadera acostado de lado', 'Aductores', 'aislado', 'Acostado de lado con la pierna de arriba apoyada al frente, sube la de abajo recta y bájala sin tocar el suelo.', null, false, false),
  ('Plancha Copenhague (Copenhagen Plank)', 'Aductores', 'aislado', 'Plancha lateral con la pierna de arriba sobre un banco; eleva la pelvis apretando esa pierna y mantén el cuerpo alineado.', null, false, false),
  ('Apretón de balón entre rodillas', 'Aductores', 'aislado', 'Acostado con las rodillas flexionadas, aprieta un balón o cojín entre las rodillas 3 a 5 segundos y suelta.', null, false, false),
  ('Sentadilla sumo con barra', 'Piernas', 'fuerza', 'Barra en la espalda y pies muy abiertos con las puntas afuera; baja controlado empujando las rodillas hacia afuera.', null, false, true),
  ('Zancada cosaca (Cossack Squat)', 'Piernas', 'compuesto', 'Con los pies muy abiertos, baja sobre una pierna flexionada mientras la otra queda extendida, y sube.', null, false, false),
  ('Zancada lateral con deslizador', 'Piernas', 'compuesto', 'Pie sobre un deslizador; desliza la pierna hacia el lado mientras bajas sobre la otra y vuelve empujando.', null, false, false),
  -- Pecho
  ('Press de pecho en polea de pie', 'Pecho', 'compuesto', 'De pie entre dos poleas, empuja los agarres al frente juntando las manos y vuelve controlado.', null, false, false),
  ('Press declinado en máquina Smith', 'Pecho', 'compuesto', 'Banco declinado bajo la barra guiada; baja al pecho bajo y empuja sin bloquear los codos de golpe.', null, false, true),
  ('Aperturas declinadas con mancuernas', 'Pecho', 'aislado', 'En banco declinado, abre los brazos con codos ligeramente flexionados y junta las mancuernas arriba.', null, false, false),
  ('Cruces en polea a una mano', 'Pecho', 'aislado', 'De pie con una polea, cruza la mano frente al pecho apretando y vuelve lento; repite con el otro lado.', null, false, false),
  ('Aperturas en polea acostado', 'Pecho', 'aislado', 'Acostado en banco plano entre poleas bajas, abre y junta los brazos sobre el pecho con tensión constante.', null, false, false),
  ('Flexiones arqueras (Archer Push-up)', 'Pecho', 'compuesto', 'Flexión con las manos muy abiertas; baja hacia una mano mientras el otro brazo queda casi extendido.', null, false, false),
  ('Flexiones con agarre ancho', 'Pecho', 'compuesto', 'Flexión con las manos más abiertas que los hombros, cuerpo en línea y pecho cerca del suelo.', null, false, false),
  -- Espalda
  ('Jalón con agarre neutro (en V)', 'Espalda', 'compuesto', 'Jala el agarre en V hacia la parte alta del pecho llevando los codos a los costados, sin balancear el torso.', null, false, true),
  ('Remo unilateral en polea baja', 'Espalda', 'compuesto', 'Sentado frente a la polea, jala el agarre hacia la cadera con un brazo y estira por completo al volver.', null, false, false),
  ('Remo en máquina unilateral', 'Espalda', 'compuesto', 'Con el pecho apoyado, jala un brazo a la vez llevando el codo atrás y aprieta la espalda al final.', null, false, false),
  ('Remo gorila (Gorilla Row)', 'Espalda', 'compuesto', 'Con dos pesas rusas en el suelo entre los pies, jala una y luego la otra hacia la cadera manteniendo la espalda recta.', null, false, false),
  ('Pullover en máquina', 'Espalda', 'aislado', 'Sentado en la máquina, lleva los codos desde arriba hacia las caderas sintiendo el estiramiento del dorsal.', null, false, false),
  ('Encogimientos en máquina Smith', 'Espalda', 'aislado', 'Barra guiada al frente de los muslos; sube los hombros hacia las orejas y baja controlado.', null, false, false),
  ('Extensión lumbar en máquina', 'Espalda', 'aislado', 'Sentado con la espalda contra el respaldo móvil, extiende el tronco sin pasarte del rango y vuelve lento.', null, false, false),
  ('Hiperextensión a una pierna', 'Espalda', 'compuesto', 'En el banco romano, sube y baja el tronco con una pierna apoyada, sin arquear de más la zona lumbar.', null, false, false),
  -- Hombros
  ('Elevaciones laterales en máquina', 'Hombros', 'aislado', 'Sentado, sube los brazos hacia los lados hasta la altura de los hombros y baja despacio.', null, false, false),
  ('Elevación lateral unilateral con apoyo', 'Hombros', 'aislado', 'Agarrado a un poste con una mano, sube la mancuerna lateralmente con la otra hasta la altura del hombro.', null, false, false),
  ('Elevaciones frontales con disco', 'Hombros', 'aislado', 'Con un disco entre las manos, súbelo al frente hasta la altura de los ojos y baja controlado.', null, false, false),
  ('Pájaros con apoyo en el pecho', 'Hombros', 'aislado', 'Pecho apoyado en un banco inclinado, abre los brazos con mancuernas hacia los lados sin impulso.', null, false, false),
  ('Press de hombro con mancuernas agarre neutro', 'Hombros', 'compuesto', 'Sentado, empuja las mancuernas arriba con las palmas enfrentadas y baja hasta la altura de las orejas.', null, false, true),
  ('Remo al mentón con mancuernas', 'Hombros', 'compuesto', 'De pie, sube las mancuernas pegadas al cuerpo hasta el pecho con los codos más altos que las manos.', null, false, false),
  ('Elevación en Y (Y-Raise)', 'Hombros', 'aislado', 'Pecho apoyado en banco inclinado, sube los brazos en forma de Y con los pulgares hacia arriba.', null, false, false),
  -- Bíceps
  ('Curl con barra Z', 'Bíceps', 'aislado', 'De pie con la barra Z, flexiona los codos sin balancear el cuerpo y baja controlado.', null, false, false),
  ('Curl martillo cruzado (Cross-body)', 'Bíceps', 'aislado', 'Con mancuernas en agarre neutro, sube cada una hacia el hombro contrario cruzando frente al pecho.', null, false, false),
  ('Curl predicador en máquina', 'Bíceps', 'aislado', 'Con los brazos apoyados en el almohadillado, flexiona los codos y baja lento sin soltar la tensión.', null, false, false),
  ('Curl en polea alta (doble bíceps)', 'Bíceps', 'aislado', 'De pie entre dos poleas altas, flexiona los codos llevando las manos hacia la cabeza como en la pose de bíceps.', null, false, false),
  -- Tríceps
  ('Extensión de tríceps en máquina', 'Tríceps', 'aislado', 'Sentado, empuja el agarre hacia abajo extendiendo los codos y vuelve despacio.', null, false, false),
  ('Extensión de tríceps con banda elástica', 'Tríceps', 'aislado', 'Banda anclada arriba; extiende los codos hacia abajo manteniéndolos pegados al cuerpo.', null, false, false),
  ('Extensión de tríceps tumbado en polea', 'Tríceps', 'aislado', 'Acostado en un banco con la polea detrás de la cabeza, extiende los codos sin abrirlos.', null, false, false),
  -- Antebrazos
  ('Curl de muñeca en polea', 'Antebrazos', 'aislado', 'Con el antebrazo apoyado, flexiona la muñeca llevando el agarre hacia ti y baja controlado.', null, false, false),
  ('Pellizco de disco (Plate Pinch)', 'Antebrazos', 'aislado', 'Sujeta dos discos lisos entre los dedos y el pulgar durante el tiempo indicado sin apoyar la palma.', null, false, false),
  -- Piernas
  ('Sentadilla pendular (Pendulum Squat)', 'Piernas', 'compuesto', 'En la máquina pendular, baja con las rodillas adelante y empuja de vuelta sin despegar la espalda.', null, false, true),
  ('Sentadilla hack inversa en máquina', 'Piernas', 'compuesto', 'De frente a la máquina hack, con el pecho contra el respaldo, baja y sube empujando con los glúteos.', null, false, false),
  ('Prensa de piernas a una pierna', 'Piernas', 'compuesto', 'Empuja la plataforma con una sola pierna, sin bloquear la rodilla y sin despegar la cadera del asiento.', null, false, false),
  ('Sentadilla búlgara con barra', 'Piernas', 'compuesto', 'Barra en la espalda y pie trasero sobre un banco; baja con el torso firme y sube empujando con la pierna de adelante.', null, false, false),
  ('Zancada con déficit', 'Piernas', 'compuesto', 'Con el pie delantero sobre una plataforma baja, da la zancada hacia atrás y vuelve a subir con control.', null, false, false),
  ('Zancada inversa en máquina Smith', 'Piernas', 'compuesto', 'Barra guiada en la espalda; da un paso atrás, baja la rodilla casi al suelo y regresa empujando.', null, false, false),
  ('Sentadilla Spanish (Spanish Squat)', 'Piernas', 'aislado', 'Con una banda detrás de las rodillas, baja casi verticalmente reclinándote y mantén tensión en los cuádriceps.', null, false, false),
  ('Nórdico inverso (Reverse Nordic)', 'Piernas', 'aislado', 'De rodillas, inclina el torso hacia atrás con el cuerpo recto y vuelve usando los cuádriceps.', null, false, false),
  -- Isquiotibiales y glúteos
  ('Peso muerto rumano en máquina Smith', 'Isquiotibiales', 'compuesto', 'Barra guiada; lleva la cadera atrás con las rodillas casi rectas hasta sentir el estiramiento del isquio y sube.', null, false, true),
  ('Curl femoral de pie en máquina', 'Isquiotibiales', 'aislado', 'De pie en la máquina, flexiona una rodilla llevando el talón hacia el glúteo y baja lento.', null, false, false),
  ('Curl femoral en polea', 'Isquiotibiales', 'aislado', 'Con la tobillera en la polea baja, flexiona la rodilla llevando el talón hacia el glúteo sin mover la cadera.', null, false, false),
  ('Peso muerto con kettlebell', 'Isquiotibiales', 'compuesto', 'Pesa rusa entre los pies; empuja con las piernas y la cadera hasta quedar de pie con la espalda recta.', null, false, false),
  ('Hip thrust en máquina Smith', 'Glúteos', 'compuesto', 'Espalda alta apoyada en el banco y barra guiada sobre la cadera; sube apretando glúteos y baja controlado.', null, false, true),
  ('Patada de glúteo en máquina', 'Glúteos', 'aislado', 'En la máquina de patada, empuja el pedal atrás con una pierna apretando el glúteo y vuelve lento.', null, false, false),
  ('Abducción de cadera en polea', 'Glúteos', 'aislado', 'De pie con la tobillera en la polea baja, abre la pierna hacia el lado sin inclinar el torso.', null, false, false),
  ('Puente de glúteos con banda', 'Glúteos', 'compuesto', 'Acostado con una banda sobre las rodillas, sube la cadera empujando las rodillas hacia afuera y baja controlado.', null, false, false),
  -- Pantorrillas
  ('Elevación de talones en máquina de burro (Donkey Calf Raise)', 'Pantorrillas', 'aislado', 'Con el torso inclinado y la carga sobre la cadera, sube sobre las puntas y baja hasta estirar bien el talón.', null, false, false),
  ('Elevación de talones sentado a una pierna', 'Pantorrillas', 'aislado', 'Sentado con una mancuerna sobre la rodilla, sube el talón de una pierna y baja con pausa abajo.', null, false, false),
  ('Elevación de talones con pausa', 'Pantorrillas', 'aislado', 'Elevación de talones con una pausa de 2 segundos arriba y otra abajo, sin rebotar.', null, false, false),
  -- Core
  ('Crunch en máquina', 'Core', 'aislado', 'Sentado en la máquina, enrolla el tronco hacia adelante contrayendo el abdomen y vuelve lento.', null, false, false),
  ('Elevación de piernas en banco', 'Core', 'aislado', 'Acostado con las manos agarradas al banco, sube las piernas juntas sin arquear la zona lumbar y baja sin tocar el suelo.', null, false, false),
  ('Giro en polea (Cable Rotation)', 'Core', 'aislado', 'De pie de lado a la polea, gira el tronco llevando el agarre al otro lado con los brazos casi rectos.', null, false, false),
  ('Plancha con carga', 'Core', 'aislado', 'Plancha frontal con un disco apoyado en la espalda baja (con ayuda) durante el tiempo indicado.', null, false, false),
  ('Abdominales declinado con peso', 'Core', 'aislado', 'En banco declinado con un disco sobre el pecho, sube el tronco enrollando y baja controlado.', null, false, false),
  ('Paseo de maleta (Suitcase Carry)', 'Core', 'compuesto', 'Camina con una pesa pesada en una sola mano manteniendo el torso recto y sin inclinarte hacia el lado cargado.', null, false, false),
  ('Escaladores (Mountain Climbers)', 'Core', 'compuesto', 'En posición de plancha alta, lleva las rodillas al pecho alternando rápido con la cadera estable.', null, false, false),
  -- Cuerpo completo y funcionales
  ('Burpees', 'Cuerpo completo', 'compuesto', 'Baja al suelo en flexión, vuelve a pararte y salta con los brazos arriba, encadenando las repeticiones.', null, false, false),
  ('Arrastre de trineo con arnés', 'Cuerpo completo', 'compuesto', 'Con el arnés puesto, camina hacia adelante arrastrando el trineo con pasos largos y el torso inclinado.', null, false, false),
  ('Wall ball (lanzamiento de balón a la pared)', 'Cuerpo completo', 'compuesto', 'Sentadilla con un balón medicinal y, al subir, lánzalo a un punto alto de la pared; recíbelo y repite.', null, false, false),
  ('Cargada y press con kettlebell', 'Cuerpo completo', 'compuesto', 'Lleva la pesa rusa al hombro con una cargada y luego empújala arriba con el brazo extendido.', null, false, false),
  ('Swing con kettlebell a una mano', 'Cuerpo completo', 'compuesto', 'Lanza la pesa rusa hacia adelante extendiendo la cadera con fuerza, con un solo brazo y el torso estable.', null, false, false)
on conflict (nombre) do nothing;


-- ---------------------------------------------------------------------
-- 3. Músculos de los ejercicios nuevos (1 = principal, 0.5 = secundario)
-- ---------------------------------------------------------------------
insert into public.exercise_muscles (exercise_id, muscle, factor)
select e.id, v.muscle, v.factor
from (values
  ('Aducción de cadera en máquina', 'aductores', 1.0),
  ('Aducción de cadera en polea baja', 'aductores', 1.0),
  ('Aducción de cadera en polea baja', 'core', 0.5),
  ('Aducción de cadera con banda elástica', 'aductores', 1.0),
  ('Aducción de cadera acostado de lado', 'aductores', 1.0),
  ('Plancha Copenhague (Copenhagen Plank)', 'aductores', 1.0),
  ('Plancha Copenhague (Copenhagen Plank)', 'core', 0.5),
  ('Apretón de balón entre rodillas', 'aductores', 1.0),
  ('Apretón de balón entre rodillas', 'core', 0.5),
  ('Sentadilla sumo con barra', 'cuadriceps', 1.0),
  ('Sentadilla sumo con barra', 'gluteos', 1.0),
  ('Sentadilla sumo con barra', 'aductores', 0.5),
  ('Sentadilla sumo con barra', 'core', 0.5),
  ('Zancada cosaca (Cossack Squat)', 'cuadriceps', 1.0),
  ('Zancada cosaca (Cossack Squat)', 'aductores', 1.0),
  ('Zancada cosaca (Cossack Squat)', 'gluteos', 0.5),
  ('Zancada lateral con deslizador', 'aductores', 1.0),
  ('Zancada lateral con deslizador', 'cuadriceps', 0.5),
  ('Zancada lateral con deslizador', 'gluteos', 0.5),
  ('Press de pecho en polea de pie', 'pecho', 1.0),
  ('Press de pecho en polea de pie', 'hombro_frontal', 0.5),
  ('Press de pecho en polea de pie', 'triceps', 0.5),
  ('Press declinado en máquina Smith', 'pecho', 1.0),
  ('Press declinado en máquina Smith', 'triceps', 0.5),
  ('Press declinado en máquina Smith', 'hombro_frontal', 0.5),
  ('Aperturas declinadas con mancuernas', 'pecho', 1.0),
  ('Cruces en polea a una mano', 'pecho', 1.0),
  ('Aperturas en polea acostado', 'pecho', 1.0),
  ('Flexiones arqueras (Archer Push-up)', 'pecho', 1.0),
  ('Flexiones arqueras (Archer Push-up)', 'triceps', 0.5),
  ('Flexiones arqueras (Archer Push-up)', 'hombro_frontal', 0.5),
  ('Flexiones con agarre ancho', 'pecho', 1.0),
  ('Flexiones con agarre ancho', 'hombro_frontal', 0.5),
  ('Flexiones con agarre ancho', 'triceps', 0.5),
  ('Jalón con agarre neutro (en V)', 'dorsales', 1.0),
  ('Jalón con agarre neutro (en V)', 'biceps', 0.5),
  ('Jalón con agarre neutro (en V)', 'espalda_alta', 0.5),
  ('Remo unilateral en polea baja', 'dorsales', 1.0),
  ('Remo unilateral en polea baja', 'espalda_alta', 1.0),
  ('Remo unilateral en polea baja', 'biceps', 0.5),
  ('Remo en máquina unilateral', 'dorsales', 1.0),
  ('Remo en máquina unilateral', 'espalda_alta', 1.0),
  ('Remo en máquina unilateral', 'biceps', 0.5),
  ('Remo gorila (Gorilla Row)', 'dorsales', 1.0),
  ('Remo gorila (Gorilla Row)', 'espalda_alta', 1.0),
  ('Remo gorila (Gorilla Row)', 'biceps', 0.5),
  ('Remo gorila (Gorilla Row)', 'core', 0.5),
  ('Pullover en máquina', 'dorsales', 1.0),
  ('Encogimientos en máquina Smith', 'espalda_alta', 1.0),
  ('Extensión lumbar en máquina', 'core', 1.0),
  ('Extensión lumbar en máquina', 'gluteos', 0.5),
  ('Hiperextensión a una pierna', 'core', 1.0),
  ('Hiperextensión a una pierna', 'gluteos', 1.0),
  ('Hiperextensión a una pierna', 'isquios', 0.5),
  ('Elevaciones laterales en máquina', 'hombro_lateral', 1.0),
  ('Elevación lateral unilateral con apoyo', 'hombro_lateral', 1.0),
  ('Elevaciones frontales con disco', 'hombro_frontal', 1.0),
  ('Pájaros con apoyo en el pecho', 'hombro_posterior', 1.0),
  ('Pájaros con apoyo en el pecho', 'espalda_alta', 0.5),
  ('Press de hombro con mancuernas agarre neutro', 'hombro_frontal', 1.0),
  ('Press de hombro con mancuernas agarre neutro', 'hombro_lateral', 0.5),
  ('Press de hombro con mancuernas agarre neutro', 'triceps', 0.5),
  ('Remo al mentón con mancuernas', 'hombro_lateral', 1.0),
  ('Remo al mentón con mancuernas', 'espalda_alta', 0.5),
  ('Remo al mentón con mancuernas', 'biceps', 0.5),
  ('Elevación en Y (Y-Raise)', 'espalda_alta', 1.0),
  ('Elevación en Y (Y-Raise)', 'hombro_posterior', 0.5),
  ('Curl con barra Z', 'biceps', 1.0),
  ('Curl con barra Z', 'antebrazos', 0.5),
  ('Curl martillo cruzado (Cross-body)', 'biceps', 1.0),
  ('Curl martillo cruzado (Cross-body)', 'antebrazos', 0.5),
  ('Curl predicador en máquina', 'biceps', 1.0),
  ('Curl en polea alta (doble bíceps)', 'biceps', 1.0),
  ('Extensión de tríceps en máquina', 'triceps', 1.0),
  ('Extensión de tríceps con banda elástica', 'triceps', 1.0),
  ('Extensión de tríceps tumbado en polea', 'triceps', 1.0),
  ('Curl de muñeca en polea', 'antebrazos', 1.0),
  ('Pellizco de disco (Plate Pinch)', 'antebrazos', 1.0),
  ('Sentadilla pendular (Pendulum Squat)', 'cuadriceps', 1.0),
  ('Sentadilla pendular (Pendulum Squat)', 'gluteos', 0.5),
  ('Sentadilla hack inversa en máquina', 'gluteos', 1.0),
  ('Sentadilla hack inversa en máquina', 'isquios', 0.5),
  ('Sentadilla hack inversa en máquina', 'cuadriceps', 0.5),
  ('Prensa de piernas a una pierna', 'cuadriceps', 1.0),
  ('Prensa de piernas a una pierna', 'gluteos', 0.5),
  ('Sentadilla búlgara con barra', 'cuadriceps', 1.0),
  ('Sentadilla búlgara con barra', 'gluteos', 1.0),
  ('Zancada con déficit', 'cuadriceps', 1.0),
  ('Zancada con déficit', 'gluteos', 1.0),
  ('Zancada inversa en máquina Smith', 'cuadriceps', 1.0),
  ('Zancada inversa en máquina Smith', 'gluteos', 1.0),
  ('Sentadilla Spanish (Spanish Squat)', 'cuadriceps', 1.0),
  ('Nórdico inverso (Reverse Nordic)', 'cuadriceps', 1.0),
  ('Peso muerto rumano en máquina Smith', 'isquios', 1.0),
  ('Peso muerto rumano en máquina Smith', 'gluteos', 1.0),
  ('Peso muerto rumano en máquina Smith', 'core', 0.5),
  ('Curl femoral de pie en máquina', 'isquios', 1.0),
  ('Curl femoral en polea', 'isquios', 1.0),
  ('Peso muerto con kettlebell', 'gluteos', 1.0),
  ('Peso muerto con kettlebell', 'isquios', 1.0),
  ('Peso muerto con kettlebell', 'cuadriceps', 0.5),
  ('Peso muerto con kettlebell', 'core', 0.5),
  ('Hip thrust en máquina Smith', 'gluteos', 1.0),
  ('Hip thrust en máquina Smith', 'isquios', 0.5),
  ('Patada de glúteo en máquina', 'gluteos', 1.0),
  ('Abducción de cadera en polea', 'gluteos', 1.0),
  ('Puente de glúteos con banda', 'gluteos', 1.0),
  ('Puente de glúteos con banda', 'isquios', 0.5),
  ('Elevación de talones en máquina de burro (Donkey Calf Raise)', 'pantorrillas', 1.0),
  ('Elevación de talones sentado a una pierna', 'pantorrillas', 1.0),
  ('Elevación de talones con pausa', 'pantorrillas', 1.0),
  ('Crunch en máquina', 'core', 1.0),
  ('Elevación de piernas en banco', 'core', 1.0),
  ('Giro en polea (Cable Rotation)', 'core', 1.0),
  ('Plancha con carga', 'core', 1.0),
  ('Abdominales declinado con peso', 'core', 1.0),
  ('Paseo de maleta (Suitcase Carry)', 'core', 1.0),
  ('Paseo de maleta (Suitcase Carry)', 'antebrazos', 1.0),
  ('Paseo de maleta (Suitcase Carry)', 'espalda_alta', 0.5),
  ('Escaladores (Mountain Climbers)', 'core', 1.0),
  ('Escaladores (Mountain Climbers)', 'hombro_frontal', 0.5),
  ('Escaladores (Mountain Climbers)', 'cuadriceps', 0.5),
  ('Burpees', 'cuadriceps', 1.0),
  ('Burpees', 'pecho', 0.5),
  ('Burpees', 'triceps', 0.5),
  ('Burpees', 'hombro_frontal', 0.5),
  ('Burpees', 'core', 0.5),
  ('Arrastre de trineo con arnés', 'cuadriceps', 1.0),
  ('Arrastre de trineo con arnés', 'gluteos', 1.0),
  ('Arrastre de trineo con arnés', 'pantorrillas', 0.5),
  ('Arrastre de trineo con arnés', 'core', 0.5),
  ('Wall ball (lanzamiento de balón a la pared)', 'cuadriceps', 1.0),
  ('Wall ball (lanzamiento de balón a la pared)', 'gluteos', 0.5),
  ('Wall ball (lanzamiento de balón a la pared)', 'hombro_frontal', 0.5),
  ('Wall ball (lanzamiento de balón a la pared)', 'triceps', 0.5),
  ('Cargada y press con kettlebell', 'gluteos', 1.0),
  ('Cargada y press con kettlebell', 'hombro_frontal', 1.0),
  ('Cargada y press con kettlebell', 'espalda_alta', 0.5),
  ('Cargada y press con kettlebell', 'cuadriceps', 0.5),
  ('Cargada y press con kettlebell', 'core', 0.5),
  ('Cargada y press con kettlebell', 'triceps', 0.5),
  ('Swing con kettlebell a una mano', 'gluteos', 1.0),
  ('Swing con kettlebell a una mano', 'isquios', 1.0),
  ('Swing con kettlebell a una mano', 'core', 0.5),
  ('Swing con kettlebell a una mano', 'espalda_alta', 0.5),
  ('Swing con kettlebell a una mano', 'antebrazos', 0.5)
) as v(nombre, muscle, factor)
join public.exercises e on e.nombre = v.nombre
on conflict do nothing;


-- ---------------------------------------------------------------------
-- 4. Aductores como músculo secundario en ejercicios que ya existen
--    (si el ejercicio no existe, el join no devuelve filas y no pasa nada)
-- ---------------------------------------------------------------------
insert into public.exercise_muscles (exercise_id, muscle, factor)
select e.id, v.muscle, v.factor
from (values
  ('Peso muerto sumo', 'aductores', 0.5),
  ('Sentadilla sumo con mancuerna', 'aductores', 0.5),
  ('Zancada lateral', 'aductores', 0.5)
) as v(nombre, muscle, factor)
join public.exercises e on e.nombre = v.nombre
on conflict do nothing;


-- ---------------------------------------------------------------------
-- 5. Alimentos compuestos / elaborados (por 100 g, ya preparados)
--    Columnas: nombre, categoría, estado, calorías, proteína, carbohidratos, grasas,
--              porción en gramos y nombre de la porción
-- ---------------------------------------------------------------------
insert into public.foods (nombre, categoria, estado, calorias, proteina_g, carbohidratos_g, grasas_g, porcion_g, porcion_nombre) values
  -- Comidas rápidas y caseras
  ('Hamburguesa de res con pan y queso', 'otro', 'n/a', 261, 14, 22, 13, 200, '1 hamburguesa mediana'),
  ('Hamburguesa de pollo a la plancha con pan', 'otro', 'n/a', 215, 15, 23, 7, 190, '1 hamburguesa'),
  ('Hamburguesa vegetal con pan', 'otro', 'n/a', 198, 9, 27, 6, 180, '1 hamburguesa'),
  ('Perro caliente con pan', 'otro', 'n/a', 271, 10, 24, 15, 120, '1 perro caliente'),
  ('Pizza de queso', 'otro', 'n/a', 266, 11, 33, 10, 110, '1 porción mediana'),
  ('Pizza de pepperoni', 'otro', 'n/a', 294, 12, 30, 14, 110, '1 porción mediana'),
  ('Salchipapa (papas con salchicha)', 'otro', 'n/a', 289, 7, 27, 17, 300, '1 porción'),
  ('Nuggets de pollo', 'proteina', 'n/a', 294, 15, 18, 18, 100, '6 nuggets'),
  ('Milanesa de res apanada', 'proteina', 'n/a', 254, 20, 12, 14, 120, '1 milanesa'),
  ('Pescado apanado frito', 'proteina', 'n/a', 250, 16, 15, 14, 120, '1 filete'),
  ('Albóndigas de res en salsa de tomate', 'proteina', 'n/a', 175, 12, 7, 11, 150, '4 albóndigas con salsa'),
  ('Pollo desmechado guisado', 'proteina', 'n/a', 154, 22, 3, 6, 120, '1 porción'),
  ('Carne desmechada guisada', 'proteina', 'n/a', 189, 24, 3, 9, 120, '1 porción'),
  ('Omelette de huevo con queso y jamón', 'proteina', 'n/a', 191, 12, 2, 15, 150, '1 omelette de 3 huevos'),
  ('Huevos pericos (revueltos con tomate y cebolla)', 'proteina', 'n/a', 129, 9, 3, 9, 140, '2 huevos pericos'),
  -- Sándwiches, wraps y comida mexicana
  ('Sándwich de pollo con vegetales', 'otro', 'n/a', 185, 13, 22, 5, 220, '1 sándwich'),
  ('Sándwich de jamón y queso', 'otro', 'n/a', 264, 14, 25, 12, 160, '1 sándwich'),
  ('Wrap de pollo con vegetales', 'otro', 'n/a', 173, 12, 20, 5, 220, '1 wrap'),
  ('Burrito de pollo', 'otro', 'n/a', 190, 10, 24, 6, 250, '1 burrito'),
  ('Tacos de carne con tortilla de maíz', 'otro', 'n/a', 211, 11, 17, 11, 90, '1 taco'),
  ('Quesadilla de queso', 'otro', 'n/a', 308, 13, 28, 16, 140, '1 quesadilla'),
  -- Típicos colombianos
  ('Empanada de carne y papa (frita)', 'otro', 'n/a', 266, 7, 28, 14, 80, '1 empanada'),
  ('Empanada de pollo (horneada)', 'otro', 'n/a', 238, 9, 28, 10, 90, '1 empanada'),
  ('Arepa rellena de queso', 'otro', 'n/a', 225, 8, 28, 9, 120, '1 arepa con queso'),
  ('Arepa de huevo', 'otro', 'n/a', 262, 7, 27, 14, 100, '1 arepa de huevo'),
  ('Carimañola', 'otro', 'n/a', 264, 8, 31, 12, 100, '1 carimañola'),
  ('Papa rellena', 'otro', 'n/a', 227, 7, 25, 11, 120, '1 papa rellena'),
  ('Buñuelo', 'carbohidrato', 'n/a', 321, 9, 33, 17, 60, '1 buñuelo'),
  ('Almojábana', 'carbohidrato', 'n/a', 325, 10, 33, 17, 70, '1 almojábana'),
  ('Tamal colombiano', 'otro', 'n/a', 160, 6, 17, 7.5, 300, '1 tamal mediano'),
  ('Calentado (arroz con frijoles)', 'otro', 'n/a', 147, 6, 24, 3, 250, '1 plato'),
  ('Arroz con pollo', 'otro', 'n/a', 148, 8, 20, 4, 300, '1 plato'),
  ('Ajiaco santafereño', 'otro', 'n/a', 70, 5, 8, 2, 400, '1 plato hondo'),
  ('Sancocho de pollo', 'otro', 'n/a', 79, 5, 8, 3, 400, '1 plato hondo'),
  ('Frijoles guisados con carne', 'legumbre', 'n/a', 120, 8, 13, 4, 300, '1 plato'),
  ('Sopa de lentejas', 'legumbre', 'n/a', 78, 5, 11, 1.5, 300, '1 plato'),
  ('Sopa de pollo con fideos', 'otro', 'n/a', 45, 3, 5, 1.5, 300, '1 plato'),
  -- Pastas, arroces y platos fuertes
  ('Pasta a la boloñesa', 'otro', 'n/a', 149, 7, 20, 4.5, 300, '1 plato'),
  ('Lasaña de carne', 'otro', 'n/a', 164, 9, 14, 8, 250, '1 porción'),
  ('Arroz frito con pollo y verduras', 'otro', 'n/a', 170, 7, 22, 6, 250, '1 plato'),
  ('Pollo salteado con verduras', 'proteina', 'n/a', 104, 12, 5, 4, 300, '1 plato'),
  -- Ensaladas preparadas
  ('Ensalada César con pollo', 'otro', 'n/a', 123, 10, 5, 7, 250, '1 plato'),
  ('Ensalada de atún con mayonesa', 'proteina', 'n/a', 190, 14, 2, 14, 120, '1/2 taza'),
  -- Desayunos, postres y bebidas preparadas
  ('Panqueques (hot cakes)', 'carbohidrato', 'n/a', 228, 6.4, 28, 10, 40, '1 panqueque mediano'),
  ('Tostadas francesas', 'carbohidrato', 'n/a', 231, 8, 25, 11, 65, '1 tostada'),
  ('Arroz con leche', 'carbohidrato', 'n/a', 127, 3, 22, 3, 200, '1 tazón'),
  ('Avena cocida con leche', 'carbohidrato', 'n/a', 85, 3.5, 12, 2.5, 250, '1 tazón'),
  ('Ponqué de vainilla casero', 'carbohidrato', 'n/a', 354, 5, 52, 14, 80, '1 porción'),
  ('Dona glaseada', 'carbohidrato', 'n/a', 407, 5, 45, 23, 60, '1 dona'),
  ('Batido de whey con leche y banano', 'lacteo', 'n/a', 89, 5.5, 11, 2.5, 350, '1 vaso grande')
on conflict do nothing;
