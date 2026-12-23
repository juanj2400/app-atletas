// =====================================================================
// src/lib/cargarRotacion.js — consultas para proponer la rotación de accesorios (solo admin).
// =====================================================================
import { supabase } from './supabase'
import { traerTodo } from './cargarAlertas'
import { cargarArticulaciones, conArticulaciones } from './articulacionesEjercicio'
import { zonasDeLesiones } from './restricciones'
import { SEMANAS_SIN_HACER } from './rotacion'

export async function cargarDatosRotacion(atletaId) {
  const desde = new Date(Date.now() - SEMANAS_SIN_HACER * 7 * 86_400_000).toISOString()
  const [ejercicios, musculos, series, negra, equipo, lesiones, preferencias] = await Promise.all([
    traerTodo(() => supabase.from('exercises').select('id, nombre, grupo_muscular, tipo_ejercicio, implemento, restringido, eliminado, es_isometrico, variante_de_id, articulaciones_revisadas').order('nombre').order('id')).then((l) => l.map((e) => ({ ...e, restringido: e.restringido || e.eliminado }))),
    traerTodo(() => supabase.from('exercise_muscles').select('exercise_id, muscle, factor').order('exercise_id').order('muscle')),
    traerTodo(() => supabase.from('routine_logs').select('exercise_id').eq('user_id', atletaId).gte('realizado_en', desde).order('id')),
    supabase.from('athlete_exercise_blacklist').select('exercise_id').eq('user_id', atletaId),
    supabase.from('athlete_equipment').select('ubicacion, equipo, peso_max_kg').eq('user_id', atletaId),
    supabase.from('athlete_injuries').select('zona, fecha_fin').eq('user_id', atletaId).is('fecha_fin', null),
    supabase.from('athlete_assistant_prefs').select('articulaciones').eq('user_id', atletaId).maybeSingle(),
  ])
  // Sin alguno de estos datos se podría proponer algo que no conviene: mejor no proponer
  const error = negra.error ?? equipo.error ?? lesiones.error ?? preferencias.error
  if (error) throw error
  const articulaciones = await cargarArticulaciones()
  const porEjercicio = new Map()
  for (const m of musculos) porEjercicio.set(m.exercise_id, [...(porEjercicio.get(m.exercise_id) ?? []), m])
  return {
    biblioteca: ejercicios.map((e) => ({ ...conArticulaciones(e, articulaciones), musculos: porEjercicio.get(e.id) ?? [] })),
    hechos: new Set(series.map((s) => s.exercise_id)),
    listaNegra: negra.data.map((x) => x.exercise_id),
    inventario: equipo.data,
    zonas: [...new Set([...(preferencias.data?.articulaciones ?? []), ...zonasDeLesiones(lesiones.data)])],
  }
}
