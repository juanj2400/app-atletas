-- =====================================================================
-- Migración 35 — Pausa en máximo estiramiento + control del 1RM por ejercicio
--
-- Qué hace:
--   1) routine_exercises.pausa_estiramiento: el entrenador indica si el ejercicio se hace
--      con pausa en la fase de máximo estiramiento (por defecto: no).
--   2) routine_logs.con_pausa: cada serie guarda con qué variante se hizo. La app la manda
--      al registrar (copiada de la rutina en ese momento, también sin señal). Si el
--      entrenador cambia la opción después, las series ya hechas NO cambian de variante.
--   3) Las vistas v_athlete_prs y v_best_reps_by_weight separan la variante normal de la
--      variante con pausa: son récords distintos y nunca se mezclan. Se agrega al final
--      la columna con_pausa (el resto de columnas queda igual).
--   4) exercises.calcula_1rm: el entrenador decide si un ejercicio estima 1RM (Epley) o
--      solo guarda su récord (mejor peso y repeticiones). aplica_1rm de la vista pasa a ser
--         tipo_ejercicio <> 'aislado'  Y  calcula_1rm
--      Los aislados siguen sin 1RM pase lo que pase (invariante 12).
--   5) Corrige el catálogo base: las hiperextensiones (compuestas pero accesorias) dejan
--      de estimar 1RM. «Puente de glúteos» y «Buenos días» NO se tocan: el entrenador
--      decide desde la biblioteca de ejercicios.
--   6) duplicate_routine (base: migración 33, con objetivos de volumen) y duplicate_routine_day
--      (base: migración 34) copian pausa_estiramiento; foto_rutina (base: migración 29) lo
--      incluye en el historial de periodos.
--
-- Requiere: migraciones 04, 07, 15, 22, 27, 29, 33 y 34.
-- No contiene sentencias destructivas (sin drop ni delete); los UPDATE llevan WHERE.
-- Aplicar PRIMERO este SQL y después subir el código.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Pausa en máximo estiramiento: en la rutina y en cada serie
-- ---------------------------------------------------------------------
alter table public.routine_exercises
  add column if not exists pausa_estiramiento boolean not null default false;

comment on column public.routine_exercises.pausa_estiramiento is
  'true si el ejercicio se hace con pausa en la fase de máximo estiramiento (variante distinta en Récords).';

alter table public.routine_logs
  add column if not exists con_pausa boolean not null default false;

comment on column public.routine_logs.con_pausa is
  'Variante de la serie: true = con pausa en máximo estiramiento. La manda la app al registrar; no cambia si la rutina cambia después.';

-- ---------------------------------------------------------------------
-- 2) El entrenador controla si un ejercicio estima 1RM
-- ---------------------------------------------------------------------
alter table public.exercises
  add column if not exists calcula_1rm boolean not null default true;

comment on column public.exercises.calcula_1rm is
  'false = solo récord (mejor peso y repeticiones por peso), sin 1RM estimado, aunque no sea aislado. Los aislados nunca estiman 1RM.';

-- Catálogo base: hiperextensiones = compuestas pero accesorias (sin 1RM).
-- Solo toca los ejercicios cuyo nombre empieza por «Hiperextensión». Si no existen, no hace nada.
update public.exercises
   set calcula_1rm = false
 where nombre ilike 'hiperextensi%';

-- ---------------------------------------------------------------------
-- 3) Vista de récords personales: una fila por ejercicio Y variante
-- ---------------------------------------------------------------------
create or replace view public.v_athlete_prs
with (security_invoker = true) as
with calc as (
  select
    rl.user_id, rl.exercise_id, rl.peso_kg, rl.repeticiones, rl.rpe, rl.realizado_en,
    rl.con_pausa,
    e.tipo_ejercicio,
    (e.tipo_ejercicio <> 'aislado' and e.calcula_1rm) as aplica_1rm,
    case when e.tipo_ejercicio = 'aislado' or not e.calcula_1rm then null   -- sin estimación
         when rl.repeticiones = 1 then rl.peso_kg
         else round(rl.peso_kg * (1 + rl.repeticiones / 30.0), 1)
    end as e1rm_kg
  from public.routine_logs rl
  join public.exercises e on e.id = rl.exercise_id
  where rl.peso_kg > 0
),
ranked as (
  select calc.*,
         row_number() over (
           -- la variante con pausa y la normal compiten por separado
           partition by user_id, exercise_id, con_pausa
           -- con 1RM: mayor 1RM; sin 1RM: mayor peso y luego más repeticiones.
           -- En ambos, a igualdad gana la serie más antigua.
           order by case when aplica_1rm then e1rm_kg else peso_kg end desc,
                    case when aplica_1rm then 0 else repeticiones end desc,
                    realizado_en asc
         ) as rn
  from calc
)
select
  r.user_id, r.exercise_id,
  e.nombre as ejercicio, e.grupo_muscular,
  r.peso_kg, r.repeticiones, r.rpe, r.e1rm_kg,
  r.realizado_en as fecha_pr,
  r.tipo_ejercicio, r.aplica_1rm,
  r.con_pausa
from ranked r
join public.exercises e on e.id = r.exercise_id
where r.rn = 1;

-- ---------------------------------------------------------------------
-- 4) Mejores repeticiones por peso: también separadas por variante
-- ---------------------------------------------------------------------
create or replace view public.v_best_reps_by_weight
with (security_invoker = true) as
select distinct on (rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg)
  rl.user_id,
  rl.exercise_id,
  rl.peso_kg,
  rl.repeticiones   as reps_max,
  rl.rpe,
  rl.realizado_en   as fecha_mejor,
  count(*) over (
    partition by rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg
  )                 as series_totales,
  rl.con_pausa
from public.routine_logs rl
where rl.peso_kg > 0
order by rl.user_id, rl.exercise_id, rl.con_pausa, rl.peso_kg,
         rl.repeticiones desc,
         rl.realizado_en asc;

-- ---------------------------------------------------------------------
-- 5) duplicate_routine: copia también pausa_estiramiento
--    Misma función de la migración 33 (copia también los objetivos de volumen) + la columna nueva.
-- ---------------------------------------------------------------------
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

    -- Se copia la CONFIGURACIÓN de la progresión y el porcentaje del RM, pero NO el peso
    -- inicial ni el RM de referencia (datos propios de cada atleta).
    insert into public.routine_exercises
      (day_id, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
       progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento)
    select v_new_day, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
           progresion_tipo, escalera, incremento_kg, bloque, porcentaje_rm, pausa_estiramiento
    from public.routine_exercises where day_id = v_day.id;
  end loop;

  return v_new;
end;
$$;

revoke all on function public.duplicate_routine(uuid, uuid) from public, anon;
grant execute on function public.duplicate_routine(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5b) duplicate_routine_day: copia también pausa_estiramiento (misma función de la migración 34)
-- ---------------------------------------------------------------------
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
     porcentaje_rm, rm_referencia_kg, pausa_estiramiento)
  select v_nuevo, exercise_id, orden, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg,
         peso_sugerido_kg, notas, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, bloque,
         porcentaje_rm, rm_referencia_kg, pausa_estiramiento
  from public.routine_exercises where day_id = p_day_id
  order by orden, created_at, id;

  return v_nuevo;
end;
$$;

revoke all on function public.duplicate_routine_day(uuid, text) from public, anon;
grant execute on function public.duplicate_routine_day(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 6) foto_rutina: la rutina completa como JSON, ahora con pausa_estiramiento
--    Misma función de la migración 29 (`security invoker`: respeta RLS).
-- ---------------------------------------------------------------------
create or replace function public.foto_rutina(p_routine_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rutina_nombre', r.nombre,
    'modo_hibrido',  r.modo_hibrido,
    'dias', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id',    d.id,
          'orden', d.orden,
          'nombre', d.nombre,
          'notas', d.notas,
          'ejercicios', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id',                 e.id,
                'exercise_id',        e.exercise_id,
                'nombre',             x.nombre,
                'orden',              e.orden,
                'bloque',             e.bloque,
                'series',             e.series,
                'reps_min',           e.reps_min,
                'reps_max',           e.reps_max,
                'rpe_objetivo',       e.rpe_objetivo,
                'pide_rpe',           e.pide_rpe,
                'descanso_seg',       e.descanso_seg,
                'peso_sugerido_kg',   e.peso_sugerido_kg,
                'notas',              e.notas,
                'progresion_tipo',    e.progresion_tipo,
                'escalera',           e.escalera,
                'incremento_kg',      e.incremento_kg,
                'peso_inicial_kg',    e.peso_inicial_kg,
                'porcentaje_rm',      e.porcentaje_rm,
                'rm_referencia_kg',   e.rm_referencia_kg,
                'pausa_estiramiento', e.pausa_estiramiento
              ) order by e.orden, e.created_at, e.id
            )
            from public.routine_exercises e
            join public.exercises x on x.id = e.exercise_id
            where e.day_id = d.id
          ), '[]'::jsonb)
        ) order by d.orden, d.created_at, d.id
      )
      from public.routine_days d
      where d.routine_id = r.id
    ), '[]'::jsonb)
  )
  from public.routines r
  where r.id = p_routine_id;
$$;

revoke all on function public.foto_rutina(uuid) from public, anon;
grant execute on function public.foto_rutina(uuid) to authenticated;
