-- Migración 80: micronutrientes por 100 g en el catálogo de alimentos. Vacío (null) = sin dato. Se puede ejecutar varias veces.
alter table public.foods
  add column if not exists fibra_g numeric(10,2) check (fibra_g >= 0),
  add column if not exists calcio_mg numeric(10,2) check (calcio_mg >= 0),
  add column if not exists hierro_mg numeric(10,2) check (hierro_mg >= 0),
  add column if not exists magnesio_mg numeric(10,2) check (magnesio_mg >= 0),
  add column if not exists potasio_mg numeric(10,2) check (potasio_mg >= 0),
  add column if not exists zinc_mg numeric(10,2) check (zinc_mg >= 0),
  add column if not exists vitamina_c_mg numeric(10,2) check (vitamina_c_mg >= 0),
  add column if not exists vitamina_d_ug numeric(10,2) check (vitamina_d_ug >= 0),
  add column if not exists vitamina_b12_ug numeric(10,2) check (vitamina_b12_ug >= 0),
  add column if not exists folato_ug numeric(10,2) check (folato_ug >= 0),
  add column if not exists sodio_mg numeric(10,2) check (sodio_mg >= 0);
