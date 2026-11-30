-- =====================================================================
-- Migración 36 — Trabajo cardiovascular dentro de los días de entrenamiento
--
-- Qué hace:
--   1) Tabla routine_cardio: cada día de la rutina puede tener 0 o más bloques de cardio
--      (caminadora, elíptica, bicicleta, remo, escaladora u otro), SEPARADOS de routine_exercises:
--      así no tocan series, récords, 1RM, volumen muscular, progresión ni «día realizado».
--      Cada bloque guarda: modalidad, minutos, rango de pulsaciones (fc_min / fc_max, opcional)
--      y, solo para caminadora, inclinación (%) y velocidad (km/h).
--   2) RLS igual que routine_exercises: el atleta solo ve el cardio de sus rutinas (si ve el día);
--      solo el administrador escribe.
--   3) Historial de periodos: el cardio también congela versión antes de cambiar (misma función
--      de la migración 22) y entra en foto_rutina (clave «cardio» dentro de cada día).
--   4) duplicate_routine (base: migración 35) y duplicate_routine_day (base: migración 35) copian el cardio.
--
-- Las calorías NO se guardan: se estiman en pantalla con una fórmula fija (src/lib/cardio.js)
-- con el peso, la edad y el sexo del atleta, para que siempre usen datos actuales.
--
-- Requiere: 04, 22 y 35. Sin sentencias destructivas (sin drop ni delete).
-- Aplicar PRIMERO este SQL y después subir el código. Ejecutar UNA vez.
-- =====================================================================

create table if not exists public.routine_cardio (
  id              uuid primary key default gen_random_uuid(),
  day_id          uuid not null references public.routine_days (id) on delete cascade,
  orden           smallint not null default 1,
  modalidad       text not null
                  check (modalidad in ('caminadora', 'eliptica', 'bicicleta', 'remo', 'escaladora', 'otro')),
  nombre          text check (nombre is null or char_length(btrim(nombre)) between 1 and 60),
  minutos         smallint not null check (minutos between 1 and 300),
  fc_min          smallint check (fc_min between 40 and 230),
  fc_max          smallint check (fc_max between 40 and 230),
  inclinacion_pct numeric(3,1) check (inclinacion_pct between 0 and 40),
  velocidad_kmh   numeric(3,1) check (velocidad_kmh between 1 and 25),
  notas           text check (notas is null or char_length(notas) <= 300),
  created_at      timestamptz not null default now(),
  -- Las pulsaciones van las dos o ninguna, y el máximo no puede ser menor que el mínimo.
  constraint routine_cardio_fc_par check (
    (fc_min is null and fc_max is null) or (fc_min is not null and fc_max is not null and fc_max >= fc_min)
  ),
  -- Inclinación y velocidad solo existen en la caminadora.
  constraint routine_cardio_solo_caminadora check (
    modalidad = 'caminadora' or (inclinacion_pct is null and velocidad_kmh is null)
  )
);

create index if not exists routine_cardio_day_idx on public.routine_cardio (day_id, orden);

comment on table public.routine_cardio is
  'Trabajo cardiovascular de un día de rutina (separado de routine_exercises). Las calorías se estiman en la app, no se guardan.';

alter table public.routine_cardio enable row level security;

create policy "routine_cardio_select" on public.routine_cardio
  for select to authenticated
  using (exists (
    select 1 from public.routine_days d where d.id = routine_cardio.day_id
  ));
create policy "routine_cardio_admin_write" on public.routine_cardio
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Historial de periodos: reutiliza la función de la migración 22 (solo usa old/new.day_id).
create trigger routine_cardio_versionar
  before insert or update or delete on public.routine_cardio
  for each row execute function public.versionar_antes_de_cambio_ejercicio();

-- ---------------------------------------------------------------------
-- duplicate_routine: misma función de la migración 35 + copia del cardio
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
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento
    from public.routine_exercises where day_id = v_day.id;

    -- Cardio del día (se copia la prescripción completa; las calorías se estiman con los datos de cada atleta).
    insert into public.routine_cardio
      (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas)
    select v_new_day, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas
    from public.routine_cardio where day_id = v_day.id;
  end loop;

  return v_new;
end;
$$;

revoke all on function public.duplicate_routine(uuid, uuid) from public, anon;
grant execute on function public.duplicate_routine(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- duplicate_routine_day: misma función de la migración 35 + copia del cardio
-- ---------------------------------------------------------------------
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
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento)
  select v_nuevo, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento
  from public.routine_exercises where day_id = p_day_id
  order by orden, created_at, id;

  insert into public.routine_cardio
    (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas)
  select v_nuevo, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas
  from public.routine_cardio where day_id = p_day_id
  order by orden, created_at, id;

  return v_nuevo;
end;
$$;

revoke all on function public.duplicate_routine_day(uuid, text) from public, anon;
grant execute on function public.duplicate_routine_day(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- foto_rutina: misma función de la migración 35 + cardio de cada día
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
                'id',                 e.id,
                'exercise_id',        e.exercise_id,
                'nombre',             x.nombre,
                'orden',              e.orden,
                'bloque',             e.bloque,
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
                'pausa_estiramiento', e.pausa_estiramiento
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

revoke all on function public.foto_rutina(uuid) from public, anon;
grant execute on function public.foto_rutina(uuid) to authenticated;
