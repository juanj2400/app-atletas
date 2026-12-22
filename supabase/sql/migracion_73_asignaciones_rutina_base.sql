-- =====================================================================
-- MIGRACIÓN 73 · Asignaciones de rutinas base (plantillas) a atletas
--
-- Una «rutina base» es una fila de routine_templates (migración 64, sin pesos ni datos del atleta).
-- Al asignarla a un atleta, la app crea una rutina NORMAL en borrador para él (ajustada a su lista negra,
-- lesiones e inventario) y guarda aquí el vínculo, para que el entrenador vea a quién se la asignó.
-- Editar la rutina del atleta NO cambia la base ni a los demás atletas.
-- Solo administradores (el atleta no lee esta tabla). Requiere la migración 64 y el esquema inicial.
-- No borra ni modifica nada existente. Aplícala ANTES de subir el código.
-- =====================================================================
create table public.routine_assignments (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.routine_templates (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  routine_id  uuid references public.routines (id) on delete set null,
  creado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index routine_assignments_template_idx on public.routine_assignments (template_id);
create index routine_assignments_user_idx on public.routine_assignments (user_id);
create unique index routine_assignments_routine_uidx on public.routine_assignments (routine_id) where routine_id is not null;

alter table public.routine_assignments enable row level security;

create policy "routine_assignments_admin_all" on public.routine_assignments
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
