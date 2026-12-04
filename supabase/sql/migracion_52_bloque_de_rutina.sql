-- =====================================================================
-- MIGRACIÓN 52: bloque de 4 semanas común a toda la rutina
--
-- Requiere la 51. Aplícala ANTES de subir el código.
--
-- Qué hace:
--   1) routines.bloque_inicio: lunes en que empieza el bloque. Fuerza y halterofilia cuentan
--      las semanas desde ahí, así todos los ejercicios descargan la misma semana.
--   2) Un trigger lo fija al activar una rutina que aún no lo tenga.
--   3) Las rutinas ya activas empiezan bloque en el lunes de esta semana.
--   4) marcas_base_motor() toma como base lo anterior al bloque: al empezar uno nuevo
--      se heredan las marcas logradas.
-- No borra tablas ni datos. El único `update` rellena la columna nueva.
-- =====================================================================
begin;

alter table public.routines
  add column if not exists bloque_inicio date
  check (bloque_inicio is null or extract(isodow from bloque_inicio) = 1);

comment on column public.routines.bloque_inicio is
  'Lunes en que empieza el bloque de 4 semanas de los motores. No se copia al duplicar.';

create or replace function public.fijar_bloque_inicio()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado = 'activa' and new.bloque_inicio is null then
    new.bloque_inicio := date_trunc('week', now() at time zone 'America/Bogota')::date;
  end if;
  return new;
end;
$$;

create trigger routines_fijar_bloque
  before insert or update of estado on public.routines
  for each row execute function public.fijar_bloque_inicio();

update public.routines
   set bloque_inicio = date_trunc('week', now() at time zone 'America/Bogota')::date
 where estado = 'activa' and bloque_inicio is null;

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

commit;
