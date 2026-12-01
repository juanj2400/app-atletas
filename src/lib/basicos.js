// =====================================================================
// src/lib/basicos.js — ejercicios «básicos» por objetivo: fuerza, hipertrofia y resistencia.
// Funciones/constantes puras. Los mismos valores y el tope de 3 están en la migración 40
// (CHECK de exercises.basico_de y trigger limitar_basicos_por_objetivo).
//
// Dónde conviven con los bloques de la rutina:
//  - Fuerza e hipertrofia se agregan al bloque de MUSCULACIÓN.
//  - Resistencia usa ejercicios de repeticiones altas, también en musculación.
//  - La halterofilia sigue siendo su propio bloque (modo híbrido) y el cardio su propio
//    apartado por día: ninguno cuenta como «básico».
// =====================================================================
export const MAX_BASICOS_POR_OBJETIVO = 3

export const OBJETIVOS_BASICOS = [
  { valor: 'fuerza', titulo: 'Básicos de fuerza', rango: '3-5' },
  { valor: 'hipertrofia', titulo: 'Básicos de hipertrofia', rango: '8-12' },
  { valor: 'resistencia', titulo: 'Básicos de resistencia', rango: '15-20' },
]

// Lista de ejercicios -> { fuerza: [...], hipertrofia: [...], resistencia: [...] } (ordenados por
// nombre, máx. 3 por objetivo). Ignora los que no son básicos. No muta la lista original.
export function agruparBasicos(ejercicios) {
  const salida = Object.fromEntries(OBJETIVOS_BASICOS.map((o) => [o.valor, []]))
  const ordenados = [...(ejercicios ?? [])].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
  for (const e of ordenados) {
    if (salida[e.basico_de] && salida[e.basico_de].length < MAX_BASICOS_POR_OBJETIVO) salida[e.basico_de].push(e)
  }
  return salida
}

// ¿Se puede marcar este ejercicio como básico de `objetivo`? `todos` = lista de ejercicios con su
// basico_de. Un ejercicio que ya es básico de ese objetivo siempre puede quedarse.
export function puedeSerBasico(objetivo, ejercicioId, todos) {
  const otros = (todos ?? []).filter((e) => e.basico_de === objetivo && e.id !== ejercicioId)
  return otros.length < MAX_BASICOS_POR_OBJETIVO
}
