// =====================================================================
// src/lib/alertasLista.js — alertas de progresión de TODOS los atletas para la lista del
// entrenador. Funciones puras: repiten los motores sobre las series registradas, igual
// que «Cargas y progresión» (no leen contadores guardados).
// =====================================================================
import { alertasEntrenador } from './motores/alertas.js'
import { calcularMetaMotor, esFilaConMotor } from './motores/metaMotor.js'
import { topeEnCasa } from './equipo.js'

// Cuánto historial se lee para la lista (criterio propio: unas 17 semanas).
export const DIAS_HISTORIAL_ALERTAS = 120
export const MAX_NOMBRES_EN_LISTA = 2

export const filasConMotor = (rutinas) => (rutinas ?? [])
  .flatMap((r) => (r.routine_days ?? []).flatMap((d) => d.routine_exercises ?? []))
  .filter(esFilaConMotor)

// rutinas: activas, con { user_id, bloque_inicio, routine_days: [{ routine_exercises }] }.
// logs: series de esas filas. equipo: filas de athlete_equipment (con user_id). Devuelve Map(user_id -> [{ nombre, tipo, texto }]).
export function alertasPorAtleta(rutinas, logs, hoy, equipo = []) {
  const porFila = new Map()
  for (const l of logs ?? []) {
    if (!porFila.has(l.routine_exercise_id)) porFila.set(l.routine_exercise_id, [])
    porFila.get(l.routine_exercise_id).push(l)
  }
  const salida = new Map()
  for (const rutina of rutinas ?? []) {
    const alertas = []
    const suEquipo = equipo.filter((e) => e.user_id === rutina.user_id)
    for (const fila of filasConMotor([rutina])) {
      const historial = porFila.get(fila.id)
      if (!historial) continue
      const pesoMaxKg = topeEnCasa(fila, fila.exercises?.implemento, suEquipo)
      const meta = calcularMetaMotor({ ...fila, bloque_inicio: rutina.bloque_inicio, motorDatos: { historial, base: null, pesoMaxKg } }, undefined, hoy)
      if (!meta?.estado) continue
      for (const a of alertasEntrenador([meta.estado])) {
        alertas.push({ nombre: fila.exercises?.nombre ?? 'Ejercicio', tipo: a.tipo, texto: a.texto })
      }
    }
    if (alertas.length) salida.set(rutina.user_id, alertas)
  }
  return salida
}

const MOTIVO = { estancamiento: 'sin avanzar', fallos_tecnicos: 'fallos técnicos' }

// «Progresión: Sentadilla (sin avanzar) · Arranque (fallos técnicos) · y 1 más»
export function textoAlertasLista(alertas) {
  if (!alertas?.length) return ''
  const partes = alertas.slice(0, MAX_NOMBRES_EN_LISTA).map((a) => `${a.nombre} (${MOTIVO[a.tipo] ?? a.tipo})`)
  const resto = alertas.length - partes.length
  if (resto > 0) partes.push(`y ${resto} más`)
  return `Progresión: ${partes.join(' · ')}`
}
