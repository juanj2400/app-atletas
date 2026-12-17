-- Solo LECTURA: posibles ejercicios repetidos (mismo nombre sin tildes, paréntesis ni orden de palabras).
with e as (
  select x.id, x.nombre,
    (select string_agg(p, ' ' order by p)
       from regexp_split_to_table(regexp_replace(lower(translate(x.nombre, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')), '\(.*?\)', ' ', 'g'), '[^a-z0-9]+') p
      where p not in ('', 'de', 'del', 'con', 'en', 'el', 'la', 'a')) as clave,
    (select count(*) from public.routine_exercises r where r.exercise_id = x.id) as en_rutinas,
    (select count(*) from public.routine_logs l where l.exercise_id = x.id) as series
  from public.exercises x
)
select clave, nombre, en_rutinas, series from e
 where clave in (select clave from e group by clave having count(*) > 1)
 order by clave, series desc;
