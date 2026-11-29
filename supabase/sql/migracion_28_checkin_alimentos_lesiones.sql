-- =====================================================================
-- Migración 28 — Alimentos en el check-in, porciones, estatura y lesiones (paso 42)
--
-- Qué hace:
--   1) foods.porcion_g y foods.porcion_nombre: tamaño de una porción/unidad genérica de cada
--      alimento ("1 huevo mediano" = 50 g). Se rellenan con valores aproximados (el entrenador
--      los puede corregir en el catálogo). Ambas columnas van juntas o ninguna (CHECK).
--   2) daily_check_ins.alimentos_ajuste (jsonb) y calorias_ajuste (kcal): cuando el atleta dice
--      que ayer consumió MÁS o MENOS calorías, puede anotar los alimentos que explican la
--      diferencia (del catálogo, en gramos o en porciones). Un trigger BEFORE INSERT valida
--      cada alimento y CALCULA las calorías en la base de datos (el cliente nunca manda calorías):
--      guarda una foto (nombre, estado, gramos, kcal) y la suma en calorias_ajuste.
--      'mas'   -> los alimentos son lo que comió DE MÁS (suman a su plan).
--      'menos' -> los alimentos son lo que dejó de comer (restan a su plan).
--      Con 'cumplio' (o sin respuesta) no se aceptan alimentos.
--   3) buscar_alimentos_checkin(texto): búsqueda de alimentos para el atleta. El catálogo
--      `foods` sigue siendo SOLO del admin (RLS sin cambios); esta función devuelve pocas
--      columnas y pocas filas (límite 15) de alimentos activos.
--   4) set_estatura_atleta(atleta, cm): el admin anota la estatura del atleta (100–250 cm).
--      La columna profiles.estatura_cm ya existe (migración 26).
--   5) Tabla athlete_injuries: historial de lesiones del atleta (zona, gravedad, fechas,
--      restricciones). El admin lee y escribe; el atleta solo lee las suyas.
--
-- Permisos: no se crea ninguna política nueva sobre foods ni daily_check_ins. Las políticas de
-- check-ins (migración 05) siguen igual: el atleta solo CREA el suyo; las columnas nuevas las
-- llena el trigger. Las funciones security definer fijan search_path vacío.
--
-- No elimina nada (sin DROP ni DELETE): el SQL Editor no debería mostrar "Potential issue".
-- Contiene UPDATE con WHERE (solo rellena porciones donde aún no hay).
--
-- Requiere: migraciones 05, 17, 25 y 26 y el esquema inicial (is_admin()). Aplícala DESPUÉS de la 27
-- (biblioteca de datos) para que sus alimentos también reciban porción genérica.
-- Aplicar PRIMERO este SQL y después subir el código del paso 42.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Porciones genéricas en el catálogo
-- ---------------------------------------------------------------------
alter table public.foods
  add column if not exists porcion_g numeric(6,1),
  add column if not exists porcion_nombre text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'foods_porcion_completa') then
    alter table public.foods
      add constraint foods_porcion_completa check (
        (porcion_g is null and porcion_nombre is null)
        or (porcion_g > 0 and porcion_g <= 2000 and porcion_nombre is not null
            and char_length(btrim(porcion_nombre)) between 2 and 40)
      );
  end if;
end $$;

comment on column public.foods.porcion_g is 'Gramos de una porción/unidad genérica (aproximado). Va junto con porcion_nombre.';
comment on column public.foods.porcion_nombre is 'Cómo se llama esa porción: "1 huevo mediano", "1 taza"...';

-- Porciones por alimento (valores aproximados de uso común; el entrenador puede corregirlos).
update public.foods f
   set porcion_g = v.g, porcion_nombre = v.txt
  from (values
    ('Pechuga de pollo sin piel', 'crudo', 150, '1 filete'),
    ('Pechuga de pollo sin piel', 'cocido', 120, '1 filete'),
    ('Muslo de pollo sin piel', 'crudo', 120, '1 muslo'),
    ('Muslo de pollo sin piel', 'cocido', 90, '1 muslo'),
    ('Huevo entero', 'crudo', 50, '1 huevo mediano'),
    ('Huevo entero', 'cocido', 50, '1 huevo mediano'),
    ('Clara de huevo', 'crudo', 33, '1 clara'),
    ('Atún en agua (enlatado, escurrido)', 'n/a', 120, '1 lata escurrida'),
    ('Proteína whey en polvo (genérica)', 'n/a', 30, '1 scoop'),
    ('Arroz blanco', 'crudo', 60, '1/3 de taza en crudo'),
    ('Arroz blanco', 'cocido', 150, '1 taza cocida'),
    ('Arroz integral', 'crudo', 60, '1/3 de taza en crudo'),
    ('Arroz integral', 'cocido', 150, '1 taza cocida'),
    ('Pasta', 'crudo', 80, '1 porción en crudo'),
    ('Pasta', 'cocido', 180, '1 taza cocida'),
    ('Avena en hojuelas', 'crudo', 40, '1/2 taza'),
    ('Papa', 'crudo', 170, '1 papa mediana'),
    ('Papa', 'cocido', 170, '1 papa mediana'),
    ('Batata (camote)', 'cocido', 130, '1 batata mediana'),
    ('Pan integral', 'n/a', 30, '1 rebanada'),
    ('Pan blanco', 'n/a', 30, '1 rebanada'),
    ('Tortilla de maíz', 'n/a', 30, '1 tortilla'),
    ('Galleta de arroz', 'n/a', 9, '1 galleta'),
    ('Miel', 'n/a', 21, '1 cucharada'),
    ('Aceite de oliva', 'n/a', 14, '1 cucharada'),
    ('Aguacate', 'n/a', 150, '1/2 aguacate'),
    ('Almendras', 'n/a', 28, '1 puñado'),
    ('Maní', 'n/a', 28, '1 puñado'),
    ('Nueces', 'n/a', 28, '1 puñado'),
    ('Mantequilla de maní', 'n/a', 16, '1 cucharada'),
    ('Mantequilla', 'n/a', 14, '1 cucharada'),
    ('Chocolate oscuro 70 %', 'n/a', 20, '2 cuadritos'),
    ('Leche entera', 'n/a', 240, '1 vaso'),
    ('Leche descremada', 'n/a', 240, '1 vaso'),
    ('Yogur griego natural sin grasa', 'n/a', 170, '1 pote'),
    ('Yogur griego natural entero', 'n/a', 170, '1 pote'),
    ('Banano', 'n/a', 120, '1 banano mediano'),
    ('Manzana', 'n/a', 180, '1 manzana mediana'),
    ('Naranja', 'n/a', 150, '1 naranja mediana'),
    ('Mango', 'n/a', 200, '1/2 mango'),
    ('Uvas', 'n/a', 120, '1 racimo pequeño'),
    ('Fresas', 'n/a', 150, '1 taza')
  ) as v(nombre, estado, g, txt)
 where lower(btrim(f.nombre)) = lower(v.nombre)
   and f.estado = v.estado
   and f.porcion_g is null;

-- El resto de alimentos: porción genérica según su categoría (aproximada).
update public.foods
   set porcion_g = case categoria
         when 'proteina'     then 100
         when 'carbohidrato' then 100
         when 'grasa'        then 15
         when 'lacteo'       then 150
         when 'fruta'        then 120
         when 'verdura'      then 80
         when 'legumbre'     then 100
         else 30
       end,
       porcion_nombre = case categoria
         when 'proteina'     then '1 porción (palma de la mano)'
         when 'carbohidrato' then '1 porción mediana'
         when 'grasa'        then '1 cucharada'
         when 'lacteo'       then '1 porción'
         when 'fruta'        then '1 pieza o taza'
         when 'verdura'      then '1 taza'
         when 'legumbre'     then '1/2 taza'
         else '1 porción'
       end
 where porcion_g is null;

-- ---------------------------------------------------------------------
-- 2) Alimentos que explican el ajuste de calorías del check-in
-- ---------------------------------------------------------------------
alter table public.daily_check_ins
  add column if not exists alimentos_ajuste jsonb not null default '[]'::jsonb
    check (jsonb_typeof(alimentos_ajuste) = 'array' and jsonb_array_length(alimentos_ajuste) <= 30),
  add column if not exists calorias_ajuste numeric(7,1) not null default 0
    check (calorias_ajuste >= 0 and calorias_ajuste <= 30000);

comment on column public.daily_check_ins.alimentos_ajuste is
  'Alimentos que explican el ajuste de calorías de AYER (foto calculada por trigger). mas = de más; menos = dejó de comer.';
comment on column public.daily_check_ins.calorias_ajuste is
  'Suma de kcal de alimentos_ajuste (siempre positiva; el signo lo da cumplimiento_calorias).';

create or replace function public.calcular_ajuste_checkin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item     jsonb;
  v_resultado jsonb := '[]'::jsonb;
  v_total    numeric := 0;
  v_food     record;
  v_id       uuid;
  v_gramos   numeric;
  v_porciones numeric;
  v_kcal     numeric;
begin
  -- Sin alimentos: nada que calcular.
  if new.alimentos_ajuste is null or jsonb_typeof(new.alimentos_ajuste) <> 'array'
     or jsonb_array_length(new.alimentos_ajuste) = 0 then
    new.alimentos_ajuste := '[]'::jsonb;
    new.calorias_ajuste := 0;
    return new;
  end if;

  if new.cumplimiento_calorias is null or new.cumplimiento_calorias = 'cumplio' then
    raise exception 'Solo puedes anotar alimentos si consumiste más o menos calorías de las estipuladas.';
  end if;
  if jsonb_array_length(new.alimentos_ajuste) > 30 then
    raise exception 'Puedes anotar hasta 30 alimentos.';
  end if;

  for v_item in select * from jsonb_array_elements(new.alimentos_ajuste) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Alimento inválido en el check-in.';
    end if;

    begin
      v_id := (v_item ->> 'food_id')::uuid;
    exception when others then
      raise exception 'Alimento inválido en el check-in: elígelo del catálogo.';
    end;

    select nombre, estado, calorias, porcion_g, porcion_nombre, activo
      into v_food
      from public.foods where id = v_id;
    if not found or not v_food.activo then
      raise exception 'Uno de los alimentos ya no está disponible en el catálogo.';
    end if;

    -- Cantidad: en gramos o en porciones genéricas (una de las dos)
    v_gramos := null;
    v_porciones := null;
    if jsonb_typeof(v_item -> 'gramos') = 'number' then v_gramos := (v_item ->> 'gramos')::numeric; end if;
    if jsonb_typeof(v_item -> 'porciones') = 'number' then v_porciones := (v_item ->> 'porciones')::numeric; end if;

    if v_porciones is not null then
      if v_food.porcion_g is null then
        raise exception 'El alimento «%» no tiene porción definida: anótalo en gramos.', v_food.nombre;
      end if;
      if v_porciones <= 0 or v_porciones > 50 then
        raise exception 'Las porciones deben estar entre 0 y 50.';
      end if;
      v_gramos := round(v_porciones * v_food.porcion_g, 1);
    elsif v_gramos is null then
      raise exception 'Falta la cantidad de «%».', v_food.nombre;
    end if;

    if v_gramos <= 0 or v_gramos > 5000 then
      raise exception 'Los gramos de «%» deben estar entre 0 y 5.000.', v_food.nombre;
    end if;

    v_kcal := round(v_food.calorias * v_gramos / 100, 1);
    v_total := v_total + v_kcal;

    v_resultado := v_resultado || jsonb_build_object(
      'food_id', v_id,
      'nombre', v_food.nombre,
      'estado', v_food.estado,
      'gramos', v_gramos,
      'porciones', v_porciones,
      'porcion_nombre', case when v_porciones is null then null else v_food.porcion_nombre end,
      'calorias', v_kcal
    );
  end loop;

  new.alimentos_ajuste := v_resultado;
  new.calorias_ajuste := round(v_total, 1);
  return new;
end;
$$;

create or replace trigger calcular_ajuste_checkin
  before insert on public.daily_check_ins
  for each row execute function public.calcular_ajuste_checkin();

-- ---------------------------------------------------------------------
-- 3) Búsqueda de alimentos para el atleta (el catálogo sigue siendo solo del admin)
-- ---------------------------------------------------------------------
create or replace function public.buscar_alimentos_checkin(p_texto text)
returns table (
  id uuid, nombre text, estado text, calorias numeric, porcion_g numeric, porcion_nombre text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_texto text;
  v_palabras text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  v_texto := lower(translate(coalesce(btrim(p_texto), ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'));
  if char_length(v_texto) < 2 then
    return;
  end if;
  v_palabras := array_remove(string_to_array(v_texto, ' '), '');

  return query
    select f.id, f.nombre, f.estado, f.calorias, f.porcion_g, f.porcion_nombre
      from public.foods f
     where f.activo
       and not exists (
         select 1 from unnest(v_palabras) as w where strpos(f.nombre_busqueda, w) = 0
       )
     order by f.nombre, f.estado
     limit 15;
end;
$$;

revoke all on function public.buscar_alimentos_checkin(text) from public, anon;
grant execute on function public.buscar_alimentos_checkin(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) Estatura del atleta (solo admin)
-- ---------------------------------------------------------------------
create or replace function public.set_estatura_atleta(p_atleta uuid, p_estatura_cm numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo el entrenador puede cambiar la estatura.';
  end if;
  if p_estatura_cm is not null and (p_estatura_cm < 100 or p_estatura_cm > 250) then
    raise exception 'La estatura debe estar entre 100 y 250 cm.';
  end if;

  update public.profiles
     set estatura_cm = p_estatura_cm
   where id = p_atleta and rol = 'client';

  if not found then
    raise exception 'No se encontró al atleta.';
  end if;
end;
$$;

revoke all on function public.set_estatura_atleta(uuid, numeric) from public, anon;
grant execute on function public.set_estatura_atleta(uuid, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Historial de lesiones
-- ---------------------------------------------------------------------
create table if not exists public.athlete_injuries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  zona          text not null check (char_length(btrim(zona)) between 2 and 60),
  gravedad      text check (gravedad in ('leve', 'moderada', 'grave')),
  descripcion   text check (char_length(descripcion) <= 500),
  restricciones text check (char_length(restricciones) <= 300),
  fecha_inicio  date not null check (fecha_inicio >= date '1900-01-01'),
  fecha_fin     date check (fecha_fin is null or fecha_fin >= fecha_inicio),  -- null = sigue activa
  created_at    timestamptz not null default now()
);

create index if not exists athlete_injuries_user_idx
  on public.athlete_injuries (user_id, fecha_inicio desc);

alter table public.athlete_injuries enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'athlete_injuries' and policyname = 'lesiones_select_own_or_admin') then
    create policy "lesiones_select_own_or_admin" on public.athlete_injuries
      for select to authenticated
      using (user_id = (select auth.uid()) or public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'athlete_injuries' and policyname = 'lesiones_admin_write') then
    create policy "lesiones_admin_write" on public.athlete_injuries
      for all to authenticated
      using (public.is_admin())
      with check (public.is_admin());
  end if;
end $$;
