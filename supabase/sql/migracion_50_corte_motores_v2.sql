-- =====================================================================
-- MIGRACIÓN 50: corte definitivo a los motores V2
--
-- Requiere la 49. Aplícala y sube el código ENSEGUIDA (sin ella la app nueva falla al cargar
-- el entrenamiento; con ella, la app anterior deja de mostrar metas en los ejercicios convertidos).
--
-- Qué hace, en una sola transacción:
--   1) Guarda una copia de la configuración anterior (routine_exercises_progresion_anterior).
--   2) Convierte TODOS los ejercicios ya asignados:
--        'doble'    -> 'hipertrofia' (sin rango de reps válido -> 'ninguna')
--        'escalera' -> 'fuerza' si el ejercicio calcula 1RM; si no -> 'hipertrofia' con el rango
--                      de repeticiones de la escalera (si era un solo valor, valor + 2)
--   3) Agrega routine_exercises.motor_desde: los convertidos solo cuentan series desde el corte.
--   4) Quita 'doble' y 'escalera' del CHECK y de set_progresion.
--   5) Vuelve a cargar los récords en user_exercise_state.
-- La progresión 'carga' de los isométricos se conserva: ningún motor V2 la reemplaza.
--
-- Sentencias destructivas: `drop constraint` (recreado) y `update` que cambia la progresión de las
-- rutinas y vacía `escalera` (queda copiada en la tabla de respaldo). NO borra series ni récords.
-- =====================================================================
begin;

create table public.routine_exercises_progresion_anterior (
  routine_exercise_id uuid primary key references public.routine_exercises (id) on delete cascade,
  progresion_tipo     text not null,
  escalera            jsonb,
  series              smallint,
  reps_min            smallint,
  reps_max            smallint,
  created_at          timestamptz not null default now()
);
alter table public.routine_exercises_progresion_anterior enable row level security;
create policy "progresion_anterior_admin_select" on public.routine_exercises_progresion_anterior
  for select to authenticated using (public.is_admin());

insert into public.routine_exercises_progresion_anterior
  (routine_exercise_id, progresion_tipo, escalera, series, reps_min, reps_max)
select id, progresion_tipo, escalera, series, reps_min, reps_max
from public.routine_exercises
where progresion_tipo in ('doble', 'escalera');

alter table public.routine_exercises add column if not exists motor_desde date;
comment on column public.routine_exercises.motor_desde is
  'Fecha local desde la que el motor cuenta las series de esta fila (null = todas). No se copia al duplicar.';

alter table public.routine_exercises drop constraint if exists routine_exercises_progresion_tipo_check;

update public.routine_exercises re
   set progresion_tipo = 'fuerza',
       series = greatest(re.series, 4),
       escalera = null,
       motor_desde = (now() at time zone 'America/Bogota')::date
  from public.exercises e
 where e.id = re.exercise_id
   and re.progresion_tipo = 'escalera'
   and e.tipo_ejercicio <> 'aislado' and e.calcula_1rm;

with rangos as (
  select re.id,
         least(min((p ->> 1)::int), 98) as minimo,
         max((p ->> 1)::int) as maximo
  from public.routine_exercises re
  cross join lateral jsonb_array_elements(re.escalera) p
  where re.progresion_tipo = 'escalera'
  group by re.id
)
update public.routine_exercises re
   set progresion_tipo = 'hipertrofia',
       reps_min = r.minimo,
       reps_max = case when r.maximo > r.minimo then r.maximo else r.minimo + 2 end,
       escalera = null,
       motor_desde = (now() at time zone 'America/Bogota')::date
  from rangos r
 where r.id = re.id;

-- Escaleras vacías (no deberían existir)
update public.routine_exercises set progresion_tipo = 'ninguna', escalera = null
 where progresion_tipo = 'escalera';

update public.routine_exercises
   set progresion_tipo = case
         when reps_min is not null and reps_max > reps_min then 'hipertrofia' else 'ninguna' end,
       motor_desde = (now() at time zone 'America/Bogota')::date
 where progresion_tipo = 'doble';

alter table public.routine_exercises
  add constraint routine_exercises_progresion_tipo_check
  check (progresion_tipo in ('ninguna', 'carga', 'hipertrofia', 'fuerza', 'halterofilia'));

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
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar la progresión.' using errcode = '42501';
  end if;

  if p_tipo not in ('ninguna', 'carga', 'hipertrofia', 'fuerza', 'halterofilia') then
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

  if p_tipo = 'halterofilia' and v_fila.porcentaje_rm is null then
    raise exception 'El motor de halterofilia necesita el porcentaje del RM en el ejercicio.';
  end if;
  if p_tipo = 'hipertrofia'
     and (v_fila.reps_min is null or v_fila.reps_max is null or v_fila.reps_max <= v_fila.reps_min) then
    raise exception 'Para el motor de hipertrofia, define repeticiones mínimas y máximas distintas en el ejercicio.';
  end if;

  update public.routine_exercises
     set progresion_tipo = p_tipo,
         escalera        = null,
         -- Al cambiar de motor, solo cuentan las series desde hoy
         motor_desde     = case
           when p_tipo in ('hipertrofia', 'fuerza', 'halterofilia') and progresion_tipo <> p_tipo
             then (now() at time zone 'America/Bogota')::date
           else motor_desde end,
         incremento_kg   = p_incremento_kg,
         peso_inicial_kg = p_peso_inicial_kg,
         -- El ciclo de fuerza llega a 4 series: el tope de series no puede ser menor
         series          = case when p_tipo = 'fuerza' then greatest(series, 4) else series end
   where id = p_routine_exercise_id;

  return p_routine_exercise_id;
end;
$$;

revoke all on function public.set_progresion(uuid, text, jsonb, numeric, numeric) from public, anon;
grant execute on function public.set_progresion(uuid, text, jsonb, numeric, numeric) to authenticated;

select public.cargar_records_en_estado();

commit;

-- Resumen del corte
select a.progresion_tipo as antes, re.progresion_tipo as ahora, count(*) as ejercicios
from public.routine_exercises_progresion_anterior a
join public.routine_exercises re on re.id = a.routine_exercise_id
group by 1, 2 order by 1, 2;
