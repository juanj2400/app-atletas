-- =====================================================================
-- MIGRACIÓN 64 · Plantillas propias del asistente de rutinas
--
-- Guarda una propuesta ya ajustada para reutilizarla con otro atleta. Sin datos del atleta
-- (la app quita pesos, RM y pulsaciones antes de guardar). Solo administradores.
-- Requiere el esquema inicial (profiles, is_admin()). No borra ni modifica nada.
-- Aplícala ANTES de subir el código.
-- =====================================================================
create table public.routine_templates (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (char_length(btrim(nombre)) between 2 and 80),
  rutina      jsonb not null check (coalesce(jsonb_typeof(rutina -> 'dias') = 'array', false)),
  creado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create unique index routine_templates_nombre_uidx on public.routine_templates (lower(btrim(nombre)));

alter table public.routine_templates enable row level security;

create policy "routine_templates_admin_all" on public.routine_templates
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
