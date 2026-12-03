// =====================================================================
// src/lib/cargarUsoEjercicio.js — cuenta dónde se usa un ejercicio (solo admin; lo permite su RLS).
// Usa conteos en el servidor (`head: true`), no descarga filas: así el tope de 1.000 filas no afecta.
// Devuelve { rutinas, series, cierres } o lanza un error si alguna consulta falla.
// =====================================================================
import { supabase } from './supabase'

export async function cargarUsoEjercicio(ejercicioId) {
  const contar = (tabla) => supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('exercise_id', ejercicioId)
  const [rutinas, series, cierres] = await Promise.all([
    contar('routine_exercises'), contar('routine_logs'), contar('exercise_closures'),
  ])
  if (rutinas.error || series.error || cierres.error) throw new Error('No se pudo revisar el uso del ejercicio.')
  return { rutinas: rutinas.count ?? 0, series: series.count ?? 0, cierres: cierres.count ?? 0 }
}
