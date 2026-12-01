-- =====================================================================
-- Migración 39 — Días que el atleta entrena y trabaja + reducción opcional en los días libres
--
-- Qué hace:
--   1. `nutrition_plans` guarda: `dias_entrena` y `dias_trabaja` (días ISO 1 = lunes ... 7 = domingo)
--      y `reduccion_dias_libres_pct` (1–50; NULL = sin reducción). Un «día libre» es el que no está
--      en ninguno de los dos conjuntos. La reducción es OPCIONAL y quita calorías SOLO de
--      carbohidratos (proteína y grasas no cambian); esa cuenta la hace la app (lib/planNutricional.js):
--      la base solo guarda la configuración. Los planes anteriores quedan con NULL (sin cambios).
--   2. `set_nutrition_plan` sigue siendo el ÚNICO escritor del plan; se REEMPLAZA con 3 parámetros
--      nuevos (todos con valor por defecto: una llamada vieja sigue funcionando).
--
-- AVISO: contiene un `drop function` (las firmas anteriores de set_nutrition_plan; si se dejaran,
-- una llamada sería ambigua). El SQL Editor puede mostrar "Potential issue detected": es esperable.
-- No se borra ninguna tabla ni dato. Se puede ejecutar de nuevo sin error.
--
-- Requiere: la migración 26 (set_nutrition_plan con el configurador). Aplicar PRIMERO este SQL y
-- después subir el código.
-- =====================================================================

alter table public.nutrition_plans
  add column if not exists dias_entrena              smallint[],
  add column if not exists dias_trabaja              smallint[],
  add column if not exists reduccion_dias_libres_pct smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nutrition_plans_dias_validos') then
    alter table public.nutrition_plans
      add constraint nutrition_plans_dias_validos check (
        (dias_entrena is null or dias_entrena <@ array[1,2,3,4,5,6,7]::smallint[])
        and (dias_trabaja is null or dias_trabaja <@ array[1,2,3,4,5,6,7]::smallint[])
        and (reduccion_dias_libres_pct is null
             or (reduccion_dias_libres_pct between 1 and 50
                 and dias_entrena is not null and dias_trabaja is not null))
      );
  end if;
end $$;

comment on column public.nutrition_plans.dias_entrena is 'Días ISO (1 = lunes ... 7 = domingo) en que el atleta entrena. NULL = no se configuró.';
comment on column public.nutrition_plans.dias_trabaja is 'Días ISO (1 = lunes ... 7 = domingo) en que el atleta trabaja. NULL = no se configuró.';
comment on column public.nutrition_plans.reduccion_dias_libres_pct is '% de calorías que se quita (solo de carbohidratos) en los días sin entreno ni trabajo. NULL = sin reducción.';

drop function if exists public.set_nutrition_plan(uuid, integer, integer, integer, integer, text, text,
  text, text, text, integer, integer, numeric, text, numeric, text);
drop function if exists public.set_nutrition_plan(uuid, integer, integer, integer, integer, text, text,
  text, text, text, integer, integer, numeric, text, numeric, text, smallint[], smallint[], integer);

create function public.set_nutrition_plan(
  p_user_id          uuid,
  p_calorias         integer,
  p_proteina_g       integer default null,
  p_carbohidratos_g  integer default null,
  p_grasas_g         integer default null,
  p_objetivo         text    default null,   -- 'deficit' | 'superavit' | 'normocalorica' | NULL
  p_notas            text    default null,
  -- Configurador (todo o nada)
  p_objetivo_fisico  text    default null,   -- 'deficit' | 'recomposicion' | 'volumen'
  p_intensidad       text    default null,   -- 'conservadora' | 'moderada' | 'agresiva'
  p_tipo_dieta       text    default null,
  p_tmb              integer default null,
  p_gasto            integer default null,
  p_peso_base        numeric default null,
  -- Datos físicos del atleta (solo se actualiza lo que llega con valor)
  p_sexo             text    default null,
  p_estatura_cm      numeric default null,
  p_nivel_actividad  text    default null,
  -- Días del atleta (migración 39). ISO: 1 = lunes ... 7 = domingo.
  p_dias_entrena     smallint[] default null,
  p_dias_trabaja     smallint[] default null,
  p_reduccion_pct    integer    default null   -- 1..50 = % de calorías que se quita en días libres (solo de carbohidratos); NULL = sin reducción
)
returns uuid                                  -- id del nuevo plan
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id         uuid;
  v_config     integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede definir planes nutricionales.'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id and rol = 'client') then
    raise exception 'El destinatario no es un atleta.';
  end if;

  if p_calorias is null or p_calorias < 500 or p_calorias > 10000 then
    raise exception 'Las calorías deben estar entre 500 y 10.000.';
  end if;

  if coalesce(p_proteina_g, 0) < 0 or coalesce(p_proteina_g, 0) > 1000
     or coalesce(p_carbohidratos_g, 0) < 0 or coalesce(p_carbohidratos_g, 0) > 1000
     or coalesce(p_grasas_g, 0) < 0 or coalesce(p_grasas_g, 0) > 1000 then
    raise exception 'Los macros deben estar entre 0 y 1.000 g.';
  end if;

  -- Configurador: o llegan los 6 datos o ninguno
  v_config := (p_objetivo_fisico is not null)::int + (p_intensidad is not null)::int
            + (p_tipo_dieta is not null)::int + (p_tmb is not null)::int
            + (p_gasto is not null)::int + (p_peso_base is not null)::int;
  if v_config not in (0, 6) then
    raise exception 'El configurador está incompleto: faltan datos del cálculo.';
  end if;
  if v_config = 6 then
    if p_objetivo_fisico not in ('deficit', 'recomposicion', 'volumen') then
      raise exception 'El objetivo físico debe ser déficit, recomposición o volumen.';
    end if;
    if p_intensidad not in ('conservadora', 'moderada', 'agresiva') then
      raise exception 'La intensidad debe ser conservadora, moderada o agresiva.';
    end if;
    if p_tipo_dieta not in ('equilibrada', 'alta_proteina', 'alta_carbohidratos', 'baja_carbohidratos', 'cetogenica') then
      raise exception 'El tipo de dieta no es válido.';
    end if;
    if p_tmb < 500 or p_tmb > 6000 or p_gasto < 800 or p_gasto > 10000 then
      raise exception 'El metabolismo basal o el gasto energético están fuera de rango.';
    end if;
    if p_peso_base < 20 or p_peso_base > 400 then
      raise exception 'El peso usado en el cálculo debe estar entre 20 y 400 kg.';
    end if;
  end if;

  -- Datos físicos del atleta (si llegan): se validan con los CHECK de la tabla, pero aquí
  -- se avisa en español.
  if p_sexo is not null and p_sexo not in ('masculino', 'femenino') then
    raise exception 'El sexo debe ser masculino o femenino.';
  end if;
  if p_estatura_cm is not null and (p_estatura_cm < 100 or p_estatura_cm > 250) then
    raise exception 'La estatura debe estar entre 100 y 250 cm.';
  end if;
  if p_nivel_actividad is not null
     and p_nivel_actividad not in ('sedentario', 'ligero', 'moderado', 'intenso', 'muy_intenso') then
    raise exception 'El nivel de actividad no es válido.';
  end if;

  update public.profiles
     set sexo            = coalesce(p_sexo, sexo),
         estatura_cm     = coalesce(round(p_estatura_cm, 1), estatura_cm),
         nivel_actividad = coalesce(p_nivel_actividad, nivel_actividad)
   where id = p_user_id
     and (p_sexo is not null or p_estatura_cm is not null or p_nivel_actividad is not null);

  -- Días del atleta y reducción opcional de los días libres (sin entreno ni trabajo)
  if p_reduccion_pct is not null then
    if p_reduccion_pct < 1 or p_reduccion_pct > 50 then
      raise exception 'La reducción de calorías debe estar entre 1 y 50 %%.';
    end if;
    if p_dias_entrena is null or p_dias_trabaja is null then
      raise exception 'Para reducir calorías en los días libres indica qué días entrena y qué días trabaja el atleta.';
    end if;
  end if;
  if (p_dias_entrena is not null and (exists (select 1 from unnest(p_dias_entrena) d where d is null or d < 1 or d > 7)))
     or (p_dias_trabaja is not null and (exists (select 1 from unnest(p_dias_trabaja) d where d is null or d < 1 or d > 7))) then
    raise exception 'Los días deben ir de 1 (lunes) a 7 (domingo).';
  end if;

  -- Cierra el plan vigente (si lo hay)...
  update public.nutrition_plans
     set vigente_hasta = now()
   where user_id = p_user_id and vigente_hasta is null;

  -- ...y crea el nuevo.
  insert into public.nutrition_plans
    (user_id, calorias_objetivo, proteina_g, carbohidratos_g, grasas_g,
     objetivo_calorico, origen, creado_por, notas,
     objetivo_fisico, intensidad, tipo_dieta, tmb_kcal, gasto_kcal, peso_base_kg,
     dias_entrena, dias_trabaja, reduccion_dias_libres_pct)
  values
    (p_user_id, p_calorias, p_proteina_g, p_carbohidratos_g, p_grasas_g,
     p_objetivo, 'manual', (select auth.uid()), nullif(trim(p_notas), ''),
     p_objetivo_fisico, p_intensidad, p_tipo_dieta, p_tmb, p_gasto, round(p_peso_base, 1),
     case when p_dias_entrena is null then null else (select coalesce(array_agg(distinct d order by d), '{}'::smallint[]) from unnest(p_dias_entrena) d) end,
     case when p_dias_trabaja is null then null else (select coalesce(array_agg(distinct d order by d), '{}'::smallint[]) from unnest(p_dias_trabaja) d) end,
     p_reduccion_pct)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.set_nutrition_plan(uuid, integer, integer, integer, integer, text, text,
  text, text, text, integer, integer, numeric, text, numeric, text,
  smallint[], smallint[], integer) from public, anon;
grant execute on function public.set_nutrition_plan(uuid, integer, integer, integer, integer, text, text,
  text, text, text, integer, integer, numeric, text, numeric, text,
  smallint[], smallint[], integer) to authenticated;
