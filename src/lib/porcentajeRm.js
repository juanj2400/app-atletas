// =====================================================================
// src/lib/porcentajeRm.js — halterofilia: trabajo por porcentaje del RM (migración 29).
//
// En el bloque de halterofilia el entrenador puede asignar repeticiones FIJAS (1, 2, 3...) y un
// porcentaje del RM (repetición máxima) del atleta en ese ejercicio. Si además escribe el RM de
// referencia, la app calcula los kilos: porcentaje × RM, redondeado a 0,5 kg (como la descarga).
// Son funciones "puras": no tocan la pantalla ni la base de datos.
//
// El porcentaje solo existe en el bloque de halterofilia o en ejercicios de tipo «halterofilia»
// (la base de datos lo exige: CHECK de la migración 29 y trigger de la 30).
// =====================================================================
import { aNumero } from './numeros'
import { formatearKg } from './progresion'

// Topes de la columna (sincronizados con la migración 29). Frenan errores de digitación.
export const PORCENTAJE_MIN = 1
export const PORCENTAJE_MAX = 150
export const RM_MAX_KG = 1000

// Botones rápidos de repeticiones fijas del editor (se puede escribir otra cantidad).
export const REPS_FIJAS_RAPIDAS = [1, 2, 3, 4, 5, 6]

const PASO_KG = 0.5

const dosDecimales = (n) => Math.round(n * 100) / 100

// "75" -> "75"; 72.5 -> "72,5" (en español se escribe con coma)
export const formatearPorcentaje = (n) => String(dosDecimales(Number(n))).replace('.', ',')

// Kilos de un porcentaje del RM, redondeados al 0,5 kg más cercano. null si falta algún dato válido.
//   kgDePorcentaje(120, 75) -> 90      kgDePorcentaje(87, 72.5) -> 63
export function kgDePorcentaje(rmKg, porcentaje) {
  const rm = Number(rmKg)
  const pct = Number(porcentaje)
  if (rmKg == null || porcentaje == null || !Number.isFinite(rm) || !Number.isFinite(pct) || rm <= 0 || pct <= 0) return null
  return Math.round((rm * pct) / 100 / PASO_KG) * PASO_KG
}

// Lee lo que el entrenador escribió en los campos "% del RM" y "RM de referencia (kg)".
// Devuelve { porcentaje, rm } (ambos null si no usa porcentaje) o { error } en español.
//   leerPorcentajeRm('75', '120')  -> { porcentaje: 75, rm: 120 }
//   leerPorcentajeRm('', '')       -> { porcentaje: null, rm: null }
//   leerPorcentajeRm('', '120')    -> { error: ... }  (un RM sin porcentaje no tiene sentido)
export function leerPorcentajeRm(textoPorcentaje, textoRm) {
  const porcentaje = aNumero(textoPorcentaje)
  const rm = aNumero(textoRm)
  if (Number.isNaN(porcentaje) || Number.isNaN(rm)) return { error: 'El porcentaje y el RM deben ser números.' }
  if (porcentaje === null) {
    if (rm !== null) return { error: 'Escribe el porcentaje del RM o borra el RM de referencia.' }
    return { porcentaje: null, rm: null }
  }
  if (porcentaje < PORCENTAJE_MIN || porcentaje > PORCENTAJE_MAX) {
    return { error: `El porcentaje del RM debe estar entre ${PORCENTAJE_MIN} y ${PORCENTAJE_MAX} %.` }
  }
  if (dosDecimales(porcentaje) !== porcentaje) return { error: 'El porcentaje admite como máximo 2 decimales.' }
  if (rm !== null) {
    if (rm <= 0 || rm > RM_MAX_KG) return { error: `El RM de referencia debe ser mayor que 0 y no pasar de ${RM_MAX_KG.toLocaleString('es-CO')} kg.` }
    if (dosDecimales(rm) !== rm) return { error: 'El RM admite como máximo 2 decimales.' }
  }
  return { porcentaje, rm }
}

// Porcentaje de una fila de rutina (null si no tiene). No se mira el bloque ni el tipo: la base de datos
// (migraciones 29 y 30) solo deja guardar el % en bloque o ejercicios de halterofilia, y las pantallas
// que no cargan el tipo del ejercicio (historial, descarga) también lo muestran bien.
export const porcentajeDe = (fila) => (fila.porcentaje_rm != null ? Number(fila.porcentaje_rm) : null)

// Kilos calculados de la fila (porcentaje × RM de referencia) o null.
export function kgPorcentajeDe(fila) {
  const pct = porcentajeDe(fila)
  return pct === null ? null : kgDePorcentaje(fila.rm_referencia_kg, pct)
}

// "al 75 % del RM" o "al 75 % del RM (90 kg)"; '' si la fila no usa porcentaje.
export function textoPorcentaje(fila) {
  const pct = porcentajeDe(fila)
  if (pct === null) return ''
  const kg = kgPorcentajeDe(fila)
  return `al ${formatearPorcentaje(pct)} % del RM${kg === null ? '' : ` (${formatearKg(kg)} kg)`}`
}

// Resumen en vivo del editor, debajo de los campos de porcentaje y RM.
export function resumenCargaPorcentaje(textoPorcentajeEscrito, textoRm) {
  const lectura = leerPorcentajeRm(textoPorcentajeEscrito, textoRm)
  if (lectura.error || lectura.porcentaje === null) return ''
  const kg = kgDePorcentaje(lectura.rm, lectura.porcentaje)
  if (kg === null) return 'El atleta verá el porcentaje. Escribe su RM en este ejercicio para mostrarle también los kilos.'
  return `${formatearPorcentaje(lectura.porcentaje)} % de ${formatearKg(lectura.rm)} kg = ${formatearKg(kg)} kg (redondeado a 0,5 kg).`
}
