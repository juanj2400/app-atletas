// =====================================================================
// src/lib/correccionPeso.js — validar la corrección del peso de un check-in. Función pura.
// Mismos límites que el CHECK de daily_check_ins.peso_corporal_kg (migración 18).
// =====================================================================
import { aNumero } from './numeros.js'

export const PESO_MIN_KG = 20
export const PESO_MAX_KG = 400

// texto del campo + peso actual -> { peso } o { error }
export function validarPesoCorregido(texto, actual) {
  const n = aNumero(texto)
  if (n === null) return { error: 'Escribe el peso correcto, o usa «Dejar sin peso».' }
  if (Number.isNaN(n)) return { error: 'Escribe el peso con un número.' }
  const peso = Math.round(n * 10) / 10 // la base guarda un decimal
  if (peso < PESO_MIN_KG || peso > PESO_MAX_KG) return { error: `El peso debe estar entre ${PESO_MIN_KG} y ${PESO_MAX_KG} kg.` }
  if (actual != null && peso === Number(actual)) return { error: 'Es el mismo peso que ya está guardado.' }
  return { peso }
}
