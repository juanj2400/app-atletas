-- =====================================================================
-- Migración 79 — Rango completo de series por grupo muscular
--
-- Hasta ahora cada objetivo guardaba UN número (series_semanales). Cuando el asistente trabajaba con
-- un rango (p. ej. 10–14), se guardaba el punto medio y se perdía el rango.
--
-- Qué hace:
--   1) routine_muscle_targets.series_max (smallint, NULL permitido, >= series_semanales, <= 100).
--      series_semanales pasa a ser el MÍNIMO del rango; series_max el tope. NULL = número exacto
--      (todas las filas anteriores quedan igual, sin tocar datos).
--   2) set_routine_muscle_targets acepta "series_max" opcional en cada objetivo.
--   3) duplicate_routine (base: migración 65) copia series_max.
--   4) crear_rutina_guiada (base: migración 72) lee "series_max" opcional de objetivos_volumen.
--
-- RLS: sin cambios (solo admin lee; nadie escribe directo). No se tocan permisos de la tabla.
-- AVISO: set_routine_muscle_targets contiene un `delete` interno («Potential issue detected» esperable).
-- Aplicar PRIMERO este SQL y después subir el código. Ejecutar UNA vez.
-- =====================================================================

begin;

alter table public.routine_muscle_targets
  add column if not exists series_max smallint;

alter table public.routine_muscle_targets
  add constraint routine_muscle_targets_series_max_check
  check (series_max is null or (series_max >= series_semanales and series_max <= 100));

comment on column public.routine_muscle_targets.series_max is
  'Tope del rango de series semanales (series_semanales es el mínimo). NULL = número exacto.';

create or replace function public.set_routine_muscle_targets(p_routine_id uuid, p_objetivos jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item   jsonb;
  v_muscle text;
  v_series numeric;
  v_max    numeric;
  v_vistos text[] := '{}';
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede definir objetivos de volumen.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.routines where id = p_routine_id) then
    raise exception 'Rutina no encontrada.';
  end if;

  if p_objetivos is null or jsonb_typeof(p_objetivos) <> 'array' then
    raise exception 'Los objetivos deben enviarse como una lista.';
  end if;

  -- Se valida TODO antes de borrar nada.
  for v_item in select e.value from jsonb_array_elements(p_objetivos) e loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Objetivo de volumen inválido.';
    end if;

    v_max := null;
    v_muscle := v_item ->> 'muscle';
    if v_muscle is null or not exists (select 1 from public.muscle_groups where codigo = v_muscle) then
      raise exception 'Grupo muscular no válido.';
    end if;
    if v_muscle = any (v_vistos) then
      raise exception 'Un grupo muscular está repetido.';
    end if;
    v_vistos := v_vistos || v_muscle;

    if jsonb_typeof(v_item -> 'series_semanales') is distinct from 'number' then
      raise exception 'Las series semanales deben ser un número.';
    end if;
    v_series := (v_item ->> 'series_semanales')::numeric;
    if v_series <> trunc(v_series) or v_series < 1 or v_series > 100 then
      raise exception 'Las series semanales deben ser un entero entre 1 y 100.';
    end if;

    -- Tope superior opcional del rango (series_max). Ausente o null = número exacto.
    if v_item ? 'series_max' and jsonb_typeof(v_item -> 'series_max') <> 'null' then
      if jsonb_typeof(v_item -> 'series_max') <> 'number' then
        raise exception 'El tope del rango de series debe ser un número.';
      end if;
      v_max := (v_item ->> 'series_max')::numeric;
      if v_max <> trunc(v_max) or v_max < v_series or v_max > 100 then
        raise exception 'El tope del rango debe ser un entero entre el mínimo y 100.';
      end if;
    end if;
  end loop;

  delete from public.routine_muscle_targets where routine_id = p_routine_id;

  insert into public.routine_muscle_targets (routine_id, muscle, series_semanales, series_max)
  select p_routine_id, e.value ->> 'muscle', (e.value ->> 'series_semanales')::smallint,
         case when jsonb_typeof(e.value -> 'series_max') = 'number'
              then (e.value ->> 'series_max')::smallint end
  from jsonb_array_elements(p_objetivos) e;

  return p_routine_id;
end;
$$;

revoke all on function public.set_routine_muscle_targets(uuid, jsonb) from public, anon;
grant execute on function public.set_routine_muscle_targets(uuid, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.duplicate_routine(p_routine_id uuid, p_target_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  insert into public.routines
    (user_id, nombre, objetivo, notas, estado, origen, creado_por, modo_hibrido,
     usa_opciones, opcion_a_nombre, opcion_b_nombre)
  select p_target_user, nombre, objetivo, notas, 'borrador', 'manual', (select auth.uid()), modo_hibrido,
         usa_opciones, opcion_a_nombre, opcion_b_nombre
  from public.routines where id = p_routine_id
  returning id into v_new;

  if v_new is null then
    raise exception 'Rutina no encontrada.';
  end if;

  -- Objetivos de volumen por grupo muscular (planificación de la rutina).
  insert into public.routine_muscle_targets (routine_id, muscle, series_semanales, series_max)
  select v_new, muscle, series_semanales, series_max
  from public.routine_muscle_targets where routine_id = p_routine_id;

  for v_day in
    select * from public.routine_days where routine_id = p_routine_id order by orden
  loop
    insert into public.routine_days (routine_id, orden, nombre, notas)
    values (v_new, v_day.orden, v_day.nombre, v_day.notas)
    returning id into v_new_day;

    -- Se copia la CONFIGURACIÓN de la progresión y el porcentaje del RM, pero NO el peso
    -- inicial ni el RM de referencia (datos propios de cada atleta).
    insert into public.routine_exercises
      (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial
    from public.routine_exercises where day_id = v_day.id;

    -- Cardio del día (se copia la prescripción completa; las calorías se estiman con los datos de cada atleta).
    insert into public.routine_cardio
      (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion)
    select v_new_day, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion
    from public.routine_cardio where day_id = v_day.id;
  end loop;

  return v_new;
end;
$function$;

create or replace function public.crear_rutina_guiada(p_user uuid, p_rutina jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rutina uuid;
  v_dia    uuid;
  v_d      jsonb;
  v_e      jsonb;
  v_c      jsonb;
  v_t      jsonb;
  v_orden_d integer := 0;
  v_orden   integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede crear rutinas.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_user and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  if p_rutina is null or jsonb_typeof(p_rutina) <> 'object' then
    raise exception 'La rutina del asistente llegó vacía o con formato inválido.';
  end if;

  if coalesce(btrim(p_rutina ->> 'nombre'), '') = '' then
    raise exception 'La rutina necesita un nombre.';
  end if;

  if jsonb_typeof(p_rutina -> 'dias') is distinct from 'array' or jsonb_array_length(p_rutina -> 'dias') = 0 then
    raise exception 'La rutina necesita al menos un día.';
  end if;

  insert into public.routines
    (user_id, nombre, objetivo, notas, estado, origen, creado_por, modo_hibrido,
     usa_opciones, opcion_a_nombre, opcion_b_nombre)
  values
    (p_user,
     btrim(p_rutina ->> 'nombre'),
     nullif(btrim(p_rutina ->> 'objetivo'), ''),
     nullif(btrim(p_rutina ->> 'notas'), ''),
     'borrador', 'manual', (select auth.uid()),
     coalesce((p_rutina ->> 'modo_hibrido')::boolean, false),
     coalesce((p_rutina ->> 'usa_opciones')::boolean, false),
     nullif(btrim(p_rutina ->> 'opcion_a_nombre'), ''),
     nullif(btrim(p_rutina ->> 'opcion_b_nombre'), ''))
  returning id into v_rutina;

  -- Objetivos de volumen (grupos prioritarios). Lista opcional.
  if jsonb_typeof(p_rutina -> 'objetivos_volumen') = 'array' then
    for v_t in select * from jsonb_array_elements(p_rutina -> 'objetivos_volumen') loop
      insert into public.routine_muscle_targets (routine_id, muscle, series_semanales, series_max)
      values (v_rutina, v_t ->> 'muscle', (v_t ->> 'series_semanales')::smallint,
              nullif(v_t ->> 'series_max', '')::smallint);
    end loop;
  end if;

  for v_d in select * from jsonb_array_elements(p_rutina -> 'dias') loop
    v_orden_d := v_orden_d + 1;

    insert into public.routine_days (routine_id, orden, nombre, notas)
    values (v_rutina, v_orden_d,
            coalesce(nullif(btrim(v_d ->> 'nombre'), ''), 'Día ' || v_orden_d),
            nullif(btrim(v_d ->> 'notas'), ''))
    returning id into v_dia;

    v_orden := 0;
    if jsonb_typeof(v_d -> 'ejercicios') = 'array' then
      for v_e in select * from jsonb_array_elements(v_d -> 'ejercicios') loop
        v_orden := v_orden + 1;
        insert into public.routine_exercises
          (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque, porcentaje_rm, rm_referencia_kg,
           pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial)
        values
          (v_dia, (v_e ->> 'exercise_id')::uuid, v_orden,
           coalesce((v_e ->> 'series')::smallint, 3),
           (v_e ->> 'reps_min')::smallint, (v_e ->> 'reps_max')::smallint,
           (v_e ->> 'rpe_objetivo')::numeric,
           coalesce((v_e ->> 'pide_rpe')::boolean, true),
           (v_e ->> 'descanso_seg')::integer,
           nullif(btrim(v_e ->> 'notas'), ''),
           coalesce(v_e ->> 'progresion_tipo', 'ninguna'),
           case jsonb_typeof(v_e -> 'escalera')
             when 'array' then v_e -> 'escalera'
             when 'object' then public.validar_plan_escalera(v_e -> 'escalera', v_e ->> 'progresion_tipo')
           end,
           coalesce((v_e ->> 'incremento_kg')::numeric, 2.5), -- mismo valor por defecto que la columna (migración 11)
           (v_e ->> 'peso_inicial_kg')::numeric,
           coalesce(v_e ->> 'bloque', 'musculacion'),
           (v_e ->> 'porcentaje_rm')::numeric,
           (v_e ->> 'rm_referencia_kg')::numeric,
           coalesce((v_e ->> 'pausa_estiramiento')::boolean, false),
           coalesce(v_e ->> 'opcion', 'A'),
           (v_e ->> 'tiempo_seg')::smallint,
           nullif(v_e ->> 'fuerza_esquema', ''),
           (v_e ->> 'fuerza_semana_inicial')::smallint);
      end loop;
    end if;

    v_orden := 0;
    if jsonb_typeof(v_d -> 'cardio') = 'array' then
      for v_c in select * from jsonb_array_elements(v_d -> 'cardio') loop
        v_orden := v_orden + 1;
        insert into public.routine_cardio
          (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion)
        values
          (v_dia, v_orden, v_c ->> 'modalidad', nullif(btrim(v_c ->> 'nombre'), ''),
           (v_c ->> 'minutos')::smallint, (v_c ->> 'fc_min')::smallint, (v_c ->> 'fc_max')::smallint,
           (v_c ->> 'inclinacion_pct')::numeric, (v_c ->> 'velocidad_kmh')::numeric,
           nullif(btrim(v_c ->> 'notas'), ''), coalesce(v_c ->> 'opcion', 'A'));
      end loop;
    end if;
  end loop;

  return v_rutina;
end;
$$;

revoke all on function public.crear_rutina_guiada(uuid, jsonb) from public, anon;
grant execute on function public.crear_rutina_guiada(uuid, jsonb) to authenticated;

commit;
