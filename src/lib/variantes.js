// =====================================================================
// src/lib/variantes.js — variante «con pausa» de un ejercicio.
//
// DESDE LA MIGRACIÓN 56 la variante es un ejercicio propio de la biblioteca, llamado
// «<nombre> · con pausa» y enlazado con `exercises.variante_de_id`. Su nombre ya dice que es con
// pausa y sus récords se separan solos por `exercise_id`.
//
// LEGADO (migración 35): las filas y series antiguas siguen marcadas con
// `routine_exercises.pausa_estiramiento` / `routine_logs.con_pausa`. Las funciones de abajo
// (`nombreConVariante`, `claveVariante`) solo sirven para leer ese historial.
// Lógica pura, sin React ni Supabase.
// =====================================================================
export const SUFIJO_VARIANTE_PAUSA = ' · con pausa'

// ¿Este ejercicio de la biblioteca es la variante con pausa de otro? (acepta la fila con `exercises` anidado o el ejercicio)
export const esVariantePausa = (ejercicio) => ejercicio?.variante_de_id != null

// ¿La fila de la rutina «lleva pausa»? Ya sea porque su ejercicio es la variante o porque es una fila
// antigua con el interruptor de la migración 35 encendido.
export const filaConPausa = (fila) => esVariantePausa(fila?.exercises) || fila?.pausa_estiramiento === true

export const TEXTO_PAUSA = 'con pausa en máximo estiramiento'

// "Sentadilla" + true -> "Sentadilla con pausa en máximo estiramiento"
export function nombreConVariante(nombre, conPausa) {
  return conPausa ? `${nombre} ${TEXTO_PAUSA}` : nombre
}

// Identificador de un récord: ejercicio + variante (el id del ejercicio solo no basta).
export const claveVariante = (exerciseId, conPausa) => `${exerciseId}|${conPausa ? 'pausa' : 'normal'}`
