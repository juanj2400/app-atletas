// =====================================================================
// src/lib/cargarMotores.js — trae lo que necesitan los motores V2 y lo deja en cada
// fila (fila.motorDatos), para que viaje con la copia sin conexión.
// =====================================================================
import { supabase } from './supabase'
import { topeEnCasa } from './equipo'
import { baseDelMotor, esFilaConMotor } from './motores/metaMotor'

// Devuelve el error de la base, o null. `antes` = ISO del inicio de hoy.
export async function cargarDatosMotores(usuarioId, filas, antes, bloqueInicio = null) {
  const conMotor = filas.filter(esFilaConMotor)
  if (conMotor.length === 0) return null
  // Fuerza y halterofilia necesitan un 1RM de partida (migración 51, calculado desde las series)
  const conRM = conMotor.filter((f) => f.progresion_tipo !== 'hipertrofia').map((f) => f.id)
  // Filas de casa (opción B) con motor de hipertrofia: respetan el peso máximo del inventario
  const enCasa = conMotor.filter((f) => f.progresion_tipo === 'hipertrofia' && f.opcion === 'B')
  const vacio = { data: [], error: null }
  const [marcas, equipo, implementos, estados, ...historiales] = await Promise.all([
    conRM.length ? supabase.rpc('marcas_base_motor', { p_user_id: usuarioId, p_filas: conRM }) : vacio,
    enCasa.length ? supabase.from('athlete_equipment').select('ubicacion, equipo, peso_max_kg').eq('user_id', usuarioId).eq('ubicacion', 'casa') : vacio,
    enCasa.length ? supabase.from('exercises').select('id, implemento').in('id', enCasa.map((f) => f.exercise_id)) : vacio,
    supabase.from('user_exercise_state')
      .select('exercise_id, con_pausa, peso_trabajo_kg, estimado_1rm_kg, training_max_kg')
      .eq('user_id', usuarioId).in('exercise_id', conMotor.map((f) => f.exercise_id)),
    // Por fila, para que un ejercicio no le quite historial a otro (tope explícito)
    ...conMotor.map((f) => supabase.from('routine_logs')
      .select('id, routine_exercise_id, numero_serie, repeticiones, peso_kg, fallos, en_descarga, realizado_en')
      .eq('user_id', usuarioId).eq('routine_exercise_id', f.id).lt('realizado_en', antes)
      .order('realizado_en', { ascending: false }).limit(500)),
  ])
  const error = marcas.error ?? equipo.error ?? implementos.error ?? estados.error ?? historiales.find((h) => h.error)?.error
  if (error) return error
  conMotor.forEach((fila, i) => {
    fila.bloque_inicio = bloqueInicio
    const base = estados.data.find((e) => e.exercise_id === fila.exercise_id && e.con_pausa === (fila.pausa_estiramiento === true))
    const marca = marcas.data.find((m) => m.routine_exercise_id === fila.id)?.estimado_1rm_kg
    const implemento = implementos.data.find((e) => e.id === fila.exercise_id)?.implemento
    const pesoMaxKg = topeEnCasa(fila, implemento, equipo.data)
    fila.motorDatos = { historial: historiales[i].data, base: baseDelMotor(base, marca), pesoMaxKg }
  })
  return null
}
