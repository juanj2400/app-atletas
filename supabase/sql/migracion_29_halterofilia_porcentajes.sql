-- =====================================================================
-- Migración 29 — Halterofilia: porcentaje del RM por ejercicio (paso 44)
--
-- Qué hace:
--   1) routine_exercises.porcentaje_rm: % del RM (repetición máxima) con el que se trabaja el
--      ejercicio, solo en el bloque de halterofilia (ej. 75 = "al 75 %").
--   2) routine_exercises.rm_referencia_kg: RM de este atleta en ese ejercicio (opcional). Con él la
--      app calcula los kilos (porcentaje × RM, redondeado a 0,5 kg). Solo tiene sentido junto con
--      el porcentaje.
--   3) CHECKs: el porcentaje solo existe en el bloque de halterofilia y el RM de referencia solo
--      existe si hay porcentaje. Así no quedan porcentajes "huérfanos" en ejercicios de musculación.
--   4) reiniciar_bloques_sin_hibrido (migración 16) actualizada: al desactivar el modo híbrido los
--      ejercicios vuelven a musculación y, para cumplir el CHECK, pierden su porcentaje y su RM.
--   5) duplicate_routine (misma base que la migración 16) ahora también copia porcentaje_rm.
--      El RM de referencia NO se copia: es un dato propio de cada atleta (igual que peso_inicial_kg).
--   6) foto_rutina (migración 22) incluye los dos campos nuevos para el historial de periodos.
--      Las fotos ya guardadas no los tienen: la app los lee como "sin porcentaje", sin cambios falsos.
--
-- Requiere: migraciones 04, 11, 12, 16 y 22 (usa routine_exercises.bloque, duplicate_routine,
-- foto_rutina y reiniciar_bloques_sin_hibrido).
-- No borra datos: solo agrega columnas y reemplaza tres funciones con `create or replace`
-- (el UPDATE con WHERE dentro del trigger ya existía en la migración 16).
-- Aplicar PRIMERO este SQL y después subir el código (el editor de rutinas lee las columnas nuevas).
-- Ejecutar UNA vez (las restricciones con `add constraint` no se pueden repetir).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Columnas nuevas
--    Topes sincronizados con src/lib/porcentajeRm.js (1–150 % y RM 0–1.000 kg): sirven para
--    frenar errores de digitación, no son una norma de entrenamiento.
-- ---------------------------------------------------------------------
alter table public.routine_exercises
  add column if not exists porcentaje_rm numeric(5,2)
    check (porcentaje_rm > 0 and porcentaje_rm <= 150),
  add column if not exists rm_referencia_kg numeric(6,2)
    check (rm_referencia_kg > 0 and rm_referencia_kg <= 1000);

comment on column public.routine_exercises.porcentaje_rm is
  '% del RM (repetición máxima) del ejercicio. Solo en el bloque de halterofilia.';
comment on column public.routine_exercises.rm_referencia_kg is
  'RM de este atleta en el ejercicio (kg), para calcular los kilos del porcentaje. Requiere porcentaje_rm. No se copia con duplicate_routine.';

-- ---------------------------------------------------------------------
-- 2) Reglas de coherencia
-- ---------------------------------------------------------------------
alter table public.routine_exercises
  add constraint routine_exercises_porcentaje_solo_halterofilia
    check (porcentaje_rm is null or bloque = 'halterofilia'),
  add constraint routine_exercises_rm_requiere_porcentaje
    check (rm_referencia_kg is null or porcentaje_rm is not null);

-- ---------------------------------------------------------------------
-- 3) Al desactivar el modo híbrido, todo vuelve a musculación (sin porcentajes)
--    Misma función de la migración 16; el trigger routines_reiniciar_bloques sigue apuntando a ella.
-- ---------------------------------------------------------------------
create or replace function public.reiniciar_bloques_sin_hibrido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.routine_exercises re
  set bloque = 'musculacion',
      porcentaje_rm = null,
      rm_referencia_kg = null
  where re.bloque <> 'musculacion'
    and re.day_id in (select d.id from public.routine_days d where d.routine_id = new.id);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 4) duplicate_routine: copia también porcentaje_rm (no rm_referencia_kg)
--    Base: migración 16 (que ya copiaba pide_rpe, modo_hibrido y bloque).
-- ---------------------------------------------------------------------
create or replace function public.duplicate_routine(p_routine_id uuid, p_target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new     uuid;
  v_day     record;
  v_new_day uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede copiar rutinas.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_target_user and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  insert into public.routines (user_id, nombre, objetivo, notas, estado, origen, creado_por, modo_hibrido)
  select p_target_user, nombre, objetivo, notas, 'borrador', 'manual', (select auth.uid()), modo_hibrido
  from public.routines where id = p_routine_id
  returning id into v_new;

  if v_new is null then
    raise exception 'Rutina no encontrada.';
  end if;

  for v_day in
    select * from public.routine_days where routine_id = p_routine_id order by orden
  loop
    insert into public.routine_days (routine_id, orden, nombre, notas)
    values (v_new, v_day.orden, v_day.nombre, v_day.notas)
    returning id into v_new_day;

    -- Se copia la CONFIGURACIÓN de la progresión (tipo, escalera, incremento) y el porcentaje del RM,
    -- pero NO el peso inicial ni el RM de referencia: son datos propios de cada atleta.
    insert into public.routine_exercises
      (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm
    from public.routine_exercises where day_id = v_day.id;
  end loop;

  return v_new;
end;
$$;

revoke all on function public.duplicate_routine(uuid, uuid) from public, anon;
grant execute on function public.duplicate_routine(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5) foto_rutina: la rutina completa como JSON, ahora con porcentaje_rm y rm_referencia_kg
--    Misma función de la migración 22 (`security invoker`: respeta RLS).
-- ---------------------------------------------------------------------
create or replace function public.foto_rutina(p_routine_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rutina_nombre', r.nombre,
    'modo_hibrido',  r.modo_hibrido,
    'dias', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id',    d.id,
          'orden', d.orden,
          'nombre', d.nombre,
          'notas', d.notas,
          'ejercicios', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id',               e.id,
                'exercise_id',      e.exercise_id,
                'nombre',           x.nombre,
                'orden',            e.orden,
                'bloque',           e.bloque,
                'series',           e.series,
                'reps_min',         e.reps_min,
                'reps_max',         e.reps_max,
                'rpe_objetivo',     e.rpe_objetivo,
                'pide_rpe',         e.pide_rpe,
                'descanso_seg',     e.descanso_seg,
                'peso_sugerido_kg', e.peso_sugerido_kg,
                'notas',            e.notas,
                'progresion_tipo',  e.progresion_tipo,
                'escalera',         e.escalera,
                'incremento_kg',    e.incremento_kg,
                'peso_inicial_kg',  e.peso_inicial_kg,
                'porcentaje_rm',    e.porcentaje_rm,
                'rm_referencia_kg', e.rm_referencia_kg
              ) order by e.orden, e.created_at, e.id
            )
            from public.routine_exercises e
            join public.exercises x on x.id = e.exercise_id
            where e.day_id = d.id
          ), '[]'::jsonb)
        ) order by d.orden, d.created_at, d.id
      )
      from public.routine_days d
      where d.routine_id = r.id
    ), '[]'::jsonb)
  )
  from public.routines r
  where r.id = p_routine_id;
$$;

revoke all on function public.foto_rutina(uuid) from public, anon;
grant execute on function public.foto_rutina(uuid) to authenticated;
