// =====================================================================
// src/lib/cargarMotores.js — trae lo que necesitan los motores V2 y lo deja en cada
// fila (fila.motorDatos), para que viaje con la copia sin conexión.
// =====================================================================
import { supabase } from './supabase'
import { esFilaConMotor } from './motores/metaMotor'

// Devuelve el error de la base, o null. `antes` = ISO del inicio de hoy.
export async function cargarDatosMotores(usuarioId, filas, antes) {
  const conMotor = filas.filter(esFilaConMotor)
  if (conMotor.length === 0) return null
  const [estados, ...historiales] = await Promise.all([
    supabase.from('user_exercise_state')
      .select('exercise_id, con_pausa, peso_trabajo_kg, estimado_1rm_kg, training_max_kg')
      .eq('user_id', usuarioId).in('exercise_id', conMotor.map((f) => f.exercise_id)),
    // Por fila, para que un ejercicio no le quite historial a otro (tope explícito)
    ...conMotor.map((f) => supabase.from('routine_logs')
      .select('id, routine_exercise_id, numero_serie, repeticiones, peso_kg, fallos, en_descarga, realizado_en')
      .eq('user_id', usuarioId).eq('routine_exercise_id', f.id).lt('realizado_en', antes)
      .order('realizado_en', { ascending: false }).limit(500)),
  ])
  const error = estados.error ?? historiales.find((h) => h.error)?.error
  if (error) return error
  conMotor.forEach((fila, i) => {
    const base = estados.data.find((e) => e.exercise_id === fila.exercise_id && e.con_pausa === (fila.pausa_estiramiento === true))
    fila.motorDatos = { historial: historiales[i].data, base: base ?? null }
  })
  return null
}
