-- =====================================================================
-- Migración 43 — Opciones A y B en las rutinas (p. ej. A = gimnasio, B = casa)
--
-- Qué hace:
--   1) routines: `usa_opciones` (interruptor, por defecto false) y nombres opcionales de cada opción
--      (`opcion_a_nombre`, `opcion_b_nombre`; si van vacíos la app muestra «Opción A» y «Opción B»).
--   2) routine_exercises y routine_cardio: columna `opcion` ('A' | 'B', por defecto 'A').
--      TODO lo que existe hoy queda en la opción A: nada cambia para las rutinas actuales.
--      La opción es una VARIANTE del mismo día (no un día nuevo): por eso el contador semanal,
--      `routine_day_completions` y el trigger `bloquear_dia_realizado` siguen igual (hacer A o B
--      completa el día).
--   3) routine_day_completions.opcion (nullable): qué opción hizo el atleta al terminar el día.
--      Las filas anteriores quedan en null (= se hizo antes de existir las opciones).
--   4) Reglas en la base:
--        - La opción B solo existe si la rutina tiene `usa_opciones = true` (trigger en ambas tablas).
--        - No se puede desactivar `usa_opciones` mientras haya ejercicios o cardio en la opción B.
--   5) RPC `copiar_opcion_a_en_b(p_day_id)` (solo admin): copia la opción A de un día a la B
--      (ejercicios con toda su configuración y cardio) para que luego se reemplacen uno a uno.
--   6) RPC `quitar_opcion_b_rutina(p_routine_id)` (solo admin): borra TODA la opción B de una rutina,
--      para poder desactivar las opciones. Es destructiva SOLO al usarla (la app pide confirmación).
--   7) Se amplían las funciones que copian o fotografían la rutina (invariantes 13, 17, 24 y 25):
--      `duplicate_routine` (base: migración 36), `duplicate_routine_day` (base: 36) y
--      `foto_rutina` (base: 36) incluyen ahora `opcion`, `usa_opciones` y los nombres de opción.
--
-- Sin cambios (a propósito):
--   * `reemplazar_ejercicio_rutina` solo cambia `exercise_id`: la fila conserva su opción.
--   * Récords y «última vez» van por `exercise_id`: no distinguen opción.
--   * `bloquear_dia_realizado`: una vez terminado el día (con A o B) se bloquean las series de ambas.
--
-- Requiere: migraciones 04, 14, 22, 33, 35 y 36.
-- Sin sentencias destructivas al aplicarla (no hay drop ni delete en el script; solo `create or replace`
-- y columnas nuevas con valor por defecto). Las dos RPC de 5) y 6) copian/borran datos únicamente cuando
-- se las llama desde la app.
-- Orden: aplicar PRIMERO este SQL y después subir el código. Ejecutar UNA vez (se puede repetir sin daño).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Rutina: interruptor y nombres de las opciones
-- ---------------------------------------------------------------------
alter table public.routines
  add column if not exists usa_opciones boolean not null default false,
  add column if not exists opcion_a_nombre text
    check (opcion_a_nombre is null or char_length(btrim(opcion_a_nombre)) between 1 and 30),
  add column if not exists opcion_b_nombre text
    check (opcion_b_nombre is null or char_length(btrim(opcion_b_nombre)) between 1 and 30);

comment on column public.routines.usa_opciones is
  'true = los días pueden tener opción A y opción B (el atleta elige cuál trabajar). false = rutina de siempre.';
comment on column public.routines.opcion_a_nombre is
  'Nombre corto opcional de la opción A (p. ej. «Gimnasio»). Null = «Opción A».';
comment on column public.routines.opcion_b_nombre is
  'Nombre corto opcional de la opción B (p. ej. «Casa»). Null = «Opción B».';

-- ---------------------------------------------------------------------
-- 2) Opción de cada ejercicio y de cada bloque de cardio
-- ---------------------------------------------------------------------
alter table public.routine_exercises
  add column if not exists opcion text not null default 'A' check (opcion in ('A', 'B'));

alter table public.routine_cardio
  add column if not exists opcion text not null default 'A' check (opcion in ('A', 'B'));

comment on column public.routine_exercises.opcion is
  'Variante del día a la que pertenece: A (por defecto) o B. B solo existe si routines.usa_opciones.';
comment on column public.routine_cardio.opcion is
  'Variante del día a la que pertenece: A (por defecto) o B. B solo existe si routines.usa_opciones.';

-- ---------------------------------------------------------------------
-- 3) Opción que el atleta hizo al terminar el día
-- ---------------------------------------------------------------------
alter table public.routine_day_completions
  add column if not exists opcion text check (opcion is null or opcion in ('A', 'B'));

comment on column public.routine_day_completions.opcion is
  'Opción (A/B) con la que terminó el día. Null = día terminado antes de existir las opciones o rutina sin opciones.';

-- ---------------------------------------------------------------------
-- 4a) La opción B solo existe si la rutina tiene las opciones activadas
-- ---------------------------------------------------------------------
create or replace function public.validar_opcion_b()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.opcion = 'B' and not exists (
    select 1
    from public.routine_days d
    join public.routines r on r.id = d.routine_id
    where d.id = new.day_id and r.usa_opciones
  ) then
    raise exception 'Activa las opciones A/B de la rutina para usar la opción B.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.validar_opcion_b() from public, anon, authenticated;

create or replace trigger routine_exercises_validar_opcion
  before insert or update of opcion, day_id on public.routine_exercises
  for each row execute function public.validar_opcion_b();

create or replace trigger routine_cardio_validar_opcion
  before insert or update of opcion, day_id on public.routine_cardio
  for each row execute function public.validar_opcion_b();

-- ---------------------------------------------------------------------
-- 4b) No se desactivan las opciones mientras exista contenido en la B
--     (la app ofrece «Quitar la opción B» con la RPC de 6) para poder hacerlo)
-- ---------------------------------------------------------------------
create or replace function public.bloquear_quitar_opciones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.routine_exercises re
    join public.routine_days d on d.id = re.day_id
    where d.routine_id = new.id and re.opcion = 'B'
  ) or exists (
    select 1
    from public.routine_cardio c
    join public.routine_days d on d.id = c.day_id
    where d.routine_id = new.id and c.opcion = 'B'
  ) then
    raise exception 'La rutina todavía tiene ejercicios o cardio en la opción B. Quita primero la opción B para desactivar las opciones.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.bloquear_quitar_opciones() from public, anon, authenticated;

create or replace trigger routines_bloquear_quitar_opciones
  before update of usa_opciones on public.routines
  for each row
  when (old.usa_opciones and not new.usa_opciones)
  execute function public.bloquear_quitar_opciones();

-- ---------------------------------------------------------------------
-- 5) copiar_opcion_a_en_b: copia la opción A de un día a la B (solo admin)
--    Copia la configuración completa de cada ejercicio (es el mismo atleta, igual que
--    duplicate_routine_day) y el cardio. Si luego se reemplaza un ejercicio de la B con
--    reemplazar_ejercicio_rutina, ese ejercicio reinicia sus cargas (comportamiento de la migración 38).
--    Devuelve cuántas filas se copiaron (ejercicios + bloques de cardio).
-- ---------------------------------------------------------------------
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
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion)
  select day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento, 'B'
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

revoke all on function public.copiar_opcion_a_en_b(uuid) from public, anon;
grant execute on function public.copiar_opcion_a_en_b(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6) quitar_opcion_b_rutina: borra toda la opción B de la rutina (solo admin)
--    Las series y cierres que el atleta hizo con esas filas quedan sin enlace a la rutina, igual
--    que al quitar un ejercicio (conservan su ejercicio, por eso récords e historial siguen).
--    Devuelve cuántas filas se borraron (ejercicios + bloques de cardio).
-- ---------------------------------------------------------------------
create or replace function public.quitar_opcion_b_rutina(p_routine_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ej  integer;
  v_car integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede quitar la opción B.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.routines where id = p_routine_id) then
    raise exception 'La rutina ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  delete from public.routine_exercises re
  using public.routine_days d
  where d.id = re.day_id and d.routine_id = p_routine_id and re.opcion = 'B';
  get diagnostics v_ej = row_count;

  delete from public.routine_cardio c
  using public.routine_days d
  where d.id = c.day_id and d.routine_id = p_routine_id and c.opcion = 'B';
  get diagnostics v_car = row_count;

  return v_ej + v_car;
end;
$$;

revoke all on function public.quitar_opcion_b_rutina(uuid) from public, anon;
grant execute on function public.quitar_opcion_b_rutina(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 7a) duplicate_routine: misma función de la migración 36 + opciones A/B
--     (copia usa_opciones, los nombres de opción y la `opcion` de cada ejercicio y de cada cardio;
--      la rutina se inserta primero con usa_opciones para que el trigger acepte las filas B)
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
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento, opcion)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento, opcion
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

revoke all on function public.duplicate_routine(uuid, uuid) from public, anon;
grant execute on function public.duplicate_routine(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 7b) duplicate_routine_day: misma función de la migración 36 + opción de cada fila
--     (el día copiado conserva ambas opciones)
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
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion)
  select v_nuevo, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion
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

revoke all on function public.duplicate_routine_day(uuid, text) from public, anon;
grant execute on function public.duplicate_routine_day(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 7c) foto_rutina: misma función de la migración 36 + usa_opciones y `opcion` de cada fila
--     (las fotos viejas no traen estas claves: la app las lee como opción A)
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

revoke all on function public.foto_rutina(uuid) from public, anon;
grant execute on function public.foto_rutina(uuid) to authenticated;
