-- =====================================================================
-- MIGRACIÓN 51: marca base automática para los motores de fuerza y halterofilia
--
-- Requiere la 50. Aplícala ANTES de subir el código.
--
-- Qué hace: crea marcas_base_motor(), que calcula desde routine_logs el 1RM estimado de
-- partida de cada ejercicio de la rutina, sin tener que ejecutar nada a mano:
--   - usa las series ANTERIORES al primer día que cuenta el motor en esa fila (así la base
--     queda fija mientras el ciclo avanza);
--   - si no había nada antes, usa ese primer día como calibración;
--   - prefiere series de 10 repeticiones o menos (con más, la fórmula de Epley infla el 1RM);
--     si solo hay series largas, usa esas. El límite de 10 es criterio propio.
-- Solo lectura: no crea tablas, no borra ni cambia datos. Respeta RLS (security invoker).
-- =====================================================================
create or replace function public.marcas_base_motor(p_user_id uuid, p_filas uuid[])
returns table (routine_exercise_id uuid, estimado_1rm_kg numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with filas as (
    select re.id, re.exercise_id, coalesce(re.pausa_estiramiento, false) as con_pausa, re.motor_desde,
           (now() at time zone 'America/Bogota')::date as hoy
    from public.routine_exercises re
    join public.exercises e on e.id = re.exercise_id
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
    where l.peso_kg > 0 and not l.en_descarga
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
