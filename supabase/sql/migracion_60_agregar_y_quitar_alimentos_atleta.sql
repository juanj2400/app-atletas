-- =====================================================================
-- Migración 60 — El atleta puede AGREGAR y QUITAR alimentos de sus comidas del día
--
-- Problema: desde su pestaña Nutrición el atleta solo podía CAMBIAR un alimento (pasarlo a cocido o reemplazarlo
-- por otro con las mismas calorías). Si quería llegar a sus calorías sumando algo extra, o prescindir de un
-- alimento, no había forma. Ahora cada comida permite agregar un alimento cualquiera del catálogo y quitar los
-- que no quiere, solo por un día o de hoy en adelante, igual que los reemplazos.
--
-- Qué cambia (se amplía `meal_swaps`, la tabla de cambios puntuales del atleta de la migración 41; sigue siendo
-- SOLO INSERCIÓN para el atleta y la sigue subiendo la misma cola offline):
--   * `meal_swaps.accion`: 'reemplazar' (lo de siempre; las filas que ya existen quedan así) | 'quitar' | 'agregar'.
--       - reemplazar: como antes (`food_id` null = «volver al original»).
--       - quitar: oculta un alimento del menú (`alimento_original`, por nombre, igual que los reemplazos) o un extra
--         que el atleta agregó antes (`ajuste_id` = el `id` de la fila 'agregar'). Exactamente uno de los dos.
--       - agregar: un alimento EXTRA en la comida (`food_id` + `cantidad_g`); no tiene alimento original.
--     «Volver a poner» un alimento quitado del menú = fila 'reemplazar' con `food_id` null (ya existía).
--     Por cada alimento o extra vale la fila MÁS RECIENTE que cubra el día (misma regla de siempre).
--   * `meal_swaps.ajuste_id`: apunta a la fila 'agregar' que se quita (`on delete cascade`).
--   * `meal_swaps.alimento_original` pasa a admitir null (los extras no tienen original). Se conserva su check de
--     longitud.
--   * Trigger `calcular_reemplazo`: igual que antes (valida alimento activo y calcula el snapshot de nombre, estado y
--     macros; el cliente nunca manda macros) y además comprueba que, al quitar un extra, ese extra exista, sea del
--     mismo atleta y sea una fila 'agregar'.
--   * RPC `buscar_alimentos_agregar(texto)`: busca en TODO el catálogo activo (solo bases: los crudos y los
--     procesados, no sus cocidos; la versión cocida se obtiene con `variante_alimento`). Máximo 30 filas, siempre con
--     `limit`; el catálogo completo nunca se descarga. Mismas columnas que `buscar_alimentos_reemplazo`
--     (`sugerido` siempre false).
--
-- Compatibilidad: una app vieja sigue funcionando. Sus inserciones no traen `accion` (queda 'reemplazar') y, al leer,
-- las filas nuevas 'agregar' no coinciden con ningún alimento del menú (se ignoran) y las 'quitar' se leen como
-- «volver al original» (el alimento se ve normal). No se toca ningún dato existente ni se borra nada.
--
-- Requiere: migraciones 41 y 45. Orden: aplicar PRIMERO este SQL y después subir el código.
-- El único `drop` es de restricciones/funciones de esta misma migración, para poder ejecutarla de nuevo.
-- =====================================================================

-- 1) Columnas nuevas y restricciones de coherencia
alter table public.meal_swaps
  add column if not exists accion text not null default 'reemplazar',
  add column if not exists ajuste_id uuid references public.meal_swaps (id) on delete cascade;

alter table public.meal_swaps alter column alimento_original drop not null;

alter table public.meal_swaps drop constraint if exists meal_swaps_accion_valida;
alter table public.meal_swaps
  add constraint meal_swaps_accion_valida check (accion in ('reemplazar', 'quitar', 'agregar'));

alter table public.meal_swaps drop constraint if exists meal_swaps_accion_coherente;
alter table public.meal_swaps
  add constraint meal_swaps_accion_coherente check (
       (accion = 'reemplazar' and alimento_original is not null and ajuste_id is null)
    or (accion = 'quitar'     and food_id is null and ((alimento_original is not null) <> (ajuste_id is not null)))
    or (accion = 'agregar'    and food_id is not null and alimento_original is null and ajuste_id is null)
  );

create index if not exists meal_swaps_ajuste_idx on public.meal_swaps (ajuste_id) where ajuste_id is not null;

comment on column public.meal_swaps.accion is
  'reemplazar (cambio de un alimento del menú; food_id null = volver al original) | quitar (oculta un alimento del menú o un extra) | agregar (alimento extra del atleta).';
comment on column public.meal_swaps.ajuste_id is
  'Solo en accion = quitar: la fila agregar (extra) que se quita. Si es null, se quita el alimento del menú indicado en alimento_original.';

-- 2) Trigger: igual que antes + validación al quitar un extra
create or replace function public.calcular_reemplazo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.foods%rowtype;
begin
  if new.accion = 'quitar' and new.ajuste_id is not null then
    if not exists (
      select 1 from public.meal_swaps s
       where s.id = new.ajuste_id and s.user_id = new.user_id and s.accion = 'agregar'
    ) then
      raise exception 'El alimento agregado que quieres quitar ya no existe.';
    end if;
  end if;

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

-- 3) RPC: buscar en el catálogo un alimento para AGREGAR (sin alimento original)
drop function if exists public.buscar_alimentos_agregar(text);

create or replace function public.buscar_alimentos_agregar(p_texto text default '')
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
  v_texto    text;
  v_palabras text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  v_texto := lower(translate(coalesce(btrim(p_texto), ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'));
  v_palabras := array_remove(string_to_array(v_texto, ' '), '');

  return query
    select f.id, f.nombre, f.categoria, f.estado,
           f.calorias, f.proteina_g, f.carbohidratos_g, f.grasas_g,
           f.macro_dominante, f.porcion_g, f.porcion_nombre,
           false as sugerido
      from public.foods f
     where f.activo
       and f.variante_de is null
       and not exists (
         select 1 from unnest(v_palabras) as w where strpos(f.nombre_busqueda, w) = 0
       )
     order by f.nombre, f.estado
     limit 30;
end;
$$;

revoke all on function public.buscar_alimentos_agregar(text) from public, anon;
grant execute on function public.buscar_alimentos_agregar(text) to authenticated;
