// =====================================================================
// src/lib/records.js — ayudas para mostrar récords personales.
// Funciones puras: reciben un dato y devuelven texto o un sí/no.
// =====================================================================
import { fechaLocalISO, formatearFechaCorta } from './fechas'
import { textoTiempo } from './isometricos'

// Texto sin tildes ni mayúsculas, para buscar "sentadilla" y encontrar "Sentadilla frontal"
// o "Peso muerto rumano" al escribir "ROMANO" sin acento.
export function normalizarBusqueda(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

// Filtra la lista de récords (cada uno con `ejercicio`) por lo que escribió la persona.
// Cada palabra escrita debe aparecer en el nombre; con el cuadro vacío devuelve todo.
export function filtrarEjercicios(records, texto) {
  const palabras = normalizarBusqueda(texto).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return records
  return records.filter((r) => {
    const nombre = normalizarBusqueda(r.ejercicio)
    return palabras.every((p) => nombre.includes(p))
  })
}

// Un récord se marca como "Nuevo" si se logró en los últimos 14 días.
export const DIAS_RECORD_NUEVO = 14

// Convierte la marca de tiempo de la base de datos (UTC) en "14 nov" en hora LOCAL.
export function fechaCortaDeTimestamp(timestamp) {
  return formatearFechaCorta(fechaLocalISO(new Date(timestamp)))
}

export function esRecordReciente(timestamp, ahora = Date.now()) {
  return ahora - new Date(timestamp).getTime() <= DIAS_RECORD_NUEVO * 24 * 60 * 60 * 1000
}

// 116.7 -> "116,7"; 120 -> "120"
export function textoKg(kg) {
  return Number(kg).toLocaleString('es-CO', { maximumFractionDigits: 1 })
}

// ---------------------------------------------------------------------
// 1RM estimado (fórmula de Epley). Es la MISMA fórmula de la vista v_athlete_prs
// de la base de datos: con 1 repetición es el propio peso.
// ---------------------------------------------------------------------
export function estimar1RM(peso, repeticiones) {
  const kg = Number(peso)
  return repeticiones === 1 ? kg : Math.round(kg * (1 + repeticiones / 30) * 10) / 10
}

// Evolución del 1RM estimado: UN punto por día de entrenamiento (la mejor serie de ese día).
// Los días se agrupan en HORA LOCAL del celular; si se agruparan en UTC, un
// entrenamiento nocturno en Colombia caería en el día siguiente.
// Devuelve los puntos de más antiguo a más reciente: [{ fecha, e1rm, peso, reps }]
export function calcularProgreso1RM(series) {
  const porDia = new Map()
  for (const s of series) {
    const peso = Number(s.peso_kg)
    if (!(peso > 0)) continue // el peso corporal (0 kg) no tiene 1RM
    const fecha = fechaLocalISO(new Date(s.realizado_en))
    const e1rm = estimar1RM(peso, s.repeticiones)
    const actual = porDia.get(fecha)
    if (!actual || e1rm > actual.e1rm) porDia.set(fecha, { fecha, e1rm, peso, reps: s.repeticiones })
  }
  return [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// ---------------------------------------------------------------------
// Evolución del PESO y de las REPETICIONES de un ejercicio (¿he mejorado?)
// ---------------------------------------------------------------------
// UN punto por día de entrenamiento (en hora LOCAL, igual que calcularProgreso1RM):
//   - peso: el mayor peso movido ese día.
//   - reps: las repeticiones de la serie con ese peso (si hay varias con el mismo peso, la de más reps).
// Se compara siempre al peso más alto del día para no mezclar series de calentamiento con las
// de trabajo. A diferencia del 1RM, aquí SÍ entra el peso 0 (peso corporal): en dominadas o
// fondos la mejora está en las repeticiones. Sirve también para los ejercicios aislados.
// Devuelve los puntos de más antiguo a más reciente: [{ fecha, peso, reps }]
export function calcularEvolucionPesoReps(series) {
  const porDia = new Map()
  for (const s of series) {
    const peso = Number(s.peso_kg)
    if (!Number.isFinite(peso) || peso < 0 || !(s.repeticiones > 0)) continue
    const fecha = fechaLocalISO(new Date(s.realizado_en))
    const actual = porDia.get(fecha)
    if (!actual || peso > actual.peso || (peso === actual.peso && s.repeticiones > actual.reps)) {
      porDia.set(fecha, { fecha, peso, reps: s.repeticiones })
    }
  }
  return [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// Compara el primer y el último entrenamiento disponibles. Devuelve null con menos de 2 días.
// { desde, hasta, conPeso, peso:{inicio, fin, delta}, reps:{inicio, fin, delta} }
// conPeso = false si todo el historial es con peso corporal (0 kg): no tiene sentido hablar de kg.
export function resumirMejoraEjercicio(puntos) {
  if (puntos.length < 2) return null
  const a = puntos[0]
  const b = puntos[puntos.length - 1]
  return {
    desde: a.fecha,
    hasta: b.fecha,
    conPeso: puntos.some((p) => p.peso > 0),
    peso: { inicio: a.peso, fin: b.peso, delta: Math.round((b.peso - a.peso) * 100) / 100 },
    reps: { inicio: a.reps, fin: b.reps, delta: b.reps - a.reps },
  }
}

// Frases para el atleta/entrenador. Ej.: "Peso máximo: subió de 60 a 70 kg (+10 kg)."
export function textoMejoraPeso(r) {
  if (!r || !r.conPeso) return null
  const { inicio, fin, delta } = r.peso
  if (delta === 0) return `Peso máximo: se mantiene en ${textoKg(fin)} kg.`
  return `Peso máximo: ${delta > 0 ? 'subió' : 'bajó'} de ${textoKg(inicio)} a ${textoKg(fin)} kg (${delta > 0 ? '+' : ''}${textoKg(delta)} kg).`
}

export function textoMejoraReps(r) {
  if (!r) return null
  const { inicio, fin, delta } = r.reps
  const cuando = r.conPeso ? 'con tu peso más alto' : 'por serie'
  if (delta === 0) return `Repeticiones ${cuando}: se mantienen en ${fin}.`
  return `Repeticiones ${cuando}: ${delta > 0 ? 'subieron' : 'bajaron'} de ${inicio} a ${fin} (${delta > 0 ? '+' : ''}${delta}).`
}

// ---------------------------------------------------------------------
// Ejercicios isométricos (migración 46): el récord es el TIEMPO, no las repeticiones.
// Sus series se guardan con repeticiones = 1 y `tiempo_seg`; aquí se leen de routine_logs.
// «Mejor» = el mayor peso y, con ese peso, el mayor tiempo (peso 0 = peso corporal).
// ---------------------------------------------------------------------
const seriesConTiempo = (series) => series.filter((s) => s.tiempo_seg != null && Number(s.tiempo_seg) > 0 && Number(s.peso_kg) >= 0)
const esMejor = (peso, tiempo, actual) => !actual || peso > actual.peso || (peso === actual.peso && tiempo > actual.tiempo)

// Mejor marca de todas las series: { peso, tiempo, fecha } (fecha = realizado_en) o null si no hay series con tiempo.
export function mejorMarcaTiempo(series) {
  let mejor = null
  for (const s of seriesConTiempo(series)) {
    const peso = Number(s.peso_kg)
    const tiempo = Number(s.tiempo_seg)
    if (esMejor(peso, tiempo, mejor)) mejor = { peso, tiempo, fecha: s.realizado_en }
  }
  return mejor
}

// Un punto por día local (el mayor peso del día y, con él, el mayor tiempo): [{ fecha, peso, tiempo }] de antiguo a reciente.
export function calcularEvolucionTiempo(series) {
  const porDia = new Map()
  for (const s of seriesConTiempo(series)) {
    const peso = Number(s.peso_kg)
    const tiempo = Number(s.tiempo_seg)
    const fecha = fechaLocalISO(new Date(s.realizado_en))
    if (esMejor(peso, tiempo, porDia.get(fecha))) porDia.set(fecha, { fecha, peso, tiempo })
  }
  return [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// Mejor tiempo con cada peso, del peso mayor al menor: [{ peso_kg, tiempo_seg, fecha_mejor, series_totales }]
export function mejoresTiemposPorPeso(series) {
  const porPeso = new Map()
  for (const s of seriesConTiempo(series)) {
    const peso = Number(s.peso_kg)
    const tiempo = Number(s.tiempo_seg)
    const a = porPeso.get(peso)
    if (!a) porPeso.set(peso, { peso_kg: peso, tiempo_seg: tiempo, fecha_mejor: s.realizado_en, series_totales: 1 })
    else {
      a.series_totales += 1
      if (tiempo > a.tiempo_seg) { a.tiempo_seg = tiempo; a.fecha_mejor = s.realizado_en }
    }
  }
  return [...porPeso.values()].sort((a, b) => b.peso_kg - a.peso_kg)
}

// Primer y último punto de la evolución. null con menos de 2 días.
export function resumirMejoraTiempo(puntos) {
  if (puntos.length < 2) return null
  const a = puntos[0]
  const b = puntos[puntos.length - 1]
  return {
    conPeso: puntos.some((p) => p.peso > 0),
    peso: { inicio: a.peso, fin: b.peso, delta: Math.round((b.peso - a.peso) * 100) / 100 },
    tiempo: { inicio: a.tiempo, fin: b.tiempo, delta: b.tiempo - a.tiempo },
  }
}

export function textoMejoraTiempo(r) {
  if (!r) return null
  const { inicio, fin, delta } = r.tiempo
  const cuando = r.conPeso ? 'con tu peso más alto' : 'por serie'
  if (delta === 0) return `Tiempo ${cuando}: se mantiene en ${textoTiempo(fin)}.`
  return `Tiempo ${cuando}: ${delta > 0 ? 'subió' : 'bajó'} de ${textoTiempo(inicio)} a ${textoTiempo(fin)} (${delta > 0 ? '+' : '−'}${textoTiempo(Math.abs(delta))}).`
}

// «45 s» o «45 s con 20 kg» (peso 0 = solo el tiempo).
export const textoMarcaTiempo = (tiempo, peso) => `${textoTiempo(tiempo)}${peso > 0 ? ` con ${textoKg(peso)} kg` : ''}`
