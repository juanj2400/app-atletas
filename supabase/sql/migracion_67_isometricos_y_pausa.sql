-- =====================================================================
-- MIGRACIÓN 67 · Purga: isométricos mal clasificados y variantes «con pausa» sin uso
--
-- AVISO: tiene un DELETE (solo variantes «· con pausa» que nadie usa). Revisa antes las consultas
-- de vista previa de abajo (ejecútalas sueltas). No borra series, rutinas ni récords.
--
--  * Isométrico SIN uso: se marca como isométrico.
--  * Isométrico CON uso: el viejo se renombra «(antiguo, por reps)» y queda restringido (su historial
--    se conserva) y se crea uno nuevo por segundos con los mismos músculos.
-- Requiere: 46, 56 y 61. Aplícala después de la 66.
--
-- Vista previa (no cambia nada):
--   select nombre, es_isometrico from public.exercises
--    where nombre ~* 'plancha|hollow|pared \(isom|dead hang|isom[eé]tric' order by 1;
--   select nombre from public.exercises where variante_de_id is not null order by 1;
-- =====================================================================
do $$
declare
  v_viejo public.exercises%rowtype;
  v_nuevo uuid;
  v_usado boolean;
begin
  for v_viejo in
    select * from public.exercises
     where not es_isometrico and nombre in (
       'Plancha frontal', 'Plancha lateral', 'Plancha con carga', 'Plancha Copenhague (Copenhagen Plank)',
       'Sentadilla en pared (isométrica)', 'Colgado en barra (Dead Hang)', 'Hollow hold')
  loop
    v_usado := exists (select 1 from public.routine_exercises where exercise_id = v_viejo.id)
            or exists (select 1 from public.routine_logs where exercise_id = v_viejo.id)
            or exists (select 1 from public.exercise_closures where exercise_id = v_viejo.id)
            or exists (select 1 from public.athlete_manual_records where exercise_id = v_viejo.id);
    if not v_usado then
      update public.exercises set es_isometrico = true where id = v_viejo.id;
    else
      update public.exercises
         set nombre = v_viejo.nombre || ' (antiguo, por reps)', restringido = true, basico_de = null
       where id = v_viejo.id;
      insert into public.exercises
        (nombre, grupo_muscular, tipo_ejercicio, descripcion, video_url, restringido, implemento, pista_sensacion, es_isometrico, calcula_1rm)
      values
        (v_viejo.nombre, v_viejo.grupo_muscular, v_viejo.tipo_ejercicio, v_viejo.descripcion, v_viejo.video_url,
         v_viejo.restringido, v_viejo.implemento, v_viejo.pista_sensacion, true, false)
      returning id into v_nuevo;
      insert into public.exercise_muscles (exercise_id, muscle, factor)
      select v_nuevo, muscle, factor from public.exercise_muscles where exercise_id = v_viejo.id;
      insert into public.athlete_exercise_blacklist
      select (jsonb_populate_record(b, jsonb_build_object('id', gen_random_uuid(), 'exercise_id', v_nuevo))).*
        from public.athlete_exercise_blacklist b where b.exercise_id = v_viejo.id;
    end if;
  end loop;
end $$;

delete from public.exercises e
 where e.variante_de_id is not null
   and not exists (select 1 from public.routine_exercises x where x.exercise_id = e.id)
   and not exists (select 1 from public.routine_logs x where x.exercise_id = e.id)
   and not exists (select 1 from public.exercise_closures x where x.exercise_id = e.id)
   and not exists (select 1 from public.athlete_manual_records x where x.exercise_id = e.id)
   and not exists (select 1 from public.athlete_exercise_blacklist x where x.exercise_id = e.id);
