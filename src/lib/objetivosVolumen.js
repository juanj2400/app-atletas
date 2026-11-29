// =====================================================================
// src/lib/objetivosVolumen.js — grupos musculares PRIORITARIOS de una rutina y su objetivo de
// series semanales, comparados con el volumen que ya suman los ejercicios (puro, sin pantalla).
//
// El volumen acumulado sale de `calcularVolumen` (lib/volumen.js): series directas (×1) más
// indirectas (×0,5) por músculo, suponiendo que cada día se entrena una vez por semana.
// Los objetivos se guardan con la RPC `set_routine_muscle_targets` (migración 33).
// =====================================================================
import { aNumero } from './numeros'

// Tope por grupo: criterio propio para frenar errores de digitación (NO es una norma de entrenamiento).
// Sincronizado con el CHECK y la RPC de la migración 33.
export const MIN_SERIES_OBJETIVO = 1
export const MAX_SERIES_OBJETIVO = 100

const redondear1 = (n) => Math.round(n * 10) / 10

// Texto del campo -> { valor, error }. Vacío = aún sin número (el guardado lo rechaza).
export function leerSeriesObjetivo(texto) {
  const n = aNumero(texto)
  if (n === null) return { valor: null, error: 'Escribe las series semanales.' }
  if (Number.isNaN(n) || !Number.isInteger(n) || n < MIN_SERIES_OBJETIVO || n > MAX_SERIES_OBJETIVO) {
    return { valor: null, error: `Usa un número entero de ${MIN_SERIES_OBJETIVO} a ${MAX_SERIES_OBJETIVO}.` }
  }
  return { valor: n, error: '' }
}

// borrador: { [codigo]: 'texto del campo' } -> lista { muscle, series_semanales } para la RPC.
// Devuelve { objetivos, error }: si algún grupo seleccionado no tiene un número válido, no se guarda nada.
export function aPayloadObjetivos(borrador) {
  const objetivos = []
  for (const [codigo, texto] of Object.entries(borrador)) {
    const { valor, error } = leerSeriesObjetivo(texto)
    if (valor === null) return { objetivos: [], error }
    objetivos.push({ muscle: codigo, series_semanales: valor })
  }
  return { objetivos, error: '' }
}

// ¿El borrador es igual a lo guardado? guardados: [{ muscle, series_semanales }]
export function sonIguales(borrador, guardados) {
  const claves = Object.keys(borrador)
  if (claves.length !== guardados.length) return false
  return guardados.every((g) => {
    const texto = borrador[g.muscle]
    return texto !== undefined && aNumero(texto) === Number(g.series_semanales)
  })
}

// Cruza el volumen acumulado con los objetivos válidos.
//   filas:     de calcularVolumen -> [{ codigo, nombre, directas, indirectas, total }] (orden del catálogo)
//   objetivos: [{ codigo, series }]  (solo los grupos prioritarios, con número válido)
// estado: 'falta' (por debajo) | 'ok' (justo el objetivo) | 'excede' (por encima).
export function compararObjetivos({ filas, objetivos }) {
  const meta = new Map(objetivos.map((o) => [o.codigo, o.series]))
  return filas
    .filter((f) => meta.has(f.codigo))
    .map((f) => {
      const objetivo = meta.get(f.codigo)
      const diferencia = redondear1(f.total - objetivo) // negativo = falta, positivo = sobra
      return {
        codigo: f.codigo,
        nombre: f.nombre,
        objetivo,
        total: f.total,
        directas: f.directas,
        indirectas: f.indirectas,
        diferencia,
        estado: diferencia < 0 ? 'falta' : diferencia > 0 ? 'excede' : 'ok',
        avance: Math.min(f.total / objetivo, 1), // 0..1, para la barra
      }
    })
}

// Resumen corto para el encabezado plegado: "3 grupos · 1 completo · 1 por completar · 1 excedido".
export function resumenObjetivos(comparacion) {
  if (comparacion.length === 0) return 'Sin grupos prioritarios'
  const cuenta = (estado) => comparacion.filter((c) => c.estado === estado).length
  const ok = cuenta('ok')
  const falta = cuenta('falta')
  const excede = cuenta('excede')
  return [
    `${comparacion.length} ${comparacion.length === 1 ? 'grupo' : 'grupos'}`,
    ok > 0 && `${ok} ${ok === 1 ? 'completo' : 'completos'}`,
    falta > 0 && `${falta} por completar`,
    excede > 0 && `${excede} ${excede === 1 ? 'excedido' : 'excedidos'}`,
  ].filter(Boolean).join(' · ')
}

// Número con coma decimal y sin ceros sobrantes: 9.5 -> "9,5", 12 -> "12".
export const textoSeries = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

// "Faltan 2,5 series" | "Objetivo cumplido" | "Te pasas por 2 series"
export function textoDiferencia(c) {
  const abs = Math.abs(c.diferencia)
  const unidad = abs === 1 ? 'serie' : 'series'
  if (c.estado === 'falta') return `Faltan ${textoSeries(abs)} ${unidad}`
  if (c.estado === 'excede') return `Te pasas por ${textoSeries(abs)} ${unidad}`
  return 'Objetivo cumplido'
}
