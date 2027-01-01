// =====================================================================
// src/lib/cargarMotores.js — trae lo que necesitan los motores V2 y lo deja en cada
// fila (fila.motorDatos), para que viaje con la copia sin conexión.
// Fuerza en varios días (migración 62): si el mismo ejercicio está en más de un día de la rutina, cada fila
// recibe `fuerzaFrecuencia` (su papel: pesado, medio o ligero) y los datos del día que manda (`autoridad`).
// =====================================================================
import { categoriaPlan } from './planCompetencia'
import { supabase } from './supabase'
import { topeEnCasa } from './equipo'
import { baseDelMotor, esFilaConMotor } from './motores/metaMotor'
import { frecuenciaFuerzaPorFila } from './motores/frecuenciaFuerza'

const COLUMNAS_HERMANA =
  'id, day_id, exercise_id, orden, opcion, series, progresion_tipo, escalera, incremento_kg, peso_inicial_kg, rm_referencia_kg, motor_desde, pausa_estiramiento, fuerza_esquema, fuerza_semana_inicial, routine_days!inner ( orden, routine_id )'

// Las demás filas de fuerza de la rutina (de todos los días). Si falla (p. ej. falta la migración 62), la fuerza
// sigue funcionando como ejercicio de un solo día: devuelve [].
async function cargarHermanasFuerza(rutinaId) {
  const res = await supabase.from('routine_exercises').select(COLUMNAS_HERMANA)
    .eq('routine_days.routine_id', rutinaId).eq('progresion_tipo', 'fuerza').limit(300)
  if (res.error || !Array.isArray(res.data)) return []
  return res.data.map(({ routine_days: dia, ...f }) => ({ ...f, diaOrden: dia?.orden ?? 0 }))
}

// Plan de competencia: el reparto de series necesita todos los ejercicios de halterofilia de la rutina.
async function cargarFilasPlan(rutinaId) {
  const res = await supabase.from('routine_exercises')
    .select('id, exercise_id, opcion, orden, progresion_tipo, exercises ( nombre ), routine_days!inner ( orden, routine_id )')
    .eq('routine_days.routine_id', rutinaId).eq('progresion_tipo', 'halterofilia').limit(300)
  return res.error ? res : { data: res.data.map(({ routine_days: dia, ...f }) => ({ ...f, diaOrden: dia?.orden ?? 0 })) }
}

const SELECT_LOGS = 'id, exercise_id, con_pausa, routine_exercise_id, numero_serie, repeticiones, peso_kg, fallos, en_descarga, realizado_en'
// Fuerza y halterofilia: solo la fila (su ciclo empieza con el bloque). Hipertrofia y triple: todo el historial del
// ejercicio (misma variante con/sin pausa), aunque venga de una rutina o fila anterior (ver metaMotor › sesionesDe).
const pedirHistorial = (usuarioId, fila, antes) => {
  const consulta = supabase.from('routine_logs').select(SELECT_LOGS).eq('user_id', usuarioId).lt('realizado_en', antes)
  const filtrada = ['hipertrofia', 'triple'].includes(fila.progresion_tipo)
    ? consulta.eq('exercise_id', fila.exercise_id).eq('con_pausa', fila.pausa_estiramiento === true)
    : consulta.eq('routine_exercise_id', fila.id)
  return filtrada.order('realizado_en', { ascending: false }).limit(500)
}

// Devuelve el error de la base, o null. `antes` = ISO del inicio de hoy. `rutinaId` (opcional) activa el reparto de
// papeles cuando un ejercicio de fuerza está en varios días.
async function cargarBaseMotores(usuarioId, filas, antes, bloqueInicio = null, rutinaId = null) {
  const conMotor = filas.filter(esFilaConMotor)
  if (conMotor.length === 0) return null
  const hayFuerza = conMotor.some((f) => f.progresion_tipo === 'fuerza')

  // Papel de cada fila de fuerza y fila que manda (el día pesado), que puede estar en otro día
  const frecuencias = new Map()
  const autoridades = new Map() // id de la autoridad -> su fila
  if (hayFuerza && rutinaId) {
    const hermanas = await cargarHermanasFuerza(rutinaId)
    const porFila = frecuenciaFuerzaPorFila(hermanas)
    for (const fila of conMotor.filter((f) => f.progresion_tipo === 'fuerza')) {
      const f = porFila.get(fila.id)
      if (!f || f.total < 2) continue
      frecuencias.set(fila.id, f)
      autoridades.set(f.autoridadId, f.hermanas[0])
    }
  }
  const idsPropios = new Set(conMotor.map((f) => f.id))
  const idsExtra = [...autoridades.keys()].filter((id) => !idsPropios.has(id))

  // Fuerza y halterofilia necesitan un 1RM de partida (migración 51, calculado desde las series)
  const conRM = [...new Set([
    // (y la sentadilla o peso muerto en hipertrofia que gobierna un plan)
    ...conMotor.filter((f) => f.progresion_tipo !== 'hipertrofia' || (f.plan_competencia && categoriaPlan(f, f.plan_competencia))).map((f) => f.id),
    ...autoridades.keys(),
  ])]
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
    ...conMotor.map((f) => pedirHistorial(usuarioId, f, antes)),
    ...idsExtra.map((id) => pedirHistorial(usuarioId, autoridades.get(id), antes)),
  ])
  const error = marcas.error ?? equipo.error ?? implementos.error ?? estados.error ?? historiales.find((h) => h.error)?.error
  if (error) return error

  const historialDe = new Map([...conMotor.map((f) => f.id), ...idsExtra].map((id, i) => [id, historiales[i].data]))
  const baseDe = (idFila, filaRef) => {
    const estado = estados.data.find((e) => e.exercise_id === filaRef.exercise_id && e.con_pausa === (filaRef.pausa_estiramiento === true))
    const marca = marcas.data.find((m) => m.routine_exercise_id === idFila)?.estimado_1rm_kg
    return baseDelMotor(estado, marca)
  }

  conMotor.forEach((fila) => {
    fila.bloque_inicio = bloqueInicio
    const implemento = implementos.data.find((e) => e.id === fila.exercise_id)?.implemento
    const pesoMaxKg = topeEnCasa(fila, implemento, equipo.data)
    fila.motorDatos = { historial: historialDe.get(fila.id), base: baseDe(fila.id, fila), pesoMaxKg }
    const f = frecuencias.get(fila.id)
    if (f) {
      const aut = autoridades.get(f.autoridadId)
      fila.fuerzaFrecuencia = {
        rol: f.rol, posicion: f.posicion, total: f.total,
        // El día que manda: su configuración, sus series y su marca de partida (no se copia el resto de hermanas)
        autoridad: { fila: aut, historial: historialDe.get(aut.id) ?? [], base: baseDe(aut.id, aut) },
      }
    } else {
      delete fila.fuerzaFrecuencia
    }
  })
  return null
}

// Añade la calibración (migración 68). Si falla (sin conexión o sin migrar), se entrena sin ella.
export async function cargarDatosMotores(usuarioId, filas, antes, bloqueInicio = null, rutinaId = null, planCompetencia = null) {
  for (const fila of filas ?? []) fila.plan_competencia = planCompetencia // migración 83
  if (planCompetencia && rutinaId) {
    const todas = await cargarFilasPlan(rutinaId)
    if (todas.error) return todas.error
    for (const fila of filas ?? []) fila.filasPlan = todas.data
  }
  const error = await cargarBaseMotores(usuarioId, filas, antes, bloqueInicio, rutinaId)
  const [activas, hechas] = await Promise.all([
    supabase.from('calibracion_ejercicios').select('exercise_id').eq('user_id', usuarioId),
    supabase.from('calibraciones').select('exercise_id, fecha, factor, e1rm_kg, inicial').eq('user_id', usuarioId).order('fecha').limit(1000),
  ])
  // Si estas lecturas fallan (sin conexión o migración 68 sin aplicar) se entrena sin calibración; la marca
  // `calibracionFalla` deja que la pantalla del entrenador lo avise en vez de ocultarlo.
  const falla = Boolean(activas.error || hechas.error)
  for (const fila of filas ?? []) {
    fila.calibracionFalla = falla
    fila.calibrar = (activas.data ?? []).some((a) => a.exercise_id === fila.exercise_id)
    fila.calibraciones = (hechas.data ?? []).filter((c) => c.exercise_id === fila.exercise_id)
  }
  return error
}
