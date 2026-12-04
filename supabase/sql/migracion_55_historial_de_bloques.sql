-- =====================================================================
-- Migración 55 — Historial de bloques (mesociclos)
--
-- Requiere: 04, 52 (routines.bloque_inicio). Aplícala ANTES de subir el código.
--
-- Qué hace:
--   1) Crea routine_blocks: cada periodo en que una rutina estuvo activa con un mismo
--      inicio de bloque. De ahí y de routine_day_completions se calculan las semanas
--      hechas y las sesiones omitidas (no se guarda un estado «omitida»).
--   2) Un trigger en routines abre y cierra periodos solo.
--   3) Abre el periodo de las rutinas que ya están activas. Lo anterior a hoy no tiene
--      historial: la semana en curso no cuenta omisiones.
-- Es ADITIVA: sin drop de datos ni delete. Se puede repetir.
-- =====================================================================
begin;

create table if not exists public.routine_blocks (
  id          uuid primary key default gen_random_uuid(),
  routine_id  uuid not null references public.routines (id) on delete cascade,
  desde       date not null check (extract(isodow from desde) = 1), -- lunes de la primera semana
  abierto_el  date not null,                                        -- día real en que se abrió
  hasta       date,                                                 -- null = vigente
  created_at  timestamptz not null default now(),
  unique (routine_id, desde)
);

comment on table public.routine_blocks is
  'Periodos de bloque por rutina. Los escribe solo el trigger registrar_bloque_de_rutina.';

alter table public.routine_blocks enable row level security;

-- Solo lectura: el atleta lo de sus rutinas; el admin, todo. No hay políticas de escritura.
drop policy if exists "routine_blocks_select" on public.routine_blocks;
create policy "routine_blocks_select" on public.routine_blocks
  for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.routines r where r.id = routine_blocks.routine_id and r.user_id = (select auth.uid()))
  );

-- security definer: escribe en una tabla sin políticas de escritura
create or replace function public.registrar_bloque_de_rutina()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy    date := (now() at time zone 'America/Bogota')::date;
  v_lunes  date := date_trunc('week', now() at time zone 'America/Bogota')::date;
  v_desde  date;
  v_abierto date := (now() at time zone 'America/Bogota')::date;
begin
  if new.estado = 'activa' and new.bloque_inicio is not null then
    if tg_op = 'UPDATE' and old.estado = 'activa' then
      if old.bloque_inicio is not distinct from new.bloque_inicio then
        return null; -- nada cambió
      end if;
      v_desde := new.bloque_inicio; -- bloque nuevo
      v_abierto := v_desde;         -- la rutina ya estaba activa: la semana cuenta entera
    elsif tg_op = 'UPDATE' and old.bloque_inicio is not null then
      v_desde := v_lunes;           -- reactivación: el tiempo archivada no cuenta
    else
      v_desde := new.bloque_inicio;
    end if;

    update public.routine_blocks
       set hasta = greatest(v_desde - 1, desde)
     where routine_id = new.id and hasta is null and desde <> v_desde;

    insert into public.routine_blocks (routine_id, desde, abierto_el)
    values (new.id, v_desde, greatest(v_abierto, v_desde))
    on conflict (routine_id, desde) do update set hasta = null;
  elsif tg_op = 'UPDATE' and old.estado = 'activa' and new.estado <> 'activa' then
    update public.routine_blocks
       set hasta = greatest(v_hoy, desde)
     where routine_id = new.id and hasta is null;
  end if;
  return null;
end;
$$;

revoke execute on function public.registrar_bloque_de_rutina() from public, anon, authenticated;

drop trigger if exists routines_registrar_bloque on public.routines;
create trigger routines_registrar_bloque
  after insert or update of estado, bloque_inicio on public.routines
  for each row execute function public.registrar_bloque_de_rutina();

insert into public.routine_blocks (routine_id, desde, abierto_el)
select r.id, r.bloque_inicio, greatest((now() at time zone 'America/Bogota')::date, r.bloque_inicio)
  from public.routines r
 where r.estado = 'activa' and r.bloque_inicio is not null
on conflict (routine_id, desde) do nothing;

commit;
