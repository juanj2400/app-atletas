-- =====================================================================
-- Migración 47 — «Qué debo sentir» en el ejercicio y nota al terminar el día
--
-- Qué hace:
--   1) exercises.pista_sensacion (text, nullable, 1–300 caracteres): pista práctica de intención que ve el
--      atleta durante la serie (ej.: «Presiona la cadera contra el banco y aprieta el glúteo arriba»).
--      Los músculos que se muestran junto a la pista salen de exercise_muscles (ya existente, migración 06).
--      exercises.descripcion («cómo se hace») NO se toca: deja de mostrarse al atleta, pero se conserva.
--   2) routine_day_completions.nota (text, nullable, 1–500 caracteres): nota opcional que el atleta escribe
--      al pulsar «Terminar rutina». La política de insert del atleta (migración 14) no cambia: la nota viaja
--      en el mismo insert. El atleta sigue sin poder modificar ni borrar el registro.
--
-- Requiere: migraciones 06 (exercise_muscles), 14 (routine_day_completions) y esquema inicial (exercises).
-- Sin sentencias destructivas (sin drop ni delete). Se puede repetir sin daño (add column if not exists).
-- Orden: aplicar PRIMERO este SQL y después subir el código (la pantalla del día ya pide estas columnas).
-- =====================================================================

alter table public.exercises
  add column if not exists pista_sensacion text
  check (pista_sensacion is null or char_length(pista_sensacion) between 1 and 300);

comment on column public.exercises.pista_sensacion is
  'Pista de intención «qué debo sentir» que ve el atleta durante la serie. Null = sin pista (solo se muestran los músculos).';

alter table public.routine_day_completions
  add column if not exists nota text
  check (nota is null or char_length(nota) between 1 and 500);

comment on column public.routine_day_completions.nota is
  'Nota opcional del atleta al terminar el día (cómo se sintió, molestias, etc.). Null = sin nota.';
