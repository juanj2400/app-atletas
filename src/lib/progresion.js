// =====================================================================
// src/lib/progresion.js — piezas comunes de la progresión. Funciones puras.
// La progresión de repeticiones y carga la hacen los motores V2 (lib/motores/).
// Aquí quedan: la lista de opciones, el tope semanal, la progresión de los
// isométricos ('carga') y los textos de la meta.
// =====================================================================

import { textoTiempo } from './isometricos.js'

export const SISTEMAS_PROGRESION = [
  { valor: 'ninguna', texto: 'Sin progresión automática' },
  { valor: 'hipertrofia', texto: 'Motor hipertrofia (doble progresión y mesetas)' },
  { valor: 'triple', texto: 'Motor series → reps → peso' },
  { valor: 'fuerza', texto: 'Motor fuerza (Training Max, ciclos de 4 semanas)' },
  { valor: 'halterofilia', texto: 'Motor halterofilia (% del RM y fallos técnicos)' },
]
export const SALTOS_PESO = [2.5, 5]

// "82.5" -> "82,5" (en español se escribe con coma)
export function formatearKg(n) {
  return String(Math.round(n * 100) / 100).replace('.', ',')
}

const IGUAL = (a, b) => Math.abs(a - b) < 0.001 // los pesos son decimales: no se comparan con ===

// ---------------------------------------------------------------------
// Tope semanal: si ya mejoraste esta semana, no se pide más (evita sobrecargar)
// ---------------------------------------------------------------------

// Rendimiento de UNA sesión: peso de trabajo (el más alto) y mejores repeticiones a ese peso.
function rendimientoDeSesion(series) {
  const validas = (series ?? []).filter((s) => Number.isFinite(Number(s.peso_kg)) && Number(s.repeticiones) >= 1)
  if (validas.length === 0) return null
  const peso = Math.max(...validas.map((s) => Number(s.peso_kg)))
  const reps = Math.max(...validas.filter((s) => IGUAL(Number(s.peso_kg), peso)).map((s) => Number(s.repeticiones)))
  return { peso, reps }
}

// ¿a rinde más que b? Primero más peso, luego más repeticiones.
const esMejorRendimiento = (a, b) => (!IGUAL(a.peso, b.peso) ? a.peso > b.peso : a.reps > b.reps)

// semana: { sesiones, base } de calcularUltimaVez. `sesiones` = las de ESTA semana (lunes a domingo
// local), de antigua a reciente; `base` = la última ANTERIOR a la semana. Devuelve las series de la
// mejor sesión de la semana si ya mejoró frente a la base (o a la primera de la semana), o null.
export function mejoraDeLaSemana(semana) {
  if (!semana) return null
  const evaluadas = (semana.sesiones ?? [])
    .map((sesion) => ({ sesion, r: rendimientoDeSesion(sesion.series) }))
    .filter((x) => x.r)
  if (evaluadas.length === 0) return null
  const base = semana.base ? rendimientoDeSesion(semana.base.series) : null
  const referencia = base ?? evaluadas[0].r
  let mejor = evaluadas[0]
  for (const x of evaluadas.slice(1)) if (esMejorRendimiento(x.r, mejor.r)) mejor = x
  return esMejorRendimiento(mejor.r, referencia) ? mejor.sesion.series : null
}

// Meta de un isométrico con progresión 'carga' (null en cualquier otro caso).
export function calcularMeta(fila, seriesUltimaVez, semana = null) {
  return fila.progresion_tipo === 'carga' ? calcularMetaCarga(fila, seriesUltimaVez, semana) : null
}

// ---------------------------------------------------------------------
// Isométricos (migración 46): progresión 'carga'
//   Series y tiempo por serie son FIJOS (los pone el entrenador). Si en la última sesión el atleta completó
//   el tiempo prescrito en TODAS las series con su peso de trabajo, la meta sube el peso (incremento_kg);
//   si no, se repite el mismo peso. Si ya mejoró esta semana (más peso que antes), se mantiene lo logrado.
//   Devuelve { sistema: 'carga', series, tiempo_seg, peso_kg, motivo, salto, ... } o null si falta el tiempo.
//   motivo: 'inicio' | 'mantener' | 'subir_peso' | 'mantener_semana'
// ---------------------------------------------------------------------
function calcularMetaCarga(fila, seriesUltimaVez, semana) {
  const tiempo = Number(fila.tiempo_seg)
  if (!Number.isFinite(tiempo) || tiempo < 1) return null
  const salto = Number(fila.incremento_kg) || 2.5
  const base = { sistema: 'carga', series: fila.series, tiempo_seg: tiempo, salto }

  // Ya subió el peso esta semana: se repite lo logrado hasta la semana siguiente (no se sobrecarga).
  // En un isométrico la repetición siempre es 1, así que `mejoraDeLaSemana` compara solo el peso.
  const mejora = mejoraDeLaSemana(semana)
  if (mejora) {
    const pesos = mejora.map((s) => Number(s.peso_kg)).filter(Number.isFinite)
    if (pesos.length) return { ...base, peso_kg: Math.max(...pesos), motivo: 'mantener_semana' }
  }

  const previas = (seriesUltimaVez ?? []).filter(
    (s) => Number.isFinite(Number(s.peso_kg)) && Number(s.tiempo_seg) >= 1
  )
  if (previas.length === 0) {
    const arranque = fila.peso_inicial_kg ?? fila.peso_sugerido_kg
    return { ...base, peso_kg: arranque == null ? null : Number(arranque), motivo: 'inicio' }
  }

  const pesoTrabajo = Math.max(...previas.map((s) => Number(s.peso_kg)))
  const alPeso = previas.filter((s) => IGUAL(Number(s.peso_kg), pesoTrabajo))
  const completadas = alPeso.filter((s) => Number(s.tiempo_seg) >= tiempo).length
  if (completadas >= fila.series) {
    return {
      ...base, peso_kg: Math.round((pesoTrabajo + salto) * 100) / 100,
      motivo: 'subir_peso', pesoAnterior: pesoTrabajo,
    }
  }
  return { ...base, peso_kg: pesoTrabajo, motivo: 'mantener', completadas }
}

// Meta -> { titulo, nota } listos para mostrar al atleta.
export function textoMeta(meta) {
  if (meta.omitido) return { titulo: 'Hoy no toca', nota: meta.nota } // plan de competencia
  const peso = meta.peso_kg == null
    ? ''
    : meta.peso_kg === 0 ? ' con peso corporal' : ` con ${formatearKg(meta.peso_kg)} kg`
  // Isométrico: series × tiempo (no hay repeticiones). Aplica también a la meta de la semana de descarga.
  const titulo = meta.tiempo_seg != null
    ? `${meta.series} × ${textoTiempo(meta.tiempo_seg)}${peso}`
    : `${meta.series} × ${meta.reps ?? '—'} reps${peso}`

  let nota
  switch (meta.motivo) {
    case 'mantener':
      nota = `La última vez completaste ${meta.completadas} de ${meta.series} series con el tiempo pedido: repite este peso hasta lograrlo en todas.`
      break
    case 'inicio':
      nota = 'Primera vez con esta progresión: empieza aquí.'
      break
    case 'mantener_semana':
      nota = 'Esta semana ya mejoraste en este ejercicio: repite lo logrado y no subas más hasta la próxima semana, para no sobrecargarte.'
      break
    case 'subir_peso':
      nota = meta.pesoAnterior === 0
        ? `Completaste el tiempo en todas las series: agrega ${formatearKg(meta.salto)} kg de lastre.`
        : `Completaste el tiempo en todas las series: sube ${formatearKg(meta.salto)} kg (antes ${formatearKg(meta.pesoAnterior)} kg).`
      break
    default:
      nota = meta.nota ?? '' // motores V2: traen su propia explicación
  }
  return { titulo, nota }
}
