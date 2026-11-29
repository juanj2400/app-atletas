-- =====================================================================
-- Migración 31 — Comidas con 3 opciones (alternativas por comida) (paso 46)
--
-- Qué hace:
--   1. `meal_foods.opcion` (1, 2 o 3). La opción 1 es el menú de siempre: todas las filas
--      existentes quedan en la opción 1 (default 1), así que nada se pierde ni cambia.
--      Las opciones 2 y 3 son las ALTERNATIVAS de la misma comida: pueden usar otros
--      alimentos, pero el entrenador las ajusta a las mismas kcal y macros de la opción 1.
--   2. La unicidad de orden pasa de (meal_id, orden) a (meal_id, opcion, orden): cada opción
--      numera sus alimentos desde 1 (tope 30 alimentos por opción, igual que antes).
--   3. Reemplaza `set_meal_plan` (misma firma: uuid, jsonb). Cada comida acepta, además de
--      "alimentos" (opción 1), una lista opcional:
--          "alternativas": [ { "alimentos": [...] }, { "alimentos": [...] } ]   (máx. 2)
--      Todo se valida igual que antes y se guarda todo o nada. Los mensajes de error de una
--      alternativa dicen «Comida (opción 2)».
--
-- Decisiones:
--   * No hay tabla nueva: una alternativa es el mismo tipo de fila (meal_foods) con otra
--     `opcion`. Los permisos (RLS) no cambian: el atleta lee, solo la RPC escribe.
--   * El tope de 10 comidas y de 30 alimentos por opción se mantiene (sincronizado con lib/comidas.js).
--   * La base de datos NO obliga a que las alternativas tengan las mismas kcal/macros: el
--     entrenador recibe el aviso en la pantalla (desviación > 5 %) y decide.
--
-- AVISO: el SQL Editor puede mostrar "Potential issue detected" por dos motivos esperables:
--   (a) se elimina la restricción única vieja (meal_id, orden) y se crea la nueva (no se
--       borra ningún dato); (b) `set_meal_plan` conserva su `delete` interno (borra el menú
--       anterior del atleta y lo recrea en la misma operación; si algo falla se deshace todo).
--
-- Requiere: migraciones 23, 25 y 26 (comidas, snapshot, ajustes del autocálculo).
-- Orden: aplicar PRIMERO este SQL y después subir el código. (La 32 va después de esta.)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Columna de opción
-- ---------------------------------------------------------------------
alter table public.meal_foods
  add column if not exists opcion smallint not null default 1
    check (opcion between 1 and 3);

comment on column public.meal_foods.opcion is
  'Opción de la comida a la que pertenece el alimento: 1 = principal, 2 y 3 = alternativas.';

-- ---------------------------------------------------------------------
-- 2. Unicidad del orden por opción
--    Se busca la restricción única de exactamente (meal_id, orden) sin depender de su nombre.
-- ---------------------------------------------------------------------
do $$
declare
  v_restriccion text;
begin
  select c.conname into v_restriccion
    from pg_constraint c
   where c.conrelid = 'public.meal_foods'::regclass
     and c.contype = 'u'
     and (select array_agg(a.attname order by a.attname)
            from pg_attribute a
           where a.attrelid = c.conrelid and a.attnum = any (c.conkey)) = array['meal_id', 'orden']::name[];
  if v_restriccion is not null then
    execute format('alter table public.meal_foods drop constraint %I', v_restriccion);
  end if;
end;
$$;

alter table public.meal_foods
  drop constraint if exists meal_foods_meal_opcion_orden_key;
alter table public.meal_foods
  add constraint meal_foods_meal_opcion_orden_key unique (meal_id, opcion, orden);

-- ---------------------------------------------------------------------
-- 3. set_meal_plan con alternativas (misma firma que en las migraciones 23, 25 y 26)
-- ---------------------------------------------------------------------
create or replace function public.set_meal_plan(
  p_user_id uuid,
  p_comidas jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comida    jsonb;
  v_pos       bigint;
  v_alimentos jsonb;
  v_alimento  jsonb;
  v_pos_a     bigint;
  v_nombre    text;
  v_nombre_a  text;
  v_notas     text;
  v_nota      text;
  v_unidad    text;
  v_cantidad  numeric;
  v_meal_id   uuid;
  -- Snapshot
  v_base      jsonb;
  v_food_id   uuid;
  v_estado    text;
  b_cal       numeric;
  b_p         numeric;
  b_c         numeric;
  b_g         numeric;
  -- Ajustes del autocálculo (migración 26)
  v_peso      numeric;
  v_rol       text;
  v_fijo      boolean;
  -- Alternativas (migración 31)
  v_alts      jsonb;
  v_alt       jsonb;
  v_opciones  jsonb;
  v_lista     jsonb;
  v_op        bigint;
  v_etq       text;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede definir las comidas de un atleta.'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  if p_comidas is null or jsonb_typeof(p_comidas) <> 'array' then
    raise exception 'Las comidas deben enviarse como una lista.';
  end if;
  if jsonb_array_length(p_comidas) > 10 then
    raise exception 'Un día puede tener como máximo 10 comidas.';
  end if;

  -- Se borra lo anterior y se inserta lo nuevo. Si algo falla más abajo, la excepción
  -- deshace TODO (también este delete): el atleta nunca se queda con un menú a medias.
  delete from public.meals where user_id = p_user_id;

  for v_comida, v_pos in
    select e.value, e.ordinality
      from jsonb_array_elements(p_comidas) with ordinality as e(value, ordinality)
     order by e.ordinality
  loop
    if jsonb_typeof(v_comida) <> 'object' then
      raise exception 'La comida % no tiene el formato correcto.', v_pos;
    end if;

    v_nombre := btrim(coalesce(v_comida ->> 'nombre', ''));
    if char_length(v_nombre) < 2 or char_length(v_nombre) > 40 then
      raise exception 'La comida % necesita un nombre de 2 a 40 caracteres.', v_pos;
    end if;

    v_notas := nullif(btrim(coalesce(v_comida ->> 'notas', '')), '');
    if v_notas is not null and char_length(v_notas) > 200 then
      raise exception 'Las notas de «%» no pueden pasar de 200 caracteres.', v_nombre;
    end if;

    -- Peso de la comida en el reparto del día (opcional; por defecto 1). Si llega, debe ser un número
    -- (si la clave falta, jsonb_typeof da NULL y la condición no se cumple).
    if jsonb_typeof(v_comida -> 'peso_reparto') not in ('number', 'null') then
      raise exception 'El peso de reparto de «%» debe ser un número.', v_nombre;
    end if;
    v_peso := coalesce(case when jsonb_typeof(v_comida -> 'peso_reparto') = 'number'
                            then (v_comida ->> 'peso_reparto')::numeric end, 1);
    if v_peso < 0 or v_peso > 100 then
      raise exception 'El peso de reparto de «%» debe estar entre 0 y 100.', v_nombre;
    end if;
    v_peso := round(v_peso, 1);

    v_alimentos := coalesce(v_comida -> 'alimentos', '[]'::jsonb);
    if jsonb_typeof(v_alimentos) <> 'array' then
      raise exception 'Los alimentos de «%» deben ser una lista.', v_nombre;
    end if;
    if jsonb_array_length(v_alimentos) > 30 then
      raise exception '«%» puede tener como máximo 30 alimentos.', v_nombre;
    end if;

    -- Alternativas (opciones 2 y 3): lista opcional de hasta 2 objetos { "alimentos": [...] }.
    -- La opción 1 son los "alimentos" de siempre. v_opciones = [alimentos opción 1, opción 2, opción 3].
    v_alts := coalesce(v_comida -> 'alternativas', '[]'::jsonb);
    if jsonb_typeof(v_alts) <> 'array' then
      raise exception 'Las alternativas de «%» deben ser una lista.', v_nombre;
    end if;
    if jsonb_array_length(v_alts) > 2 then
      raise exception '«%» puede tener como máximo 2 alternativas (3 opciones en total).', v_nombre;
    end if;
    v_opciones := jsonb_build_array(v_alimentos);
    for v_alt in select e.value from jsonb_array_elements(v_alts) as e(value) loop
      if jsonb_typeof(v_alt) <> 'object' or jsonb_typeof(coalesce(v_alt -> 'alimentos', '[]'::jsonb)) <> 'array' then
        raise exception 'Una alternativa de «%» no tiene el formato correcto.', v_nombre;
      end if;
      if jsonb_array_length(coalesce(v_alt -> 'alimentos', '[]'::jsonb)) > 30 then
        raise exception 'Una alternativa de «%» puede tener como máximo 30 alimentos.', v_nombre;
      end if;
      v_opciones := v_opciones || jsonb_build_array(coalesce(v_alt -> 'alimentos', '[]'::jsonb));
    end loop;

    insert into public.meals (user_id, nombre, notas, orden, peso_reparto)
    values (p_user_id, v_nombre, v_notas, v_pos, v_peso)
    returning id into v_meal_id;

    for v_lista, v_op in
      select e.value, e.ordinality
        from jsonb_array_elements(v_opciones) with ordinality as e(value, ordinality)
       order by e.ordinality
    loop
      -- Para los mensajes de error: «Desayuno» o «Desayuno (opción 2)»
      v_etq := case when v_op = 1 then v_nombre else v_nombre || ' (opción ' || v_op || ')' end;

      for v_alimento, v_pos_a in
        select e.value, e.ordinality
          from jsonb_array_elements(v_lista) with ordinality as e(value, ordinality)
         order by e.ordinality
      loop
        if jsonb_typeof(v_alimento) <> 'object' then
          raise exception 'El alimento % de «%» no tiene el formato correcto.', v_pos_a, v_etq;
        end if;

        v_nombre_a := btrim(coalesce(v_alimento ->> 'alimento', ''));
        if char_length(v_nombre_a) < 2 or char_length(v_nombre_a) > 80 then
          raise exception 'El alimento % de «%» necesita un nombre de 2 a 80 caracteres.', v_pos_a, v_etq;
        end if;

        -- La cantidad debe llegar como NÚMERO (no como texto). Se usa CASE porque, a diferencia
        -- de OR, garantiza que solo se convierte a número lo que ya se comprobó que es número.
        v_cantidad := case when jsonb_typeof(v_alimento -> 'cantidad') = 'number'
                           then (v_alimento ->> 'cantidad')::numeric end;
        if v_cantidad is null or v_cantidad <= 0 or v_cantidad > 10000 then
          raise exception 'La cantidad de «%» (en «%») debe ser un número mayor que 0 y hasta 10.000.', v_nombre_a, v_etq;
        end if;
        v_cantidad := round(v_cantidad, 2);

        v_unidad := v_alimento ->> 'unidad';
        if v_unidad is null or v_unidad not in ('g', 'ml', 'unidad', 'porcion') then
          raise exception 'La unidad de «%» (en «%») debe ser g, ml, unidad o porcion.', v_nombre_a, v_etq;
        end if;

        v_nota := nullif(btrim(coalesce(v_alimento ->> 'nota', '')), '');
        if v_nota is not null and char_length(v_nota) > 120 then
          raise exception 'La nota de «%» no puede pasar de 120 caracteres.', v_nombre_a;
        end if;

        -- ---- Snapshot opcional (alimento del catálogo) ----
        v_base := v_alimento -> 'base';
        v_food_id := null;
        v_estado := null;
        b_cal := null; b_p := null; b_c := null; b_g := null;

        if v_base is not null and jsonb_typeof(v_base) = 'object' then
          if v_unidad <> 'g' then
            raise exception 'El alimento «%» (en «%») del catálogo debe medirse en gramos.', v_nombre_a, v_etq;
          end if;

          v_estado := v_alimento ->> 'estado';
          if v_estado is null or v_estado not in ('crudo', 'cocido', 'n/a') then
            raise exception 'El estado de «%» (en «%») debe ser crudo, cocido o n/a.', v_nombre_a, v_etq;
          end if;

          -- food_id: si no es un uuid válido es un error; si el alimento ya no existe, se guarda sin enlace
          if v_alimento ->> 'food_id' is not null then
            if jsonb_typeof(v_alimento -> 'food_id') <> 'string'
               or (v_alimento ->> 'food_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
              raise exception 'El identificador de «%» (en «%») no es válido.', v_nombre_a, v_etq;
            end if;
            v_food_id := (v_alimento ->> 'food_id')::uuid;
            if not exists (select 1 from public.foods where id = v_food_id) then
              v_food_id := null;
            end if;
          end if;

          b_cal := case when jsonb_typeof(v_base -> 'calorias') = 'number' then (v_base ->> 'calorias')::numeric end;
          b_p   := case when jsonb_typeof(v_base -> 'proteina_g') = 'number' then (v_base ->> 'proteina_g')::numeric end;
          b_c   := case when jsonb_typeof(v_base -> 'carbohidratos_g') = 'number' then (v_base ->> 'carbohidratos_g')::numeric end;
          b_g   := case when jsonb_typeof(v_base -> 'grasas_g') = 'number' then (v_base ->> 'grasas_g')::numeric end;

          if b_cal is null or b_p is null or b_c is null or b_g is null
             or b_cal < 0 or b_cal > 1000
             or b_p < 0 or b_p > 100 or b_c < 0 or b_c > 100 or b_g < 0 or b_g > 100
             or b_p + b_c + b_g > 100.5 then
            raise exception 'Los macros por 100 g de «%» (en «%») no son válidos.', v_nombre_a, v_etq;
          end if;
          b_cal := round(b_cal, 1); b_p := round(b_p, 1); b_c := round(b_c, 1); b_g := round(b_g, 1);
        elsif v_base is not null and jsonb_typeof(v_base) <> 'null' then
          raise exception 'Los macros de «%» (en «%») no tienen el formato correcto.', v_nombre_a, v_etq;
        end if;

        -- Ajustes del autocálculo: macro que cubre el alimento y si sus gramos están fijados.
        -- Solo tienen sentido en alimentos del catálogo (los manuales no tienen macros).
        v_rol := nullif(v_alimento ->> 'rol_macro', '');
        if v_rol is not null and v_rol not in ('proteina', 'carbohidratos', 'grasas') then
          raise exception 'El macro que cubre «%» (en «%») debe ser proteina, carbohidratos o grasas.', v_nombre_a, v_etq;
        end if;
        if v_rol is not null and v_estado is null then
          raise exception '«%» (en «%») es manual: no puede tener un macro asignado.', v_nombre_a, v_etq;
        end if;
        if jsonb_typeof(v_alimento -> 'gramos_fijos') not in ('boolean', 'null') then
          raise exception 'Los gramos fijos de «%» (en «%») deben ser verdadero o falso.', v_nombre_a, v_etq;
        end if;
        v_fijo := coalesce(case when jsonb_typeof(v_alimento -> 'gramos_fijos') = 'boolean'
                                then (v_alimento ->> 'gramos_fijos')::boolean end, false);

        insert into public.meal_foods
          (meal_id, user_id, opcion, alimento, cantidad, unidad, nota, orden,
           rol_macro, gramos_fijos,
           food_id, estado,
           base_calorias, base_proteina_g, base_carbohidratos_g, base_grasas_g,
           calorias, proteina_g, carbohidratos_g, grasas_g)
        values
          (v_meal_id, p_user_id, v_op, v_nombre_a, v_cantidad, v_unidad, v_nota, v_pos_a,
           v_rol, v_fijo,
           v_food_id, v_estado,
           b_cal, b_p, b_c, b_g,
           -- Macros asignados: los calcula la base de datos (null si el alimento es manual)
           round(b_cal * v_cantidad / 100, 1), round(b_p * v_cantidad / 100, 1),
           round(b_c * v_cantidad / 100, 1), round(b_g * v_cantidad / 100, 1));
      end loop;
    end loop;
  end loop;
end;
$$;

revoke all on function public.set_meal_plan(uuid, jsonb) from public, anon;
grant execute on function public.set_meal_plan(uuid, jsonb) to authenticated;
