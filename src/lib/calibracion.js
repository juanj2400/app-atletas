// Serie de calibración (solo motor de fuerza). Usa «repeticiones de sobra» únicamente aquí.
import { estimar1RM, redondearACarga } from './motores/comun.js'

export const PCT_CALIBRACION = 87
export const REPS_CALIBRACION = 2
export const REPS_ESCALON = 3
export const MAX_ESCALONES = 6
export const CALENTAMIENTO = [{ pct: 50, reps: 5 }, { pct: 70, reps: 3 }, { pct: 80, reps: 2 }]

const limitar = (x) => Math.min(1.05, Math.max(0.95, x))

// sobra: 0, 1, 2 o 3 (3 = «3 o más»)
export function resultadoCalibracion({ referencia, peso, completo, tecnica, sobra, incrementoKg }) {
  if (!completo || !tecnica) return { e1rm: Math.round(referencia * 95) / 100, factor: 0.95 }
  const e1rm = estimar1RM(peso, REPS_CALIBRACION + sobra)
  if (e1rm == null) return null
  const factor = Math.round(limitar(e1rm / referencia) * 1000) / 1000
  return { e1rm, factor, carga: redondearACarga((referencia * factor * PCT_CALIBRACION) / 100, incrementoKg) }
}

// Sin 1RM base: siguiente paso de la subida. sobra: 5, 3, 2 o -1 (falló o perdió técnica).
export function escalon({ peso, sobra, anterior, numero, incrementoKg }) {
  if (sobra < 0) return { fin: true, e1rm: anterior ? estimar1RM(anterior.peso, REPS_ESCALON + anterior.sobra) : null }
  if (sobra <= 2 || numero >= MAX_ESCALONES) return { fin: true, e1rm: estimar1RM(peso, REPS_ESCALON + sobra) }
  const subida = peso * (sobra >= 5 ? 1.1 : 1.05)
  return { fin: false, peso: Math.max(redondearACarga(subida, incrementoKg), peso + incrementoKg) }
}
