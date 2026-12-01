-- =====================================================================
-- Migración 40 — Implemento del ejercicio y «básicos» por objetivo
--
-- Qué hace:
--   1) exercises.implemento: con qué se hace el ejercicio (barra, mancuernas, polea, máquina,
--      disco, peso corporal u otro). La app lo usa para SUGERIR el salto de carga al agregar el
--      ejercicio a una rutina (polea y máquina 5 kg; el resto 2,5 kg). Es opcional (null = sin
--      clasificar) y el salto de cada ejercicio de la rutina (routine_exercises.incremento_kg)
--      sigue siendo editable a mano: esta migración NO cambia ningún incremento ya guardado.
--   2) Clasifica el implemento de los ejercicios existentes SEGÚN SU NOMBRE (criterio simple,
--      puede equivocarse en casos raros; los que no calzan quedan en null y se corrigen en
--      Biblioteca de ejercicios). Solo toca filas con implemento = null: se puede repetir.
--   3) exercises.basico_de: marca un ejercicio como «básico» de un objetivo (fuerza, hipertrofia
--      o resistencia). Máximo 3 por objetivo (trigger limitar_basicos_por_objetivo).
--   4) Marca 9 básicos iniciales de la biblioteca (3 por objetivo). Es una propuesta: el
--      entrenador puede cambiarlos desde Biblioteca de ejercicios.
--
-- Requiere: migraciones 06, 15, 27 y 37 (biblioteca de ejercicios).
-- No toca routine_exercises, así que duplicate_routine, duplicate_routine_day y foto_rutina
-- NO cambian. Sin sentencias destructivas (sin drop ni delete); los UPDATE llevan WHERE.
-- Aplicar PRIMERO este SQL y después subir el código.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Implemento
-- ---------------------------------------------------------------------
alter table public.exercises
  add column if not exists implemento text;

alter table public.exercises
  drop constraint if exists exercises_implemento_check;
alter table public.exercises
  add constraint exercises_implemento_check
  check (implemento is null or implemento in ('barra', 'mancuernas', 'polea', 'maquina', 'disco', 'peso_corporal', 'otro'));

comment on column public.exercises.implemento is
  'Con qué se hace: barra, mancuernas, polea, maquina, disco, peso_corporal u otro (null = sin clasificar). Solo sugiere el salto de carga; el salto real vive en routine_exercises.incremento_kg.';

-- ---------------------------------------------------------------------
-- 2) Clasificación inicial por nombre (solo donde todavía no hay implemento)
--    El orden importa: la primera regla que calza gana.
-- ---------------------------------------------------------------------
update public.exercises set implemento = 'barra'
 where implemento is null and nombre ilike '%smith%';

update public.exercises set implemento = 'polea'
 where implemento is null and (nombre ilike '%polea%' or nombre ilike '%cuerda%' or nombre ilike 'face pull%' or nombre ilike 'jal_n %');

update public.exercises set implemento = 'maquina'
 where implemento is null and (
       nombre ilike '%máquina%' or nombre ilike '%maquina%' or nombre ilike 'prensa%'
    or nombre ilike 'extensión de cuádriceps%' or nombre ilike 'curl femoral sentado%' or nombre ilike 'curl femoral tumbado%'
 );

update public.exercises set implemento = 'mancuernas'
 where implemento is null and nombre ilike '%mancuerna%';

update public.exercises set implemento = 'otro'
 where implemento is null and (nombre ilike '%kettlebell%' or nombre ilike '%banda%');

update public.exercises set implemento = 'disco'
 where implemento is null and nombre ilike '%con disco%';

update public.exercises set implemento = 'barra'
 where implemento is null and nombre ilike '%barra%' and nombre not ilike '%barra fija%' and nombre not ilike '%dominada%';

-- Barra de halterofilia y levantamientos clásicos que no llevan «barra» en el nombre
update public.exercises set implemento = 'barra'
 where implemento is null and (
       nombre ilike 'sentadilla trasera%' or nombre ilike 'sentadilla frontal%' or nombre ilike 'peso muerto%'
    or nombre ilike 'press de banca%' or nombre ilike 'press militar%' or nombre ilike 'hip thrust%'
    or tipo_ejercicio = 'halterofilia'
 );

update public.exercises set implemento = 'peso_corporal'
 where implemento is null and (
       nombre ilike 'dominadas%' or nombre ilike 'flexiones%' or nombre ilike 'burpee%' or nombre ilike 'plancha%'
    or nombre ilike 'fondos%' or nombre ilike 'elevación de piernas%' or nombre ilike 'elevación de rodillas%'
 );

-- ---------------------------------------------------------------------
-- 3) Básicos por objetivo (máx. 3 por objetivo)
-- ---------------------------------------------------------------------
alter table public.exercises
  add column if not exists basico_de text;

alter table public.exercises
  drop constraint if exists exercises_basico_de_check;
alter table public.exercises
  add constraint exercises_basico_de_check
  check (basico_de is null or basico_de in ('fuerza', 'hipertrofia', 'resistencia'));

comment on column public.exercises.basico_de is
  'Ejercicio básico de un objetivo: fuerza, hipertrofia o resistencia (null = no es básico). Máximo 3 por objetivo.';

create or replace function public.limitar_basicos_por_objetivo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.basico_de is not null and (
    select count(*) from public.exercises e
     where e.basico_de = new.basico_de and e.id <> new.id
  ) >= 3 then
    raise exception 'Ya hay 3 ejercicios básicos de %: quita uno antes de marcar otro.', new.basico_de;
  end if;
  return new;
end;
$$;

drop trigger if exists limitar_basicos_por_objetivo on public.exercises;
create trigger limitar_basicos_por_objetivo
  before insert or update of basico_de on public.exercises
  for each row execute function public.limitar_basicos_por_objetivo();

-- ---------------------------------------------------------------------
-- 4) Básicos iniciales (nombres tal como están en las migraciones 00 y 27; si un nombre no
--    existe, esa línea simplemente no hace nada). Solo si todavía no son básicos de nada.
-- ---------------------------------------------------------------------
update public.exercises set basico_de = 'fuerza'
 where basico_de is null and nombre = 'Sentadilla trasera (Back Squat)';
update public.exercises set basico_de = 'fuerza'
 where basico_de is null and nombre = 'Press de banca plano';
update public.exercises set basico_de = 'fuerza'
 where basico_de is null and nombre = 'Peso muerto convencional';

update public.exercises set basico_de = 'hipertrofia'
 where basico_de is null and nombre = 'Press inclinado con mancuernas';
update public.exercises set basico_de = 'hipertrofia'
 where basico_de is null and nombre = 'Remo con barra (Pendlay/inclinado)';
update public.exercises set basico_de = 'hipertrofia'
 where basico_de is null and nombre = 'Prensa de piernas (45°)';

update public.exercises set basico_de = 'resistencia'
 where basico_de is null and nombre = 'Plancha frontal';
update public.exercises set basico_de = 'resistencia'
 where basico_de is null and nombre = 'Flexiones de brazos';
update public.exercises set basico_de = 'resistencia'
 where basico_de is null and nombre = 'Swing con kettlebell';

-- Revisión sugerida tras aplicar (solo lectura):
--   select implemento, count(*) from public.exercises group by 1 order by 2 desc;
--   select basico_de, nombre from public.exercises where basico_de is not null order by 1, 2;
