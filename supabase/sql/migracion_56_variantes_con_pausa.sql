-- =====================================================================
-- Migración 56 — Variante «con pausa» como ejercicio propio de la biblioteca
--
-- Problema que resuelve: la pausa en el máximo estiramiento era un interruptor oculto en cada fila
-- de la rutina (`routine_exercises.pausa_estiramiento`). No se veía en el nombre y el atleta no
-- distinguía a simple vista «Sentadilla» de «Sentadilla con pausa».
--
-- Qué hace: la variante pasa a ser un ejercicio normal de la biblioteca llamado
-- «<nombre> · con pausa». Así el nombre se ve en la rutina, en el entreno, en Récords y en Cargas,
-- y los récords, el 1RM y los motores de progresión se separan solos por `exercise_id`.
--   * `exercises.variante_de_id`: enlaza la variante con su ejercicio normal (máx. UNA variante por
--     ejercicio). Si se elimina el ejercicio normal, la variante queda suelta (`on delete set null`).
--   * RPC `crear_variante_pausa(p_exercise_id)` (solo admin): crea la variante copiando el ejercicio
--     (tipo, implemento, restringido, 1RM, video, pista, descripción y músculos). NO copia `basico_de`
--     (el tope de 3 básicos por objetivo no debe llenarse con variantes). Es idempotente: si ya existe,
--     devuelve la que hay. No se crea para isométricos, halterofilia ni para otra variante.
--   * RPC `cambiar_variante_pausa(p_routine_exercise_id, p_con_pausa)` (solo admin): cambia una fila
--     de la rutina entre el ejercicio normal y su variante (la crea si hace falta). Reutiliza
--     `reemplazar_ejercicio_rutina` (conserva orden, series, reps, descanso, notas y progresión;
--     reinicia peso inicial, RM de referencia y % del RM) y deja `pausa_estiramiento = false`, porque
--     la pausa ya la indica el ejercicio.
--
-- Lo que NO cambia (historial intacto):
--   * `routine_exercises.pausa_estiramiento`, `routine_logs.con_pausa` y `user_exercise_state.con_pausa`
--     se conservan. Las filas y series antiguas «con pausa» siguen leyéndose igual en Récords y motores.
--   * Las series ya hechas NO se reasignan a la variante nueva (sigue siendo decisión del entrenador).
--
-- Requiere: migraciones 35 (pausa), 38 (reemplazar_ejercicio_rutina), 40 (implemento y basico_de),
--           46 (es_isometrico) y 47 (pista_sensacion).
-- Orden: aplicar PRIMERO este SQL y después subir el código.
-- Sin sentencias destructivas sobre datos: el único `drop` es de la restricción de esta misma
-- migración (para poder ejecutarla de nuevo). Sin delete.
-- =====================================================================

-- 1) Enlace de la variante con su ejercicio normal
alter table public.exercises
  add column if not exists variante_de_id uuid references public.exercises (id) on delete set null;

alter table public.exercises
  drop constraint if exists exercises_variante_distinta;
alter table public.exercises
  add constraint exercises_variante_distinta
  check (variante_de_id is null or variante_de_id <> id);

-- Un ejercicio normal tiene como máximo UNA variante con pausa.
create unique index if not exists exercises_una_variante_pausa_idx
  on public.exercises (variante_de_id)
  where variante_de_id is not null;

comment on column public.exercises.variante_de_id is
  'Si no es null, este ejercicio es la variante «con pausa» del ejercicio indicado (nombre «<nombre> · con pausa»). Máximo una por ejercicio.';


-- 2) Crear (o encontrar) la variante con pausa de un ejercicio
create or replace function public.crear_variante_pausa(p_exercise_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base   public.exercises%rowtype;
  v_id     uuid;
  v_nombre text;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede crear variantes de ejercicios.' using errcode = '42501';
  end if;

  select * into v_base from public.exercises where id = p_exercise_id;
  if not found then
    raise exception 'El ejercicio no existe en la biblioteca.' using errcode = 'P0001';
  end if;
  if v_base.variante_de_id is not null then
    raise exception 'Este ejercicio ya es una variante con pausa: crea la variante desde el ejercicio normal.' using errcode = 'P0001';
  end if;
  if v_base.es_isometrico then
    raise exception 'Un ejercicio isométrico no tiene variante con pausa.' using errcode = 'P0001';
  end if;
  if v_base.tipo_ejercicio = 'halterofilia' then
    raise exception 'Los ejercicios de halterofilia no llevan variante con pausa.' using errcode = 'P0001';
  end if;

  -- Idempotente: si ya existe, se devuelve la que hay.
  select id into v_id from public.exercises where variante_de_id = p_exercise_id;
  if found then
    return v_id;
  end if;

  v_nombre := v_base.nombre || ' · con pausa';
  if exists (select 1 from public.exercises where nombre = v_nombre) then
    raise exception 'Ya existe un ejercicio llamado «%». Cámbiale el nombre o elimínalo para poder crear la variante.', v_nombre
      using errcode = 'P0001';
  end if;

  insert into public.exercises (
    nombre, grupo_muscular, descripcion, video_url, restringido,
    tipo_ejercicio, calcula_1rm, implemento, es_isometrico, pista_sensacion, variante_de_id
  ) values (
    v_nombre, v_base.grupo_muscular, v_base.descripcion, v_base.video_url, v_base.restringido,
    v_base.tipo_ejercicio, v_base.calcula_1rm, v_base.implemento, false, v_base.pista_sensacion, p_exercise_id
  )
  returning id into v_id;

  insert into public.exercise_muscles (exercise_id, muscle, factor)
  select v_id, em.muscle, em.factor
    from public.exercise_muscles em
   where em.exercise_id = p_exercise_id;

  return v_id;
end;
$$;

revoke all on function public.crear_variante_pausa(uuid) from public, anon;
grant execute on function public.crear_variante_pausa(uuid) to authenticated;


-- 3) Cambiar una fila de la rutina entre el ejercicio normal y su variante con pausa
--    Devuelve { exercise_id, nombre } del ejercicio que quedó en la fila.
create or replace function public.cambiar_variante_pausa(
  p_routine_exercise_id uuid,
  p_con_pausa           boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila     public.routine_exercises%rowtype;
  v_ej       public.exercises%rowtype;
  v_destino  uuid;
  v_nombre   text;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede cambiar la variante de un ejercicio.' using errcode = '42501';
  end if;

  select * into v_fila from public.routine_exercises where id = p_routine_exercise_id for update;
  if not found then
    raise exception 'El ejercicio de la rutina ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  select * into v_ej from public.exercises where id = v_fila.exercise_id;

  if v_fila.tiempo_seg is not null or v_ej.es_isometrico then
    raise exception 'Un ejercicio isométrico no tiene variante con pausa.' using errcode = 'P0001';
  end if;
  if v_fila.bloque = 'halterofilia' or v_ej.tipo_ejercicio = 'halterofilia' then
    raise exception 'La halterofilia no lleva variante con pausa.' using errcode = 'P0001';
  end if;

  if p_con_pausa then
    if v_ej.variante_de_id is not null then
      raise exception 'Este ejercicio ya es la variante con pausa.' using errcode = 'P0001';
    end if;
    v_destino := public.crear_variante_pausa(v_ej.id);
  else
    if v_ej.variante_de_id is null then
      -- Fila antigua con el interruptor de pausa activo: solo se apaga, el ejercicio ya es el normal.
      if v_fila.pausa_estiramiento then
        update public.routine_exercises set pausa_estiramiento = false where id = v_fila.id;
        return jsonb_build_object('exercise_id', v_ej.id, 'nombre', v_ej.nombre);
      end if;
      raise exception 'Este ejercicio ya es la versión normal.' using errcode = 'P0001';
    end if;
    v_destino := v_ej.variante_de_id;
  end if;

  -- Cambio de ejercicio con las reglas de siempre (conserva el contexto; reinicia cargas propias).
  perform public.reemplazar_ejercicio_rutina(v_fila.id, v_destino);

  -- La pausa ahora la indica el ejercicio: el interruptor antiguo queda apagado.
  update public.routine_exercises set pausa_estiramiento = false
   where id = v_fila.id and pausa_estiramiento;

  select nombre into v_nombre from public.exercises where id = v_destino;
  return jsonb_build_object('exercise_id', v_destino, 'nombre', v_nombre);
end;
$$;

revoke all on function public.cambiar_variante_pausa(uuid, boolean) from public, anon;
grant execute on function public.cambiar_variante_pausa(uuid, boolean) to authenticated;
