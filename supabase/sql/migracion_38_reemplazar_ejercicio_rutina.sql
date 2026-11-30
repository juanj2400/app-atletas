-- =====================================================================
-- Migración 38 — Reemplazar un ejercicio de un día de la rutina
--
-- Problema que resuelve: para cambiar un ejercicio por otro el entrenador tenía que quitarlo
-- y agregar el nuevo desde cero (perdiendo orden, bloque, series, repeticiones, RPE, descanso,
-- notas y progresión).
--
-- Qué hace: crea la RPC `reemplazar_ejercicio_rutina(p_routine_exercise_id, p_exercise_id)`
-- (solo admin). Cambia el ejercicio de esa fila de `routine_exercises` y CONSERVA su contexto:
-- día, orden, bloque (musculación/halterofilia), series, repeticiones, RPE (y si se pide),
-- descanso, notas, variante con pausa y el tipo de progresión con su escalera e incremento.
--
-- Lo que se REINICIA porque era propio del ejercicio anterior (el entrenador lo vuelve a poner):
--   * peso_inicial_kg, peso_sugerido_kg y rm_referencia_kg (cargas del atleta en OTRO movimiento).
--   * porcentaje_rm, salvo que la fila siga siendo de halterofilia (bloque halterofilia o el nuevo
--     ejercicio es de tipo halterofilia), porque la regla de la migración 30 lo exige.
--
-- Historial del atleta (no se pierde nada):
--   * El trigger de la migración 22 toma la «foto» de la rutina ANTES del cambio (si hubo series
--     nuevas), así que el periodo anterior queda guardado con el ejercicio viejo.
--   * Las series (`routine_logs`) y cierres (`exercise_closures`) que el atleta hizo con el
--     ejercicio anterior se DESENLAZAN de esta fila (`routine_exercise_id = null`), igual que ya
--     pasa al quitar un ejercicio. Conservan su `exercise_id`, por eso los récords y el historial
--     por ejercicio siguen intactos, y el nuevo ejercicio no hereda series ni cierres del viejo.
--
-- Decisiones:
--   * `create or replace`: se puede ejecutar de nuevo. No toca tablas ni datos al crearla.
--   * Elegir el mismo ejercicio que ya tiene la fila da error (no hay nada que reemplazar).
--   * No bloquea ejercicios restringidos ni de la lista negra: eso lo avisa la pantalla.
--
-- Requiere: migraciones 04 (routine_exercises), 13 (exercise_closures), 15 (tipo_ejercicio),
--           22 (versionado) y 30 (validar_porcentaje_rm).
-- Orden: aplicar PRIMERO este SQL y después subir el código.
-- Sin sentencias destructivas: no hay drop ni delete (solo update dentro de la función, al usarla).
-- =====================================================================

create or replace function public.reemplazar_ejercicio_rutina(
  p_routine_exercise_id uuid,
  p_exercise_id         uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.routine_exercises%rowtype;
  v_tipo text;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede reemplazar ejercicios de una rutina.' using errcode = '42501';
  end if;

  select * into v_fila from public.routine_exercises where id = p_routine_exercise_id for update;
  if not found then
    raise exception 'El ejercicio de la rutina ya no existe. Recarga la pantalla.' using errcode = 'P0001';
  end if;

  select e.tipo_ejercicio into v_tipo from public.exercises e where e.id = p_exercise_id;
  if not found then
    raise exception 'El ejercicio elegido no existe en la biblioteca.' using errcode = 'P0001';
  end if;

  if v_fila.exercise_id = p_exercise_id then
    raise exception 'Elige un ejercicio distinto al que ya está en el día.' using errcode = 'P0001';
  end if;

  -- 1) Cambio de ejercicio. El trigger de versionado (migración 22) guarda antes la foto de la
  --    rutina si el atleta ya tiene series nuevas; el de la migración 30 revisa el porcentaje.
  update public.routine_exercises re
     set exercise_id      = p_exercise_id,
         peso_inicial_kg  = null,
         peso_sugerido_kg = null,
         rm_referencia_kg = null,
         porcentaje_rm    = case
                              when re.bloque = 'halterofilia' or v_tipo = 'halterofilia' then re.porcentaje_rm
                              else null
                            end
   where re.id = p_routine_exercise_id;

  -- 2) Lo que el atleta hizo con el ejercicio anterior deja de colgar de esta fila.
  --    (Va DESPUÉS del paso 1: la foto de la migración 22 cuenta las series por este enlace.)
  update public.routine_logs
     set routine_exercise_id = null
   where routine_exercise_id = p_routine_exercise_id
     and exercise_id <> p_exercise_id;

  update public.exercise_closures
     set routine_exercise_id = null
   where routine_exercise_id = p_routine_exercise_id
     and exercise_id <> p_exercise_id;

  return p_routine_exercise_id;
end;
$$;

revoke all on function public.reemplazar_ejercicio_rutina(uuid, uuid) from public, anon;
grant execute on function public.reemplazar_ejercicio_rutina(uuid, uuid) to authenticated;
