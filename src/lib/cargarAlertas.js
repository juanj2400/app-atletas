// =====================================================================
// src/lib/cargarAlertas.js — consultas para las alertas de la lista de atletas (solo admin).
// =====================================================================
import { supabase } from './supabase'
import { DIAS_HISTORIAL_ALERTAS, alertasPorAtleta, filasConMotor } from './alertasLista'
import { fechaLocalISO } from './fechas'

const PAGINA = 1000 // tope de filas por consulta en Supabase
const LOTE = 100    // ids por consulta, para no pasarse del largo de la dirección

export async function traerTodo(construir) {
  const filas = []
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await construir().range(desde, desde + PAGINA - 1)
    if (error) throw error
    filas.push(...data)
    if (data.length < PAGINA) return filas
  }
}

export async function cargarAlertasProgresion(hoy = fechaLocalISO()) {
  const rutinas = await traerTodo(() => supabase.from('routines')
    .select('id, user_id, bloque_inicio, plan_competencia, routine_days ( orden, routine_exercises ( id, orden, opcion, exercise_id, series, reps_min, reps_max, progresion_tipo, escalera, motor_desde, fuerza_esquema, fuerza_semana_inicial, incremento_kg, peso_inicial_kg, porcentaje_rm, rm_referencia_kg, pausa_estiramiento, exercises ( nombre, grupo_muscular, implemento ) ) )')
    .eq('estado', 'activa').order('id'))
  const ids = filasConMotor(rutinas).map((f) => f.id)
  const desde = new Date(Date.now() - DIAS_HISTORIAL_ALERTAS * 86_400_000).toISOString()
  const logs = []
  for (let i = 0; i < ids.length; i += LOTE) {
    logs.push(...await traerTodo(() => supabase.from('routine_logs')
      .select('id, routine_exercise_id, numero_serie, repeticiones, peso_kg, fallos, en_descarga, realizado_en')
      .in('routine_exercise_id', ids.slice(i, i + LOTE)).gte('realizado_en', desde).order('realizado_en').order('id')))
  }
  const equipo = await traerTodo(() => supabase.from('athlete_equipment')
    .select('user_id, ubicacion, equipo, peso_max_kg').eq('ubicacion', 'casa').order('user_id').order('equipo'))
  const descargas = await traerTodo(() => supabase.from('deload_weeks')
    .select('id, user_id, fecha_fin, cancelada_en').order('id'))
  return alertasPorAtleta(rutinas, logs, hoy, equipo, descargas)
}
