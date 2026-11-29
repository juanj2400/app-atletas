-- =====================================================================
-- Migración 34 — Duplicar un día de la rutina (RPC atómica)
--
-- Qué hace:
--   duplicate_routine_day(p_day_id, p_nombre default null) crea una copia del día DENTRO de la misma
--   rutina, al FINAL de la lista (orden = máximo + 1), sin tocar el día original ni los demás días.
--   Copia el día (nombre, notas) y todos sus ejercicios con TODA su configuración: orden, bloque
--   (halterofilia/musculación), series, reps, RPE, descanso, progresión (doble/escalera), incremento,
--   % del RM y también peso inicial, RM de referencia y peso sugerido (es el MISMO atleta, a
--   diferencia de duplicate_routine, que copia a otro atleta y por eso los omite).
--   Nombre: el que mande la app; si no viene, «<nombre original> (copia)» recortado a 80 caracteres.
--   Es todo o nada: si algo falla, no queda un día a medias. Devuelve el id del día nuevo.
--
-- Los triggers existentes siguen mandando: bloque (migración 16), % del RM (30) y el versionado del
-- historial (22; toma foto solo si hay series nuevas desde la última foto).
-- Solo administrador. Sin sentencias destructivas.
-- Requiere: 04, 11, 12, 16 y 29 (columnas de routine_exercises).
-- Aplicar PRIMERO este SQL y después subir el código. Ejecutar UNA vez.
-- =====================================================================

create or replace function public.duplicate_routine_day(p_day_id uuid, p_nombre text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia    public.routine_days%rowtype;
  v_orden  integer;
  v_nombre text;
  v_nuevo  uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede duplicar días.' using errcode = '42501';
  end if;

  select * into v_dia from public.routine_days where id = p_day_id;
  if not found then
    raise exception 'Día no encontrado.';
  end if;

  -- Evita que dos duplicaciones simultáneas de la misma rutina escojan el mismo orden.
  perform pg_advisory_xact_lock(hashtext('duplicar_dia:' || v_dia.routine_id::text));

  select coalesce(max(orden), 0) + 1 into v_orden
  from public.routine_days where routine_id = v_dia.routine_id;
  if v_orden > 32767 then
    raise exception 'La rutina tiene demasiados días.';
  end if;

  v_nombre := nullif(btrim(coalesce(p_nombre, '')), '');
  if v_nombre is null then
    v_nombre := left(v_dia.nombre, 71) || ' (copia)';
  end if;
  if char_length(v_nombre) > 80 then
    raise exception 'El nombre del día no puede pasar de 80 caracteres.';
  end if;

  insert into public.routine_days (routine_id, orden, nombre, notas)
  values (v_dia.routine_id, v_orden, v_nombre, v_dia.notas)
  returning id into v_nuevo;

  insert into public.routine_exercises
    (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
     peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
     porcentaje_rm, rm_referencia_kg)
  select v_nuevo, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg
  from public.routine_exercises where day_id = p_day_id
  order by orden, created_at, id;

  return v_nuevo;
end;
$$;

revoke all on function public.duplicate_routine_day(uuid, text) from public, anon;
grant execute on function public.duplicate_routine_day(uuid, text) to authenticated;
