// =====================================================================
// motores/hipertrofia.js — doble progresión y control de mesetas.
//   1) Todas las series al tope del rango -> sube un incremento y vuelve a reps_min.
//   2) Alguna serie bajo reps_min 2 sesiones seguidas -> −10 %.
//   3) 3 sesiones seguidas sin más repeticiones ni más tonelaje -> reset de −10 %.
//   4) En otro caso -> mismo peso, buscando una repetición más.
// Con tope de peso (pesoMaxKg, casa) nunca se propone más: si el salto lo supera se va al tope
// exacto y, estando en él, se progresa en repeticiones por encima de repsMax.
// "Las series" son las N prescritas más pesadas; el peso de trabajo es el mayor de ellas.
// =====================================================================
import { rebajarCarga, redondearACarga, seriesValidas, sesionValida } from './comun.js'

export const SESIONES_BAJO_MINIMO = 2
export const SESIONES_ESTANCADAS = 3
export const REBAJA_PCT = 10
export const REPS_MAX_REGISTRO = 100 // lo más que deja anotar la pantalla de entrenamiento

// prescripcion: { series, repsMin, repsMax, incrementoKg, pesoMaxKg? }
export function progresarHipertrofia(estado, prescripcion, sesion) {
  const { series, repsMin, repsMax, incrementoKg, pesoMaxKg = null } = prescripcion
  const tope = pesoMaxKg > 0 ? Number(pesoMaxKg) : Infinity
  if (!sesionValida(sesion, series)) return { estado, decision: 'sin_cambio' }

  const hechas = seriesValidas(sesion)
    .map((s) => ({ peso: Number(s.peso_kg), reps: Number(s.repeticiones) }))
    .sort((a, b) => b.peso - a.peso || b.reps - a.reps)
    .slice(0, series)
  const peso = hechas[0].peso
  const reps = hechas.reduce((t, s) => t + s.reps, 0)
  const tonelaje = Math.round(hechas.reduce((t, s) => t + s.peso * s.reps, 0) * 100) / 100

  const base = {
    ...estado,
    sesiones_aplicadas: (estado.sesiones_aplicadas ?? 0) + 1,
    reps_total_previas: reps,
    tonelaje_previo_kg: tonelaje,
  }
  // Al cambiar de peso, la comparación empieza de cero.
  const reiniciar = (nuevoPeso, decision) => ({
    estado: {
      ...base, peso_trabajo_kg: Math.min(nuevoPeso, tope), reps_objetivo: repsMin,
      sesiones_bajo_minimo: 0, sesiones_estancadas: 0, reps_total_previas: null, tonelaje_previo_kg: null,
    },
    decision,
  })

  // Anotó más de lo que hay en casa (o el tope bajó): se vuelve al tope.
  if (peso > tope) return reiniciar(tope, 'ajustar_tope')

  const completo = hechas.every((s) => s.peso === peso && s.reps >= repsMax)
  const enTope = completo && peso === tope
  if (completo && !enTope) {
    return reiniciar(redondearACarga(peso + incrementoKg, incrementoKg), 'subir_peso')
  }

  const bajo = hechas.some((s) => s.reps < repsMin) ? (estado.sesiones_bajo_minimo ?? 0) + 1 : 0
  if (bajo >= SESIONES_BAJO_MINIMO) return reiniciar(rebajarCarga(peso, REBAJA_PCT, incrementoKg), 'bajar_peso')

  const comparable = estado.reps_total_previas != null && estado.tonelaje_previo_kg != null
  const sinAvance = comparable && reps <= estado.reps_total_previas && tonelaje <= Number(estado.tonelaje_previo_kg)
  const estancadas = sinAvance ? (estado.sesiones_estancadas ?? 0) + 1 : 0
  if (estancadas >= SESIONES_ESTANCADAS) return reiniciar(rebajarCarga(peso, REBAJA_PCT, incrementoKg), 'reset_estancamiento')

  const peor = Math.min(...hechas.map((s) => s.reps))
  const techo = enTope ? REPS_MAX_REGISTRO : repsMax
  return {
    estado: {
      ...base, peso_trabajo_kg: peso, reps_objetivo: Math.min(techo, Math.max(repsMin, peor + 1)),
      sesiones_bajo_minimo: bajo, sesiones_estancadas: estancadas,
    },
    decision: enTope ? 'sumar_reps_tope' : bajo > 0 ? 'repetir' : 'sumar_reps',
  }
}
