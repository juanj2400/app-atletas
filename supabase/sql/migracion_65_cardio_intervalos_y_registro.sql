-- =====================================================================
-- MIGRACIÓN 65 · Cardio por intervalos y registro del cardio hecho
--
--  1) routine_cardio: intervalos (segundos fuertes, segundos suaves y rondas; los tres o ninguno).
--  2) Las funciones que copian rutinas y la foto del historial incluyen esas columnas.
--  3) cardio_logs: el atleta confirma cuántos minutos hizo (0 = no lo hizo).
--
-- Requiere: 36, 43, 44 y 62/63 (definiciones vigentes de las funciones). No borra datos.
-- Aplícala ANTES de subir el código. Ejecutar UNA vez.
-- =====================================================================

alter table public.routine_cardio
  add column intervalo_trabajo_seg smallint check (intervalo_trabajo_seg between 5 and 3600),
  add column intervalo_suave_seg   smallint check (intervalo_suave_seg between 5 and 3600),
  add column intervalo_rondas      smallint check (intervalo_rondas between 1 and 100),
  add constraint routine_cardio_intervalos_completos check (
    num_nonnulls(intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas) in (0, 3));

create table public.cardio_logs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  routine_cardio_id uuid references public.routine_cardio (id) on delete set null,
  fecha             date not null,
  nombre            text not null check (char_length(btrim(nombre)) between 1 and 60),
  minutos_plan      smallint not null check (minutos_plan between 1 and 300),
  minutos_hechos    smallint not null check (minutos_hechos between 0 and 600),
  realizado_en      timestamptz not null default now(),
  unique (user_id, routine_cardio_id, fecha)
);
create index cardio_logs_usuario_idx on public.cardio_logs (user_id, fecha desc);

alter table public.cardio_logs enable row level security;
create policy "cardio_logs_select" on public.cardio_logs for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
-- El atleta solo anota cardio propio y de una rutina que puede ver.
create policy "cardio_logs_insert" on public.cardio_logs for insert to authenticated
  with check (public.is_admin() or (user_id = (select auth.uid())
    and (routine_cardio_id is null or exists (select 1 from public.routine_cardio c where c.id = routine_cardio_id))));
create policy "cardio_logs_delete" on public.cardio_logs for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- Funciones vigentes + las tres columnas de intervalos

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
      (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion)
    select v_new_day, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion
    from public.routine_cardio where day_id = v_day.id;
  end loop;

  return v_new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.duplicate_routine_day(p_day_id uuid, p_nombre text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion)
  select v_nuevo, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion
  from public.routine_cardio where day_id = p_day_id
  order by orden, created_at, id;

  return v_nuevo;
end;
$function$;

CREATE OR REPLACE FUNCTION public.copiar_opcion_a_en_b(p_day_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion)
  select day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, 'B'
  from public.routine_cardio
  where day_id = p_day_id and opcion = 'A'
  order by orden, created_at, id;
  get diagnostics v_car = row_count;

  if v_ej + v_car = 0 then
    raise exception 'La opción A de este día está vacía: no hay nada que copiar.' using errcode = 'P0001';
  end if;

  return v_ej + v_car;
end;
$function$;

CREATE OR REPLACE FUNCTION public.crear_rutina_guiada(p_user uuid, p_rutina jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      insert into public.routine_muscle_targets (routine_id, muscle, series_semanales)
      values (v_rutina, v_t ->> 'muscle', (v_t ->> 'series_semanales')::smallint);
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
           pausa_estiramiento, opcion, tiempo_seg)
        values
          (v_dia, (v_e ->> 'exercise_id')::uuid, v_orden,
           coalesce((v_e ->> 'series')::smallint, 3),
           (v_e ->> 'reps_min')::smallint, (v_e ->> 'reps_max')::smallint,
           (v_e ->> 'rpe_objetivo')::numeric,
           coalesce((v_e ->> 'pide_rpe')::boolean, true),
           (v_e ->> 'descanso_seg')::integer,
           nullif(btrim(v_e ->> 'notas'), ''),
           coalesce(v_e ->> 'progresion_tipo', 'ninguna'),
           case when jsonb_typeof(v_e -> 'escalera') = 'array' then v_e -> 'escalera' end,
           coalesce((v_e ->> 'incremento_kg')::numeric, 2.5), -- mismo valor por defecto que la columna (migración 11)
           (v_e ->> 'peso_inicial_kg')::numeric,
           coalesce(v_e ->> 'bloque', 'musculacion'),
           (v_e ->> 'porcentaje_rm')::numeric,
           (v_e ->> 'rm_referencia_kg')::numeric,
           coalesce((v_e ->> 'pausa_estiramiento')::boolean, false),
           coalesce(v_e ->> 'opcion', 'A'),
           (v_e ->> 'tiempo_seg')::smallint);
      end loop;
    end if;

    v_orden := 0;
    if jsonb_typeof(v_d -> 'cardio') = 'array' then
      for v_c in select * from jsonb_array_elements(v_d -> 'cardio') loop
        v_orden := v_orden + 1;
        insert into public.routine_cardio
          (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas, opcion)
        values
          (v_dia, v_orden, v_c ->> 'modalidad', nullif(btrim(v_c ->> 'nombre'), ''),
           (v_c ->> 'minutos')::smallint, (v_c ->> 'fc_min')::smallint, (v_c ->> 'fc_max')::smallint,
           (v_c ->> 'inclinacion_pct')::numeric, (v_c ->> 'velocidad_kmh')::numeric, (v_c ->> 'intervalo_trabajo_seg')::smallint, (v_c ->> 'intervalo_suave_seg')::smallint, (v_c ->> 'intervalo_rondas')::smallint,
           nullif(btrim(v_c ->> 'notas'), ''), coalesce(v_c ->> 'opcion', 'A'));
      end loop;
    end if;
  end loop;

  return v_rutina;
end;
$function$;

CREATE OR REPLACE FUNCTION public.foto_rutina(p_routine_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
                'intervalo_trabajo_seg', c.intervalo_trabajo_seg,
                'intervalo_suave_seg', c.intervalo_suave_seg,
                'intervalo_rondas', c.intervalo_rondas,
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
$function$;
