-- =====================================================================
-- Migración 59 — Ordenar arrastrando y mover/copiar ejercicios entre días (editor de rutinas)
--
-- Qué agrega (solo funciones nuevas; no cambia tablas ni borra nada):
--   * `reordenar_ejercicios_dia(p_day_id, p_ids)` (solo admin): `p_ids` son ejercicios de ESE día, en el orden
--     nuevo en que el entrenador los quiere ver. Se renumera `orden` de todo el día (1..n) conservando la
--     posición relativa de los ejercicios que NO vienen en `p_ids` (por ejemplo, los de la otra opción A/B o del
--     otro bloque de una rutina híbrida): los de `p_ids` se reparten entre los mismos huecos que ya ocupaban.
--     Todo o nada, en una sola transacción (antes eran dos escrituras sueltas por cada flecha ↑/↓).
--     Devuelve cuántas filas cambiaron de `orden`.
--   * `mover_ejercicios_a_dia(p_ids, p_day_destino, p_copiar)` (solo admin): mueve (`p_copiar = false`) o copia
--     (`p_copiar = true`) ejercicios de un día a OTRO día de la MISMA rutina. Los ejercicios llegan al final del
--     día destino en su orden relativo, conservando opción (A/B), bloque y toda su prescripción.
--       - Mover: es la misma fila con otro `day_id`; las series ya registradas siguen ligadas a ella
--         (`routine_logs.routine_exercise_id`) y el trigger de versiones (migración 22) toma la foto de siempre.
--       - Copiar: filas nuevas con las mismas columnas que `duplicate_routine_day` (migración 46); NO copia
--         `motor_desde` (la copia empieza limpia para el motor de progresión) ni las series registradas.
--     Devuelve cuántos ejercicios se movieron o copiaron.
--
-- Reglas: todos los ejercicios deben existir y ser del mismo día; el destino debe ser otro día de la misma
-- rutina. Los mensajes de error van en español (código P0001) para mostrarlos tal cual en pantalla.
--
-- Requiere: migraciones 22 (versiones), 43 (opciones A/B), 46 (tiempo_seg) y 50 (motor_desde).
-- Orden: aplicar PRIMERO este SQL y después subir el código.
-- Sin sentencias destructivas: solo `create or replace function` y permisos.
-- =====================================================================

-- 1) Reordenar los ejercicios de un día
create or replace function public.reordenar_ejercicios_dia(p_day_id uuid, p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_routine uuid;
  v_n       integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede reordenar ejercicios.' using errcode = '42501';
  end if;

  if p_ids is null or coalesce(cardinality(p_ids), 0) < 2 then
    return 0; -- con menos de 2 ejercicios no hay nada que reordenar
  end if;
  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'La lista de ejercicios trae repetidos. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  select routine_id into v_routine from public.routine_days where id = p_day_id;
  if not found then
    raise exception 'El día ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  -- Evita que dos cambios de orden simultáneos de la misma rutina se pisen.
  perform pg_advisory_xact_lock(hashtext('ordenar_rutina:' || v_routine::text));

  if (select count(*) from public.routine_exercises where day_id = p_day_id and id = any(p_ids)) <> cardinality(p_ids) then
    raise exception 'Algún ejercicio ya no está en este día. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  with todas as (   -- todas las filas del día, en el orden actual
    select id, row_number() over (order by orden, created_at, id) as pos
      from public.routine_exercises
     where day_id = p_day_id
  ),
  huecos as (       -- posiciones que hoy ocupan los ejercicios que se reordenan
    select pos, row_number() over (order by pos) as k
      from todas
     where id = any(p_ids)
  ),
  nuevos as (       -- qué ejercicio va ahora en cada hueco, según el orden pedido
    select h.pos, p.id
      from huecos h
      join unnest(p_ids) with ordinality as p(id, k) on p.k = h.k
  ),
  secuencia as (    -- el día completo con el orden nuevo
    select t.pos, coalesce(n.id, t.id) as id
      from todas t
      left join nuevos n on n.pos = t.pos
  )
  update public.routine_exercises re
     set orden = s.pos
    from secuencia s
   where re.id = s.id
     and re.orden is distinct from s.pos;

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.reordenar_ejercicios_dia(uuid, uuid[]) from public, anon;
grant execute on function public.reordenar_ejercicios_dia(uuid, uuid[]) to authenticated;


-- 2) Mover o copiar ejercicios a otro día de la misma rutina
create or replace function public.mover_ejercicios_a_dia(
  p_ids         uuid[],
  p_day_destino uuid,
  p_copiar      boolean default false
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_origen   uuid;
  v_routine  uuid;
  v_dest_rut uuid;
  v_base     integer;
  v_n        integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede mover o copiar ejercicios.' using errcode = '42501';
  end if;

  if p_ids is null or coalesce(cardinality(p_ids), 0) = 0 then
    raise exception 'Elige al menos un ejercicio.' using errcode = 'P0001';
  end if;
  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'La lista de ejercicios trae repetidos. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  -- Todos deben existir y ser del mismo día.
  select (array_agg(day_id))[1], count(distinct day_id)::integer, count(*)::integer
    into v_origen, v_n, v_base
    from public.routine_exercises
   where id = any(p_ids);
  if v_base <> cardinality(p_ids) then
    raise exception 'Algún ejercicio ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;
  if v_n <> 1 then
    raise exception 'Los ejercicios deben ser del mismo día.' using errcode = 'P0001';
  end if;

  select routine_id into v_routine from public.routine_days where id = v_origen;
  select routine_id into v_dest_rut from public.routine_days where id = p_day_destino;
  if v_dest_rut is null then
    raise exception 'El día de destino ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;
  if p_day_destino = v_origen then
    raise exception 'Elige un día distinto al de origen.' using errcode = 'P0001';
  end if;
  if v_dest_rut <> v_routine then
    raise exception 'Solo se puede mover o copiar a otro día de la misma rutina.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('ordenar_rutina:' || v_routine::text));

  select coalesce(max(orden), 0) into v_base from public.routine_exercises where day_id = p_day_destino;
  if v_base + cardinality(p_ids) > 32767 then
    raise exception 'El día de destino tiene demasiados ejercicios.' using errcode = 'P0001';
  end if;

  if p_copiar then
    insert into public.routine_exercises
      (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
       peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
       porcentaje_rm, rm_referencia_kg, pausa_estiramiento, opcion, tiempo_seg)
    select p_day_destino, o.exercise_id, v_base + o.k, o.series, o.reps_min, o.reps_max, o.rpe_objetivo, o.pide_rpe, o.descanso_seg,
           o.peso_sugerido_kg, o.notas, o.progresion_tipo, o.escalera, o.incremento_kg, o.peso_inicial_kg, o.bloque,
           o.porcentaje_rm, o.rm_referencia_kg, o.pausa_estiramiento, o.opcion, o.tiempo_seg
      from (
        select re.*, row_number() over (order by re.orden, re.created_at, re.id) as k
          from public.routine_exercises re
         where re.id = any(p_ids)
      ) o
     order by o.k;
    get diagnostics v_n = row_count;
  else
    update public.routine_exercises re
       set day_id = p_day_destino,
           orden  = v_base + o.k
      from (
        select id, row_number() over (order by orden, created_at, id) as k
          from public.routine_exercises
         where id = any(p_ids)
      ) o
     where re.id = o.id;
    get diagnostics v_n = row_count;
  end if;

  return v_n;
end;
$$;

revoke all on function public.mover_ejercicios_a_dia(uuid[], uuid, boolean) from public, anon;
grant execute on function public.mover_ejercicios_a_dia(uuid[], uuid, boolean) to authenticated;
