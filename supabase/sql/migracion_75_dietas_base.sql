-- =====================================================================
-- MIGRACIÓN 75 · Dietas base (plantillas de comidas) y a quién se asignaron
--
-- Una «dieta base» guarda el borrador de comidas del entrenador (alimentos del catálogo, roles de macro, gramos
-- fijados) y un objetivo de REFERENCIA (proteína, carbohidratos y grasas en g) con el que se calcularon los gramos.
-- Al asignarla a un atleta, la app la deja como BORRADOR en su ficha y recalcula los gramos con SU Plan nutricional
-- (lib/dieta.js › ajustarAlPlan); el menú del atleta solo cambia cuando el entrenador pulsa «Guardar comidas»
-- (set_meal_plan, sin cambios). La asignación se registra aquí al guardar.
-- Solo administradores (el atleta no lee estas tablas). No toca nada existente ni borra datos.
-- Aplícala ANTES de subir el código.
-- =====================================================================
create table public.meal_templates (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (char_length(btrim(nombre)) between 2 and 80),
  comidas     jsonb not null check (jsonb_typeof(comidas) = 'array' and jsonb_array_length(comidas) between 1 and 10),
  referencia  jsonb not null check (
    jsonb_typeof(referencia) = 'object'
    and (referencia ->> 'proteina_g')::numeric between 0 and 1000
    and (referencia ->> 'carbohidratos_g')::numeric between 0 and 2000
    and (referencia ->> 'grasas_g')::numeric between 0 and 1000),
  creado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index meal_templates_nombre_uidx on public.meal_templates (lower(btrim(nombre)));

create table public.meal_template_assignments (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.meal_templates (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  creado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (template_id, user_id)
);
create index meal_template_assignments_user_idx on public.meal_template_assignments (user_id);

alter table public.meal_templates enable row level security;
alter table public.meal_template_assignments enable row level security;

create policy "meal_templates_admin_all" on public.meal_templates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "meal_template_assignments_admin_all" on public.meal_template_assignments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
