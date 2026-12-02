-- =====================================================================
-- Migración 46 — Ejercicios isométricos (series y TIEMPO, sin repeticiones)
--
-- Problema que resuelve: un ejercicio isométrico (plancha, sentadilla isométrica, colgarse de la barra...)
-- no se mide en repeticiones sino en segundos. Hasta ahora el editor de rutinas y la pantalla de
-- entrenamiento le pedían repeticiones, RPE y rangos, que no tienen sentido.
--
-- Qué hace:
--   1) exercises.es_isometrico (por defecto false): el entrenador marca el ejercicio en la biblioteca.
--      Es independiente del tipo (una sentadilla isométrica puede ser «fuerza» y a la vez isométrica).
--      Un isométrico NUNCA estima 1RM: el trigger fuerza calcula_1rm = false. Una vez que el ejercicio
--      está en una rutina o tiene series registradas, ya no se puede cambiar si es isométrico.
--   2) routine_exercises.tiempo_seg y routine_logs.tiempo_seg (1–3600 s, null = no aplica).
--      El peso (opcional) del isométrico usa las columnas de siempre (peso_sugerido_kg / peso_kg).
--   3) Nueva progresión 'carga' (solo isométricos): series y tiempo fijos; cuando el atleta completa el
--      tiempo en todas las series, la app sugiere subir el peso (incremento_kg). Los isométricos admiten
--      'carga' o 'ninguna'. Se amplía el CHECK de progresion_tipo y set_progresion.
--   4) Triggers que imponen las reglas en la base (una sola fuente de verdad):
--        - routine_exercises: si el ejercicio es isométrico exige tiempo_seg (al INSERT sin tiempo se usa
--          30 s por defecto), limpia reps_min/reps_max/rpe_objetivo/pide_rpe/porcentaje_rm/rm_referencia_kg/
--          pausa_estiramiento, y solo admite progresión 'carga' o 'ninguna'. Si NO es isométrico, rechaza
--          tiempo_seg y la progresión 'carga'. Reemplazar un ejercicio por otro de distinta naturaleza
--          (isométrico <-> no isométrico) se rechaza con un mensaje claro.
--        - routine_logs: la serie de un isométrico exige tiempo_seg y se guarda con repeticiones = 1 y sin
--          RPE (así las vistas, la progresión y el «última vez» que ya existen siguen funcionando); la de
--          un ejercicio normal rechaza tiempo_seg.
--   5) Se amplían las funciones que copian o fotografían la rutina (invariantes 13, 17, 24, 28 y 29):
--      duplicate_routine, duplicate_routine_day, copiar_opcion_a_en_b, foto_rutina (todas base: migración 43),
--      crear_rutina_guiada (base: 44) y set_progresion (base: 11) incluyen tiempo_seg / la progresión 'carga'.
--
-- Sin cambios (a propósito):
--   * v_athlete_prs y v_best_reps_by_weight: un isométrico aparece con «× 1 repetición». Mostrar su MEJOR
--     TIEMPO en Récords queda como paso siguiente (se resuelve en la app, sin cambiar las vistas).
--   * limitar_series_por_ejercicio: el tope sigue siendo routine_exercises.series.
--
-- Requiere: migraciones 04, 11, 12, 15, 22, 35, 38, 43 y 44.
-- Sentencias destructivas: SOLO `drop constraint` del CHECK de progresion_tipo (se vuelve a crear en el
-- mismo script con 'carga' añadido; no se borran datos) y `drop trigger if exists` de los triggers de esta
-- migración (para poder repetirla). No hay delete ni drop de tablas/columnas.
-- Orden: aplicar PRIMERO este SQL y después subir el código. Ejecutar UNA vez (se puede repetir sin daño).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Biblioteca: ¿el ejercicio es isométrico?
-- ---------------------------------------------------------------------
alter table public.exercises
  add column if not exists es_isometrico boolean not null default false;

comment on column public.exercises.es_isometrico is
  'true = se mide en segundos (series x tiempo, con peso opcional), no en repeticiones. Nunca estima 1RM.';

create or replace function public.validar_ejercicio_isometrico()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Un isométrico no tiene 1RM estimable: se guarda solo su récord.
  if new.es_isometrico then
    new.calcula_1rm := false;
  end if;

  -- Cambiar la naturaleza de un ejercicio que ya se usa dejaría rutinas y series incoherentes.
  if tg_op = 'UPDATE' and new.es_isometrico is distinct from old.es_isometrico then
    if exists (select 1 from public.routine_exercises where exercise_id = new.id)
       or exists (select 1 from public.routine_logs where exercise_id = new.id) then
      raise exception 'Este ejercicio ya está en rutinas o tiene series registradas: no se puede cambiar si es isométrico. Crea uno nuevo.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.validar_ejercicio_isometrico() from public, anon, authenticated;

drop trigger if exists exercises_validar_isometrico on public.exercises;
create trigger exercises_validar_isometrico
  before insert or update on public.exercises
  for each row execute function public.validar_ejercicio_isometrico();

-- ---------------------------------------------------------------------
-- 2) Tiempo por serie (prescrito y registrado)
-- ---------------------------------------------------------------------
alter table public.routine_exercises
  add column if not exists tiempo_seg smallint check (tiempo_seg between 1 and 3600);

alter table public.routine_logs
  add column if not exists tiempo_seg smallint check (tiempo_seg between 1 and 3600);

comment on column public.routine_exercises.tiempo_seg is
  'Segundos por serie en un ejercicio isométrico (null en los demás).';
comment on column public.routine_logs.tiempo_seg is
  'Segundos sostenidos en la serie de un ejercicio isométrico (null en los demás; ahí repeticiones = 1).';

-- ---------------------------------------------------------------------
-- 3) Progresión 'carga' (solo isométricos): ampliar el CHECK de progresion_tipo
-- ---------------------------------------------------------------------
alter table public.routine_exercises drop constraint if exists routine_exercises_progresion_tipo_check;
alter table public.routine_exercises
  add constraint routine_exercises_progresion_tipo_check
  check (progresion_tipo in ('ninguna', 'doble', 'escalera', 'carga'));

-- ---------------------------------------------------------------------
-- 4a) routine_exercises: coherencia entre el ejercicio y lo que se prescribe
--     (se llama «isometrico» para ejecutarse ANTES de validar_porcentaje y versionar, por orden alfabético)
-- ---------------------------------------------------------------------
create or replace function public.validar_isometrico_fila()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_iso       boolean;
  v_iso_antes boolean;
begin
  select e.es_isometrico into v_iso from public.exercises e where e.id = new.exercise_id;
  if not found then
    return new; -- la clave foránea avisará
  end if;

  if tg_op = 'UPDATE' and old.exercise_id is distinct from new.exercise_id then
    select e.es_isometrico into v_iso_antes from public.exercises e where e.id = old.exercise_id;
    if v_iso_antes is distinct from v_iso then
      raise exception 'No se puede reemplazar un ejercicio isométrico por uno que no lo es (ni al revés): quita este y agrega el nuevo.'
        using errcode = 'P0001';
    end if;
  end if;

  if v_iso then
    if new.tiempo_seg is null then
      if tg_op = 'INSERT' then
        new.tiempo_seg := 30; -- valor de partida razonable; el entrenador lo ajusta en el editor
      else
        raise exception 'El ejercicio isométrico necesita el tiempo por serie (en segundos).' using errcode = 'P0001';
      end if;
    end if;
    if new.progresion_tipo not in ('ninguna', 'carga') then
      raise exception 'Un ejercicio isométrico solo admite progresión por peso o ninguna.' using errcode = 'P0001';
    end if;
    -- Lo propio de las repeticiones no aplica.
    new.reps_min           := null;
    new.reps_max           := null;
    new.rpe_objetivo       := null;
    new.pide_rpe           := false;
    new.porcentaje_rm      := null;
    new.rm_referencia_kg   := null;
    new.pausa_estiramiento := false;
  else
    if new.tiempo_seg is not null then
      raise exception 'El tiempo por serie solo aplica a ejercicios isométricos.' using errcode = 'P0001';
    end if;
    if new.progresion_tipo = 'carga' then
      raise exception 'La progresión por peso solo aplica a ejercicios isométricos.' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.validar_isometrico_fila() from public, anon, authenticated;

drop trigger if exists routine_exercises_isometrico on public.routine_exercises;
create trigger routine_exercises_isometrico
  before insert or update on public.routine_exercises
  for each row execute function public.validar_isometrico_fila();

-- ---------------------------------------------------------------------
-- 4b) routine_logs: la serie de un isométrico se guarda con tiempo (repeticiones = 1, sin RPE)
-- ---------------------------------------------------------------------
create or replace function public.validar_serie_isometrica()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_iso boolean;
begin
  select e.es_isometrico into v_iso from public.exercises e where e.id = new.exercise_id;

  if coalesce(v_iso, false) then
    if new.tiempo_seg is null then
      raise exception 'Anota el tiempo de la serie (en segundos).' using errcode = 'P0001';
    end if;
    new.repeticiones := 1; -- una sostenida = 1 repetición, para no romper vistas ni progresión
    new.rpe          := null;
  elsif new.tiempo_seg is not null then
    raise exception 'El tiempo solo aplica a ejercicios isométricos.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.validar_serie_isometrica() from public, anon, authenticated;

drop trigger if exists routine_logs_validar_isometrica on public.routine_logs;
create trigger routine_logs_validar_isometrica
  before insert on public.routine_logs
  for each row execute function public.validar_serie_isometrica();

-- ---------------------------------------------------------------------
-- 5a) set_progresion: misma función de la migración 11 + tipo 'carga'
--     (que el ejercicio sea isométrico lo impone el trigger de 4a al guardar)
-- ---------------------------------------------------------------------
create or replace function public.set_progresion(
  p_routine_exercise_id  uuid,
  p_tipo                 text,                 -- 'ninguna' | 'doble' | 'escalera' | 'carga'
  p_escalera             jsonb   default null, -- solo para 'escalera': [[2,1],[3,1],[4,1],[2,2],...]
  p_incremento_kg        numeric default 2.5,
  p_peso_inicial_kg      numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila    public.routine_exercises%rowtype;
  e         jsonb;
  v_sn      numeric;
  v_rn      numeric;
  v_s       integer;
  v_r       integer;
  v_prev_s  integer := 0;
  v_prev_r  integer := 0;
  v_n       integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar la progresión.' using errcode = '42501';
  end if;

  if p_tipo not in ('ninguna', 'doble', 'escalera', 'carga') then
    raise exception 'Tipo de progresión inválido.';
  end if;

  select * into v_fila from public.routine_exercises where id = p_routine_exercise_id for update;
  if not found then
    raise exception 'Ejercicio de la rutina no encontrado.';
  end if;

  if p_incremento_kg is null or p_incremento_kg <= 0 or p_incremento_kg > 20 then
    raise exception 'El incremento de peso debe ser mayor que 0 y no pasar de 20 kg.';
  end if;
  if p_peso_inicial_kg is not null and (p_peso_inicial_kg < 0 or p_peso_inicial_kg > 1000) then
    raise exception 'El peso inicial debe estar entre 0 y 1.000 kg.';
  end if;

  if p_tipo = 'doble' then
    if v_fila.reps_min is null or v_fila.reps_max is null or v_fila.reps_max <= v_fila.reps_min then
      raise exception 'Para la progresión por rango, define repeticiones mínimas y máximas distintas en el ejercicio.';
    end if;
    p_escalera := null;

  elsif p_tipo = 'escalera' then
    if p_escalera is null or jsonb_typeof(p_escalera) <> 'array' then
      raise exception 'La escalera debe ser una lista de pasos.';
    end if;
    if jsonb_array_length(p_escalera) < 2 or jsonb_array_length(p_escalera) > 40 then
      raise exception 'La escalera debe tener entre 2 y 40 pasos.';
    end if;

    for e in select value from jsonb_array_elements(p_escalera) loop
      if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 2
         or jsonb_typeof(e -> 0) <> 'number' or jsonb_typeof(e -> 1) <> 'number' then
        raise exception 'Cada paso debe ser una pareja [series, repeticiones].';
      end if;
      v_sn := (e ->> 0)::numeric;
      v_rn := (e ->> 1)::numeric;
      if v_sn <> trunc(v_sn) or v_rn <> trunc(v_rn)
         or v_sn not between 1 and 20 or v_rn not between 1 and 100 then
        raise exception 'Series: enteros de 1 a 20. Repeticiones: enteros de 1 a 100.';
      end if;
      v_s := v_sn::integer;
      v_r := v_rn::integer;
      -- Orden estricto: primero por repeticiones y, a igual repetición, por series; sin repetir pasos.
      if v_n > 0 and (v_r < v_prev_r or (v_r = v_prev_r and v_s <= v_prev_s)) then
        raise exception 'Los pasos deben ir ordenados por repeticiones y luego por series, sin repetirse.';
      end if;
      v_n := v_n + 1;
      v_prev_s := v_s;
      v_prev_r := v_r;
    end loop;

  else
    -- 'ninguna' y 'carga' (isométricos) no usan escalera ni rango de repeticiones.
    p_escalera := null;
  end if;

  update public.routine_exercises
     set progresion_tipo = p_tipo,
         escalera        = p_escalera,
         incremento_kg   = p_incremento_kg,
         peso_inicial_kg = p_peso_inicial_kg
   where id = p_routine_exercise_id;

  return p_routine_exercise_id;
end;
$$;

revoke all on function public.set_progresion(uuid, text, jsonb, numeric, numeric) from public, anon;
grant execute on function public.set_progresion(uuid, text, jsonb, numeric, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- 5b) duplicate_routine: misma función de la migración 43 + tiempo_seg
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
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento, opcion, tiempo_seg)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento, opcion, tiempo_seg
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
-- 5c) duplicate_routine_day: misma función de la migración 43 + tiempo_seg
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
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg)
  select v_nuevo, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg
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
-- 5d) copiar_opcion_a_en_b: misma función de la migración 43 + tiempo_seg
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
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg)
  select day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento, 'B', tiempo_seg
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
-- 5e) foto_rutina: misma función de la migración 43 + tiempo_seg
--     (las fotos viejas no traen la clave: la app la lee como «sin tiempo»)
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
                'pausa_estiramiento', e.pausa_estiramiento,
                'tiempo_seg',         e.tiempo_seg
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

-- ---------------------------------------------------------------------
-- 5f) crear_rutina_guiada: misma función de la migración 44 + tiempo_seg
-- ---------------------------------------------------------------------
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
