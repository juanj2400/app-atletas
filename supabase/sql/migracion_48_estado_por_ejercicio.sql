-- =====================================================================
-- MIGRACIÓN 48: estado de progresión por ejercicio (motores V2, fase 1)
--
-- Requiere: esquema inicial, 24 (routine_logs.en_descarga), 35 (con_pausa,
-- calcula_1rm) y 46 (es_isometrico, tiempo_seg).
--
-- Qué hace:
--   1) Crea user_exercise_state: una fila por atleta, ejercicio y variante
--      (con o sin pausa) con sus récords y las marcas base de los motores.
--   2) Crea cargar_records_en_estado(): lee routine_logs y guarda ahí los
--      récords. Se puede repetir: nunca baja un récord y no pisa las marcas
--      de un ejercicio que un motor ya haya avanzado.
--   3) La ejecuta una vez.
--
-- Es ADITIVA: no borra ni modifica rutinas, series ni récords (sin drop ni delete).
--
-- Equivalencias con la especificación V2:
--   working_weight -> peso_trabajo_kg     estimated_1rm -> estimado_1rm_kg
--   training_max   -> training_max_kg     stagnant_sessions -> sesiones_estancadas
--   recent_misses  -> fallos_recientes
-- =====================================================================

create table public.user_exercise_state (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  exercise_id  uuid not null references public.exercises (id) on delete cascade,
  con_pausa    boolean not null default false,

  -- Récords históricos (la fuente sigue siendo routine_logs)
  record_peso_kg     numeric(6,2)  check (record_peso_kg >= 0),   -- mayor peso (0 = peso corporal)
  record_reps        smallint      check (record_reps > 0),       -- mejores reps con ese peso
  record_tiempo_seg  smallint      check (record_tiempo_seg between 1 and 3600), -- isométricos
  record_e1rm_kg     numeric(10,2) check (record_e1rm_kg >= 0),   -- null en aislados e isométricos
  record_fecha       timestamptz,                                  -- cuándo se logró record_peso_kg

  -- Marcas que usan los motores
  peso_trabajo_kg    numeric(6,2)  check (peso_trabajo_kg >= 0),
  estimado_1rm_kg    numeric(10,2) check (estimado_1rm_kg >= 0),
  training_max_kg    numeric(10,2) check (training_max_kg >= 0),
  reps_objetivo      smallint      check (reps_objetivo > 0),

  -- Contadores de los motores
  sesiones_aplicadas      integer  not null default 0 check (sesiones_aplicadas >= 0),
  sesiones_bajo_minimo    smallint not null default 0 check (sesiones_bajo_minimo >= 0),
  sesiones_estancadas     smallint not null default 0 check (sesiones_estancadas >= 0),
  ciclos_estancados       smallint not null default 0 check (ciclos_estancados >= 0),
  reps_total_previas      integer  check (reps_total_previas >= 0),
  tonelaje_previo_kg      numeric(12,2) check (tonelaje_previo_kg >= 0),
  fallos_ultima_sesion    smallint not null default 0 check (fallos_ultima_sesion >= 0),
  fallos_recientes        smallint not null default 0 check (fallos_recientes >= 0),
  fallos_altos_previos    boolean  not null default false,
  ajuste_siguiente_pct    numeric(5,2) not null default 0 check (ajuste_siguiente_pct between -50 and 0),

  created_at      timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),

  primary key (user_id, exercise_id, con_pausa)
);

comment on table public.user_exercise_state is
  'Estado de progresión por atleta, ejercicio y variante. Récords copiados de routine_logs y marcas de los motores V2.';

create index user_exercise_state_exercise_idx on public.user_exercise_state (exercise_id);

alter table public.user_exercise_state enable row level security;

-- Fase 1: solo lectura desde la app (no hay políticas de escritura).
create policy "user_exercise_state_select" on public.user_exercise_state
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- ---------------------------------------------------------------------
-- Carga de récords. Solo se ejecuta desde el SQL Editor.
-- ---------------------------------------------------------------------
create function public.cargar_records_en_estado()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_filas integer;
begin
  with series as (
    select
      rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg, rl.repeticiones,
      rl.tiempo_seg, rl.realizado_en, e.es_isometrico,
      -- Misma regla y fórmula que la vista v_athlete_prs
      case
        when e.es_isometrico or e.tipo_ejercicio = 'aislado' or not e.calcula_1rm or rl.peso_kg <= 0 then null
        when rl.repeticiones = 1 then rl.peso_kg
        else round(rl.peso_kg * (1 + rl.repeticiones / 30.0), 2)
      end as e1rm
    from public.routine_logs rl
    join public.exercises e on e.id = rl.exercise_id
  ),
  mejor_peso as (
    -- mayor peso; a igual peso, más reps (o más tiempo); a igualdad, la más antigua
    select distinct on (user_id, exercise_id, con_pausa)
      user_id, exercise_id, con_pausa, peso_kg,
      case when es_isometrico then null else repeticiones end as reps,
      case when es_isometrico then tiempo_seg end as tiempo,
      realizado_en
    from series
    order by user_id, exercise_id, con_pausa, peso_kg desc,
             case when es_isometrico then coalesce(tiempo_seg, 0) else repeticiones end desc,
             realizado_en
  ),
  mejor_e1rm as (
    select user_id, exercise_id, con_pausa, max(e1rm) as e1rm
    from series
    group by user_id, exercise_id, con_pausa
  )
  insert into public.user_exercise_state as s (
    user_id, exercise_id, con_pausa,
    record_peso_kg, record_reps, record_tiempo_seg, record_e1rm_kg, record_fecha,
    peso_trabajo_kg, estimado_1rm_kg, training_max_kg
  )
  select
    p.user_id, p.exercise_id, p.con_pausa,
    p.peso_kg, p.reps, p.tiempo, u.e1rm, p.realizado_en,
    p.peso_kg, u.e1rm, round(u.e1rm * 0.90, 2)
  from mejor_peso p
  join mejor_e1rm u using (user_id, exercise_id, con_pausa)
  on conflict (user_id, exercise_id, con_pausa) do update set
    -- El récord nunca baja, aunque el atleta haya borrado series después
    record_peso_kg = greatest(s.record_peso_kg, excluded.record_peso_kg),
    record_reps = case
      when s.record_peso_kg is null or excluded.record_peso_kg > s.record_peso_kg then excluded.record_reps
      when excluded.record_peso_kg = s.record_peso_kg then greatest(s.record_reps, excluded.record_reps)
      else s.record_reps end,
    record_tiempo_seg = case
      when s.record_peso_kg is null or excluded.record_peso_kg > s.record_peso_kg then excluded.record_tiempo_seg
      when excluded.record_peso_kg = s.record_peso_kg then greatest(s.record_tiempo_seg, excluded.record_tiempo_seg)
      else s.record_tiempo_seg end,
    record_e1rm_kg = greatest(s.record_e1rm_kg, excluded.record_e1rm_kg),
    record_fecha = case
      when s.record_peso_kg is null or excluded.record_peso_kg > s.record_peso_kg then excluded.record_fecha
      else s.record_fecha end,
    -- Las marcas solo se refrescan mientras ningún motor las haya avanzado
    peso_trabajo_kg = case when s.sesiones_aplicadas = 0
      then greatest(s.peso_trabajo_kg, excluded.peso_trabajo_kg) else s.peso_trabajo_kg end,
    estimado_1rm_kg = case when s.sesiones_aplicadas = 0
      then greatest(s.estimado_1rm_kg, excluded.estimado_1rm_kg) else s.estimado_1rm_kg end,
    training_max_kg = case when s.sesiones_aplicadas = 0
      then greatest(s.training_max_kg, excluded.training_max_kg) else s.training_max_kg end,
    actualizado_en = now();

  get diagnostics v_filas = row_count;
  return v_filas;
end;
$$;

revoke execute on function public.cargar_records_en_estado() from public, anon, authenticated;

-- Carga inicial
select public.cargar_records_en_estado() as filas_cargadas;
