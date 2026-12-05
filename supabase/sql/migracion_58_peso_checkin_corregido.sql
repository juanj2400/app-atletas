-- =====================================================================
-- Migración 58 — Corrección del peso de un check-in por el entrenador
--
-- Qué hace:
--   1) daily_check_ins.peso_corregido_en: cuándo se corrigió el peso (null = nunca).
--   2) daily_check_ins.peso_original_kg: lo que declaró el atleta antes de la primera
--      corrección (null si no había peso o si nunca se corrigió).
--   3) Un trigger llena ambas columnas solo: nadie las puede escribir a mano desde la app,
--      y el atleta no puede crear un check-in que parezca corregido.
--
-- Quién corrige: solo el entrenador (el atleta no tiene permiso de update, migración 05).
-- Es ADITIVA: no modifica ni borra datos. Se puede repetir.
-- (El «drop trigger if exists» solo reemplaza el trigger de esta misma migración.)
-- Requiere: 05 y 18. Orden: aplicar PRIMERO este SQL y después subir el código.
-- =====================================================================

alter table public.daily_check_ins
  add column if not exists peso_corregido_en timestamptz,
  add column if not exists peso_original_kg  numeric(4,1);

comment on column public.daily_check_ins.peso_corregido_en is
  'Cuándo el entrenador corrigió el peso declarado. null = sin corregir. La llena un trigger.';
comment on column public.daily_check_ins.peso_original_kg is
  'Peso que había antes de la primera corrección. La llena un trigger.';

create or replace function public.marcar_peso_corregido()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.peso_corregido_en := null;
    new.peso_original_kg := null;
  elsif new.peso_corporal_kg is distinct from old.peso_corporal_kg then
    new.peso_original_kg := case when old.peso_corregido_en is null
                                 then old.peso_corporal_kg else old.peso_original_kg end;
    new.peso_corregido_en := now();
  else
    new.peso_corregido_en := old.peso_corregido_en;
    new.peso_original_kg := old.peso_original_kg;
  end if;
  return new;
end;
$$;

drop trigger if exists marcar_peso_corregido on public.daily_check_ins;
create trigger marcar_peso_corregido
  before insert or update on public.daily_check_ins
  for each row execute function public.marcar_peso_corregido();
