-- =====================================================================
-- MIGRACIÓN 78 · Articulaciones por ejercicio (datos reales en vez de filtro por nombre)
--
-- Hasta ahora el asistente descartaba ejercicios por una lista de palabras en su NOMBRE (lib/restricciones.js).
-- Esto permite que el entrenador marque, ejercicio por ejercicio, qué articulaciones carga y cuánto:
--   · alta  -> el asistente lo descarta si esa articulación está marcada para el atleta
--   · media -> se permite, pero la vista previa lo avisa («carga media en rodilla»)
--   · sin fila -> sin carga relevante en esa articulación
-- `exercises.articulaciones_revisadas` distingue «revisado, sin cargas» de «aún sin revisar»: mientras sea false se
-- sigue usando el filtro por nombre, así que NADA cambia hasta que revises un ejercicio.
-- Solo agrega una columna y una tabla nuevas: no borra ni modifica datos. Aplícala ANTES de subir el código.
-- =====================================================================
alter table public.exercises
  add column if not exists articulaciones_revisadas boolean not null default false;

create table public.exercise_joints (
  exercise_id  uuid not null references public.exercises (id) on delete cascade,
  articulacion text not null check (articulacion in ('hombro','codo','muneca','lumbar','cadera','rodilla','tobillo')),
  carga        text not null check (carga in ('alta','media')),
  primary key (exercise_id, articulacion)
);

alter table public.exercise_joints enable row level security;

create policy "exercise_joints_select" on public.exercise_joints
  for select to authenticated using (true);
create policy "exercise_joints_admin_write" on public.exercise_joints
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Reemplaza las articulaciones de un ejercicio de una vez (todo o nada) y lo marca como revisado.
-- p_articulaciones: [{"articulacion":"rodilla","carga":"alta"}, ...]  (lista vacía = revisado, sin cargas)
create or replace function public.set_exercise_joints(p_exercise_id uuid, p_articulaciones jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede editar las articulaciones de un ejercicio.'
      using errcode = '42501';
  end if;
  if jsonb_typeof(p_articulaciones) is distinct from 'array' then
    raise exception 'Las articulaciones deben ser una lista.' using errcode = 'P0001';
  end if;

  delete from public.exercise_joints where exercise_id = p_exercise_id;

  insert into public.exercise_joints (exercise_id, articulacion, carga)
  select p_exercise_id, a ->> 'articulacion', a ->> 'carga'
  from jsonb_array_elements(p_articulaciones) as a;

  update public.exercises set articulaciones_revisadas = true where id = p_exercise_id;
end;
$$;

revoke all on function public.set_exercise_joints(uuid, jsonb) from public, anon;
grant execute on function public.set_exercise_joints(uuid, jsonb) to authenticated;
