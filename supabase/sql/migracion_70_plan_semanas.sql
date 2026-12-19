-- Plan manual por semanas (fuerza y halterofilia): se guarda en routine_exercises.escalera = {"plan": [4 semanas]}.
-- Cada semana: {"pct": % del 1RM, "series": n, "reps": n, "descarga": bool}. Las funciones que copian rutinas ya copian `escalera`.
-- Requiere las migraciones 62 y 63. create or replace; no borra datos.
begin;

create or replace function public.set_plan_semanas(p_routine_exercise_id uuid, p_plan jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo   text;
  v_e      jsonb;
  v_max    smallint := 1;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar la progresión.' using errcode = '42501';
  end if;
  select progresion_tipo into v_tipo from public.routine_exercises where id = p_routine_exercise_id for update;
  if not found then raise exception 'Ejercicio de la rutina no encontrado.' using errcode = 'P0001'; end if;
  if v_tipo not in ('fuerza', 'halterofilia') then
    raise exception 'El plan por semanas es solo para fuerza y halterofilia.' using errcode = 'P0001';
  end if;

  if p_plan is null then   -- quitar el plan: vuelve al esquema o al porcentaje fijo
    update public.routine_exercises set escalera = null where id = p_routine_exercise_id;
    return;
  end if;
  if jsonb_typeof(p_plan) <> 'array' or jsonb_array_length(p_plan) <> 4 then
    raise exception 'El plan debe tener exactamente 4 semanas.' using errcode = 'P0001';
  end if;
  for v_e in select * from jsonb_array_elements(p_plan) loop
    if coalesce((v_e ->> 'pct')::numeric, 0) not between 1 and 150
       or coalesce((v_e ->> 'series')::integer, 0) not between 1 and 10
       or coalesce((v_e ->> 'reps')::integer, 0) not between 1 and 30 then
      raise exception 'Cada semana necesita porcentaje entre 1 y 150, series entre 1 y 10 y repeticiones entre 1 y 30.' using errcode = 'P0001';
    end if;
    v_max := greatest(v_max, (v_e ->> 'series')::smallint);
  end loop;

  update public.routine_exercises
     set escalera        = jsonb_build_object('plan', p_plan),
         series          = greatest(series, v_max),
         porcentaje_rm   = case when v_tipo = 'halterofilia' then (p_plan -> 0 ->> 'pct')::numeric else porcentaje_rm end,
         motor_desde     = (now() at time zone 'America/Bogota')::date
   where id = p_routine_exercise_id;
end;
$$;
revoke all on function public.set_plan_semanas(uuid, jsonb) from public, anon;
grant execute on function public.set_plan_semanas(uuid, jsonb) to authenticated;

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
         escalera        = case
                              when p_tipo = 'triple' then jsonb_build_object('series_min', v_min)
                              -- el plan manual sobrevive a guardar la progresión de fuerza u halterofilia
                              when p_tipo in ('fuerza', 'halterofilia') and jsonb_typeof(v_fila.escalera) = 'object' and v_fila.escalera ? 'plan'
                                then v_fila.escalera
                            end,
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

commit;
