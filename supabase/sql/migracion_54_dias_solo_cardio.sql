-- =====================================================================
-- Migración 54 — Terminar días que solo tienen cardio
--
-- Qué hace:
--   1) Agrega routine_day_completions.bloques_cardio (0 por defecto).
--   2) Reemplaza la regla «al menos 1 ejercicio completo o finalizado» por
--      «al menos 1 ejercicio completo, finalizado o 1 bloque de cardio».
--
-- ATENCIÓN: usa DROP CONSTRAINT sobre esa regla (se vuelve a crear enseguida, más
-- amplia). No borra tablas, columnas ni filas. Se puede repetir.
-- Requiere: migración 14. Orden: aplicar PRIMERO este SQL y después subir el código.
-- =====================================================================

alter table public.routine_day_completions
  add column if not exists bloques_cardio smallint not null default 0;

alter table public.routine_day_completions
  drop constraint if exists routine_day_completions_bloques_cardio_check;
alter table public.routine_day_completions
  add constraint routine_day_completions_bloques_cardio_check check (bloques_cardio >= 0);

do $$
declare
  v_regla text;
begin
  -- La regla original no tiene nombre propio: se busca por las columnas que usa
  for v_regla in
    select c.conname
      from pg_catalog.pg_constraint c
     where c.conrelid = 'public.routine_day_completions'::regclass
       and c.contype = 'c'
       and pg_catalog.pg_get_constraintdef(c.oid) like '%ejercicios_completos + ejercicios_finalizados%'
  loop
    execute format('alter table public.routine_day_completions drop constraint %I', v_regla);
  end loop;
end;
$$;

alter table public.routine_day_completions
  add constraint routine_day_completions_algo_hecho
  check (ejercicios_completos + ejercicios_finalizados + bloques_cardio >= 1);

comment on column public.routine_day_completions.bloques_cardio is
  'Bloques de cardio del día cuando el día no tiene ejercicios (día propio de cardio).';
