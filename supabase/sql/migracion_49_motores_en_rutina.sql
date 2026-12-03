-- =====================================================================
-- MIGRACIÓN 49: motores V2 en la rutina (fase 2)
--
-- Requiere la 46 y la 48. Aplícala ANTES de subir el código.
--
-- Qué hace:
--   1) routine_exercises.progresion_tipo admite 'hipertrofia', 'fuerza' y 'halterofilia'.
--      Se usa la columna que ya existe: copiar rutinas, días, opciones e historial la conservan.
--   2) set_progresion acepta y valida los tres motores.
--   3) routine_logs.fallos: repeticiones falladas en una serie (halterofilia).
--
-- Sentencias destructivas: SOLO `drop constraint` del CHECK de progresion_tipo, que se vuelve a
-- crear enseguida con más valores. No borra tablas ni datos.
-- =====================================================================

alter table public.routine_exercises drop constraint if exists routine_exercises_progresion_tipo_check;
alter table public.routine_exercises
  add constraint routine_exercises_progresion_tipo_check
  check (progresion_tipo in ('ninguna', 'doble', 'escalera', 'carga', 'hipertrofia', 'fuerza', 'halterofilia'));

alter table public.routine_logs
  add column if not exists fallos smallint check (fallos between 0 and 100);

comment on column public.routine_logs.fallos is
  'Repeticiones falladas en la serie (motor de halterofilia). Null = no se pidió.';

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

  if p_tipo not in ('ninguna', 'doble', 'escalera', 'carga', 'hipertrofia', 'fuerza', 'halterofilia') then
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

  if p_tipo in ('doble', 'hipertrofia') then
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
    -- 'ninguna', 'carga', 'fuerza' y 'halterofilia' no usan escalera.
    p_escalera := null;
  end if;

  update public.routine_exercises
     set progresion_tipo = p_tipo,
         escalera        = p_escalera,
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
