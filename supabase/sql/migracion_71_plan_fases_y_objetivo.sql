-- Plan por semanas: fases con nombre y curva objetivo.
-- Se guardan junto al plan, en routine_exercises.escalera = {"plan": [...], "meta": {"fases": [4 textos], "objetivo": {"reps": [4], "intensidad": [4]}}}.
-- Las funciones que duplican y versionan rutinas ya copian `escalera`. Requiere la migración 70. No borra datos.
begin;

drop function if exists public.set_plan_semanas(uuid, jsonb);

create or replace function public.set_plan_semanas(
  p_routine_exercise_id uuid,
  p_plan                jsonb   default null,   -- null = no cambiar el plan
  p_meta                jsonb   default null,   -- null = no cambiar fases ni objetivo
  p_quitar              boolean default false   -- true = borrar plan y meta
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo   text;
  v_esc    jsonb;
  v_e      jsonb;
  v_x      jsonb;
  v_max    smallint := 1;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar la progresión.' using errcode = '42501';
  end if;
  select progresion_tipo, escalera into v_tipo, v_esc from public.routine_exercises where id = p_routine_exercise_id for update;
  if not found then raise exception 'Ejercicio de la rutina no encontrado.' using errcode = 'P0001'; end if;
  if v_tipo not in ('fuerza', 'halterofilia') then
    raise exception 'El plan por semanas es solo para fuerza y halterofilia.' using errcode = 'P0001';
  end if;

  if p_quitar then
    update public.routine_exercises set escalera = null where id = p_routine_exercise_id;
    return;
  end if;
  if jsonb_typeof(v_esc) is distinct from 'object' then v_esc := '{}'::jsonb; end if;

  if p_plan is not null then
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
    v_esc := v_esc || jsonb_build_object('plan', p_plan);
  end if;

  if p_meta is not null then
    if jsonb_typeof(p_meta) <> 'object'
       or jsonb_typeof(p_meta -> 'fases') <> 'array' or jsonb_array_length(p_meta -> 'fases') <> 4
       or jsonb_typeof(p_meta -> 'objetivo' -> 'reps') <> 'array' or jsonb_array_length(p_meta -> 'objetivo' -> 'reps') <> 4
       or jsonb_typeof(p_meta -> 'objetivo' -> 'intensidad') <> 'array' or jsonb_array_length(p_meta -> 'objetivo' -> 'intensidad') <> 4 then
      raise exception 'Las fases y el objetivo deben tener 4 semanas.' using errcode = 'P0001';
    end if;
    for v_x in select * from jsonb_array_elements(p_meta -> 'fases') loop
      if jsonb_typeof(v_x) not in ('string', 'null') or length(coalesce(v_x #>> '{}', '')) > 20 then
        raise exception 'Cada fase debe ser un texto de hasta 20 caracteres.' using errcode = 'P0001';
      end if;
    end loop;
    for v_x in select * from jsonb_array_elements(p_meta -> 'objetivo' -> 'reps') loop
      if jsonb_typeof(v_x) not in ('number', 'null') or coalesce((v_x #>> '{}')::numeric, 0) not between 0 and 2000 then
        raise exception 'El objetivo de repeticiones debe estar entre 0 y 2000.' using errcode = 'P0001';
      end if;
    end loop;
    for v_x in select * from jsonb_array_elements(p_meta -> 'objetivo' -> 'intensidad') loop
      if jsonb_typeof(v_x) not in ('number', 'null') or coalesce((v_x #>> '{}')::numeric, 0) not between 0 and 150 then
        raise exception 'El objetivo de intensidad debe estar entre 0 y 150.' using errcode = 'P0001';
      end if;
    end loop;
    v_esc := v_esc || jsonb_build_object('meta', p_meta);
  end if;

  update public.routine_exercises
     set escalera      = v_esc,
         series        = case when p_plan is not null then greatest(series, v_max) else series end,
         porcentaje_rm = case when p_plan is not null and v_tipo = 'halterofilia' then (p_plan -> 0 ->> 'pct')::numeric else porcentaje_rm end,
         motor_desde   = case when p_plan is not null then (now() at time zone 'America/Bogota')::date else motor_desde end
   where id = p_routine_exercise_id;
end;
$$;
revoke all on function public.set_plan_semanas(uuid, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.set_plan_semanas(uuid, jsonb, jsonb, boolean) to authenticated;

-- set_progresion conserva el plan y también las fases y el objetivo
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
                              when p_tipo in ('fuerza', 'halterofilia') and jsonb_typeof(v_fila.escalera) = 'object' and (v_fila.escalera ? 'plan' or v_fila.escalera ? 'meta')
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
