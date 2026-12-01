// =====================================================================
// src/lib/buscarReemplazos.js — consultas del ATLETA para cambiar un alimento de su menú (migración 41).
// El catálogo `foods` es solo del entrenador (RLS): el atleta lo consulta con funciones de la base
// (security definer) que devuelven pocas columnas y pocas filas. Necesitan internet.
// Devuelven { alimento } / { alimentos } o { error } (texto en español).
// =====================================================================
import { supabase } from './supabase'
import { esErrorDeRed } from './conexion'

const SIN_CONEXION = 'Sin conexión: para cambiar un alimento necesitas internet.'

// El mismo alimento en el otro estado (crudo <-> cocido). { alimento: null } si no existe esa variante.
export async function buscarVarianteDeAlimento(foodId) {
  const { data, error } = await supabase.rpc('variante_alimento', { p_food_id: foodId })
  if (error) return { error: esErrorDeRed(error) ? SIN_CONEXION : 'No se pudo consultar el catálogo de alimentos.' }
  return { alimento: data?.[0] ?? null }
}

// Alimentos de la MISMA categoría que `foodId` para reemplazarlo (máx. 15; con texto vacío, sugerencias).
export async function buscarAlimentosParaReemplazo(foodId, texto = '') {
  const { data, error } = await supabase.rpc('buscar_alimentos_reemplazo', { p_food_id: foodId, p_texto: texto })
  if (error) return { error: esErrorDeRed(error) ? SIN_CONEXION : 'No se pudo buscar en el catálogo de alimentos.' }
  return { alimentos: data ?? [] }
}
