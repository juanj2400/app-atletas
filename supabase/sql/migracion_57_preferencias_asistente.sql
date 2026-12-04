-- =====================================================================
-- Migración 57 — Respuestas guardadas del asistente de rutinas
--
-- Qué hace:
--   Crea athlete_assistant_prefs: una fila por atleta con lo último que respondió el
--   entrenador en el asistente (nivel, articulaciones a cuidar y cardio) para
--   precargarlo la próxima vez.
--
-- Quién lee y escribe: solo el entrenador (administrador). El atleta no tiene acceso.
-- Es ADITIVA: no modifica ni borra datos. Se puede repetir.
-- (El «drop policy if exists» solo reemplaza las políticas de esta misma tabla.)
-- Requiere: esquema inicial (profiles, is_admin()).
-- Orden: aplicar PRIMERO este SQL y después subir el código.
-- =====================================================================

create table if not exists public.athlete_assistant_prefs (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  nivel            text not null check (nivel in ('principiante', 'intermedio', 'avanzado')),
  articulaciones   text[] not null default '{}' check (articulaciones <@ array
    ['hombro', 'codo', 'muneca', 'lumbar', 'cadera', 'rodilla', 'tobillo']::text[]),
  cardio_dias      smallint not null default 0 check (cardio_dias between 0 and 7),
  cardio_modalidad text not null default 'caminadora' check (cardio_modalidad in
    ('caminadora', 'eliptica', 'bicicleta', 'remo', 'escaladora', 'otro')),
  -- null = usar los minutos propios del objetivo
  cardio_minutos   smallint check (cardio_minutos between 1 and 300),
  cardio_objetivo  text not null default 'salud' check (cardio_objetivo in ('salud', 'grasa', 'condicion')),
  cardio_impacto   text not null default 'bajo' check (cardio_impacto in ('bajo', 'mixto', 'alto')),
  cardio_momento   text not null default 'despues' check (cardio_momento in ('despues', 'aparte', 'dias')),
  actualizado_en   timestamptz not null default now()
);

comment on table public.athlete_assistant_prefs is
  'Últimas respuestas del asistente de rutinas por atleta (nivel, articulaciones y cardio). Solo administrador.';

alter table public.athlete_assistant_prefs enable row level security;

drop policy if exists "athlete_assistant_prefs_admin" on public.athlete_assistant_prefs;
create policy "athlete_assistant_prefs_admin" on public.athlete_assistant_prefs
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
