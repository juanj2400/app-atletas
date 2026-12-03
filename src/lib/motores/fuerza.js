// =====================================================================
// motores/fuerza.js — Training Max y ciclos de 3 semanas de carga + 1 de descarga.
// Los porcentajes, series y repeticiones de SEMANAS son criterio propio de partida
// (la especificación no los fija): cámbialos aquí.
// =====================================================================
import { mejor1RM, redondearACarga, sesionValida, seriesValidas, trainingMax } from './comun.js'

export const SEMANAS = [
  { semana: 1, pct: 75, series: 4, reps: 5, descarga: false },
  { semana: 2, pct: 80, series: 4, reps: 4, descarga: false },
  { semana: 3, pct: 85, series: 4, reps: 3, descarga: false },
  { semana: 4, pct: 60, series: 3, reps: 5, descarga: true },
]
export const SUBIDA_TM_KG = { superior: 2.5, inferior: 5 }
export const CICLOS_ESTANCADOS = 2

export function prescribirFuerza(estado, semana, incrementoKg) {
  const plan = SEMANAS.find((s) => s.semana === semana)
  if (!plan) throw new Error('La semana del ciclo debe estar entre 1 y 4.')
  const tm = estado.training_max_kg ?? trainingMax(estado.estimado_1rm_kg)
  return { ...plan, peso_kg: tm == null ? null : redondearACarga((Number(tm) * plan.pct) / 100, incrementoKg) }
}

// sesiones: [{ semana, estado, series, pesoPrescritoKg }] del ejercicio principal en el ciclo.
// region: 'superior' | 'inferior'. La descarga no se evalúa.
export function cerrarCicloFuerza(estado, sesiones, region) {
  if (!(region in SUBIDA_TM_KG)) throw new Error('La región debe ser superior o inferior.')
  const carga = SEMANAS.filter((s) => !s.descarga).map((plan) => ({
    plan, sesion: (sesiones ?? []).find((x) => x.semana === plan.semana && sesionValida(x, plan.series)),
  }))
  // Falta una semana de carga (omitida o incompleta): no se avanza ni se penaliza.
  if (carga.some((c) => !c.sesion)) return { estado, decision: 'sin_cambio' }

  const cumple = carga.every(({ plan, sesion }) =>
    seriesValidas(sesion).filter((s) =>
      Number(s.repeticiones) >= plan.reps && Number(s.peso_kg) >= Number(sesion.pesoPrescritoKg ?? 0)
    ).length >= plan.series)

  const reciente = mejor1RM(carga.flatMap((c) => seriesValidas(c.sesion)))
  const tm = Number(estado.training_max_kg ?? trainingMax(estado.estimado_1rm_kg ?? reciente))
  const base = {
    ...estado,
    sesiones_aplicadas: (estado.sesiones_aplicadas ?? 0) + carga.length,
    estimado_1rm_kg: reciente ?? estado.estimado_1rm_kg,
  }

  if (cumple) {
    return { estado: { ...base, training_max_kg: tm + SUBIDA_TM_KG[region], ciclos_estancados: 0 }, decision: 'subir_tm' }
  }
  const estancados = (estado.ciclos_estancados ?? 0) + 1
  if (estancados >= CICLOS_ESTANCADOS && reciente != null) {
    return { estado: { ...base, training_max_kg: trainingMax(reciente), ciclos_estancados: 0 }, decision: 'recalcular_tm' }
  }
  return { estado: { ...base, training_max_kg: tm, ciclos_estancados: estancados }, decision: 'mantener_tm' }
}
