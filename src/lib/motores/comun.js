// =====================================================================
// motores/comun.js — piezas compartidas por los motores de progresión V2.
// Funciones puras, sin RPE ni RIR. El estado usa los nombres de las columnas
// de user_exercise_state (migración 48).
//
// Una sesión es { estado: 'completada' | 'omitida', series: [{ peso_kg, repeticiones, fallos? }] }.
// Una sesión omitida o con menos series que las prescritas NO cambia el estado.
// =====================================================================
export const FACTOR_TM = 0.9

const dos = (n) => Math.round(n * 100) / 100

function validarIncremento(incrementoKg) {
  if (!(incrementoKg > 0)) throw new Error('El incremento de peso debe ser mayor que 0.')
}

// Redondea al múltiplo más cercano del incremento real del equipo.
export function redondearACarga(kg, incrementoKg) {
  validarIncremento(incrementoKg)
  return dos(Math.max(0, Math.round(kg / incrementoKg) * incrementoKg))
}

// Rebaja un porcentaje. Si al redondear queda igual, baja un incremento completo.
export function rebajarCarga(kg, porcentaje, incrementoKg) {
  const nuevo = redondearACarga(kg * (1 - porcentaje / 100), incrementoKg)
  if (nuevo < kg || kg === 0) return nuevo
  return dos(Math.max(0, kg - incrementoKg))
}

// Epley, igual que v_athlete_prs (con 1 repetición el 1RM es el propio peso).
export function estimar1RM(pesoKg, reps) {
  if (!(pesoKg > 0) || !(reps >= 1)) return null
  return reps === 1 ? dos(pesoKg) : dos(pesoKg * (1 + reps / 30))
}

export const trainingMax = (e1rm) => (e1rm == null ? null : dos(e1rm * FACTOR_TM))

export function mejor1RM(series) {
  const valores = (series ?? []).map((s) => estimar1RM(Number(s.peso_kg), Number(s.repeticiones))).filter((v) => v != null)
  return valores.length ? Math.max(...valores) : null
}

export const seriesValidas = (sesion) =>
  (sesion?.series ?? []).filter((s) => Number.isFinite(Number(s.peso_kg)) && Number(s.repeticiones) >= 0)

export function sesionValida(sesion, seriesPrescritas) {
  return sesion?.estado === 'completada' && seriesValidas(sesion).length >= seriesPrescritas
}
