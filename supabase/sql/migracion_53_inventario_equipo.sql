-- =====================================================================
-- Migración 53 — Inventario de equipo por atleta (gimnasio y casa)
--
-- Qué hace:
--   Crea athlete_equipment: qué equipo tiene cada atleta en cada lugar y, si aplica,
--   hasta cuántos kg. El asistente de rutinas lo usa para elegir ejercicios de la
--   opción A (gimnasio) y de la opción B (casa).
--
-- Equivalencias con la especificación V2 (user_equipment_inventory):
--   PRIMARY -> 'gimnasio'   HOME -> 'casa'   max_available_weight_kg -> peso_max_kg
--
-- Quién escribe: solo el entrenador (administrador). El atleta puede leer lo suyo.
-- Es ADITIVA: no modifica ni borra datos. Se puede repetir.
-- Requiere: esquema inicial (profiles, is_admin()).
-- Orden: aplicar PRIMERO este SQL y después subir el código.
-- =====================================================================

create table if not exists public.athlete_equipment (
  user_id        uuid not null references public.profiles (id) on delete cascade,
  ubicacion      text not null check (ubicacion in ('gimnasio', 'casa')),
  -- Los primeros siete coinciden con exercises.implemento (migración 40)
  equipo         text not null check (equipo in
    ('barra', 'mancuernas', 'polea', 'maquina', 'disco', 'peso_corporal', 'otro', 'rack', 'banco', 'dominadas')),
  peso_max_kg    numeric(6,2) check (peso_max_kg > 0 and peso_max_kg <= 1000),
  notas          text check (char_length(notas) <= 200),
  actualizado_en timestamptz not null default now(),
  primary key (user_id, ubicacion, equipo)
);

comment on table public.athlete_equipment is
  'Equipo disponible por atleta y lugar (gimnasio o casa). peso_max_kg: tope disponible (por mancuerna, o total en barra).';

alter table public.athlete_equipment enable row level security;

drop policy if exists "athlete_equipment_select" on public.athlete_equipment;
create policy "athlete_equipment_select" on public.athlete_equipment
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "athlete_equipment_insert_admin" on public.athlete_equipment;
create policy "athlete_equipment_insert_admin" on public.athlete_equipment
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "athlete_equipment_update_admin" on public.athlete_equipment;
create policy "athlete_equipment_update_admin" on public.athlete_equipment
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "athlete_equipment_delete_admin" on public.athlete_equipment;
create policy "athlete_equipment_delete_admin" on public.athlete_equipment
  for delete to authenticated
  using (public.is_admin());
