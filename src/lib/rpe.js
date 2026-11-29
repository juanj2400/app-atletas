// =====================================================================
// src/lib/rpe.js — opciones del desplegable de «RPE objetivo» del editor de rutinas.
//
// Lógica pura (sin React ni Supabase), fácil de probar.
// La base de datos guarda `routine_exercises.rpe_objetivo` como numeric(3,1) con
// CHECK entre 1 y 10 (migración 04), así que de 1 a 10 en pasos de 0,5 siempre es válido.
// Si quieres otro paso (por ejemplo solo enteros), cambia PASO_RPE.
// =====================================================================
const PASO_RPE = 0.5
const RPE_MIN = 1
const RPE_MAX = 10

// [1, 1.5, 2, ..., 10]
export const OPCIONES_RPE = Array.from(
  { length: Math.round((RPE_MAX - RPE_MIN) / PASO_RPE) + 1 },
  (_, i) => RPE_MIN + i * PASO_RPE,
)

// Texto del desplegable: 7.5 -> "7,5" (coma decimal, como se escribe en español).
export const etiquetaRpe = (n) => String(n).replace('.', ',')

// Valor del <select> a partir del texto guardado en el formulario ("8", "7,5", "" ...).
// Devuelve '' (sin objetivo) si está vacío o no es un número.
export function valorSelectRpe(texto) {
  const limpio = String(texto ?? '').trim().replace(',', '.')
  if (limpio === '') return ''
  const n = Number(limpio)
  return Number.isFinite(n) ? String(n) : ''
}

// Opciones a mostrar: las normales y, si la rutina ya traía un valor que no está en la lista
// (por ejemplo 7,2 guardado antes), también ese, para no perderlo ni cambiarlo sin querer.
export function opcionesRpeCon(texto) {
  const actual = valorSelectRpe(texto)
  if (actual === '') return OPCIONES_RPE
  const n = Number(actual)
  if (OPCIONES_RPE.includes(n)) return OPCIONES_RPE
  return [...OPCIONES_RPE, n].sort((a, b) => a - b)
}
