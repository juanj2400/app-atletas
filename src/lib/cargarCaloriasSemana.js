// =====================================================================
// src/lib/cargarCaloriasSemana.js — lo que hace falta para ver las calorías de UNA semana:
// los check-ins que hablan de esos días (los del martes de esa semana al lunes siguiente, porque
// cada check-in pregunta por AYER) y los planes nutricionales vigentes en ella.
// Las políticas RLS deciden qué filas llegan (el atleta las suyas; el entrenador las del atleta).
// Devuelve { checkIns, planes } o { error } (el error crudo, para que cargarConCache distinga red).
// =====================================================================
import { supabase } from './supabase'
import { inicioDeFechaISO, sumarDiasISO } from './fechas'

export async function cargarCaloriasSemana(atletaId, lunesISO) {
  const [c, p] = await Promise.all([
    supabase.from('daily_check_ins')
      .select('fecha, cumplimiento_calorias, calorias_ajuste, alimentos_ajuste')
      .eq('user_id', atletaId)
      .gte('fecha', sumarDiasISO(lunesISO, 1))
      .lte('fecha', sumarDiasISO(lunesISO, 7))
      .order('fecha', { ascending: true }),
    supabase.from('nutrition_plans')
      .select('calorias_objetivo, proteina_g, carbohidratos_g, grasas_g, dias_entrena, dias_trabaja, reduccion_dias_libres_pct, vigente_desde, vigente_hasta')
      .eq('user_id', atletaId)
      .lte('vigente_desde', inicioDeFechaISO(sumarDiasISO(lunesISO, 7)))
      .or(`vigente_hasta.is.null,vigente_hasta.gte.${inicioDeFechaISO(lunesISO)}`)
      .order('vigente_desde', { ascending: false })
      .limit(5),
  ])
  if (c.error || p.error) return { error: c.error ?? p.error }
  return { checkIns: c.data, planes: p.data }
}
