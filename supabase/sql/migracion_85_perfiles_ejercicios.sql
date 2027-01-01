-- =====================================================================
-- MIGRACIÓN 85 · Perfiles de ejercicios para armar rutinas base
--
-- Guarda listas de ejercicios (con rango de repeticiones opcional) que el entrenador elige antes de
-- generar una rutina base. Solo administradores. No tiene datos de atletas.
-- Requiere el esquema inicial (profiles, is_admin()). No borra ni modifica datos. Se puede repetir.
-- Aplícala ANTES de subir el código.
--
-- `ejercicios`: [{ "exercise_id": uuid, "reps_min": 6, "reps_max": 8 }] (las repeticiones pueden ser null).
-- =====================================================================
create table if not exists public.exercise_profiles (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (char_length(btrim(nombre)) between 2 and 80),
  ejercicios  jsonb not null default '[]'::jsonb
              check (case when jsonb_typeof(ejercicios) = 'array' then jsonb_array_length(ejercicios) <= 200 else false end),
  creado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create unique index if not exists exercise_profiles_nombre_uidx on public.exercise_profiles (lower(btrim(nombre)));

alter table public.exercise_profiles enable row level security;

drop policy if exists "exercise_profiles_admin_all" on public.exercise_profiles;
create policy "exercise_profiles_admin_all" on public.exercise_profiles
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
