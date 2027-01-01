-- =====================================================================
-- MIGRACIÓN 84: RM de referencia en ejercicios de fuerza (sentadillas, banca, peso muerto)
--
-- Requiere la 29. Aplícala ANTES de subir el código. Se puede repetir.
--
-- Antes `rm_referencia_kg` solo se podía guardar si la fila tenía `porcentaje_rm`
-- (halterofilia). Se quita esa regla para guardar el RM que el entrenador escribe al
-- asignar una rutina. Sentencia `drop constraint`: no borra filas ni datos.
-- El tope del RM (0–1000 kg) se mantiene.
-- =====================================================================
alter table public.routine_exercises
  drop constraint if exists routine_exercises_rm_requiere_porcentaje;

comment on column public.routine_exercises.rm_referencia_kg is
  'RM de este atleta en el ejercicio (kg): % del RM en halterofilia y punto de partida en fuerza. No se copia con duplicate_routine.';
