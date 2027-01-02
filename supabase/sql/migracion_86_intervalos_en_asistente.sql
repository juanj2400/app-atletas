-- =====================================================================
-- MIGRACIÓN 86 · El asistente vuelve a guardar el cardio por intervalos
--
-- La 65 copiaba intervalo_trabajo_seg, intervalo_suave_seg e intervalo_rondas en crear_rutina_guiada, pero las
-- redefiniciones posteriores (69, 72 y 79) los perdieron. Esta es la función de la 79 con esas tres columnas.
-- No borra ni modifica datos; las rutinas ya creadas sin intervalos se corrigen a mano en el editor.
-- Requiere las migraciones 65 y 79. Se puede repetir. Aplícala ANTES de subir el código.
-- =====================================================================
begin;

create or replace function public.crear_rutina_guiada(p_user uuid, p_rutina jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rutina uuid;
  v_dia    uuid;
  v_d      jsonb;
  v_e      jsonb;
  v_c      jsonb;
  v_t      jsonb;
  v_orden_d integer := 0;
  v_orden   integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede crear rutinas.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_user and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  if p_rutina is null or jsonb_typeof(p_rutina) <> 'object' then
    raise exception 'La rutina del asistente llegó vacía o con formato inválido.';
  end if;

  if coalesce(btrim(p_rutina ->> 'nombre'), '') = '' then
    raise exception 'La rutina necesita un nombre.';
  end if;

  if jsonb_typeof(p_rutina -> 'dias') is distinct from 'array' or jsonb_array_length(p_rutina -> 'dias') = 0 then
    raise exception 'La rutina necesita al menos un día.';
  end if;

  insert into public.routines
    (user_id, nombre, objetivo, notas, estado, origen, creado_por, modo_hibrido,
     usa_opciones, opcion_a_nombre, opcion_b_nombre)
  values
    (p_user,
     btrim(p_rutina ->> 'nombre'),
     nullif(btrim(p_rutina ->> 'objetivo'), ''),
     nullif(btrim(p_rutina ->> 'notas'), ''),
     'borrador', 'manual', (select auth.uid()),
     coalesce((p_rutina ->> 'modo_hibrido')::boolean, false),
     coalesce((p_rutina ->> 'usa_opciones')::boolean, false),
     nullif(btrim(p_rutina ->> 'opcion_a_nombre'), ''),
     nullif(btrim(p_rutina ->> 'opcion_b_nombre'), ''))
  returning id into v_rutina;

  -- Objetivos de volumen (grupos prioritarios). Lista opcional.
  if jsonb_typeof(p_rutina -> 'objetivos_volumen') = 'array' then
    for v_t in select * from jsonb_array_elements(p_rutina -> 'objetivos_volumen') loop
      insert into public.routine_muscle_targets (routine_id, muscle, series_semanales, series_max)
      values (v_rutina, v_t ->> 'muscle', (v_t ->> 'series_semanales')::smallint,
              nullif(v_t ->> 'series_max', '')::smallint);
    end loop;
  end if;

  for v_d in select * from jsonb_array_elements(p_rutina -> 'dias') loop
    v_orden_d := v_orden_d + 1;

    insert into public.routine_days (routine_id, orden, nombre, notas)
    values (v_rutina, v_orden_d,
            coalesce(nullif(btrim(v_d ->> 'nombre'), ''), 'Día ' || v_orden_d),
            nullif(btrim(v_d ->> 'notas'), ''))
    returning id into v_dia;

    v_orden := 0;
    if jsonb_typeof(v_d -> 'ejercicios') = 'array' then
      for v_e in select * from jsonb_array_elements(v_d -> 'ejercicios') loop
        v_orden := v_orden + 1;
        insert into public.routine_exercises
          (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque, porcentaje_rm, rm_referencia_kg,
           pausa_estiramiento, opcion, tiempo_seg, fuerza_esquema, fuerza_semana_inicial)
        values
          (v_dia, (v_e ->> 'exercise_id')::uuid, v_orden,
           coalesce((v_e ->> 'series')::smallint, 3),
           (v_e ->> 'reps_min')::smallint, (v_e ->> 'reps_max')::smallint,
           (v_e ->> 'rpe_objetivo')::numeric,
           coalesce((v_e ->> 'pide_rpe')::boolean, true),
           (v_e ->> 'descanso_seg')::integer,
           nullif(btrim(v_e ->> 'notas'), ''),
           coalesce(v_e ->> 'progresion_tipo', 'ninguna'),
           case jsonb_typeof(v_e -> 'escalera')
             when 'array' then v_e -> 'escalera'
             when 'object' then public.validar_plan_escalera(v_e -> 'escalera', v_e ->> 'progresion_tipo')
           end,
           coalesce((v_e ->> 'incremento_kg')::numeric, 2.5), -- mismo valor por defecto que la columna (migración 11)
           (v_e ->> 'peso_inicial_kg')::numeric,
           coalesce(v_e ->> 'bloque', 'musculacion'),
           (v_e ->> 'porcentaje_rm')::numeric,
           (v_e ->> 'rm_referencia_kg')::numeric,
           coalesce((v_e ->> 'pausa_estiramiento')::boolean, false),
           coalesce(v_e ->> 'opcion', 'A'),
           (v_e ->> 'tiempo_seg')::smallint,
           nullif(v_e ->> 'fuerza_esquema', ''),
           (v_e ->> 'fuerza_semana_inicial')::smallint);
      end loop;
    end if;

    v_orden := 0;
    if jsonb_typeof(v_d -> 'cardio') = 'array' then
      for v_c in select * from jsonb_array_elements(v_d -> 'cardio') loop
        v_orden := v_orden + 1;
        insert into public.routine_cardio
          (day_id, orden, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, notas, opcion,
           intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas)
        values
          (v_dia, v_orden, v_c ->> 'modalidad', nullif(btrim(v_c ->> 'nombre'), ''),
           (v_c ->> 'minutos')::smallint, (v_c ->> 'fc_min')::smallint, (v_c ->> 'fc_max')::smallint,
           (v_c ->> 'inclinacion_pct')::numeric, (v_c ->> 'velocidad_kmh')::numeric,
           nullif(btrim(v_c ->> 'notas'), ''), coalesce(v_c ->> 'opcion', 'A'),
           (v_c ->> 'intervalo_trabajo_seg')::smallint, (v_c ->> 'intervalo_suave_seg')::smallint, (v_c ->> 'intervalo_rondas')::smallint);
      end loop;
    end if;
  end loop;

  return v_rutina;
end;
$$;

revoke all on function public.crear_rutina_guiada(uuid, jsonb) from public, anon;
grant execute on function public.crear_rutina_guiada(uuid, jsonb) to authenticated;

commit;
