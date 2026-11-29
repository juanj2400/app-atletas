-- =====================================================================
-- Migración 30 — % del RM también en ejercicios de tipo «halterofilia» de rutinas normales (paso 45)
--
-- Qué hace:
--   La migración 29 limitó `porcentaje_rm` al bloque «halterofilia» (solo existe en rutinas híbridas)
--   con un CHECK. Ahora el % del RM también se puede asignar a un ejercicio cuyo `tipo_ejercicio`
--   (biblioteca, migración 15) sea «halterofilia», aunque la rutina no sea híbrida.
--   1) Elimina el CHECK `routine_exercises_porcentaje_solo_halterofilia`. Un CHECK no puede consultar
--      otra tabla (`exercises`), por eso la regla pasa a un trigger.
--   2) Trigger `validar_porcentaje_rm` (BEFORE INSERT/UPDATE): si la fila trae `porcentaje_rm`, exige
--      que `bloque = 'halterofilia'` o que el ejercicio sea de tipo «halterofilia». Si no, rechaza.
--      (`rm_requiere_porcentaje` de la 29 sigue como CHECK.)
--   3) `reiniciar_bloques_sin_hibrido` (migración 29): al desactivar el modo híbrido los ejercicios
--      vuelven a musculación, pero los de tipo «halterofilia» CONSERVAN su % y su RM (los demás los
--      pierden, porque ya no tienen dónde sostenerlos).
--
-- Requiere: migraciones 15 (exercises.tipo_ejercicio) y 29. Sin sentencias destructivas sobre datos:
-- solo un `drop constraint` de la regla antigua, una función nueva, su trigger y `create or replace`.
-- Las filas ya guardadas cumplen la regla nueva (la 29 era más estricta). Aplicar PRIMERO este SQL y
-- después subir el código. Ejecutar UNA vez.
-- =====================================================================

-- 1) La regla antigua (solo bloque halterofilia) ya no aplica
alter table public.routine_exercises
  drop constraint if exists routine_exercises_porcentaje_solo_halterofilia;

-- 2) Regla nueva: % del RM solo en bloque de halterofilia o en ejercicios de tipo halterofilia
create or replace function public.validar_porcentaje_rm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.porcentaje_rm is null then
    return new;
  end if;

  if new.bloque = 'halterofilia' then
    return new;
  end if;

  if exists (
    select 1 from public.exercises x
    where x.id = new.exercise_id and x.tipo_ejercicio = 'halterofilia'
  ) then
    return new;
  end if;

  raise exception 'El porcentaje del RM solo se puede asignar a ejercicios de halterofilia.' using errcode = 'P0001';
end;
$$;

drop trigger if exists routine_exercises_validar_porcentaje on public.routine_exercises;
create trigger routine_exercises_validar_porcentaje
  before insert or update of porcentaje_rm, bloque, exercise_id on public.routine_exercises
  for each row execute function public.validar_porcentaje_rm();

-- 3) Desactivar el híbrido: los ejercicios de tipo halterofilia conservan su % y su RM
create or replace function public.reiniciar_bloques_sin_hibrido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.routine_exercises re
  set bloque = 'musculacion',
      porcentaje_rm = case when x.tipo_ejercicio = 'halterofilia' then re.porcentaje_rm end,
      rm_referencia_kg = case when x.tipo_ejercicio = 'halterofilia' then re.rm_referencia_kg end
  from public.exercises x
  where x.id = re.exercise_id
    and re.bloque <> 'musculacion'
    and re.day_id in (select d.id from public.routine_days d where d.routine_id = new.id);
  return new;
end;
$$;
