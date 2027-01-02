// =====================================================================
// lib/cambioHalterofilia.js — al cambiar un ejercicio de halterofilia por otro, la prescripción
// (series, repeticiones, %, descanso y plan por semanas) se adapta al ejercicio NUEVO. Puro.
// No toca los motores: solo cambia los datos de la fila que ellos leen.
// Los números salen del generador (criterio propio de partida) y se pueden editar después.
// =====================================================================
import { LEVANTAMIENTOS, SESIONES_METODO, TIRONES } from './generadorRutina.js'
import { papelPorDefecto } from './planCompetencia.js'

const VARIANTE = { series: 4, reps: 3, pct: 70, descanso: 120 }
const TIRON = { series: 4, reps: 3, pct: 90, descanso: 150 }

export function prescripcionHalterofilia(ejercicio, metodo) {
  const nombre = (ejercicio?.nombre ?? '').toLowerCase()
  const marca = /envi[oó]n|cargada|clean|jerk/.test(nombre) ? 'envion' : 'arranque'
  const papel = papelPorDefecto({ exercises: ejercicio })
  let base = VARIANTE // variantes y auxiliares: carga moderada
  if (papel === 'competitivo') base = LEVANTAMIENTOS[marca]
  else if (papel === 'tiron') {
    base = /despegue|deadlift/.test(nombre)
      ? TIRONES[marca]
      : SESIONES_METODO[metodo]?.extras(marca).find((x) => /^Tirón/.test(x.nombre)) ?? TIRON
  }
  const { series, reps, pct, descanso } = base
  return { series, reps, pct, descanso, marca }
}

const entre = (n, min, max) => Math.min(max, Math.max(min, Math.round(n)))

// Conserva la forma de la onda del entrenador (subidas, bajadas y descarga) sobre la base del ejercicio nuevo.
export function adaptarPlanSemanas(plan, antes, despues) {
  if (!Array.isArray(plan)) return plan
  return plan.map((s) => ({
    ...s,
    pct: entre((Number(s.pct) * despues.pct) / antes.pct, 1, 150),
    series: entre(Number(s.series) + despues.series - antes.series, 1, 10),
    reps: entre(Number(s.reps) + despues.reps - antes.reps, 1, 30),
  }))
}

// Campos que cambian en la fila, o null si no hay que adaptar (no es halterofilia con % o son equivalentes,
// p. ej. dos ejercicios del mismo papel y levantamiento similar: se respeta lo que puso el entrenador).
export function adaptarCambio(fila, anterior, nuevo, { metodo, marcas } = {}) {
  if (fila?.porcentaje_rm == null || nuevo?.tipo_ejercicio !== 'halterofilia') return null
  const antes = prescripcionHalterofilia(anterior, metodo)
  const despues = prescripcionHalterofilia(nuevo, metodo)
  if (['series', 'reps', 'pct', 'descanso'].every((k) => antes[k] === despues[k])) return null
  const rm = Number(marcas?.[despues.marca])
  const plan = fila.escalera?.plan
  const semanas = adaptarPlanSemanas(plan, antes, despues)
  return {
    series: semanas ? Math.max(despues.series, ...semanas.map((s) => s.series)) : despues.series,
    reps_min: despues.reps,
    reps_max: despues.reps,
    descanso_seg: despues.descanso,
    porcentaje_rm: semanas ? semanas[0].pct : despues.pct,
    rm_referencia_kg: rm >= 1 && rm <= 1000 ? rm : null,
    ...(semanas ? { escalera: { ...fila.escalera, plan: semanas } } : {}),
  }
}
