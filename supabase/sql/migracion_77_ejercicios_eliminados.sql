-- =====================================================================
-- MIGRACIÓN 77 · Ejercicios eliminados (borrado lógico)
--
-- Un ejercicio con uso (en rutinas, con series o cierres de atletas) NO se puede borrar de verdad: las claves
-- foráneas son `on delete restrict` y se perdería el historial. Esta columna permite «eliminarlo» igual desde la
-- biblioteca: desaparece de la lista y de los selectores, no se propone en rutinas nuevas, pero la fila se
-- conserva, así que las rutinas ya armadas y el historial siguen mostrando su nombre. Se puede restaurar.
-- Solo agrega una columna con valor por defecto: no borra ni cambia datos. Aplícala ANTES de subir el código.
-- =====================================================================
alter table public.exercises
  add column if not exists eliminado boolean not null default false;

comment on column public.exercises.eliminado is
  'true = eliminado de la biblioteca (borrado lógico): no se ofrece al asignar, pero conserva el historial y las rutinas ya armadas.';
