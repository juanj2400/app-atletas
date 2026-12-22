-- =====================================================================
-- MIGRACIÓN 76 · Notas del entrenador a un atleta (ventana emergente del día)
--
-- El entrenador escribe una nota o recomendación para UN atleta. Se guarda con la fecha LOCAL del día en que se
-- envía (`fecha`, la manda la app con fechaLocalISO) y el atleta la ve como ventana emergente en «Entrenar» solo
-- ese día (el filtro por fecha lo hace la app; la fila queda como historial para el entrenador).
-- Solo el entrenador escribe; el atleta solo LEE las suyas. No toca nada existente ni borra datos.
-- Aplícala ANTES de subir el código.
-- =====================================================================
create table public.athlete_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  texto       text not null check (char_length(btrim(texto)) between 1 and 600),
  fecha       date not null,
  creado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index athlete_notes_user_fecha_idx on public.athlete_notes (user_id, fecha desc);

alter table public.athlete_notes enable row level security;

create policy "athlete_notes_admin_all" on public.athlete_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "athlete_notes_atleta_select" on public.athlete_notes
  for select to authenticated using (user_id = auth.uid());
