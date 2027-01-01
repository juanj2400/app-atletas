// =====================================================================
// src/lib/descarga.js — semana de descarga (deload) con reglas FIJAS, sin IA.
//
// Idea: durante exactamente 7 días locales el atleta entrena la MISMA rutina, pero la app
// le muestra una versión más liviana calculada al vuelo. No se modifica nada de la rutina
// (ni series, ni progresión): al terminar la semana, o al cancelarla, todo sigue igual.
//
// Reglas (cambia las constantes de abajo si quieres ajustar el criterio):
//   - Volumen: series al 60 % (−40 %), mínimo 1 serie por ejercicio. Repeticiones iguales.
//   - Carga: musculación −10 %, halterofilia −20 % (técnica y velocidad, sin máximos).
//     Base = peso de trabajo de la última sesión NORMAL (las series de descarga no cuentan,
//     lo garantiza la base de datos). Se redondea a 0,5 kg. Peso corporal (0 kg) no cambia.
//   - Intensidad: sin máximos ni series al fallo (la app no usa RPE ni repeticiones en reserva).
//   - La progresión automática se pausa: no hay "meta de subir" durante la descarga.
//
// Fechas: todas son "YYYY-MM-DD" LOCAL (nunca new Date("YYYY-MM-DD")).
// =====================================================================
import { bloqueDe } from './bloques.js'
import { auxiliarFuera, categoriaPlan, semanaDelPlan, seriesAccesorio } from './planCompetencia.js'
import { diasEntre } from './ciclos.js'
import { fechaLocalISO, formatearFecha } from './fechas.js'
import { calcularMetaMotor, esFilaConMotor } from './motores/metaMotor.js'
import { calcularMeta, formatearKg, textoMeta } from './progresion.js'

export const DIAS_DESCARGA = 7
export const FACTOR_SERIES = 0.6
export const FACTOR_CARGA = { musculacion: 0.9, halterofilia: 0.8 }
export const REDONDEO_KG = 0.5

// Texto de las reglas (sale de las constantes, así nunca se desincroniza de lo que se aplica).
export const REGLAS_DESCARGA = [
  `Series: ${Math.round((1 - FACTOR_SERIES) * 100)} % menos por ejercicio (mínimo 1). Las repeticiones no cambian.`,
  `Carga: −${Math.round((1 - FACTOR_CARGA.musculacion) * 100)} % en musculación y −${Math.round((1 - FACTOR_CARGA.halterofilia) * 100)} % en halterofilia, sobre el peso de trabajo de su última sesión normal.`,
  'Intensidad: sin máximos ni series al fallo.',
  'La progresión automática queda en pausa y las series de la descarga no cuentan para calcularla.',
  `Dura ${DIAS_DESCARGA} días contados desde hoy. Después vuelven solas la rutina y la progresión de antes.`,
]

export const SEMANAS_AVISO_DESCARGA = 6

// Semanas completas sin descargar: desde el fin de la última no cancelada o, sin ella, desde el
// inicio del bloque de la rutina activa. null = aún no toca, ya hay una en curso o no hay datos.
export function semanasSinDescarga(lista, bloqueInicio, hoy) {
  const fines = (lista ?? []).filter((d) => !d.cancelada_en).map((d) => d.fecha_fin)
  if (fines.some((fin) => fin >= hoy)) return null
  const desde = fines.sort().at(-1) ?? bloqueInicio
  if (!desde) return null
  const semanas = Math.floor(diasEntre(desde, hoy) / 7)
  return semanas >= SEMANAS_AVISO_DESCARGA ? semanas : null
}

// Fin de la semana: inicio + 6 días (7 días con ambos extremos incluidos). Fecha local.
export function fechaFinDescarga(inicio) {
  const [a, m, d] = inicio.split('-').map(Number)
  return fechaLocalISO(new Date(a, m - 1, d + DIAS_DESCARGA - 1))
}

// De una lista de filas de deload_weeks, la que está en curso hoy (o null).
export function descargaVigente(lista, hoy) {
  return (lista ?? []).find((d) => !d.cancelada_en && d.fecha_inicio <= hoy && hoy <= d.fecha_fin) ?? null
}

// 'cancelada' | 'activa' | 'programada' | 'finalizada'
export function estadoDescarga(d, hoy) {
  if (d.cancelada_en) return 'cancelada'
  if (hoy < d.fecha_inicio) return 'programada'
  if (hoy > d.fecha_fin) return 'finalizada'
  return 'activa'
}

// Día de la semana de descarga (1 a 7) en el que está el atleta hoy.
export const diaDeDescarga = (descarga, hoy) => diasEntre(descarga.fecha_inicio, hoy) + 1

// "Día 3 de 7 · hasta dom, 29 nov"
export function textoVentanaDescarga(descarga, hoy) {
  return `Día ${diaDeDescarga(descarga, hoy)} de ${DIAS_DESCARGA} · hasta ${formatearFecha(descarga.fecha_fin)}`
}

// ---------------------------------------------------------------------
// Reglas por ejercicio
// ---------------------------------------------------------------------

// Halterofilia = bloque de halterofilia (rutina híbrida) o ejercicio de tipo "halterofilia".
export const esHalterofilia = (fila) =>
  bloqueDe(fila) === 'halterofilia' || fila.exercises?.tipo_ejercicio === 'halterofilia'

export const reducirSeries = (n) => Math.max(1, Math.round(Number(n) * FACTOR_SERIES))

// kg -> kg de descarga redondeado a 0,5. 0 (peso corporal) o vacío no cambian.
export function reducirCarga(kg, factor) {
  if (kg == null || !(kg > 0)) return kg
  return Math.max(REDONDEO_KG, Math.round((kg * factor) / REDONDEO_KG) * REDONDEO_KG)
}

const limitarCarga = (kg, tope) => (tope == null || kg == null ? kg : Math.min(kg, tope))

// Meta del ejercicio durante la descarga. Siempre devuelve una meta (aunque el ejercicio no
// tenga progresión). seriesUltimaVez: series de la última sesión normal ({ peso_kg, repeticiones }).
//   { sistema: 'descarga', series, reps, peso_kg, pesoTrabajo, factorCarga, halterofilia, motivo: 'descarga' }
export function calcularMetaDescarga(fila, seriesUltimaVez) {
  const halterofilia = esHalterofilia(fila)
  const factorCarga = halterofilia ? FACTOR_CARGA.halterofilia : FACTOR_CARGA.musculacion

  const previas = (seriesUltimaVez ?? []).filter((s) => Number.isFinite(Number(s.peso_kg)) && Number(s.repeticiones) >= 1)
  const pesoTrabajo = previas.length ? Math.max(...previas.map((s) => Number(s.peso_kg))) : null
  const arranque = fila.peso_inicial_kg ?? fila.peso_sugerido_kg
  const pesoBase = pesoTrabajo ?? (arranque == null ? null : Number(arranque))

  // Series y repeticiones de partida: sin progresar (el mínimo del rango en hipertrofia).
  const series = fila.series
  const reps = ['hipertrofia', 'triple'].includes(fila.progresion_tipo) ? (fila.reps_min ?? fila.reps_max) : (fila.reps_max ?? fila.reps_min)

  return {
    sistema: 'descarga',
    motivo: 'descarga',
    series: reducirSeries(series),
    reps: reps ?? null,
    // Isométrico (migración 46): mismo tiempo por serie, sin repeticiones.
    tiempo_seg: fila.tiempo_seg ?? null,
    // En casa tampoco la descarga puede pasar del peso máximo disponible
    peso_kg: limitarCarga(reducirCarga(pesoBase, factorCarga), fila.motorDatos?.pesoMaxKg),
    pesoTrabajo,
    factorCarga,
    halterofilia,
  }
}

// La meta que ve el atleta hoy: la de descarga si hay una vigente; si no, la progresión normal.
export function metaDelDia(fila, ultimaVez, descarga) {
  // El plan de competencia manda sobre la descarga: la suya es la única.
  const sem = semanaDelPlan(fila.plan_competencia, fechaLocalISO())
  if (sem) {
    const normal = esFilaConMotor(fila) ? calcularMetaMotor(fila, ultimaVez) : calcularMeta(fila, ultimaVez?.series, ultimaVez?.semana)
    if (categoriaPlan(fila, fila.plan_competencia)) return normal
    if (auxiliarFuera(fila, sem, fila.plan_competencia)) {
      return { sistema: 'plan', motivo: 'motor', enPlan: true, omitido: true, series: 0, reps: null, peso_kg: null, nota: 'Semana de competencia: este auxiliar no se hace.' }
    }
    if (!(sem.accesorios_pct < 100)) return normal
    const series = seriesAccesorio(normal?.series ?? fila.series, sem.accesorios_pct)
    const nota = `Semana de ${sem.fase.toLowerCase()} ${fila.plan_competencia.compite === false ? 'del plan' : 'antes de competir'}: hoy haces menos series.`
    return normal
      ? { ...normal, series, motivo: 'motor', nota, enPlan: true }
      : { sistema: 'plan', motivo: 'motor', enPlan: true, series, reps: fila.reps_max ?? fila.reps_min ?? null, tiempo_seg: fila.tiempo_seg ?? null, peso_kg: null, nota }
  }
  if (descarga) return calcularMetaDescarga(fila, ultimaVez?.series)
  return esFilaConMotor(fila) ? calcularMetaMotor(fila, ultimaVez) : calcularMeta(fila, ultimaVez?.series, ultimaVez?.semana)
}

// { titulo, nota } de una meta de descarga, listos para mostrar.
export function textoMetaDescarga(meta) {
  const { titulo } = textoMeta(meta) // "2 × 8 reps con 54 kg"
  const rebaja = Math.round((1 - meta.factorCarga) * 100)
  const base = meta.pesoTrabajo != null
    ? `${rebaja} % menos que tu peso de trabajo (${formatearKg(meta.pesoTrabajo)} kg). `
    : ''
  const enfoque = meta.tiempo_seg != null
    ? 'Mantén el tiempo con buena técnica; no busques el fallo.'
    : meta.halterofilia
      ? 'Cuida la técnica y la velocidad; no busques máximos.'
      : 'No llegues al fallo ni busques máximos.'
  return { titulo, nota: `Semana de descarga. ${base}${enfoque}` }
}

// La fila con series/reps de descarga, para reutilizar `textoPrescripcion` sin duplicarlo.
export function prescripcionDescarga(fila, meta) {
  return {
    ...fila,
    series: meta.series,
    progresion_tipo: 'ninguna',
    // La carga de descarga sale del peso de trabajo real: no se muestra el % del RM asignado.
    porcentaje_rm: null,
    rm_referencia_kg: null,
    reps_min: meta.reps,
    reps_max: meta.reps,
  }
}
