-- =====================================================================
-- Migración 32 — Elecciones del atleta entre las opciones de cada comida (paso 46)
--
-- Qué hace:
--   Crea `meal_choices`: cada vez que el atleta elige la opción (1, 2 o 3) que va a tomar en
--   una comida, se INSERTA una fila (fecha local, nombre de la comida, opción). Para saber
--   cuál es la elección vigente de un día se toma la más reciente (`elegido_en`) de cada
--   comida: cambiar de opinión es una fila nueva, no una edición.
--
-- Decisiones:
--   * Solo inserción para el atleta (como los check-ins): así la cola sin internet
--     (lib/colaOffline.js, que solo inserta y trata 23505 como «ya subido») funciona igual.
--     El `id` lo genera el celular: reintentar el mismo registro nunca duplica.
--   * Se guarda el NOMBRE de la comida (no un enlace a `meals`): `set_meal_plan` recrea las
--     comidas en cada guardado y un enlace borraría el historial de elecciones.
--   * RLS: el atleta inserta y lee solo las suyas; el admin lee todas (y puede corregir).
--   * No hay tope de filas por día; son muy pocas (una por toque). Pendiente si se abusa.
--
-- Sin sentencias destructivas. Requiere: esquema inicial (profiles, is_admin()).
-- Orden: aplicar después de la 31 y ANTES de subir el código.
-- =====================================================================
create table public.meal_choices (
  id         uuid primary key default gen_random_uuid(),   -- lo genera el celular (idempotencia)
  user_id    uuid not null references public.profiles (id) on delete cascade,
  fecha      date not null,                                -- día LOCAL del atleta (YYYY-MM-DD)
  comida     text not null check (char_length(btrim(comida)) between 2 and 40),
  opcion     smallint not null check (opcion between 1 and 3),
  elegido_en timestamptz not null default now(),           -- hora real de la elección
  created_at timestamptz not null default now()
);

create index meal_choices_user_fecha_idx on public.meal_choices (user_id, fecha desc, elegido_en desc);

comment on table public.meal_choices is
  'Opción de comida elegida por el atleta (solo inserción; la vigente es la más reciente por día y comida).';

alter table public.meal_choices enable row level security;

create policy "meal_choices_select" on public.meal_choices
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy "meal_choices_insert_own" on public.meal_choices
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "meal_choices_admin_write" on public.meal_choices
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
