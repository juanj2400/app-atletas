// =====================================================================
// src/lib/rutinas.js — funciones auxiliares de rutinas y series.
// Son funciones "puras": reciben datos y devuelven texto o listas. No tocan la
// pantalla ni la base de datos, por eso es fácil comprobar que funcionan.
// =====================================================================
import { fechaLocalISO } from './fechas'
import { formatearKg } from './progresion'
import { textoPorcentaje } from './porcentajeRm'
import { esFilaIsometrica, textoTiempo } from './isometricos'
import { textoEsquemaFuerza } from './motores/fuerza'

// "5-6", "5" o "—"
export function textoReps(fila) {
  const { reps_min: min, reps_max: max } = fila
  if (min && max) return min === max ? `${min}` : `${min}-${max}`
  return String(min ?? max ?? '—')
}

// Descansos rápidos del editor de rutinas (en segundos): 30 s, 1, 2 y 3 minutos.
// El campo de segundos sigue editable (0–900) para cualquier otro valor.
export const DESCANSOS_RAPIDOS = [30, 60, 120, 180]

// 120 -> "2 min", 90 -> "90 s"
export function textoDescanso(seg) {
  if (seg >= 60 && seg % 60 === 0) return `${seg / 60} min`
  return `${seg} s`
}

// "4 × 5-6 reps · descanso 2 min"
// Halterofilia con porcentaje: "5 × 2 reps · al 75 % del RM (90 kg) · descanso 2 min"
export function textoPrescripcion(fila, meta = null, { resumen = false } = {}) {
  // Isométrico: series × tiempo (con peso si lo hay). Sin repeticiones ni porcentaje del RM.
  if (esFilaIsometrica(fila)) {
    const series = meta?.series ?? fila.series
    const tiempo = meta?.tiempo_seg ?? fila.tiempo_seg
    const peso = meta?.peso_kg ?? fila.peso_sugerido_kg
    return [
      `${series} × ${textoTiempo(tiempo)}`,
      peso > 0 && `con ${formatearKg(Number(peso))} kg`,
      resumen && fila.progresion_tipo === 'carga' && 'sube peso al completar el tiempo',
      fila.descanso_seg !== null && `descanso ${textoDescanso(fila.descanso_seg)}`,
    ].filter(Boolean).join(' · ')
  }
  // Con motor V2, las series y reps del día salen de la meta (el peso va en «Meta de hoy»)
  if (meta?.sistema === 'motor') {
    return [`${meta.series} × ${meta.reps ?? textoReps(fila)} reps`, fila.descanso_seg !== null && `descanso ${textoDescanso(fila.descanso_seg)}`]
      .filter(Boolean).join(' · ')
  }
  // Fuerza sin meta (resumen de la tarjeta del editor): el esquema manda; no hay rango de repeticiones que mostrar.
  if (resumen && fila.progresion_tipo === 'fuerza') {
    return [`Fuerza · ${textoEsquemaFuerza(fila)}`, fila.descanso_seg !== null && `descanso ${textoDescanso(fila.descanso_seg)}`].filter(Boolean).join(' · ')
  }
  const base = `${fila.series} × ${textoReps(fila)} reps`
  return [
    base,
    textoPorcentaje(fila),
    fila.descanso_seg !== null && `descanso ${textoDescanso(fila.descanso_seg)}`,
  ].filter(Boolean).join(' · ')
}

// "80 kg × 5". Serie de un isométrico: "45 s con 20 kg" (o "45 s" sin peso).
export function textoSerie(serie) {
  if (serie.tiempo_seg != null) {
    return `${textoTiempo(serie.tiempo_seg)}${serie.peso_kg > 0 ? ` con ${formatearKg(Number(serie.peso_kg))} kg` : ''}`
  }
  return `${serie.peso_kg} kg × ${serie.repeticiones}${serie.fallos > 0 ? ` (${serie.fallos} ${serie.fallos === 1 ? 'fallo' : 'fallos'})` : ''}`
}

// Medianoche de HOY en la hora del celular, en formato que entiende la base de datos.
// (Postgres guarda en UTC; por eso no basta con comparar solo la fecha.)
export function inicioDeHoyISO() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

// Agrupa las series en sesiones (un ejercicio y un día local = una sesión). Devuelve
// { [exercise_id]: [{ fecha, series }] } con las sesiones de la más reciente a la más antigua.
export function agruparSesiones(logs) {
  const porEjercicio = {}
  for (const l of logs) {
    const fecha = fechaLocalISO(new Date(l.realizado_en))
    const sesiones = (porEjercicio[l.exercise_id] ??= [])
    const sesion = sesiones.find((x) => x.fecha === fecha)
    if (sesion) sesion.series.push(l)
    else sesiones.push({ fecha, series: [l] })
  }
  for (const sesiones of Object.values(porEjercicio)) {
    sesiones.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
    for (const s of sesiones) s.series.sort((a, b) => (a.numero_serie ?? 0) - (b.numero_serie ?? 0))
  }
  return porEjercicio
}

// De todas las series anteriores, se queda con las del ENTRENAMIENTO MÁS RECIENTE
// de cada ejercicio. Resultado: { [exercise_id]: { fecha, series: [...], semana? } }
// Recibe los registros ordenados del más reciente al más antiguo.
// Si se indica `semanaInicio` (el lunes local, inicioSemanaISO), cada ejercicio trae también
// `semana: { inicio, sesiones, base }`: sus sesiones de ESA semana (de la más antigua a la más reciente)
// y la última sesión anterior a ella. Con eso calcularMeta sabe si ya mejoró esta semana.
export function calcularUltimaVez(previos, semanaInicio = null) {
  const mapa = {}
  for (const l of previos) {
    const fecha = fechaLocalISO(new Date(l.realizado_en))
    const actual = mapa[l.exercise_id]
    if (!actual) mapa[l.exercise_id] = { fecha, series: [l] }
    else if (actual.fecha === fecha) actual.series.push(l)
  }
  for (const k of Object.keys(mapa)) {
    mapa[k].series.sort((a, b) => (a.numero_serie ?? 0) - (b.numero_serie ?? 0))
  }
  if (semanaInicio) {
    const sesiones = agruparSesiones(previos)
    for (const k of Object.keys(mapa)) {
      const lista = sesiones[k] ?? []
      mapa[k].semana = {
        inicio: semanaInicio,
        sesiones: lista.filter((s) => s.fecha >= semanaInicio).reverse(),
        base: lista.find((s) => s.fecha < semanaInicio) ?? null,
      }
    }
  }
  return mapa
}

// Agrupa las series por día y ejercicio para mostrar el historial:
// [{ fecha, ejercicios: [{ id, nombre, series: [...] }] }]  (días más recientes primero)
export function agruparPorDia(logs) {
  const dias = new Map() // Map conserva el orden en que se insertan los elementos
  for (const l of logs) {
    const fecha = fechaLocalISO(new Date(l.realizado_en))
    if (!dias.has(fecha)) dias.set(fecha, new Map())
    const ejercicios = dias.get(fecha)
    if (!ejercicios.has(l.exercise_id)) {
      ejercicios.set(l.exercise_id, { id: l.exercise_id, nombre: l.exercises?.nombre ?? 'Ejercicio', series: [] })
    }
    ejercicios.get(l.exercise_id).series.push(l)
  }
  return [...dias.entries()].map(([fecha, ejercicios]) => ({
    fecha,
    ejercicios: [...ejercicios.values()].map((e) => ({
      ...e,
      series: e.series.sort((a, b) => (a.numero_serie ?? 0) - (b.numero_serie ?? 0)),
    })),
  }))
}

// Rango de repeticiones que puso el entrenador, siempre a la vista (la meta del día puede pedir otra cifra).
export function textoRango({ reps_min: min, reps_max: max }) {
  if (min == null && max == null) return ''
  if (min == null || max == null || min === max) return `Repeticiones de referencia: ${max ?? min}`
  return `Rango de repeticiones: ${min}–${max}`
}
