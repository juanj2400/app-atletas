-- =====================================================================
-- Migración 45 — El atleta puede reemplazar un alimento por CUALQUIERA del catálogo
--                (con los más parecidos sugeridos primero)
--
-- Qué hace:
--   1. RPC `buscar_alimentos_reemplazo(food_id, texto)`: ya NO se limita a la categoría del
--      original. Devuelve alimentos activos de todo el catálogo (solo bases: los crudos y los
--      procesados, no sus cocidos) filtrados por el texto, y agrega la columna `sugerido`.
--      Orden: primero los sugeridos, luego los de la misma categoría y después el resto.
--      Máximo 30 filas (siempre con `limit`; el catálogo completo nunca se descarga).
--        sugerido = misma categoría Y mismo macro dominante que el alimento original.
--      (El criterio de «encaja con la comida: desayuno, almuerzo o cena» lo aplica la app, porque
--      el catálogo no guarda el momento del día; ver `lib/sugerenciasReemplazo.js`.)
--   2. Trigger `calcular_reemplazo` (tabla `meal_swaps`): se QUITA la validación «misma categoría».
--      Sigue validando que el alimento exista y esté activo, y sigue calculando el snapshot
--      (nombre, estado, macros) a partir de los gramos: el cliente nunca manda macros.
--
-- Decisiones:
--   * Cambia la firma de salida de la RPC (columna nueva `sugerido`), por eso se hace
--     `drop function if exists` de la versión anterior (solo la RPC de la migración 41; no toca
--     datos) y se vuelven a dar los permisos. El script se puede repetir.
--   * No se tocan tablas ni datos: los reemplazos ya guardados (`meal_swaps`) siguen valiendo.
--   * Quitar la regla de categoría deja que el atleta inserte cualquier alimento activo del
--     catálogo por id. El catálogo es global y no sensible, y la RPC ya lo exponía.
--
-- Orden de despliegue: aplicar ESTE SQL en Supabase ANTES de subir el código. Requiere la 41.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RPC: buscar un alimento para reemplazar otro (todo el catálogo, sugeridos primero)
-- ---------------------------------------------------------------------
drop function if exists public.buscar_alimentos_reemplazo(uuid, text);

create or replace function public.buscar_alimentos_reemplazo(p_food_id uuid, p_texto text default '')
returns table (
  id uuid, nombre text, categoria text, estado text,
  calorias numeric, proteina_g numeric, carbohidratos_g numeric, grasas_g numeric,
  macro_dominante text, porcion_g numeric, porcion_nombre text,
  sugerido boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categoria text;
  v_macro     text;
  v_base      uuid;
  v_texto     text;
  v_palabras  text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select o.categoria, o.macro_dominante, coalesce(o.variante_de, o.id)
    into v_categoria, v_macro, v_base
    from public.foods o where o.id = p_food_id;
  if v_categoria is null then
    return;
  end if;

  v_texto := lower(translate(coalesce(btrim(p_texto), ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'));
  v_palabras := array_remove(string_to_array(v_texto, ' '), '');

  return query
    select f.id, f.nombre, f.categoria, f.estado,
           f.calorias, f.proteina_g, f.carbohidratos_g, f.grasas_g,
           f.macro_dominante, f.porcion_g, f.porcion_nombre,
           (f.categoria = v_categoria and f.macro_dominante is not distinct from v_macro) as sugerido
      from public.foods f
     where f.activo
       and f.variante_de is null
       and f.id <> v_base
       and not exists (
         select 1 from unnest(v_palabras) as w where strpos(f.nombre_busqueda, w) = 0
       )
     order by (f.categoria = v_categoria and f.macro_dominante is not distinct from v_macro) desc,
              (f.categoria = v_categoria) desc,
              f.nombre, f.estado
     limit 30;
end;
$$;

revoke all on function public.buscar_alimentos_reemplazo(uuid, text) from public, anon;
grant execute on function public.buscar_alimentos_reemplazo(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Trigger: el reemplazo ya no exige la misma categoría
-- ---------------------------------------------------------------------
-- Valida el alimento nuevo y calcula el snapshot (el cliente solo manda food_id + cantidad_g).
create or replace function public.calcular_reemplazo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.foods%rowtype;
begin
  if new.food_id is null then
    new.alimento := null; new.estado := null; new.cantidad_g := null;
    new.calorias := null; new.proteina_g := null; new.carbohidratos_g := null; new.grasas_g := null;
    return new;
  end if;

  select * into v_f from public.foods where id = new.food_id;
  if not found or not v_f.activo then
    raise exception 'El alimento elegido ya no está disponible en el catálogo.';
  end if;

  new.alimento        := v_f.nombre;
  new.estado          := v_f.estado;
  new.calorias        := round(v_f.calorias * new.cantidad_g / 100, 1);
  new.proteina_g      := round(v_f.proteina_g * new.cantidad_g / 100, 1);
  new.carbohidratos_g := round(v_f.carbohidratos_g * new.cantidad_g / 100, 1);
  new.grasas_g        := round(v_f.grasas_g * new.cantidad_g / 100, 1);
  return new;
end;
$$;
-- El trigger `meal_swaps_calcular` (migración 41) ya apunta a esta función: no hace falta recrearlo.
