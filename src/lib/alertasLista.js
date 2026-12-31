// =====================================================================
// src/lib/alertasLista.js — alertas de progresión de TODOS los atletas para la lista del
// entrenador. Funciones puras: repiten los motores sobre las series registradas, igual
// que «Cargas y progresión» (no leen contadores guardados).
// =====================================================================
import { sesionesPerdidas } from './seguimientoPlan.js'
import { alertasEntrenador } from './motores/alertas.js'
import { calcularMetaMotor, esFilaConMotor } from './motores/metaMotor.js'
import { frecuenciaFuerzaPorFila } from './motores/frecuenciaFuerza.js'
import { topeEnCasa } from './equipo.js'
import { semanasSinDescarga } from './descarga.js'

// Cuánto historial se lee para la lista (criterio propio: unas 17 semanas).
export const DIAS_HISTORIAL_ALERTAS = 120
export const MAX_NOMBRES_EN_LISTA = 2

export const filasConMotor = (rutinas) => (rutinas ?? [])
  .flatMap((r) => (r.routine_days ?? []).flatMap((d) => d.routine_exercises ?? []))
  .filter(esFilaConMotor)

// rutinas: activas, con { user_id, bloque_inicio, routine_days: [{ routine_exercises }] }.
// logs: series de esas filas. equipo: filas de athlete_equipment (con user_id). Devuelve Map(user_id -> [{ nombre, tipo, texto }]).
export function alertasPorAtleta(rutinas, logs, hoy, equipo = [], descargas = []) {
  const porFila = new Map()
  for (const l of logs ?? []) {
    if (!porFila.has(l.routine_exercise_id)) porFila.set(l.routine_exercise_id, [])
    porFila.get(l.routine_exercise_id).push(l)
  }
  const salida = new Map()
  for (const rutina of rutinas ?? []) {
    const alertas = []
    const suEquipo = equipo.filter((e) => e.user_id === rutina.user_id)
    // Un ejercicio de fuerza en varios días: solo el día pesado cuenta para las alertas (los demás usan su TM).
    const frecuencias = frecuenciaFuerzaPorFila((rutina.routine_days ?? []).flatMap((d) => (d.routine_exercises ?? [])
      .filter((f) => f.progresion_tipo === 'fuerza').map((f) => ({ ...f, diaOrden: d.orden }))))
    for (const fila of filasConMotor([rutina])) {
      const frec = frecuencias.get(fila.id)
      if (frec && frec.total > 1 && frec.autoridadId !== fila.id) continue
      const historial = porFila.get(fila.id)
      if (!historial) continue
      const pesoMaxKg = topeEnCasa(fila, fila.exercises?.implemento, suEquipo)
      const meta = calcularMetaMotor({ ...fila, bloque_inicio: rutina.bloque_inicio, plan_competencia: rutina.plan_competencia, motorDatos: { historial, base: null, pesoMaxKg } }, undefined, hoy)
      if (!meta?.estado) continue
      for (const a of alertasEntrenador([meta.estado])) {
        alertas.push({ nombre: fila.exercises?.nombre ?? 'Ejercicio', tipo: a.tipo, texto: a.texto })
      }
    }
    // Plan de competencia: la semana pasada quedó corta y el entrenador aún no decidió qué hacer.
    const filas = (rutina.routine_days ?? []).flatMap((d) => (d.routine_exercises ?? []).map((f) => ({ ...f, diaOrden: d.orden })))
    const perdidas = sesionesPerdidas(rutina.plan_competencia, filas, filas.flatMap((f) => porFila.get(f.id) ?? []), hoy)
    if (perdidas) alertas.push({ tipo: 'sesiones', ...perdidas })
    const semanas = semanasSinDescarga(descargas.filter((d) => d.user_id === rutina.user_id), rutina.bloque_inicio, hoy)
    if (semanas) alertas.push({ tipo: 'descarga', semanas })
    if (alertas.length) salida.set(rutina.user_id, alertas)
  }
  return salida
}

const MOTIVO = { estancamiento: 'sin avanzar', fallos_tecnicos: 'fallos técnicos' }

// «Progresión: Sentadilla (sin avanzar) · Arranque (fallos técnicos) · y 1 más»
export function textoAlertasLista(alertas) {
  if (!alertas?.length) return ''
  const progresion = alertas.filter((a) => a.tipo !== 'descarga' && a.tipo !== 'sesiones')
  const partes = progresion.slice(0, MAX_NOMBRES_EN_LISTA).map((a) => `${a.nombre} (${MOTIVO[a.tipo] ?? a.tipo})`)
  const resto = progresion.length - partes.length
  if (resto > 0) partes.push(`y ${resto} más`)
  const descarga = alertas.find((a) => a.tipo === 'descarga')
  const sesiones = alertas.find((a) => a.tipo === 'sesiones')
  return [
    sesiones ? `Competencia: ${sesiones.hechas} de ${sesiones.esperadas} sesiones la semana pasada` : '',
    partes.length ? `Progresión: ${partes.join(' · ')}` : '',
    descarga ? `${descarga.semanas} semanas sin descarga` : '',
  ].filter(Boolean).join(' · ')
}
