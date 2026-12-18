// =====================================================================
// src/lib/cargarResumenMensual.js — consultas del resumen mensual (solo lee, no guarda nada).
// Sirve al atleta (RLS: solo lo suyo) y al entrenador (RLS: admin lee todo).
// `traerTodo` pagina de a 1.000 filas: un mes de series puede pasarse de ese tope.
// =====================================================================
import { supabase } from './supabase'
import { traerTodo } from './cargarAlertas'
import { sumarDiasISO } from './fechas'
import { armarResumen } from './resumenMensual'

export async function cargarResumenMes(userId, mes) {
  const delAtleta = (tabla, columnas) => supabase.from(tabla).select(columnas).eq('user_id', userId)
  const enMes = (tabla, columnas) => traerTodo(() => delAtleta(tabla, columnas)
    .gte('fecha', mes.inicio).lte('fecha', mes.fin).order('fecha').order('id'))

  const [series, completions, checkIns, rutinas, plan] = await Promise.all([
    // Margen de un día en cada extremo (UTC); el filtro exacto por día local lo hace `mejorasDelMes`.
    traerTodo(() => delAtleta('routine_logs', 'id, exercise_id, peso_kg, repeticiones, tiempo_seg, en_descarga, excluir_de_records, realizado_en, exercises ( nombre )')
      .gte('realizado_en', sumarDiasISO(mes.previoInicio, -1)).lt('realizado_en', sumarDiasISO(mes.fin, 2))
      .order('realizado_en').order('id')),
    enMes('routine_day_completions', 'id, fecha'),
    enMes('daily_check_ins', 'id, fecha, horas_sueno, estado_animo, se_siente_recuperado, peso_corporal_kg, cumplimiento_calorias'),
    traerTodo(() => delAtleta('routines', 'id, routine_days ( id )').eq('estado', 'activa').order('id')),
    // Solo para el tono del mensaje de peso: si falla, el resumen sigue sin objetivo.
    delAtleta('nutrition_plans', 'objetivo_fisico').is('vigente_hasta', null).maybeSingle()
      .then((r) => (r.error ? null : r.data)).catch(() => null),
  ])

  return armarResumen({
    mes, series, completions, checkIns,
    diasRutina: rutinas[0]?.routine_days.length ?? 0,
    objetivo: plan?.objetivo_fisico ?? null,
  })
}
