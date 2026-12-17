-- =====================================================================
-- MIGRACIÓN 66 · Ejercicios de estiramiento y movilidad
--
-- Estiramientos estáticos: isométricos (series x segundos). Movilidad dinámica: series x repeticiones.
-- No se les asignan músculos a propósito: así no suman volumen ni los elige el asistente.
-- Requiere: 40 y 46. Se puede repetir (salta los nombres que ya existan). No borra nada.
-- =====================================================================
insert into public.exercises (nombre, grupo_muscular, tipo_ejercicio, descripcion, es_isometrico, calcula_1rm, implemento)
select v.nombre, v.grupo, 'aislado', v.descripcion, v.iso, false, 'peso_corporal'
from (values
  ('Estiramiento de isquiotibiales sentado', 'Estiramiento', 'Pierna extendida, inclina el tronco desde la cadera hasta sentir tensión. Por lado.', true),
  ('Estiramiento de cuádriceps de pie', 'Estiramiento', 'Lleva el talón al glúteo con las rodillas juntas. Por lado.', true),
  ('Estiramiento de flexor de cadera en zancada', 'Estiramiento', 'Rodilla trasera apoyada, mete la pelvis y avanza suave. Por lado.', true),
  ('Estiramiento de glúteo en figura 4', 'Estiramiento', 'Acostado, cruza un tobillo sobre la otra rodilla y acerca la pierna. Por lado.', true),
  ('Estiramiento de pantorrilla en pared', 'Estiramiento', 'Talón trasero pegado al suelo y rodilla estirada. Por lado.', true),
  ('Estiramiento de pecho en marco de puerta', 'Estiramiento', 'Antebrazo en el marco y gira el tronco hacia el lado contrario. Por lado.', true),
  ('Estiramiento de dorsal en postura del niño', 'Estiramiento', 'Cadera hacia los talones y brazos estirados al frente.', true),
  ('Estiramiento de aductores (mariposa)', 'Estiramiento', 'Plantas de los pies juntas y deja caer las rodillas.', true),
  ('Gato-vaca (Cat-Cow)', 'Movilidad', 'En cuadrupedia alterna redondear y arquear la espalda con la respiración.', false),
  ('Rotación torácica en cuadrupedia', 'Movilidad', 'Mano en la nuca, abre el codo hacia el techo. Repeticiones por lado.', false),
  ('Movilidad de cadera 90/90', 'Movilidad', 'Sentado, alterna las rodillas de un lado al otro. Repeticiones por lado.', false),
  ('El mejor estiramiento del mundo', 'Movilidad', 'Zancada, codo al suelo y rotación del tronco. Repeticiones por lado.', false),
  ('Círculos de hombros con banda o palo', 'Movilidad', 'Pasa el palo por encima de la cabeza hacia atrás con agarre amplio.', false),
  ('Balanceo de piernas', 'Movilidad', 'De pie con apoyo, balancea la pierna adelante y atrás. Por lado.', false),
  ('Movilidad de tobillo rodilla a la pared', 'Movilidad', 'Lleva la rodilla a la pared sin despegar el talón. Por lado.', false)
) as v(nombre, grupo, descripcion, iso)
where not exists (select 1 from public.exercises e where lower(btrim(e.nombre)) = lower(btrim(v.nombre)));
