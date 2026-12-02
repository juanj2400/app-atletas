// =====================================================================
// src/lib/isometricos.js — ejercicios isométricos (migración 46). Funciones puras.
//
// Un ejercicio isométrico (plancha, sentadilla isométrica...) se mide en SEGUNDOS, no en repeticiones.
// En la rutina lleva: series, tiempo por serie (`routine_exercises.tiempo_seg`), peso opcional y descanso.
// No lleva repeticiones, RPE, porcentaje del RM ni pausa. Al anotar una serie se guarda el tiempo
// (`routine_logs.tiempo_seg`) con repeticiones = 1 (lo fuerza un trigger de la base de datos).
//
// Progresión: solo 'carga' (series y tiempo fijos; al completar el tiempo en todas las series se sugiere
// subir el peso) o 'ninguna'. La regla vive en `calcularMeta` (progresion.js).
//
// Los topes (1–3600 s) están sincronizados con el CHECK de tiempo_seg en SQL.
// =====================================================================

export const TIEMPO_MIN_SEG = 1
export const TIEMPO_MAX_SEG = 3600
// Atajos del editor (en segundos). El campo sigue editable para cualquier otro valor.
export const TIEMPOS_RAPIDOS = [20, 30, 45, 60]

// Progresión que se ofrece en un ejercicio isométrico (el resto de sistemas no aplica).
export const SISTEMAS_PROGRESION_ISOMETRICO = [
  { valor: 'ninguna', texto: 'Sin progresión automática' },
  { valor: 'carga', texto: 'Subir peso al completar el tiempo' },
]

// ¿La fila de la rutina es de un ejercicio isométrico? Se reconoce por su tiempo prescrito
// (la base lo exige en los isométricos y lo rechaza en los demás).
export const esFilaIsometrica = (fila) => fila?.tiempo_seg != null

// 45 -> "45 s", 60 -> "1 min", 90 -> "1 min 30 s", 125 -> "2 min 5 s"
export function textoTiempo(seg) {
  const n = Number(seg)
  if (!Number.isFinite(n)) return '—'
  if (n < 60) return `${n} s`
  const min = Math.floor(n / 60)
  const resto = n % 60
  return resto === 0 ? `${min} min` : `${min} min ${resto} s`
}

// Texto del tiempo escrito por el usuario -> { tiempo } (entero de segundos) o { error } en español.
// Recibe el número ya convertido con aNumero() (null = vacío).
export function validarTiempo(valor) {
  if (valor === null || valor === undefined) return { error: 'Escribe el tiempo por serie en segundos.' }
  if (!Number.isInteger(valor) || valor < TIEMPO_MIN_SEG || valor > TIEMPO_MAX_SEG) {
    return { error: `El tiempo debe ser un número entero de segundos entre ${TIEMPO_MIN_SEG} y ${TIEMPO_MAX_SEG}.` }
  }
  return { tiempo: valor }
}
