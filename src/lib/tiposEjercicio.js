// =====================================================================
// src/lib/tiposEjercicio.js — clasificación de los ejercicios de la biblioteca.
// Solo los compuestos, de fuerza y de halterofilia tienen 1RM estimado; los
// aislados guardan únicamente sus mejores repeticiones con cada peso.
// Los mismos valores están en el CHECK de exercises.tipo_ejercicio (migración 15).
// =====================================================================
export const TIPOS_EJERCICIO = [
  { valor: 'compuesto', etiqueta: 'Compuesto (varias articulaciones)' },
  { valor: 'fuerza', etiqueta: 'Fuerza (sentadilla, banca, peso muerto...)' },
  { valor: 'halterofilia', etiqueta: 'Halterofilia (arranque, envión...)' },
  { valor: 'aislado', etiqueta: 'Aislado (una articulación)' },
]

// ¿Se estima el 1RM? No en los aislados, ni en los ejercicios que el entrenador marcó con
// `calcula_1rm = false` (accesorios compuestos como las hiperextensiones; migración 35).
// Es la misma regla de la vista v_athlete_prs: (tipo <> 'aislado' y calcula_1rm).
// `calcula` solo vale false cuando la base lo dice expresamente (null/undefined = sí).
export function aplica1RM(tipo, calcula = true) {
  return tipo !== 'aislado' && calcula !== false
}

// Texto corto para listas: "Aislado · sin 1RM", "Fuerza · con 1RM", "Fuerza · isométrico (segundos) · sin 1RM"
// Un ejercicio isométrico (exercises.es_isometrico, migración 46) se mide en segundos y nunca estima 1RM.
export function textoTipo(tipo, calcula = true, isometrico = false) {
  const nombre = { compuesto: 'Compuesto', fuerza: 'Fuerza', halterofilia: 'Halterofilia', aislado: 'Aislado' }[tipo] ?? 'Sin clasificar'
  if (isometrico) return `${nombre} · isométrico (segundos) · sin 1RM`
  return `${nombre} · ${aplica1RM(tipo, calcula) ? 'con' : 'sin'} 1RM`
}
