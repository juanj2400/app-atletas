-- =====================================================================
-- Migración 42 — Novedades de los atletas para el entrenador (indicador en la lista y resumen en la ficha)
--
-- Qué hace:
--   1. Tabla `athlete_seen`: la última vez que CADA administrador abrió el resumen de CADA atleta
--      (`visto_en`). Es lo que apaga el indicador de «novedades».
--   2. RPC `marcar_atleta_visto(p_atleta)`: solo administrador; guarda `visto_en = now()` para quien llama.
--      Es la ÚNICA forma de escribir en `athlete_seen` (la tabla no tiene políticas de escritura).
--   3. RPC `novedades_atletas()`: solo administrador; devuelve UNA fila por atleta con los conteos de
--      lo que hizo desde que ese administrador lo vio por última vez: check-ins, series, días de rutina
--      terminados, ejercicios cerrados con nota y cambios de alimentos (migración 41). Así la lista de
--      atletas hace una sola llamada en vez de una por atleta.
--
-- Decisiones:
--   * Ventana de tiempo por atleta: desde `visto_en`; si nunca lo vio, los últimos 7 días; y nunca más
--     de 14 días atrás (para que un atleta sin revisar por meses no cuente actividad antigua).
--     Constantes sincronizadas con `lib/novedades.js`.
--   * Cada administrador tiene su propio «visto» (no se pisan entre sí).
--   * Se mide con la hora en que el registro llegó a la base (check-ins: `created_at`; series:
--     `realizado_en`, que es la hora REAL: una serie hecha sin señal y subida tarde puede no contarse
--     si ya viste al atleta después de que la hizo).
--   * `alerta_checkin` = algún check-in nuevo con sueño menor a 5 h, ánimo «mal» o sin sentirse
--     recuperado (criterio propio, igual que en `lib/novedades.js`).
--   * No se tocan tablas existentes; sin `drop` ni `delete`.
--
-- Requiere: esquema inicial (profiles, is_admin(), daily_check_ins, routine_logs) y migraciones
-- 13 (exercise_closures), 14 (routine_day_completions) y 41 (meal_swaps).
-- Orden: aplicar PRIMERO este SQL y después subir el código. Se puede repetir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Cuándo vio cada administrador a cada atleta
-- ---------------------------------------------------------------------
create table if not exists public.athlete_seen (
  admin_id   uuid not null references public.profiles (id) on delete cascade,
  atleta_id  uuid not null references public.profiles (id) on delete cascade,
  visto_en   timestamptz not null default now(),
  primary key (admin_id, atleta_id)
);

comment on table public.athlete_seen is
  'Última vez que cada administrador abrió el resumen de cada atleta (apaga el indicador de novedades). Solo se escribe con marcar_atleta_visto().';

alter table public.athlete_seen enable row level security;

drop policy if exists "athlete_seen_select_own" on public.athlete_seen;
create policy "athlete_seen_select_own" on public.athlete_seen
  for select to authenticated
  using (public.is_admin() and admin_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 2. Marcar un atleta como visto (solo administrador)
-- ---------------------------------------------------------------------
create or replace function public.marcar_atleta_visto(p_atleta uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede marcar atletas como vistos.'
      using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_atleta and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  insert into public.athlete_seen (admin_id, atleta_id, visto_en)
  values ((select auth.uid()), p_atleta, now())
  on conflict (admin_id, atleta_id) do update set visto_en = excluded.visto_en;
end;
$$;

revoke all on function public.marcar_atleta_visto(uuid) from public, anon;
grant execute on function public.marcar_atleta_visto(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Novedades de todos los atletas (una fila por atleta)
-- ---------------------------------------------------------------------
create or replace function public.novedades_atletas()
returns table (
  user_id        uuid,
  desde          timestamptz,
  checkins       integer,
  alerta_checkin boolean,
  series         integer,
  dias           integer,
  cierres        integer,
  reemplazos     integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede ver las novedades de los atletas.'
      using errcode = '42501';
  end if;

  return query
    with base as (
      select p.id,
             greatest(coalesce(s.visto_en, now() - interval '7 days'), now() - interval '14 days') as desde
        from public.profiles p
        left join public.athlete_seen s
               on s.atleta_id = p.id and s.admin_id = (select auth.uid())
       where p.rol = 'client'
    )
    select b.id,
           b.desde,
           (select count(*)::int from public.daily_check_ins c
             where c.user_id = b.id and c.created_at > b.desde),
           coalesce((select bool_or(c.horas_sueno < 5 or c.estado_animo = 'mal' or c.se_siente_recuperado = false)
                       from public.daily_check_ins c
                      where c.user_id = b.id and c.created_at > b.desde), false),
           (select count(*)::int from public.routine_logs r
             where r.user_id = b.id and r.realizado_en > b.desde),
           (select count(*)::int from public.routine_day_completions d
             where d.user_id = b.id and d.completada_en > b.desde),
           (select count(*)::int from public.exercise_closures e
             where e.user_id = b.id and e.cerrado_en > b.desde),
           (select count(*)::int from public.meal_swaps w
             where w.user_id = b.id and w.creado_en > b.desde)
      from base b;
end;
$$;

revoke all on function public.novedades_atletas() from public, anon;
grant execute on function public.novedades_atletas() to authenticated;
