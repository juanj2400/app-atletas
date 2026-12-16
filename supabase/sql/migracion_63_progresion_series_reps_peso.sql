-- Motor «series → repeticiones → peso» (tipo 'triple'). No borra datos.
-- series = máximo de series; escalera = {"series_min": n} (columna que ya copian las funciones de rutinas).
alter table public.routine_exercises drop constraint if exists routine_exercises_progresion_tipo_check;
alter table public.routine_exercises add constraint routine_exercises_progresion_tipo_check
  check (progresion_tipo in ('ninguna', 'carga', 'hipertrofia', 'triple', 'fuerza', 'halterofilia'));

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
  v_min     integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar la progresión.' using errcode = '42501';
  end if;

  if p_tipo not in ('ninguna', 'carga', 'hipertrofia', 'triple', 'fuerza', 'halterofilia') then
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

  if p_tipo = 'triple' then
    if v_fila.reps_min is null or v_fila.reps_max is null or v_fila.reps_max <= v_fila.reps_min then
      raise exception 'Define repeticiones mínimas y máximas distintas en el ejercicio.';
    end if;
    v_min := coalesce((p_escalera ->> 'series_min')::integer, greatest(1, v_fila.series - 2));
    if v_min < 1 or v_min >= v_fila.series then
      raise exception 'Las series mínimas deben ser menores que las series máximas.';
    end if;
  end if;

  update public.routine_exercises
     set progresion_tipo = p_tipo,
         escalera        = case when p_tipo = 'triple' then jsonb_build_object('series_min', v_min) end,
         -- Al cambiar de motor, solo cuentan las series desde hoy
         motor_desde     = case
           when p_tipo in ('hipertrofia', 'triple', 'fuerza', 'halterofilia') and progresion_tipo <> p_tipo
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
