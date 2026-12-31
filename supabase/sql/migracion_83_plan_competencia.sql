-- =====================================================================
-- Migración 83: plan de competencia por rutina (porcentajes por semana hasta una fecha)
-- Requiere: 04 (routines), 52 (bloque_inicio). Aplícala ANTES de subir el código. Se puede repetir.
-- Formato: { inicio: 'AAAA-MM-DD' (lunes), competencia: 'AAAA-MM-DD', semanas: [ { fase, accesorios_pct,
--   olimpicos: {pct, series, reps}, tirones: {...}, sentadilla: {...} } ] }
-- Permisos: los de routines (solo el entrenador escribe; el atleta lee su rutina). No se copia al duplicar.
-- =====================================================================
alter table public.routines add column if not exists plan_competencia jsonb;

alter table public.routines drop constraint if exists routines_plan_competencia_valido;
alter table public.routines add constraint routines_plan_competencia_valido check (
  plan_competencia is null or (
    jsonb_typeof(plan_competencia) = 'object'
    and plan_competencia ? 'inicio' and plan_competencia ? 'competencia'
    and jsonb_typeof(plan_competencia -> 'semanas') = 'array'
    and jsonb_array_length(plan_competencia -> 'semanas') between 1 and 16
  )
);
