// =====================================================================
// src/lib/variantes.js — variante «con pausa en máximo estiramiento» de un ejercicio.
//
// Un mismo ejercicio puede hacerse normal o con pausa en la fase de máximo estiramiento. Son
// variantes distintas: en Récords cada una tiene su propio récord, sus marcas por peso y sus
// gráficas (la base de datos las separa con `routine_logs.con_pausa`, migración 35).
// Lógica pura, sin React ni Supabase.
// =====================================================================
export const TEXTO_PAUSA = 'con pausa en máximo estiramiento'

// "Sentadilla" + true -> "Sentadilla con pausa en máximo estiramiento"
export function nombreConVariante(nombre, conPausa) {
  return conPausa ? `${nombre} ${TEXTO_PAUSA}` : nombre
}

// Identificador de un récord: ejercicio + variante (el id del ejercicio solo no basta).
export const claveVariante = (exerciseId, conPausa) => `${exerciseId}|${conPausa ? 'pausa' : 'normal'}`
