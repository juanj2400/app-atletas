-- Serie de calibración (fuerza). Tablas nuevas; no borra datos.
create table public.calibracion_ejercicios (          -- la activa el entrenador
  user_id     uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  primary key (user_id, exercise_id)
);
create table public.calibraciones (                   -- una por atleta, ejercicio y día
  user_id     uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  fecha       date not null,
  e1rm_kg     numeric(6,2) not null check (e1rm_kg > 0 and e1rm_kg <= 1000),
  factor      numeric(4,3) not null check (factor between 0.95 and 1.05),
  inicial     boolean not null default false,
  primary key (user_id, exercise_id, fecha)
);
alter table public.calibracion_ejercicios enable row level security;
alter table public.calibraciones enable row level security;
grant select, insert, update, delete on public.calibracion_ejercicios, public.calibraciones to authenticated;

create policy cal_ej_admin on public.calibracion_ejercicios for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy cal_ej_propio on public.calibracion_ejercicios for select to authenticated using (user_id = auth.uid());
create policy cal_admin on public.calibraciones for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy cal_leer on public.calibraciones for select to authenticated using (user_id = auth.uid());
create policy cal_crear on public.calibraciones for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.calibracion_ejercicios c
    where c.user_id = auth.uid() and c.exercise_id = calibraciones.exercise_id));
create policy cal_cambiar on public.calibraciones for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
