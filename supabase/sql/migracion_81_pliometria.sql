-- =====================================================================
-- MIGRACIÓN 81 · Ejercicios de pliometría
--
-- Saltos y lanzamientos explosivos, por series y repeticiones, sin 1RM.
-- Como en la 66, no se les asignan músculos a propósito: así no suman volumen ni los elige el asistente.
-- Requiere: 40 y 46. Se puede repetir (salta los nombres que ya existan). No borra ni modifica nada.
-- =====================================================================
insert into public.exercises (nombre, grupo_muscular, tipo_ejercicio, descripcion, es_isometrico, calcula_1rm, implemento)
select v.nombre, 'Pliometría', 'compuesto', v.descripcion, false, false, v.implemento
from (values
  ('Sentadilla con salto', 'Baja a media sentadilla, salta y aterriza suave con las rodillas flexionadas.', 'peso_corporal'),
  ('Salto horizontal a pies juntos', 'Impulsa con brazos y cadera hacia delante y estabiliza la caída.', 'peso_corporal'),
  ('Salto vertical con contramovimiento', 'Flexiona rápido y salta lo más alto posible; aterriza y reinicia.', 'peso_corporal'),
  ('Zancadas con salto alternas', 'Desde la zancada, salta y cambia de pierna en el aire.', 'peso_corporal'),
  ('Salto lateral tipo patinador', 'Salta de un pie al otro hacia los lados y frena cada caída.', 'peso_corporal'),
  ('Salto en profundidad (Drop Jump)', 'Déjate caer de un cajón bajo y salta apenas toques el suelo. Nivel avanzado.', 'peso_corporal'),
  ('Saltos al pecho (Tuck Jump)', 'Salta llevando las rodillas al pecho y aterriza controlado.', 'peso_corporal'),
  ('Saltos de tobillo (Pogo Jumps)', 'Rebotes cortos y rápidos solo con los tobillos.', 'peso_corporal'),
  ('Flexiones pliométricas', 'Empuja con fuerza para despegar las manos del suelo y amortigua al caer.', 'peso_corporal'),
  ('Lanzamiento de balón al suelo (Slam)', 'Lleva el balón sobre la cabeza y lánzalo con fuerza contra el suelo.', 'otro'),
  ('Lanzamiento de balón de pecho a la pared', 'Empuja el balón desde el pecho contra la pared y recíbelo.', 'otro')
) as v(nombre, descripcion, implemento)
where not exists (select 1 from public.exercises e where lower(btrim(e.nombre)) = lower(btrim(v.nombre)));
