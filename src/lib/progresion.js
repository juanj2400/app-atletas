// =====================================================================
// src/lib/progresion.js — progresión automática de repeticiones y carga.
// Son funciones "puras": reciben datos y devuelven resultados. No tocan la
// pantalla ni la base de datos, por eso es fácil comprobar que funcionan.
//
// Se configura por ejercicio de la rutina (columnas de la migración 11):
//
//  - 'doble' (rango de repeticiones): el entrenador da reps_min y reps_max. Cada
//    sesión se intenta UNA repetición más que la mejor serie de la vez anterior.
//    Si no mejoró, la meta se mantiene. Al llegar a reps_max se sugiere subir
//    (incremento_kg) y la secuencia vuelve a empezar en reps_min.
//
//  - 'escalera' (fuerza simple): el entrenador marca pasos [series, reps] (por ejemplo
//    [3,2] = 3 series de 2 repeticiones). Se recorren ordenados por repeticiones y luego
//    por series: primero suben las series y luego las repeticiones. Al terminar el
//    último paso se sugiere subir el peso y se vuelve al primero.
//
// Qué se compara: SIEMPRE las series de la última sesión hechas con el peso más alto
// de esa sesión (el "peso de trabajo"). Así, si el atleta subió el peso por su cuenta,
// el sistema lo detecta solo, sin que nadie tenga que avisarle.
// =====================================================================

import { textoTiempo } from './isometricos'

export const SISTEMAS_PROGRESION = [
  { valor: 'ninguna', texto: 'Sin progresión automática' },
  { valor: 'doble', texto: 'Rango de repeticiones (una más cada semana)' },
  { valor: 'escalera', texto: 'Fuerza simple (series, luego repeticiones, luego peso)' },
  { valor: 'hipertrofia', texto: 'Motor hipertrofia (doble progresión y mesetas)' },
  { valor: 'fuerza', texto: 'Motor fuerza (Training Max, ciclos de 4 semanas)' },
  { valor: 'halterofilia', texto: 'Motor halterofilia (% del RM y fallos técnicos)' },
]
export const SALTOS_PESO = [2.5, 5]

// Opciones de los selectores del editor para armar la escalera (fuerza simple).
// (La base de datos admite más: series 1–20, repeticiones 1–100 y hasta 40 pasos.)
export const OPCIONES_SERIES = [1, 2, 3, 4, 5, 6, 7, 8]
export const OPCIONES_REPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]
export const MAX_PASOS_ESCALERA = 40
export const RANGO_ESCALERA_INICIAL = { seriesMin: 2, seriesMax: 4, repsMin: 1, repsMax: 3 }

// "82.5" -> "82,5" (en español se escribe con coma)
export function formatearKg(n) {
  return String(Math.round(n * 100) / 100).replace('.', ',')
}

// ---------------------------------------------------------------------
// Escalera. En la base de datos es una lista de parejas: [[2,1],[3,1],[2,2]].
// ---------------------------------------------------------------------

// Lo guardado -> [{ series, reps }] ordenado por repeticiones y luego por series, sin
// repetidos. Ignora lo que no sea una pareja de enteros positivos.
export function normalizarEscalera(escalera) {
  if (!Array.isArray(escalera)) return []
  const vistos = new Set()
  const lista = []
  for (const par of escalera) {
    if (!Array.isArray(par) || par.length !== 2) continue
    const series = Number(par[0])
    const reps = Number(par[1])
    if (!Number.isInteger(series) || !Number.isInteger(reps) || series < 1 || reps < 1) continue
    const clave = `${series}x${reps}`
    if (vistos.has(clave)) continue
    vistos.add(clave)
    lista.push({ series, reps })
  }
  return lista.sort((a, b) => a.reps - b.reps || a.series - b.series)
}

// [{ series, reps }] -> [[series, reps], ...] ordenado, listo para enviar a la base de datos.
export function escaleraAPares(lista) {
  return [...lista].sort((a, b) => a.reps - b.reps || a.series - b.series).map((e) => [e.series, e.reps])
}

// Rango (series mín–máx y reps mín–máx) -> la escalera completa en parejas [[series, reps], ...].
// Se recorre así: con las repeticiones mínimas suben las series de la mínima a la máxima; luego sube
// UNA repetición y las series vuelven a la mínima... Al terminar el último paso se sube el peso.
// Devuelve { escalera } o { error } (texto en español).
export function escaleraDeRango({ seriesMin, seriesMax, repsMin, repsMax }) {
  const n = [seriesMin, seriesMax, repsMin, repsMax]
  if (n.some((v) => !Number.isInteger(v) || v < 1)) return { error: 'Elige series y repeticiones mínimas y máximas.' }
  if (seriesMax < seriesMin) return { error: 'Las series máximas no pueden ser menores que las mínimas.' }
  if (repsMax < repsMin) return { error: 'Las reps máximas no pueden ser menores que las mínimas.' }
  const pasos = (seriesMax - seriesMin + 1) * (repsMax - repsMin + 1)
  if (pasos < 2) return { error: 'La secuencia necesita al menos 2 pasos: amplía el rango de series o de repeticiones.' }
  if (pasos > MAX_PASOS_ESCALERA) return { error: `La secuencia tiene ${pasos} pasos y el máximo es ${MAX_PASOS_ESCALERA}: reduce el rango.` }
  const lista = []
  for (let r = repsMin; r <= repsMax; r++) for (let s = seriesMin; s <= seriesMax; s++) lista.push({ series: s, reps: r })
  return { escalera: escaleraAPares(lista) }
}

// La escalera guardada -> su rango { seriesMin, seriesMax, repsMin, repsMax }, o null si está vacía.
export function rangoDeEscalera(escalera) {
  const pasos = normalizarEscalera(escalera)
  if (pasos.length === 0) return null
  const series = pasos.map((p) => p.series)
  const reps = pasos.map((p) => p.reps)
  return { seriesMin: Math.min(...series), seriesMax: Math.max(...series), repsMin: Math.min(...reps), repsMax: Math.max(...reps) }
}

// ¿La escalera guardada es exactamente la que arma un rango (todos los pasos, sin huecos)?
// Las escaleras antiguas (casillas sueltas) pueden tener huecos.
export function esEscaleraDeRango(escalera) {
  const rango = rangoDeEscalera(escalera)
  if (!rango) return false
  const { escalera: completa } = escaleraDeRango(rango)
  return Boolean(completa) && completa.length === normalizarEscalera(escalera).length
}

// "2–4 series × 1–3 reps · 9 pasos" (escalera de rango) o "2 × 1 · 3 × 1" (antigua, con huecos).
// Es el RESUMEN que ve el entrenador. El atleta ve solo la meta del día (ver calcularMeta).
export function textoEscalera(escalera) {
  const pasos = normalizarEscalera(escalera)
  if (pasos.length === 0) return ''
  if (esEscaleraDeRango(escalera)) {
    const r = rangoDeEscalera(escalera)
    const rango = (a, b) => (a === b ? `${a}` : `${a}–${b}`)
    return `${rango(r.seriesMin, r.seriesMax)} series × ${rango(r.repsMin, r.repsMax)} reps · ${pasos.length} pasos`
  }
  return pasos.map((e) => `${e.series} × ${e.reps}`).join(' · ')
}

// ---------------------------------------------------------------------
// La meta del día
// ---------------------------------------------------------------------

const IGUAL = (a, b) => Math.abs(a - b) < 0.001 // los pesos son decimales: no se comparan con ===

// ---------------------------------------------------------------------
// Tope semanal: si ya mejoraste esta semana, no se pide más (evita sobrecargar)
// ---------------------------------------------------------------------

// Rendimiento de UNA sesión: peso de trabajo (el más alto), mejores repeticiones a ese peso y,
// solo en fuerza simple (escalera), cuántas series llegaron a esas repeticiones. null si no hay series válidas.
function rendimientoDeSesion(series, sistema) {
  const validas = (series ?? []).filter((s) => Number.isFinite(Number(s.peso_kg)) && Number(s.repeticiones) >= 1)
  if (validas.length === 0) return null
  const peso = Math.max(...validas.map((s) => Number(s.peso_kg)))
  const alPeso = validas.filter((s) => IGUAL(Number(s.peso_kg), peso))
  const reps = Math.max(...alPeso.map((s) => Number(s.repeticiones)))
  const nSeries = sistema === 'escalera' ? alPeso.filter((s) => Number(s.repeticiones) >= reps).length : 0
  return { peso, reps, series: nSeries, alPeso }
}

// ¿a rinde más que b? Primero más peso, luego más repeticiones, luego (escalera) más series.
function esMejorRendimiento(a, b) {
  if (!IGUAL(a.peso, b.peso)) return a.peso > b.peso
  if (a.reps !== b.reps) return a.reps > b.reps
  return a.series > b.series
}

// semana: { sesiones, base } de calcularUltimaVez. `sesiones` = las sesiones de ESTA semana
// (lunes a domingo local) de más antigua a más reciente; `base` = la última sesión ANTERIOR a la semana.
// Devuelve las series de la mejor sesión de la semana si ya MEJORÓ (más peso o más repeticiones que
// la base; sin base, que la primera sesión de la semana), o null si no hubo mejora todavía.
export function mejoraDeLaSemana(sistema, semana) {
  if (!semana) return null
  const evaluadas = (semana.sesiones ?? [])
    .map((sesion) => ({ sesion, r: rendimientoDeSesion(sesion.series, sistema) }))
    .filter((x) => x.r)
  if (evaluadas.length === 0) return null
  const base = semana.base ? rendimientoDeSesion(semana.base.series, sistema) : null
  const referencia = base ?? evaluadas[0].r
  let mejor = evaluadas[0]
  for (const x of evaluadas.slice(1)) if (esMejorRendimiento(x.r, mejor.r)) mejor = x
  return esMejorRendimiento(mejor.r, referencia) ? mejor.sesion.series : null
}

// Meta de "mantener": repite lo ya logrado esta semana (mismo peso y mismas reps/paso), sin subir nada.
function metaMantener(fila, sistema, seriesMejora, salto) {
  if (!seriesMejora) return null
  const r = rendimientoDeSesion(seriesMejora, sistema)
  if (!r) return null
  if (sistema === 'doble') {
    const { reps_min: min, reps_max: max } = fila
    if (min == null || max == null) return null
    return {
      sistema, salto, series: fila.series, reps: Math.min(Math.max(r.reps, min), max),
      peso_kg: r.peso, motivo: 'mantener_semana', mejor: r.reps,
    }
  }
  const pasos = normalizarEscalera(fila.escalera)
  if (pasos.length === 0) return null
  let logrado = -1
  pasos.forEach((e, i) => {
    if (r.alPeso.filter((x) => Number(x.repeticiones) >= e.reps).length >= e.series) logrado = i
  })
  const i = Math.max(logrado, 0) // sin ningún paso cumplido, se mantiene el primero
  return {
    sistema, salto, totalPasos: pasos.length, series: pasos[i].series, reps: pasos[i].reps,
    peso_kg: r.peso, motivo: 'mantener_semana', paso: i + 1,
  }
}

// seriesUltimaVez: las series del entrenamiento anterior de ese ejercicio (lista de
// { peso_kg, repeticiones }). Devuelve null si el ejercicio no tiene progresión o si
// faltan datos para calcularla; si no, un objeto:
//   { sistema, series, reps, peso_kg, motivo, mejor?, pesoAnterior?, salto }
// motivo: 'inicio' | 'subir_rep' | 'subir_series' | 'subir_reps' | 'subir_peso' | 'reintentar' | 'mantener_semana'
// `semana` (opcional, de calcularUltimaVez): si ya mejoraste este ejercicio esta semana, la meta es
// MANTENER lo logrado ('mantener_semana') en vez de pedir más; la progresión sigue la semana siguiente.
export function calcularMeta(fila, seriesUltimaVez, semana = null) {
  const sistema = fila.progresion_tipo
  if (sistema === 'carga') return calcularMetaCarga(fila, seriesUltimaVez, semana)
  if (sistema !== 'doble' && sistema !== 'escalera') return null

  const salto = Number(fila.incremento_kg) || 2.5
  const mantener = metaMantener(fila, sistema, mejoraDeLaSemana(sistema, semana), salto)
  if (mantener) return mantener
  // Peso con el que arranca el atleta la primera vez: el inicial de este atleta o, si no hay, el sugerido.
  const pesoArranque = fila.peso_inicial_kg ?? fila.peso_sugerido_kg
  const pesoInicial = pesoArranque == null ? null : Number(pesoArranque)
  const previas = (seriesUltimaVez ?? []).filter(
    (s) => Number.isFinite(Number(s.peso_kg)) && Number(s.repeticiones) >= 1
  )
  const pesoTrabajo = previas.length ? Math.max(...previas.map((s) => Number(s.peso_kg))) : null
  const alPeso = pesoTrabajo === null ? [] : previas.filter((s) => IGUAL(Number(s.peso_kg), pesoTrabajo))
  const subido = pesoTrabajo === null ? null : Math.round((pesoTrabajo + salto) * 100) / 100

  if (sistema === 'doble') {
    const min = fila.reps_min
    const max = fila.reps_max
    if (min == null || max == null) return null
    const base = { sistema, series: fila.series, salto }

    if (alPeso.length === 0) return { ...base, reps: min, peso_kg: pesoInicial, motivo: 'inicio' }

    const mejor = Math.max(...alPeso.map((s) => Number(s.repeticiones)))
    if (mejor >= max) {
      return { ...base, reps: min, peso_kg: subido, motivo: 'subir_peso', mejor, pesoAnterior: pesoTrabajo }
    }
    // Si no mejoró, "mejor + 1" repite la meta de la vez anterior: se mantiene sola.
    return { ...base, reps: Math.max(mejor + 1, min), peso_kg: pesoTrabajo, motivo: 'subir_rep', mejor }
  }

  // escalera
  const pasos = normalizarEscalera(fila.escalera)
  if (pasos.length === 0) return null
  const primero = pasos[0]
  // paso / totalPasos: en qué punto de la secuencia está el atleta ("paso 3 de 9")
  const base = { sistema, salto, totalPasos: pasos.length }

  if (alPeso.length === 0) {
    return { ...base, series: primero.series, reps: primero.reps, peso_kg: pesoInicial, motivo: 'inicio', paso: 1 }
  }

  // Un paso está "cumplido" si hubo al menos N series con M repeticiones o más.
  const cumplido = (e) => alPeso.filter((s) => Number(s.repeticiones) >= e.reps).length >= e.series
  let logrado = -1
  pasos.forEach((e, i) => { if (cumplido(e)) logrado = i })

  if (logrado === -1) {
    return { ...base, series: primero.series, reps: primero.reps, peso_kg: pesoTrabajo, motivo: 'reintentar', paso: 1 }
  }
  if (logrado === pasos.length - 1) {
    return {
      ...base, series: primero.series, reps: primero.reps, peso_kg: subido,
      motivo: 'subir_peso', pesoAnterior: pesoTrabajo, paso: 1,
    }
  }
  const actual = pasos[logrado]
  const siguiente = pasos[logrado + 1]
  return {
    ...base, series: siguiente.series, reps: siguiente.reps, peso_kg: pesoTrabajo,
    motivo: siguiente.reps === actual.reps ? 'subir_series' : 'subir_reps',
    paso: logrado + 2,
  }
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
  const mejora = mejoraDeLaSemana('doble', semana)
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
  if (meta.sistema === 'motor') {
    const kg = meta.peso_kg == null ? '' : meta.peso_kg === 0 ? ' con peso corporal' : ` con ${formatearKg(meta.peso_kg)} kg`
    return { titulo: `${meta.series} × ${meta.reps ?? '—'} reps${kg}`, nota: meta.nota }
  }
  const peso = meta.peso_kg == null
    ? ''
    : meta.peso_kg === 0 ? ' con peso corporal' : ` con ${formatearKg(meta.peso_kg)} kg`
  // Isométrico: series × tiempo (no hay repeticiones). Aplica también a la meta de la semana de descarga.
  const titulo = meta.tiempo_seg != null
    ? `${meta.series} × ${textoTiempo(meta.tiempo_seg)}${peso}`
    : `${meta.series} × ${meta.reps} reps${peso}`

  let nota
  switch (meta.motivo) {
    case 'mantener':
      nota = `La última vez completaste ${meta.completadas} de ${meta.series} series con el tiempo pedido: repite este peso hasta lograrlo en todas.`
      break
    case 'inicio':
      nota = 'Primera vez con esta progresión: empieza aquí.'
      break
    case 'subir_rep':
      nota = `Una repetición más que tu mejor serie de la última vez (${meta.mejor}).`
      break
    case 'subir_series':
      nota = 'Una serie más que la última vez, con las mismas repeticiones.'
      break
    case 'subir_reps':
      nota = 'Completaste las series del paso anterior: ahora más repeticiones por serie.'
      break
    case 'mantener_semana':
      nota = 'Esta semana ya mejoraste en este ejercicio: repite lo logrado y no subas más hasta la próxima semana, para no sobrecargarte.'
      break
    case 'subir_peso':
      if (meta.sistema === 'carga') {
        nota = meta.pesoAnterior === 0
          ? `Completaste el tiempo en todas las series: agrega ${formatearKg(meta.salto)} kg de lastre.`
          : `Completaste el tiempo en todas las series: sube ${formatearKg(meta.salto)} kg (antes ${formatearKg(meta.pesoAnterior)} kg).`
        break
      }
      nota = meta.pesoAnterior === 0
        ? `Llegaste al tope: agrega ${formatearKg(meta.salto)} kg de lastre y vuelve a empezar la secuencia.`
        : `Llegaste al tope: sube ${formatearKg(meta.salto)} kg (antes ${formatearKg(meta.pesoAnterior)} kg) y vuelve a empezar la secuencia.`
      break
    default:
      nota = 'La última vez no completaste el primer paso: repítelo.'
  }
  // Fuerza simple: dónde va dentro de la secuencia (solo esta semana, no toda la escalera)
  if (meta.sistema === 'escalera' && meta.paso && meta.totalPasos) {
    nota = `Paso ${meta.paso} de ${meta.totalPasos} de tu secuencia. ${nota}`
  }
  return { titulo, nota }
}
