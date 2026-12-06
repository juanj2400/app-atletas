-- =====================================================================
-- MIGRACIÓN 62: motor de fuerza con esquema, semana inicial y varios días por semana
--
-- Requiere la 61 (y todas las anteriores). Aplícala ANTES de subir el código: la app nueva lee las dos
-- columnas nuevas al cargar la rutina.
--
-- Qué hace, en una sola transacción:
--   1) routine_exercises.fuerza_esquema ('estandar' | 'cinco_x_cinco' | 'pesado'; null = 'estandar') y
--      routine_exercises.fuerza_semana_inicial (1 a 4; null = 1): con qué plan de 4 semanas trabaja el motor de
--      fuerza y en qué semana del ciclo empieza. Son configuración de la rutina (se copian al duplicar).
--      Las series y repeticiones de cada esquema viven en el código (src/lib/motores/fuerza.js), como hasta ahora.
--   2) set_config_fuerza(): guarda esa configuración y la aplica a TODAS las filas de fuerza del mismo ejercicio
--      y la misma opción A/B dentro de la rutina (el ejercicio en varios días comparte esquema y punto de inicio).
--      Si la configuración CAMBIA DE VERDAD (null equivale a 'estandar' y semana 1), fija motor_desde = hoy: las series
--      anteriores no cuentan para cerrar ciclos.
--      Sube `series` al máximo del esquema (4 estándar; 5 en los otros), igual que set_progresion hace con fuerza.
--      Si se llama con esquema y semana en null, solo limpia esa fila (se usa al dejar el motor de fuerza).
--   3) Vuelve a definir las funciones que copian o fotografían routine_exercises para que lleven las dos
--      columnas nuevas: duplicate_routine, duplicate_routine_day, copiar_opcion_a_en_b, foto_rutina y
--      mover_ejercicios_a_dia. Son las mismas de las migraciones 46 y 59 con las dos columnas añadidas.
--      (crear_rutina_guiada no cambia: sus filas nacen con null = esquema estándar, semana 1.)
--
-- Sentencias destructivas: ninguna `drop` ni `delete` de datos. `create or replace` de funciones existentes.
-- No borra ni cambia series, récords ni historial.
-- =====================================================================
begin;

alter table public.routine_exercises
  add column if not exists fuerza_esquema text
    check (fuerza_esquema in ('estandar', 'cinco_x_cinco', 'pesado')),
  add column if not exists fuerza_semana_inicial smallint
    check (fuerza_semana_inicial between 1 and 4);

comment on column public.routine_exercises.fuerza_esquema is
  'Plan de 4 semanas del motor de fuerza (null = estandar). Solo cuenta si progresion_tipo = fuerza.';
comment on column public.routine_exercises.fuerza_semana_inicial is
  'Semana del ciclo (1 a 4) en la que empieza el motor de fuerza al iniciar el bloque (null = 1).';

create or replace function public.set_config_fuerza(
  p_routine_exercise_id uuid,
  p_esquema             text,
  p_semana_inicial      smallint
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila    record;
  v_series  smallint;
  v_filas   integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar la progresión.' using errcode = '42501';
  end if;

  select re.id, re.exercise_id, re.opcion, re.progresion_tipo, d.routine_id
    into v_fila
    from public.routine_exercises re
    join public.routine_days d on d.id = re.day_id
   where re.id = p_routine_exercise_id
     for update of re;
  if not found then
    raise exception 'Ejercicio de la rutina no encontrado.' using errcode = 'P0001';
  end if;

  -- Sin valores: solo se limpia esta fila (el ejercicio dejó el motor de fuerza).
  if p_esquema is null and p_semana_inicial is null then
    update public.routine_exercises
       set fuerza_esquema = null, fuerza_semana_inicial = null
     where id = p_routine_exercise_id;
    return 1;
  end if;

  if v_fila.progresion_tipo <> 'fuerza' then
    raise exception 'Primero elige el motor de fuerza para este ejercicio.' using errcode = 'P0001';
  end if;
  if p_esquema is not null and p_esquema not in ('estandar', 'cinco_x_cinco', 'pesado') then
    raise exception 'El esquema de fuerza no es válido.' using errcode = 'P0001';
  end if;
  if p_semana_inicial is not null and p_semana_inicial not between 1 and 4 then
    raise exception 'La semana inicial debe estar entre 1 y 4.' using errcode = 'P0001';
  end if;

  -- Debe coincidir con SERIES_MAX_ESQUEMA de src/lib/motores/fuerza.js
  v_series := case p_esquema when 'cinco_x_cinco' then 5 when 'pesado' then 5 else 4 end;

  -- Todas las filas de fuerza de este ejercicio (misma opción) en la rutina comparten la configuración.
  update public.routine_exercises re
     set fuerza_esquema        = p_esquema,
         fuerza_semana_inicial = p_semana_inicial,
         series                = greatest(re.series, v_series),
         motor_desde           = case
           when coalesce(re.fuerza_esquema, 'estandar') is distinct from coalesce(p_esquema, 'estandar')
             or coalesce(re.fuerza_semana_inicial, 1) is distinct from coalesce(p_semana_inicial, 1)
           then (now() at time zone 'America/Bogota')::date
           else re.motor_desde end
    from public.routine_days d
   where d.id = re.day_id
     and d.routine_id = v_fila.routine_id
     and re.exercise_id = v_fila.exercise_id
     and re.opcion = v_fila.opcion
     and re.progresion_tipo = 'fuerza';
  get diagnostics v_filas = row_count;
  return v_filas;
end;
$$;

revoke all on function public.set_config_fuerza(uuid, text, smallint) from public, anon;
grant execute on function public.set_config_fuerza(uuid, text, smallint) to authenticated;

-- ---------------------------------------------------------------------
-- Funciones que copian o fotografían routine_exercises (con las dos columnas nuevas)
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
  insert into public.routine_muscle_targets (routine_id, muscle, series_semanales)
  select v_new, muscle, series_semanales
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
      (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion)
    select v_new_day, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion
    from public.routine_cardio where day_id = v_day.id;
  end loop;

  return v_new;
end;
$$;

create or replace function public.duplicate_routine_day(p_day_id uuid, p_nombre text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia    public.routine_days%rowtype;
  v_orden  integer;
  v_nombre text;
  v_nuevo  uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede duplicar días.' using errcode = '42501';
  end if;

  select * into v_dia from public.routine_days where id = p_day_id;
  if not found then
    raise exception 'Día no encontrado.';
  end if;

  -- Evita que dos duplicaciones simultáneas de la misma rutina escojan el mismo orden.
  perform pg_advisory_xact_lock(hashtext('duplicar_dia:' || v_dia.routine_id::text));

  select coalesce(max(orden), 0) + 1 into v_orden
  from public.routine_days where routine_id = v_dia.routine_id;
  if v_orden > 32767 then
    raise exception 'La rutina tiene demasiados días.';
  end if;

  v_nombre := nullif(btrim(coalesce(p_nombre, '')), '');
  if v_nombre is null then
    v_nombre := left(v_dia.nombre, 71) || ' (copia)';
  end if;
  if char_length(v_nombre) > 80 then
    raise exception 'El nombre del día no puede pasar de 80 caracteres.';
  end if;

  insert into public.routine_days (routine_id, orden, nombre, notas)
  values (v_dia.routine_id, v_orden, v_nombre, v_dia.notas)
  returning id into v_nuevo;

  insert into public.routine_exercises
    (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
     peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial)
  select v_nuevo, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial
  from public.routine_exercises where day_id = p_day_id
  order by orden, created_at, id;

  insert into public.routine_cardio
    (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion)
  select v_nuevo, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion
  from public.routine_cardio where day_id = p_day_id
  order by orden, created_at, id;

  return v_nuevo;
end;
$$;

create or replace function public.copiar_opcion_a_en_b(p_day_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia public.routine_days%rowtype;
  v_ej  integer;
  v_car integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede copiar la opción A a la B.' using errcode = '42501';
  end if;

  -- El bloqueo de la fila evita que dos copias simultáneas dupliquen la opción B.
  select * into v_dia from public.routine_days where id = p_day_id for update;
  if not found then
    raise exception 'El día ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.routines r where r.id = v_dia.routine_id and r.usa_opciones) then
    raise exception 'Activa las opciones A/B de la rutina primero.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.routine_exercises where day_id = p_day_id and opcion = 'B')
     or exists (select 1 from public.routine_cardio where day_id = p_day_id and opcion = 'B') then
    raise exception 'Este día ya tiene contenido en la opción B. Quítalo antes de copiar la opción A.' using errcode = 'P0001';
  end if;

  insert into public.routine_exercises
    (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
     peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial)
  select day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento, 'B', tiempo_seg, fuerza_esquema, fuerza_semana_inicial
  from public.routine_exercises
  where day_id = p_day_id and opcion = 'A'
  order by orden, created_at, id;
  get diagnostics v_ej = row_count;

  insert into public.routine_cardio
    (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion)
  select day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, 'B'
  from public.routine_cardio
  where day_id = p_day_id and opcion = 'A'
  order by orden, created_at, id;
  get diagnostics v_car = row_count;

  if v_ej + v_car = 0 then
    raise exception 'La opción A de este día está vacía: no hay nada que copiar.' using errcode = 'P0001';
  end if;

  return v_ej + v_car;
end;
$$;

create or replace function public.foto_rutina(p_routine_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rutina_nombre', r.nombre,
    'modo_hibrido',  r.modo_hibrido,
    'usa_opciones',  r.usa_opciones,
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
                'id',                 e.id,
                'exercise_id',        e.exercise_id,
                'nombre',             x.nombre,
                'orden',              e.orden,
                'bloque',             e.bloque,
                'opcion',             e.opcion,
                'series',             e.series,
                'reps_min',           e.reps_min,
                'reps_max',           e.reps_max,
                'rpe_objetivo',       e.rpe_objetivo,
                'pide_rpe',           e.pide_rpe,
                'descanso_seg',       e.descanso_seg,
                'peso_sugerido_kg',   e.peso_sugerido_kg,
                'notas',              e.notas,
                'progresion_tipo',    e.progresion_tipo,
                'escalera',           e.escalera,
                'incremento_kg',      e.incremento_kg,
                'peso_inicial_kg',    e.peso_inicial_kg,
                'porcentaje_rm',      e.porcentaje_rm,
                'rm_referencia_kg',   e.rm_referencia_kg,
                'pausa_estiramiento', e.pausa_estiramiento,
                'tiempo_seg',         e.tiempo_seg,
                'fuerza_esquema',     e.fuerza_esquema,
                'fuerza_semana_inicial', e.fuerza_semana_inicial
              ) order by e.orden, e.created_at, e.id
            )
            from public.routine_exercises e
            join public.exercises x on x.id = e.exercise_id
            where e.day_id = d.id
          ), '[]'::jsonb),
          'cardio', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id',              c.id,
                'orden',           c.orden,
                'opcion',          c.opcion,
                'modalidad',       c.modalidad,
                'nombre',          c.nombre,
                'minutos',         c.minutos,
                'fc_min',          c.fc_min,
                'fc_max',          c.fc_max,
                'inclinacion_pct', c.inclinacion_pct,
                'velocidad_kmh',   c.velocidad_kmh,
                'notas',           c.notas
              ) order by c.orden, c.created_at, c.id
            )
            from public.routine_cardio c
            where c.day_id = d.id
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

create or replace function public.mover_ejercicios_a_dia(
  p_ids         uuid[],
  p_day_destino uuid,
  p_copiar      boolean default false
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_origen   uuid;
  v_routine  uuid;
  v_dest_rut uuid;
  v_base     integer;
  v_n        integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede mover o copiar ejercicios.' using errcode = '42501';
  end if;

  if p_ids is null or coalesce(cardinality(p_ids), 0) = 0 then
    raise exception 'Elige al menos un ejercicio.' using errcode = 'P0001';
  end if;
  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'La lista de ejercicios trae repetidos. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  -- Todos deben existir y ser del mismo día.
  select (array_agg(day_id))[1], count(distinct day_id)::integer, count(*)::integer
    into v_origen, v_n, v_base
    from public.routine_exercises
   where id = any(p_ids);
  if v_base <> cardinality(p_ids) then
    raise exception 'Algún ejercicio ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;
  if v_n <> 1 then
    raise exception 'Los ejercicios deben ser del mismo día.' using errcode = 'P0001';
  end if;

  select routine_id into v_routine from public.routine_days where id = v_origen;
  select routine_id into v_dest_rut from public.routine_days where id = p_day_destino;
  if v_dest_rut is null then
    raise exception 'El día de destino ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;
  if p_day_destino = v_origen then
    raise exception 'Elige un día distinto al de origen.' using errcode = 'P0001';
  end if;
  if v_dest_rut <> v_routine then
    raise exception 'Solo se puede mover o copiar a otro día de la misma rutina.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('ordenar_rutina:' || v_routine::text));

  select coalesce(max(orden), 0) into v_base from public.routine_exercises where day_id = p_day_destino;
  if v_base + cardinality(p_ids) > 32767 then
    raise exception 'El día de destino tiene demasiados ejercicios.' using errcode = 'P0001';
  end if;

  if p_copiar then
    insert into public.routine_exercises
      (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
       peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
       porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial)
    select p_day_destino, o.exercise_id, v_base + o.k, o.series, o.reps_min, o.reps_max, o.rpe_objetivo, o.pide_rpe, o.descanso_seg,
           o.peso_sugerido_kg, o.notas, o.progresion_tipo, o.escalera, o.incremento_kg, o.peso_inicial_kg, o.bloque,
           o.porcentaje_rm, o.rm_referencia_kg, o.pausa_estiramiento, o.opcion, o.tiempo_seg, o.fuerza_esquema, o.fuerza_semana_inicial
      from (
        select re.*, row_number() over (order by re.orden, re.created_at, re.id) as k
          from public.routine_exercises re
         where re.id = any(p_ids)
      ) o
     order by o.k;
    get diagnostics v_n = row_count;
  else
    update public.routine_exercises re
       set day_id = p_day_destino,
           orden  = v_base + o.k
      from (
        select id, row_number() over (order by orden, created_at, id) as k
          from public.routine_exercises
         where id = any(p_ids)
      ) o
     where re.id = o.id;
    get diagnostics v_n = row_count;
  end if;

  return v_n;
end;
$$;

commit;
