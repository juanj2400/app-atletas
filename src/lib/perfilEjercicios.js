// =====================================================================
// src/lib/perfilEjercicios.js — «Perfil de ejercicios» de las rutinas base (tabla `exercise_profiles`,
// migración 85). Funciones puras. En pantalla las repeticiones son texto: { exercise_id, reps_min, reps_max }.
// =====================================================================
import { aNumero } from './numeros'

const entero = (t) => { const n = aNumero(t); return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null }
const vacio = (t) => String(t ?? '').trim() === ''

// [mín, máx] válido o null. El máximo debe ser mayor (el motor de hipertrofia necesita un rango).
export function rangoDe(x) {
  const min = entero(x.reps_min), max = entero(x.reps_max)
  return min !== null && max !== null && max > min ? [min, max] : null
}

export const rangoIncorrecto = (x) => !(vacio(x.reps_min) && vacio(x.reps_max)) && !rangoDe(x)

// Deja en la biblioteca solo lo del perfil y le anota su rango (lo usan el generador y los ejercicios añadidos).
export function bibliotecaDePerfil(biblioteca, ejercicios) {
  const porId = new Map(ejercicios.map((x) => [x.exercise_id, x]))
  return biblioteca.filter((e) => porId.has(e.id)).map((e) => ({ ...e, rango: rangoDe(porId.get(e.id)) }))
}

// Pone los rangos en la propuesta. No toca isométricos ni filas con % del RM (halterofilia).
export function aplicarRangos(rutina, biblioteca) {
  const rangos = new Map(biblioteca.filter((e) => e.rango).map((e) => [e.id, e.rango]))
  return {
    ...rutina,
    dias: rutina.dias.map((d) => ({
      ...d,
      ejercicios: d.ejercicios.map((f) => {
        const r = rangos.get(f.exercise_id)
        return r && f.tiempo_seg == null && f.porcentaje_rm == null ? { ...f, reps_min: r[0], reps_max: r[1] } : f
      }),
    })),
  }
}

// Filas -> lo que se guarda en la base (números o null).
export const paraGuardar = (ejercicios) => ejercicios.map((x) => {
  const r = rangoDe(x)
  return { exercise_id: x.exercise_id, reps_min: r?.[0] ?? null, reps_max: r?.[1] ?? null }
})

export const paraEditar = (ejercicios) => ejercicios.map((x) => ({
  exercise_id: x.exercise_id, reps_min: String(x.reps_min ?? ''), reps_max: String(x.reps_max ?? ''),
}))
