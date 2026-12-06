-- =====================================================================
-- MIGRACIÓN 61: el entrenador administra los récords de un atleta
--
-- Requiere la 35, la 46 y la 52. Aplícala ANTES de subir el código.
--
-- Los récords NO se guardan: se calculan desde `routine_logs` con las vistas `v_athlete_prs` y
-- `v_best_reps_by_weight`. Para poder «borrar» y «agregar» sin destruir historial:
--   1) `routine_logs.excluir_de_records` (default false): una serie marcada se OCULTA de los récords y de la marca
--      base de los motores (`marcas_base_motor`), pero sigue en el historial, el volumen y la progresión («última
--      vez»). Solo el administrador la cambia (RPC `excluir_series_de_records` + trigger que impide al atleta tocarla).
--   2) Tabla `athlete_manual_records`: marcas que anota el entrenador (ejercicio, peso, repeticiones, fecha y nota).
--      El atleta las LEE (las ve como «anotado por tu entrenador»); solo el administrador las escribe. No son series:
--      no cuentan para volumen, progresión ni motores; sí para el récord y el ranking de 1RM. Isométricos no.
--   3) Las dos vistas incluyen las marcas manuales, excluyen las series marcadas y suman la columna `es_manual` AL FINAL
--      (misma forma que antes, solo con una columna más).
--   4) `marcas_base_motor` ignora las series excluidas (misma función de la 52 + una condición).
-- Sin sentencias destructivas: no borra ni cambia filas existentes (no hay `drop` ni `delete`).
-- Se puede ejecutar más de una vez.
-- =====================================================================

-- 1) Serie ocultada de los récords
alter table public.routine_logs
  add column if not exists excluir_de_records boolean not null default false;

comment on column public.routine_logs.excluir_de_records is
  'true = la serie no cuenta para récords ni para la marca base de los motores (sigue en historial y volumen). Solo la cambia el administrador.';

-- El atleta nunca puede marcar ni desmarcar una serie (ni al crearla ni al editarla): se ignora lo que mande.
create or replace function public.proteger_excluir_de_records()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.excluir_de_records := false;
  else
    new.excluir_de_records := old.excluir_de_records;
  end if;
  return new;
end;
$$;

revoke all on function public.proteger_excluir_de_records() from public, anon, authenticated;

drop trigger if exists routine_logs_proteger_excluir on public.routine_logs;
create trigger routine_logs_proteger_excluir
  before insert or update on public.routine_logs
  for each row execute function public.proteger_excluir_de_records();

-- Marca o desmarca varias series de una vez (todo o nada). Devuelve cuántas cambió.
create or replace function public.excluir_series_de_records(p_ids uuid[], p_excluir boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cambiadas integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede cambiar los récords de un atleta.' using errcode = '42501';
  end if;
  if p_ids is null or coalesce(array_length(p_ids, 1), 0) = 0 then
    raise exception 'Elige al menos una serie.';
  end if;
  if array_length(p_ids, 1) > 200 then
    raise exception 'Son demasiadas series de una vez (máximo 200).';
  end if;
  if p_excluir is null then
    raise exception 'Indica si quieres quitar o restaurar las series.';
  end if;

  update public.routine_logs
     set excluir_de_records = p_excluir
   where id = any (p_ids)
     and excluir_de_records is distinct from p_excluir;
  get diagnostics v_cambiadas = row_count;
  return v_cambiadas;
end;
$$;

revoke all on function public.excluir_series_de_records(uuid[], boolean) from public, anon;
grant execute on function public.excluir_series_de_records(uuid[], boolean) to authenticated;

-- 2) Marcas anotadas por el entrenador
create table if not exists public.athlete_manual_records (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  exercise_id  uuid not null references public.exercises (id) on delete restrict,
  peso_kg      numeric(6,2) not null check (peso_kg > 0 and peso_kg <= 1000),   -- 1000 kg: criterio propio
  repeticiones smallint not null check (repeticiones between 1 and 100),        -- 100: criterio propio
  fecha        date not null,                                                   -- día en que se logró (hora de Colombia)
  nota         text check (nota is null or char_length(btrim(nota)) between 3 and 300),
  creado_por   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);

comment on table public.athlete_manual_records is
  'Marcas que anota el entrenador a un atleta (no son series). El atleta las lee; solo el administrador las escribe.';

create index if not exists athlete_manual_records_user_ex_idx
  on public.athlete_manual_records (user_id, exercise_id, fecha desc);

-- Un isométrico se mide por tiempo: no se puede anotar con peso y repeticiones.
create or replace function public.validar_marca_manual()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.exercises e where e.id = new.exercise_id and e.es_isometrico) then
    raise exception 'Los ejercicios isométricos se miden por tiempo: no se pueden anotar como récord manual.';
  end if;
  new.nota := nullif(btrim(new.nota), '');
  return new;
end;
$$;

revoke all on function public.validar_marca_manual() from public, anon, authenticated;

drop trigger if exists athlete_manual_records_validar on public.athlete_manual_records;
create trigger athlete_manual_records_validar
  before insert or update on public.athlete_manual_records
  for each row execute function public.validar_marca_manual();

alter table public.athlete_manual_records enable row level security;

drop policy if exists "manual_records_lee_atleta_o_admin" on public.athlete_manual_records;
create policy "manual_records_lee_atleta_o_admin" on public.athlete_manual_records
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "manual_records_admin_escribe" on public.athlete_manual_records;
create policy "manual_records_admin_escribe" on public.athlete_manual_records
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 3) Vistas de récords: series no excluidas + marcas manuales (columna nueva `es_manual` al final)
create or replace view public.v_athlete_prs
with (security_invoker = true) as
with fuente as (
  select rl.user_id, rl.exercise_id, rl.peso_kg, rl.repeticiones, rl.rpe, rl.realizado_en, rl.con_pausa, false as es_manual
    from public.routine_logs rl
   where not rl.excluir_de_records
  union all
  select m.user_id, m.exercise_id, m.peso_kg, m.repeticiones, null::numeric(3,1),
         (m.fecha::timestamp at time zone 'America/Bogota'), false, true
    from public.athlete_manual_records m
),
calc as (
  select
    rl.user_id, rl.exercise_id, rl.peso_kg, rl.repeticiones, rl.rpe, rl.realizado_en,
    rl.con_pausa, rl.es_manual,
    e.tipo_ejercicio,
    (e.tipo_ejercicio <> 'aislado' and e.calcula_1rm) as aplica_1rm,
    case when e.tipo_ejercicio = 'aislado' or not e.calcula_1rm then null   -- sin estimación
         when rl.repeticiones = 1 then rl.peso_kg
         else round(rl.peso_kg * (1 + rl.repeticiones / 30.0), 1)
    end as e1rm_kg
  from fuente rl
  join public.exercises e on e.id = rl.exercise_id
  where rl.peso_kg > 0
),
ranked as (
  select calc.*,
         row_number() over (
           -- la variante con pausa y la normal compiten por separado
           partition by user_id, exercise_id, con_pausa
           -- con 1RM: mayor 1RM; sin 1RM: mayor peso y luego más repeticiones.
           -- En ambos, a igualdad gana la serie más antigua.
           order by case when aplica_1rm then e1rm_kg else peso_kg end desc,
                    case when aplica_1rm then 0 else repeticiones end desc,
                    realizado_en asc
         ) as rn
  from calc
)
select
  r.user_id, r.exercise_id,
  e.nombre as ejercicio, e.grupo_muscular,
  r.peso_kg, r.repeticiones, r.rpe, r.e1rm_kg,
  r.realizado_en as fecha_pr,
  r.tipo_ejercicio, r.aplica_1rm,
  r.con_pausa,
  r.es_manual
from ranked r
join public.exercises e on e.id = r.exercise_id
where r.rn = 1;

create or replace view public.v_best_reps_by_weight
with (security_invoker = true) as
with fuente as (
  select rl.user_id, rl.exercise_id, rl.peso_kg, rl.repeticiones, rl.rpe, rl.realizado_en, rl.con_pausa, false as es_manual
    from public.routine_logs rl
   where not rl.excluir_de_records
  union all
  select m.user_id, m.exercise_id, m.peso_kg, m.repeticiones, null::numeric(3,1),
         (m.fecha::timestamp at time zone 'America/Bogota'), false, true
    from public.athlete_manual_records m
)
select distinct on (rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg)
  rl.user_id,
  rl.exercise_id,
  rl.peso_kg,
  rl.repeticiones   as reps_max,
  rl.rpe,
  rl.realizado_en   as fecha_mejor,
  count(*) over (
    partition by rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg
  )                 as series_totales,
  rl.con_pausa,
  rl.es_manual
from fuente rl
where rl.peso_kg > 0
order by rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg,
         rl.repeticiones desc,
         rl.realizado_en asc;

-- 4) Marca base de los motores: ignora las series excluidas (las marcas manuales tampoco entran, a propósito)
create or replace function public.marcas_base_motor(p_user_id uuid, p_filas uuid[])
returns table (routine_exercise_id uuid, estimado_1rm_kg numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with filas as (
    select re.id, re.exercise_id, coalesce(re.pausa_estiramiento, false) as con_pausa,
           -- cuentan las series desde lo más reciente: cambio de motor o inicio del bloque
           greatest(re.motor_desde, r.bloque_inicio) as motor_desde,
           (now() at time zone 'America/Bogota')::date as hoy
    from public.routine_exercises re
    join public.exercises e on e.id = re.exercise_id
    join public.routine_days d on d.id = re.day_id
    join public.routines r on r.id = d.routine_id
    where re.id = any (p_filas)
      and not e.es_isometrico and e.tipo_ejercicio <> 'aislado' and e.calcula_1rm
  ),
  inicio as (
    -- primer día (hora de Colombia) con series que el motor cuenta en esa fila; si no hay, hoy
    select f.*, coalesce((
      select min((l.realizado_en at time zone 'America/Bogota')::date)
      from public.routine_logs l
      where l.user_id = p_user_id and l.routine_exercise_id = f.id and not l.en_descarga
        and (f.motor_desde is null or (l.realizado_en at time zone 'America/Bogota')::date >= f.motor_desde)
    ), f.hoy) as dia
    from filas f
  ),
  series as (
    select i.id,
           (l.realizado_en at time zone 'America/Bogota')::date < i.dia as anterior,
           l.repeticiones <= 10 as corta,
           case when l.repeticiones = 1 then l.peso_kg
                else round(l.peso_kg * (1 + l.repeticiones / 30.0), 2) end as e1rm
    from inicio i
    join public.routine_logs l
      on l.user_id = p_user_id and l.exercise_id = i.exercise_id and l.con_pausa = i.con_pausa
    where l.peso_kg > 0 and not l.en_descarga and not l.excluir_de_records
      -- antes del inicio, o el propio día de inicio si ya pasó (calibración)
      and (l.realizado_en at time zone 'America/Bogota')::date <= i.dia
      and (l.realizado_en at time zone 'America/Bogota')::date < i.hoy
  )
  select s.id,
         coalesce(
           max(e1rm) filter (where anterior and corta),
           max(e1rm) filter (where anterior),
           max(e1rm) filter (where corta),
           max(e1rm))
  from series s
  group by s.id;
$$;

revoke execute on function public.marcas_base_motor(uuid, uuid[]) from public, anon;
grant execute on function public.marcas_base_motor(uuid, uuid[]) to authenticated;
