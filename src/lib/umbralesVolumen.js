// =====================================================================
// src/lib/umbralesVolumen.js — series semanales por músculo según el nivel. Funciones puras.
// MV = mantener, MEV = mínimo para progresar, MAV = zona productiva, MRV = máximo recuperable.
// Los números son criterio propio de partida (no una norma): ajústalos aquí.
// =====================================================================
export const NIVELES = [
  { valor: 'principiante', etiqueta: 'Principiante', factor: 0.75 },
  { valor: 'intermedio', etiqueta: 'Intermedio', factor: 1 },
  { valor: 'avanzado', etiqueta: 'Avanzado', factor: 1.2 },
]
const BASE = { mv: 4, mev: 8, mav: 16, mrv: 22 }

// null si no se indicó nivel: el asistente no aplica topes.
export function umbralesDe(nivel) {
  const n = NIVELES.find((x) => x.valor === nivel)
  if (!n) return null
  return Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, Math.round(v * n.factor)]))
}

// Duración estimada de una sesión (criterio propio).
export const SEG_TRABAJO_POR_SERIE = 45
export const MIN_CALENTAMIENTO = 8
export const minutosEstimados = (filas) => Math.round(
  MIN_CALENTAMIENTO + (filas ?? []).reduce((t, f) => t + f.series * (SEG_TRABAJO_POR_SERIE + (f.descanso_seg ?? 90)), 0) / 60,
)
