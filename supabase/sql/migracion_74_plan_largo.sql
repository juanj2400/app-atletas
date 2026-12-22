-- =====================================================================
-- MIGRACIÓN 74 · Plan largo por semanas (mesociclos, descargas programadas, fecha final)
--
-- Qué hace:
--   1) routine_assignments (mig. 73): template_id pasa a ser opcional (una rutina creada con el asistente puede
--      tener plan sin venir de una base) y se agregan objetivo, fecha_inicio, fecha_fin, plan (jsonb, semana a
--      semana) y macro_id (el macrociclo creado en training_cycles).
--   2) aplicar_plan_largo(...): UNA operación todo o nada que (a) crea el macrociclo y sus mesociclos del atleta
--      en training_cycles, (b) programa sus semanas de descarga en deload_weeks (fechas futuras) y (c) guarda el plan.
--      El plan es guía del entrenador: las cargas siguen saliendo de los motores de progresión.
--   3) activar_descarga: ahora solo choca con una descarga que se SOLAPE con la nueva (antes bloqueaba con cualquiera
--      futura, y ahora puede haber programadas).
--   4) cancelar_descarga: cancela solo la que está EN CURSO (antes cancelaba también las programadas).
--   5) cancelar_descarga_programada(id): quita una descarga que aún no empezó.
-- Requiere las migraciones 24 y 73 y training_cycles (02). Sentencias destructivas: ninguna (sin drop ni delete;
-- solo create or replace y columnas nuevas). Aplícala ANTES de subir el código.
-- =====================================================================
begin;

alter table public.routine_assignments alter column template_id drop not null;
alter table public.routine_assignments
  add column objetivo     text check (objetivo in ('hipertrofia', 'fuerza', 'halterofilia', 'peso')),
  add column fecha_inicio date,
  add column fecha_fin    date,
  add column plan         jsonb,
  add column macro_id     uuid references public.training_cycles (id) on delete set null,
  add constraint routine_assignments_fechas check (fecha_fin is null or fecha_inicio is null or fecha_fin >= fecha_inicio),
  add constraint routine_assignments_plan check (plan is null or jsonb_typeof(plan -> 'semanas') = 'array');

-- ---------------------------------------------------------------------
-- 3. activar_descarga: solo choca con una descarga que se solape
-- ---------------------------------------------------------------------
create or replace function public.activar_descarga(p_user_id uuid, p_fecha_inicio date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_id  uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo el entrenador puede activar una semana de descarga.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and rol = 'client') then
    raise exception 'No se encontró al atleta.';
  end if;
  if p_fecha_inicio is null or abs(p_fecha_inicio - v_hoy) > 1 then
    raise exception 'La fecha de inicio no es válida. Recarga la pantalla e inténtalo de nuevo.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('descarga:' || p_user_id::text, 0));

  if exists (
    select 1 from public.deload_weeks
     where user_id = p_user_id
       and cancelada_en is null
       and fecha_fin >= p_fecha_inicio
       and fecha_inicio <= p_fecha_inicio + 6
  ) then
    raise exception 'Este atleta ya tiene una semana de descarga en esas fechas. Cancélala antes de crear otra.';
  end if;

  insert into public.deload_weeks (user_id, fecha_inicio, fecha_fin, creado_por)
  values (p_user_id, p_fecha_inicio, p_fecha_inicio + 6, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.activar_descarga(uuid, date) from public, anon;
grant execute on function public.activar_descarga(uuid, date) to authenticated;

-- ---------------------------------------------------------------------
-- 4. cancelar_descarga: solo la que está en curso
-- ---------------------------------------------------------------------
create or replace function public.cancelar_descarga(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_n   integer;
begin
  if not public.is_admin() then
    raise exception 'Solo el entrenador puede cancelar una semana de descarga.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('descarga:' || p_user_id::text, 0));

  update public.deload_weeks
     set cancelada_en = now()
   where user_id = p_user_id
     and cancelada_en is null
     and fecha_inicio <= v_hoy
     and fecha_fin >= v_hoy;
  get diagnostics v_n = row_count;

  if v_n = 0 then
    raise exception 'Este atleta no tiene una semana de descarga activa para cancelar.';
  end if;
  return v_n;
end;
$$;
revoke all on function public.cancelar_descarga(uuid) from public, anon;
grant execute on function public.cancelar_descarga(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Quitar una descarga programada (todavía no empieza)
-- ---------------------------------------------------------------------
create or replace function public.cancelar_descarga_programada(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_n   integer;
begin
  if not public.is_admin() then
    raise exception 'Solo el entrenador puede quitar una semana de descarga.';
  end if;
  update public.deload_weeks set cancelada_en = now()
   where id = p_id and cancelada_en is null and fecha_inicio > v_hoy;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception 'Esa semana de descarga ya empezó, ya no existe o ya estaba cancelada.';
  end if;
end;
$$;
revoke all on function public.cancelar_descarga_programada(uuid) from public, anon;
grant execute on function public.cancelar_descarga_programada(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. aplicar_plan_largo
--   p_plan = { nombre?, objetivo, inicio (date, el lunes de la 1.ª semana), fin (date),
--              semanas:   [{ fase, volumen_pct 20-150, intensidad_pct null|30-150, descarga bool, nota? }]  (1 a 52),
--              mesociclos:[{ nombre, fase?, desde, hasta }]  (semanas 1-based, seguidas y sin huecos) }
-- ---------------------------------------------------------------------
create or replace function public.aplicar_plan_largo(p_user uuid, p_routine uuid, p_template uuid, p_plan jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy    date := (now() at time zone 'America/Bogota')::date;
  v_obj    text := p_plan ->> 'objetivo';
  v_ini    date;
  v_fin    date;
  v_n      integer;
  v_sem    jsonb;
  v_meso   jsonb;
  v_i      integer;
  v_prev   integer := 0;
  v_vol    numeric;
  v_int    numeric;
  v_macro  uuid;
  v_asig   uuid;
  v_ini_w  date;
  v_fin_w  date;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede aplicar un plan.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and rol = 'client') then
    raise exception 'No se encontró al atleta.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.routines where id = p_routine and user_id = p_user) then
    raise exception 'La rutina no es de este atleta.' using errcode = 'P0001';
  end if;
  if p_template is not null and not exists (select 1 from public.routine_templates where id = p_template) then
    raise exception 'La rutina base ya no existe.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_plan) is distinct from 'object' or v_obj not in ('hipertrofia', 'fuerza', 'halterofilia', 'peso')
     or jsonb_typeof(p_plan -> 'semanas') is distinct from 'array' or jsonb_typeof(p_plan -> 'mesociclos') is distinct from 'array' then
    raise exception 'El plan no es válido.' using errcode = 'P0001';
  end if;
  v_ini := (p_plan ->> 'inicio')::date;
  v_fin := (p_plan ->> 'fin')::date;
  v_n   := jsonb_array_length(p_plan -> 'semanas');
  if v_ini is null or v_fin is null or v_n not between 1 and 52 or v_fin < v_ini
     or v_fin > v_ini + v_n * 7 - 1 or v_fin <= v_ini + (v_n - 1) * 7 - 1 then
    raise exception 'Las fechas del plan no coinciden con sus semanas (máximo 52).' using errcode = 'P0001';
  end if;
  if v_fin < v_hoy then
    raise exception 'La fecha final del plan ya pasó.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('descarga:' || p_user::text, 0));

  if exists (select 1 from public.routine_assignments where routine_id = p_routine and macro_id is not null) then
    raise exception 'Esta rutina ya tiene un plan aplicado.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.training_cycles where user_id = p_user and nivel = 'macrociclo'
             and fecha_inicio <= v_fin and v_ini <= fecha_fin) then
    raise exception 'Las fechas del plan se solapan con un macrociclo que este atleta ya tiene.' using errcode = 'P0001';
  end if;

  -- Semanas
  for v_i in 1 .. v_n loop
    v_sem := p_plan -> 'semanas' -> (v_i - 1);
    v_vol := (v_sem ->> 'volumen_pct')::numeric;
    v_int := (v_sem ->> 'intensidad_pct')::numeric;
    if v_vol is null or v_vol not between 20 and 150
       or (v_int is not null and v_int not between 30 and 150)
       or coalesce(length(v_sem ->> 'nota'), 0) > 200
       or coalesce(length(v_sem ->> 'fase'), 0) not between 2 and 40 then
      raise exception 'La semana % del plan no es válida (volumen 20–150 %%, intensidad 30–150 %%, fase de 2 a 40 letras).', v_i using errcode = 'P0001';
    end if;
  end loop;

  -- Mesociclos: seguidos, sin huecos, cubren todas las semanas
  for v_i in 0 .. jsonb_array_length(p_plan -> 'mesociclos') - 1 loop
    v_meso := p_plan -> 'mesociclos' -> v_i;
    if (v_meso ->> 'desde')::integer <> v_prev + 1 or (v_meso ->> 'hasta')::integer < (v_meso ->> 'desde')::integer
       or (v_meso ->> 'hasta')::integer > v_n or coalesce(length(btrim(v_meso ->> 'nombre')), 0) not between 2 and 80 then
      raise exception 'Los mesociclos del plan no son válidos.' using errcode = 'P0001';
    end if;
    v_prev := (v_meso ->> 'hasta')::integer;
  end loop;
  if v_prev <> v_n then
    raise exception 'Los mesociclos no cubren todas las semanas del plan.' using errcode = 'P0001';
  end if;

  -- Descargas programadas: no pueden solaparse con las que ya tiene
  for v_i in 1 .. v_n loop
    v_sem := p_plan -> 'semanas' -> (v_i - 1);
    if coalesce((v_sem ->> 'descarga')::boolean, false) then
      v_ini_w := v_ini + (v_i - 1) * 7;
      if v_ini_w + 6 >= v_hoy then
        if exists (select 1 from public.deload_weeks where user_id = p_user and cancelada_en is null
                   and fecha_inicio <= v_ini_w + 6 and fecha_fin >= v_ini_w) then
          raise exception 'La semana de descarga del % choca con otra que el atleta ya tiene.', v_ini_w using errcode = 'P0001';
        end if;
        insert into public.deload_weeks (user_id, fecha_inicio, fecha_fin, creado_por)
        values (p_user, v_ini_w, v_ini_w + 6, auth.uid());
      end if;
    end if;
  end loop;

  insert into public.training_cycles (user_id, nivel, nombre, objetivo, fecha_inicio, fecha_fin)
  values (p_user, 'macrociclo', coalesce(nullif(btrim(p_plan ->> 'nombre'), ''), 'Plan ' || v_obj), v_obj, v_ini, v_fin)
  returning id into v_macro;

  for v_i in 0 .. jsonb_array_length(p_plan -> 'mesociclos') - 1 loop
    v_meso := p_plan -> 'mesociclos' -> v_i;
    v_ini_w := v_ini + ((v_meso ->> 'desde')::integer - 1) * 7;
    v_fin_w := least(v_ini + (v_meso ->> 'hasta')::integer * 7 - 1, v_fin);
    insert into public.training_cycles (user_id, parent_id, nivel, nombre, fase, objetivo, fecha_inicio, fecha_fin)
    values (p_user, v_macro, 'mesociclo', btrim(v_meso ->> 'nombre'), nullif(btrim(v_meso ->> 'fase'), ''), v_obj, v_ini_w, v_fin_w);
  end loop;

  insert into public.routine_assignments (template_id, user_id, routine_id, objetivo, fecha_inicio, fecha_fin, plan, macro_id)
  values (p_template, p_user, p_routine, v_obj, v_ini, v_fin, p_plan, v_macro)
  on conflict (routine_id) where routine_id is not null
  do update set objetivo = excluded.objetivo, fecha_inicio = excluded.fecha_inicio, fecha_fin = excluded.fecha_fin,
                plan = excluded.plan, macro_id = excluded.macro_id,
                template_id = coalesce(public.routine_assignments.template_id, excluded.template_id)
  returning id into v_asig;
  return v_asig;
end;
$$;
revoke all on function public.aplicar_plan_largo(uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.aplicar_plan_largo(uuid, uuid, uuid, jsonb) to authenticated;

commit;
