-- =====================================================================
-- Migración 40 — Catálogo con base cruda, reemplazos puntuales del atleta y una sola opción
--                por comida (cambios de nutrición 1, 2 y 3)
--
-- Qué hace:
--   1. `foods.variante_de`: el alimento COCIDO apunta a su base CRUDA (mismo nombre). Los
--      buscadores solo muestran las bases (`variante_de is null`): los naturales aparecen
--      una vez, en crudo; los procesados (estado n/a) siguen con su presentación única.
--      Los cocidos NO se borran: los menús ya guardados los usan como snapshot y sirven para
--      «pasar a cocido». Triggers: un cocido nuevo se enlaza solo a su crudo (y al revés);
--      desactivar un crudo desactiva su cocido (y reactivarlo lo reactiva).
--   2. RPC `variante_alimento(food_id)`: devuelve el par (crudo <-> cocido) de un alimento.
--      El atleta no puede leer `foods` (RLS), por eso va por RPC (security definer).
--   3. RPC `buscar_alimentos_reemplazo(food_id, texto)`: alimentos de la MISMA categoría que
--      el original, solo bases activas, con macros por 100 g (máx. 15 filas).
--   4. Tabla `meal_swaps`: reemplazo puntual del atleta («este alimento por otro»), SOLO
--      INSERCIÓN (cambiar de idea o volver al original = fila nueva; vale la más reciente).
--      Vigencia: `fecha_desde` + `fecha_hasta` (igual a la desde = solo ese día; NULL = de ahí
--      en adelante). El trigger `calcular_reemplazo` valida el alimento y calcula las kcal y
--      macros a partir de los gramos (el cliente nunca los manda).
--      `food_id` NULL = «volver al original». También sirve para «pasar a cocido».
--   5. `set_meal_plan` (misma firma) acepta solo la opción principal: ignora `alternativas`.
--
-- Decisiones:
--   * No se borra ninguna tabla ni columna. `meal_foods.opcion` y `meal_choices` quedan sin uso
--     (el código ya no las lee); las filas de opción 2 y 3 que existan NO se tocan aquí.
--   * El snapshot del reemplazo guarda nombre/estado/macros: si luego el entrenador cambia el
--     catálogo, el reemplazo ya hecho no cambia.
--   * Se identifica el alimento original por el NOMBRE que tiene en el menú (+ nombre de la
--     comida), porque `set_meal_plan` recrea las filas en cada guardado. Si el entrenador quita
--     ese alimento del menú, el reemplazo deja de aplicarse (sin error).
--   * La misma categoría se exige aquí (trigger) y en el buscador; las kcal/macros del reemplazo
--     las ajusta el cliente al original (lib/reemplazos.js); la base no obliga a que cuadren.
--
-- AVISO: el SQL Editor puede mostrar «Potential issue detected»: `set_meal_plan` conserva su
-- `delete` interno (borra el menú anterior del atleta y lo recrea en la misma operación; si algo
-- falla se deshace todo). IMPORTANTE: al volver a guardar el menú de un atleta que tenía opciones
-- 2 y 3, esas alternativas se pierden (la opción 1 queda igual).
--
-- Requiere: migraciones 23, 25, 26, 28 y 31, y el esquema inicial (profiles, is_admin()).
-- Orden: aplicar PRIMERO este SQL y después subir el código. Se puede repetir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Catálogo: el cocido apunta a su base cruda
-- ---------------------------------------------------------------------
alter table public.foods
  add column if not exists variante_de uuid references public.foods (id) on delete set null;

alter table public.foods drop constraint if exists foods_variante_chk;
alter table public.foods
  add constraint foods_variante_chk
  check (variante_de is null or (estado = 'cocido' and variante_de <> id));

create index if not exists foods_variante_idx on public.foods (variante_de) where variante_de is not null;

comment on column public.foods.variante_de is
  'Solo en alimentos cocidos: id de su base cruda (mismo nombre). Los buscadores ocultan los alimentos con valor aquí.';

-- Relleno de lo que ya existe: cada cocido se enlaza al crudo del mismo nombre.
update public.foods c
   set variante_de = r.id
  from public.foods r
 where c.estado = 'cocido'
   and r.estado = 'crudo'
   and c.variante_de is null
   and lower(btrim(c.nombre)) = lower(btrim(r.nombre));

-- Un cocido (nuevo o editado) se enlaza solo a su crudo; si no hay crudo queda visible (sin enlace).
create or replace function public.vincular_cocido_a_crudo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado = 'cocido' then
    select r.id into new.variante_de
      from public.foods r
     where r.estado = 'crudo' and lower(btrim(r.nombre)) = lower(btrim(new.nombre))
     limit 1;
  else
    new.variante_de := null;
  end if;
  return new;
end;
$$;

drop trigger if exists foods_vincular_cocido on public.foods;
create trigger foods_vincular_cocido
  before insert or update of nombre, estado on public.foods
  for each row execute function public.vincular_cocido_a_crudo();

-- Un crudo nuevo (o renombrado) recoge a los cocidos que ya estaban sueltos con su nombre.
create or replace function public.vincular_crudo_con_cocidos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.foods c
     set variante_de = new.id
   where c.estado = 'cocido'
     and c.variante_de is null
     and lower(btrim(c.nombre)) = lower(btrim(new.nombre));
  return null;
end;
$$;

drop trigger if exists foods_vincular_crudo on public.foods;
create trigger foods_vincular_crudo
  after insert or update of nombre, estado on public.foods
  for each row when (new.estado = 'crudo')
  execute function public.vincular_crudo_con_cocidos();

-- Activar/desactivar el crudo arrastra a su cocido (si no, el alimento desaparecería del buscador).
create or replace function public.sincronizar_activo_cocido()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.foods set activo = new.activo where variante_de = new.id and activo is distinct from new.activo;
  return null;
end;
$$;

drop trigger if exists foods_sincronizar_activo on public.foods;
create trigger foods_sincronizar_activo
  after update of activo on public.foods
  for each row when (new.estado = 'crudo')
  execute function public.sincronizar_activo_cocido();

-- ---------------------------------------------------------------------
-- 2. RPC: el par crudo <-> cocido de un alimento (para el atleta)
-- ---------------------------------------------------------------------
create or replace function public.variante_alimento(p_food_id uuid)
returns table (
  id uuid, nombre text, categoria text, estado text,
  calorias numeric, proteina_g numeric, carbohidratos_g numeric, grasas_g numeric,
  porcion_g numeric, porcion_nombre text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  return query
    select f.id, f.nombre, f.categoria, f.estado,
           f.calorias, f.proteina_g, f.carbohidratos_g, f.grasas_g, f.porcion_g, f.porcion_nombre
      from public.foods f
     where f.activo
       and (f.variante_de = p_food_id
            or f.id = (select o.variante_de from public.foods o where o.id = p_food_id))
     limit 1;
end;
$$;

revoke all on function public.variante_alimento(uuid) from public, anon;
grant execute on function public.variante_alimento(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. RPC: buscar un alimento para reemplazar otro (misma categoría, solo bases activas)
-- ---------------------------------------------------------------------
create or replace function public.buscar_alimentos_reemplazo(p_food_id uuid, p_texto text default '')
returns table (
  id uuid, nombre text, categoria text, estado text,
  calorias numeric, proteina_g numeric, carbohidratos_g numeric, grasas_g numeric,
  macro_dominante text, porcion_g numeric, porcion_nombre text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categoria text;
  v_base      uuid;
  v_texto     text;
  v_palabras  text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select o.categoria, coalesce(o.variante_de, o.id) into v_categoria, v_base
    from public.foods o where o.id = p_food_id;
  if v_categoria is null then
    return;
  end if;

  v_texto := lower(translate(coalesce(btrim(p_texto), ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'));
  v_palabras := array_remove(string_to_array(v_texto, ' '), '');

  return query
    select f.id, f.nombre, f.categoria, f.estado,
           f.calorias, f.proteina_g, f.carbohidratos_g, f.grasas_g,
           f.macro_dominante, f.porcion_g, f.porcion_nombre
      from public.foods f
     where f.activo
       and f.variante_de is null
       and f.categoria = v_categoria
       and f.id <> v_base
       and not exists (
         select 1 from unnest(v_palabras) as w where strpos(f.nombre_busqueda, w) = 0
       )
     order by f.nombre, f.estado
     limit 15;
end;
$$;

revoke all on function public.buscar_alimentos_reemplazo(uuid, text) from public, anon;
grant execute on function public.buscar_alimentos_reemplazo(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Reemplazos puntuales del atleta (solo inserción)
-- ---------------------------------------------------------------------
create table if not exists public.meal_swaps (
  id                 uuid primary key default gen_random_uuid(),   -- lo genera el celular (idempotencia)
  user_id            uuid not null references public.profiles (id) on delete cascade,
  comida             text not null check (char_length(btrim(comida)) between 2 and 40),
  alimento_original  text not null check (char_length(btrim(alimento_original)) between 2 and 80),
  food_original_id   uuid references public.foods (id) on delete set null,
  -- Alimento nuevo (NULL = «volver al original»). Snapshot calculado por el trigger.
  food_id            uuid references public.foods (id),
  alimento           text,
  estado             text check (estado in ('crudo', 'cocido', 'n/a')),
  cantidad_g         numeric(7,1),
  calorias           numeric(7,1),
  proteina_g         numeric(7,1),
  carbohidratos_g    numeric(7,1),
  grasas_g           numeric(7,1),
  -- Vigencia (días LOCALES del atleta): igual a la desde = solo ese día; NULL = de ahí en adelante
  fecha_desde        date not null,
  fecha_hasta        date,
  creado_en          timestamptz not null default now(),           -- hora real del cambio
  created_at         timestamptz not null default now(),
  check (fecha_hasta is null or fecha_hasta >= fecha_desde),
  check ((food_id is null) = (cantidad_g is null)),
  check (cantidad_g is null or (cantidad_g > 0 and cantidad_g <= 10000))
);

create index if not exists meal_swaps_user_fecha_idx
  on public.meal_swaps (user_id, fecha_desde desc, creado_en desc);

comment on table public.meal_swaps is
  'Reemplazo puntual de un alimento del menú por el atleta (solo inserción; vale el más reciente que cubra el día).';

-- Valida el alimento nuevo y calcula el snapshot (el cliente solo manda food_id + cantidad_g).
create or replace function public.calcular_reemplazo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f   public.foods%rowtype;
  v_cat text;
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

  -- Misma categoría que el alimento original (si el original aún existe)
  if new.food_original_id is not null then
    select categoria into v_cat from public.foods where id = new.food_original_id;
    if v_cat is not null and v_cat <> v_f.categoria then
      raise exception 'Solo puedes reemplazar por un alimento de la misma categoría.';
    end if;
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

drop trigger if exists meal_swaps_calcular on public.meal_swaps;
create trigger meal_swaps_calcular
  before insert on public.meal_swaps
  for each row execute function public.calcular_reemplazo();

alter table public.meal_swaps enable row level security;

drop policy if exists "meal_swaps_select" on public.meal_swaps;
create policy "meal_swaps_select" on public.meal_swaps
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "meal_swaps_insert_own" on public.meal_swaps;
create policy "meal_swaps_insert_own" on public.meal_swaps
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "meal_swaps_admin_all" on public.meal_swaps;
create policy "meal_swaps_admin_all" on public.meal_swaps
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 5. set_meal_plan con una sola opción por comida (misma firma que en la migración 31)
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
  -- Opción única (migración 40): se conserva el bucle por opción con una sola vuelta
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

    -- Migración 40: cada comida tiene UNA sola opción (la principal). Si un cliente antiguo
    -- (PWA en caché) manda "alternativas", se IGNORAN sin error: no se guardan.
    v_opciones := jsonb_build_array(v_alimentos);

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
