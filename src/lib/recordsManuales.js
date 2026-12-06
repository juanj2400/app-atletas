// =====================================================================
// src/lib/recordsManuales.js — récords que anota el ENTRENADOR a un atleta (migración 61). Funciones PURAS.
//
// Un récord manual (`athlete_manual_records`) NO es una serie: no cuenta para volumen, progresión ni motores. Solo entra
// en el récord y el ranking de 1RM (lo hacen las vistas `v_athlete_prs` y `v_best_reps_by_weight`). Los límites son los
// mismos de la base de datos (criterio propio: 1000 kg y 100 repeticiones).
// =====================================================================
import { aNumero } from './numeros'

export const PESO_MANUAL_MAX = 1000
export const REPS_MANUAL_MAX = 100
export const NOTA_MANUAL_MIN = 3
export const NOTA_MANUAL_MAX = 300

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/

// Valida lo escrito en el formulario. `hoy` = día local en YYYY-MM-DD (`fechaLocalISO()`).
// Devuelve { error } (texto en español) o { peso, reps, fecha, nota } listo para guardar (nota null si está vacía).
export function validarMarcaManual({ pesoTexto, repsTexto, fecha, nota, hoy }) {
  const peso = aNumero(pesoTexto)
  if (peso === null || Number.isNaN(peso) || peso <= 0) return { error: 'Escribe el peso en kg (mayor que 0).' }
  if (peso > PESO_MANUAL_MAX) return { error: `El peso no puede pasar de ${PESO_MANUAL_MAX} kg.` }
  const reps = aNumero(repsTexto)
  if (reps === null || !Number.isInteger(reps) || reps < 1) return { error: 'Escribe las repeticiones (un número entero desde 1).' }
  if (reps > REPS_MANUAL_MAX) return { error: `Las repeticiones no pueden pasar de ${REPS_MANUAL_MAX}.` }
  if (!FECHA_ISO.test(String(fecha ?? ''))) return { error: 'Elige la fecha en que se logró.' }
  if (fecha > hoy) return { error: 'La fecha no puede ser futura.' }
  const limpia = String(nota ?? '').trim()
  if (limpia && limpia.length < NOTA_MANUAL_MIN) return { error: `La nota debe tener al menos ${NOTA_MANUAL_MIN} caracteres (o déjala vacía).` }
  if (limpia.length > NOTA_MANUAL_MAX) return { error: `La nota no puede pasar de ${NOTA_MANUAL_MAX} caracteres.` }
  return { peso: Math.round(peso * 100) / 100, reps, fecha, nota: limpia || null }
}

// La marca manual con la forma de una serie (para sumarla a las gráficas de evolución del ejercicio). Se fija a mediodía
// de Colombia para que `fechaLocalISO(new Date(...))` devuelva el mismo día en cualquier hora local cercana.
export const comoSerieDeMarcaManual = (m) => ({
  id: m.id,
  exercise_id: m.exercise_id,
  numero_serie: null,
  repeticiones: Number(m.repeticiones),
  tiempo_seg: null,
  peso_kg: Number(m.peso_kg),
  rpe: null,
  realizado_en: `${m.fecha}T12:00:00-05:00`,
  esManual: true,
})
