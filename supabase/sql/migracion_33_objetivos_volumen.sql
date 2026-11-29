-- =====================================================================
-- Migración 33 — Grupos prioritarios y volumen objetivo por rutina
--
-- Qué hace:
--   1) Tabla routine_muscle_targets: por rutina, los grupos musculares PRIORITARIOS y su objetivo
--      de series semanales. Un grupo está "priorizado" si tiene fila; sin fila, no tiene objetivo.
--      Es un dato de planificación del entrenador: no cambia lo que el atleta ve ni se guarda en
--      las fotos del historial de periodos (foto_rutina no cambia).
--   2) RPC set_routine_muscle_targets(p_routine_id, p_objetivos jsonb): reemplaza TODOS los objetivos
--      de la rutina de una vez (todo o nada). Formato: [{"muscle":"pecho","series_semanales":12}, ...].
--      Valida: solo admin, rutina existente, grupo del catálogo, sin repetidos, entero de 1 a 100.
--      Devuelve el id de la rutina (valor "verdadero" para la app).
--   3) duplicate_routine (misma base que la migración 29) ahora también copia los objetivos.
--
-- Topes: 1–100 series semanales por grupo (criterio propio, para frenar errores de digitación; está
-- sincronizado con src/lib/objetivosVolumen.js). No es una norma de entrenamiento.
--
-- RLS: solo el administrador lee la tabla; NADIE escribe directo (se escribe con la RPC).
-- Requiere: 04 (routines), 06 (muscle_groups) y 29 (base de duplicate_routine).
-- AVISO: set_routine_muscle_targets contiene un `delete` interno; el SQL Editor puede mostrar
-- «Potential issue detected» (esperable, igual que con set_meal_plan).
-- Aplicar PRIMERO este SQL y después subir el código. Ejecutar UNA vez.
-- =====================================================================

-- 1) Tabla
create table public.routine_muscle_targets (
  id                uuid primary key default gen_random_uuid(),
  routine_id        uuid not null references public.routines (id) on delete cascade,
  muscle            text not null references public.muscle_groups (codigo) on delete restrict,
  series_semanales  smallint not null check (series_semanales between 1 and 100),
  created_at        timestamptz not null default now(),
  unique (routine_id, muscle)
);

create index routine_muscle_targets_routine_idx on public.routine_muscle_targets (routine_id);

comment on table public.routine_muscle_targets is
  'Grupos musculares prioritarios de una rutina y su objetivo de series semanales (planificación del entrenador).';

alter table public.routine_muscle_targets enable row level security;

create policy "routine_muscle_targets_admin_select" on public.routine_muscle_targets
  for select to authenticated
  using (public.is_admin());

revoke all on public.routine_muscle_targets from anon, authenticated;
grant select on public.routine_muscle_targets to authenticated;

-- 2) RPC: reemplazar los objetivos de una rutina (todo o nada)
create or replace function public.set_routine_muscle_targets(p_routine_id uuid, p_objetivos jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item   jsonb;
  v_muscle text;
  v_series numeric;
  v_vistos text[] := '{}';
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede definir objetivos de volumen.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.routines where id = p_routine_id) then
    raise exception 'Rutina no encontrada.';
  end if;

  if p_objetivos is null or jsonb_typeof(p_objetivos) <> 'array' then
    raise exception 'Los objetivos deben enviarse como una lista.';
  end if;

  -- Se valida TODO antes de borrar nada.
  for v_item in select e.value from jsonb_array_elements(p_objetivos) e loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Objetivo de volumen inválido.';
    end if;

    v_muscle := v_item ->> 'muscle';
    if v_muscle is null or not exists (select 1 from public.muscle_groups where codigo = v_muscle) then
      raise exception 'Grupo muscular no válido.';
    end if;
    if v_muscle = any (v_vistos) then
      raise exception 'Un grupo muscular está repetido.';
    end if;
    v_vistos := v_vistos || v_muscle;

    if jsonb_typeof(v_item -> 'series_semanales') is distinct from 'number' then
      raise exception 'Las series semanales deben ser un número.';
    end if;
    v_series := (v_item ->> 'series_semanales')::numeric;
    if v_series <> trunc(v_series) or v_series < 1 or v_series > 100 then
      raise exception 'Las series semanales deben ser un entero entre 1 y 100.';
    end if;
  end loop;

  delete from public.routine_muscle_targets where routine_id = p_routine_id;

  insert into public.routine_muscle_targets (routine_id, muscle, series_semanales)
  select p_routine_id, e.value ->> 'muscle', (e.value ->> 'series_semanales')::smallint
  from jsonb_array_elements(p_objetivos) e;

  return p_routine_id;
end;
$$;

revoke all on function public.set_routine_muscle_targets(uuid, jsonb) from public, anon;
grant execute on function public.set_routine_muscle_targets(uuid, jsonb) to authenticated;

-- 3) duplicate_routine: misma función de la migración 29 + copia de los objetivos de volumen
create or replace function public.duplicate_routine(p_routine_id uuid, p_target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new     uuid;
  v_day     record;
  v_new_day uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede copiar rutinas.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_target_user and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  insert into public.routines (user_id, nombre, objetivo, notas, estado, origen, creado_por, modo_hibrido)
  select p_target_user, nombre, objetivo, notas, 'borrador', 'manual', (select auth.uid()), modo_hibrido
  from public.routines where id = p_routine_id
  returning id into v_new;

  if v_new is null then
    raise exception 'Rutina no encontrada.';
  end if;

  -- Objetivos de volumen por grupo muscular (planificación de la rutina).
  insert into public.routine_muscle_targets (routine_id, muscle, series_semanales)
  select v_new, muscle, series_semanales
  from public.routine_muscle_targets where routine_id = p_routine_id;

  for v_day in
    select * from public.routine_days where routine_id = p_routine_id order by orden
  loop
    insert into public.routine_days (routine_id, orden, nombre, notas)
    values (v_new, v_day.orden, v_day.nombre, v_day.notas)
    returning id into v_new_day;

    -- Se copia la CONFIGURACIÓN de la progresión (tipo, escalera, incremento) y el porcentaje del RM,
    -- pero NO el peso inicial ni el RM de referencia: son datos propios de cada atleta.
    insert into public.routine_exercises
      (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm
    from public.routine_exercises where day_id = v_day.id;
  end loop;

  return v_new;
end;
$$;

revoke all on function public.duplicate_routine(uuid, uuid) from public, anon;
grant execute on function public.duplicate_routine(uuid, uuid) to authenticated;
