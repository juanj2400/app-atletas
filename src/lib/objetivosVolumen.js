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
// Sincronizado con el CHECK y la RPC de las migraciones 33 y 79 (series_max).
export const MIN_SERIES_OBJETIVO = 1
export const MAX_SERIES_OBJETIVO = 100

const redondear1 = (n) => Math.round(n * 10) / 10

// Texto del campo -> { valor, max, error }. Acepta un número ("12") o un rango ("10-14", "10–14", "10 a 14").
// valor = mínimo (o el número exacto); max = tope del rango, o null si es un número exacto.
// Vacío = aún sin número (el guardado lo rechaza).
export function leerSeriesObjetivo(texto) {
  const limpio = String(texto ?? '').trim().replace(/\s+a\s+/i, '-').replace(/[–—]/g, '-').replace(/\s+/g, '')
  const partes = limpio.split('-')
  if (limpio === '') return { valor: null, max: null, error: 'Escribe las series semanales.' }
  if (partes.length > 2) return { valor: null, max: null, error: 'Escribe un número (12) o un rango (10-14).' }
  const [n, m] = partes.map((x) => (x === '' ? null : aNumero(x)))
  const malo = (x) => x === null || Number.isNaN(x) || !Number.isInteger(x) || x < MIN_SERIES_OBJETIVO || x > MAX_SERIES_OBJETIVO
  if (malo(n) || (partes.length === 2 && malo(m))) {
    return { valor: null, max: null, error: `Usa números enteros de ${MIN_SERIES_OBJETIVO} a ${MAX_SERIES_OBJETIVO}.` }
  }
  if (partes.length === 2 && m < n) return { valor: null, max: null, error: 'En el rango, el segundo número no puede ser menor que el primero.' }
  // Un rango de un solo valor (12-12) se guarda como número exacto.
  return { valor: n, max: partes.length === 2 && m > n ? m : null, error: '' }
}

// Texto de un objetivo guardado o leído: "12" o "10–14".
export const textoRango = (min, max) => (max !== null && max !== undefined && Number(max) > Number(min) ? `${Number(min)}–${Number(max)}` : String(Number(min)))

// borrador: { [codigo]: 'texto del campo' } -> lista { muscle, series_semanales, series_max? } para la RPC.
// Devuelve { objetivos, error }: si algún grupo seleccionado no tiene un número válido, no se guarda nada.
export function aPayloadObjetivos(borrador) {
  const objetivos = []
  for (const [codigo, texto] of Object.entries(borrador)) {
    const { valor, max, error } = leerSeriesObjetivo(texto)
    if (valor === null) return { objetivos: [], error }
    objetivos.push(max === null ? { muscle: codigo, series_semanales: valor } : { muscle: codigo, series_semanales: valor, series_max: max })
  }
  return { objetivos, error: '' }
}

// ¿El borrador es igual a lo guardado? guardados: [{ muscle, series_semanales, series_max? }]
export function sonIguales(borrador, guardados) {
  const claves = Object.keys(borrador)
  if (claves.length !== guardados.length) return false
  return guardados.every((g) => {
    const texto = borrador[g.muscle]
    if (texto === undefined) return false
    const l = leerSeriesObjetivo(texto)
    return l.valor === Number(g.series_semanales) && (l.max ?? null) === (g.series_max ?? null)
  })
}

// Cruza el volumen acumulado con los objetivos válidos.
//   filas:     de calcularVolumen -> [{ codigo, nombre, directas, indirectas, total }] (orden del catálogo)
//   objetivos: [{ codigo, series, max? }]  (max = tope del rango; ausente = número exacto)
// estado: 'falta' (por debajo del mínimo) | 'ok' (justo el número, o dentro del rango) | 'excede' (por encima del tope).
export function compararObjetivos({ filas, objetivos }) {
  const meta = new Map(objetivos.map((o) => [o.codigo, o]))
  return filas
    .filter((f) => meta.has(f.codigo))
    .map((f) => {
      const { series: objetivo, max = null } = meta.get(f.codigo)
      const tope = max ?? objetivo
      // negativo = falta (respecto al mínimo), positivo = sobra (respecto al tope), 0 = dentro
      const diferencia = f.total < objetivo ? redondear1(f.total - objetivo) : f.total > tope ? redondear1(f.total - tope) : 0
      return {
        codigo: f.codigo,
        nombre: f.nombre,
        objetivo,
        max,
        textoObjetivo: textoRango(objetivo, max),
        total: f.total,
        directas: f.directas,
        indirectas: f.indirectas,
        diferencia,
        estado: diferencia < 0 ? 'falta' : diferencia > 0 ? 'excede' : 'ok',
        avance: Math.min(f.total / tope, 1), // 0..1, para la barra
      }
    })
}

// Resumen corto para el encabezado plegado: "3 grupos · 1 completo · 1 por completar · 1 excedido".
export function resumenObjetivos(comparacion) {
  if (comparacion.length === 0) return 'Sin objetivos por grupo'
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
  return c.max ? 'Dentro del rango' : 'Objetivo cumplido'
}
