// =====================================================================
// src/lib/buscarAlimentosCheckin.js — búsqueda de alimentos para el check-in del ATLETA.
// El catálogo `foods` es solo del entrenador (RLS); el atleta lo consulta con la función
// buscar_alimentos_checkin (migración 28): pocas columnas, solo activos, máximo 15 filas.
// Devuelve { alimentos } o { error } (texto en español).
// =====================================================================
import { supabase } from './supabase'
import { esErrorDeRed } from './conexion'

export async function buscarAlimentosCheckin(texto) {
  const { data, error } = await supabase.rpc('buscar_alimentos_checkin', { p_texto: texto })
  if (error) {
    return {
      error: esErrorDeRed(error)
        ? 'Sin conexión: la búsqueda necesita internet. Puedes guardar el check-in sin alimentos.'
        : 'No se pudo buscar en el catálogo de alimentos.',
    }
  }
  return { alimentos: data ?? [] }
}
