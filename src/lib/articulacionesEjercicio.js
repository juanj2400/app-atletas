// =====================================================================
// src/lib/articulacionesEjercicio.js — articulaciones que carga cada ejercicio (tabla exercise_joints, migración 78).
// Lectura de la biblioteca + pasos para unirlas a cada ejercicio. Si falla la lectura NO rompe nada: sin datos se
// sigue usando el filtro por nombre de lib/restricciones.js.
// =====================================================================
import { supabase } from './supabase'
import { traerTodo } from './cargarAlertas'

// Map exercise_id -> [{ articulacion, carga: 'alta' | 'media' }]
export async function cargarArticulaciones() {
  try {
    const filas = await traerTodo(() => supabase.from('exercise_joints').select('exercise_id, articulacion, carga').order('exercise_id').order('articulacion'))
    const mapa = new Map()
    for (const f of filas) mapa.set(f.exercise_id, [...(mapa.get(f.exercise_id) ?? []), { articulacion: f.articulacion, carga: f.carga }])
    return mapa
  } catch {
    return new Map()
  }
}

// Une las articulaciones a un ejercicio (con `articulaciones_revisadas` ya leído de `exercises`).
export const conArticulaciones = (ejercicio, mapa) => ({ ...ejercicio, articulaciones: mapa.get(ejercicio.id) ?? [] })
