// =====================================================================
// src/lib/seguimientoPlan.js — planeado contra hecho y sesiones perdidas del plan de competencia. Puro.
// `filas` = filas de la rutina (A y B) con { id, exercise_id, opcion, diaOrden, progresion_tipo, exercises }.
// `logs` = series de esas filas. La app nunca cambia el plan sola: `aplicarDecision` lo pide el entrenador.
// =====================================================================
import { fechaLocalISO, sumarDiasISO } from './fechas.js'
import { categoriaPlan, fechaDeSemana, proyectarPlan } from './planCompetencia.js'

export const FRACCION_MINIMA = 2 / 3
export const BAJA_PCT = 5
const FASES_FIJAS = ['Pico', 'Afinación', 'Competencia']

const gobernadas = (plan, filas) => new Map(filas.filter((f) => categoriaPlan(f, plan)).map((f) => [f.id, f]))

// Series del plan con su semana (0…), día local y fila.
function seriesDelPlan(plan, porId, logs) {
  return (logs ?? []).flatMap((l) => {
    const fila = porId.get(l.routine_exercise_id)
    const fecha = fechaLocalISO(new Date(l.realizado_en))
    if (!fila || fecha < plan.inicio || fecha > plan.competencia) return []
    const semana = plan.semanas.findIndex((_, i) => fecha >= fechaDeSemana(plan, i) && fecha < fechaDeSemana(plan, i + 1))
    return semana < 0 ? [] : [{ ...l, fila, fecha, semana }]
  })
}

// Días de entrenamiento de la rutina que tocan algo del plan.
const sesionesPorSemana = (porId) => new Set([...porId.values()].filter((f) => (f.opcion ?? 'A') === 'A').map((f) => f.diaOrden)).size
const hechasEn = (series, semana) => new Set(series.filter((s) => s.semana === semana).map((s) => s.fecha)).size

// Una entrada por semana ya empezada. `maximoDe(fila)` = 1RM con el que se mide la intensidad (o null).
export function planeadoContraHecho(plan, filas, logs, maximoDe, hoy) {
  const porId = gobernadas(plan, filas)
  const series = seriesDelPlan(plan, porId, logs)
  const planeado = proyectarPlan(plan, filas.filter((f) => (f.opcion ?? 'A') === 'A'))
  const esperadas = sesionesPorSemana(porId)
  return planeado.flatMap((p, i) => {
    const inicio = fechaDeSemana(plan, i)
    if (inicio > hoy) return []
    const punto = { semana: i + 1, fase: p.fase, enCurso: hoy < fechaDeSemana(plan, i + 1), sesiones: hechasEn(series, i), esperadas, categorias: {} }
    for (const clave of ['olimpicos', 'tirones', 'sentadilla']) {
      let reps = 0, fallos = 0, suma = 0, conPct = 0
      for (const s of series) {
        if (s.semana !== i || categoriaPlan(s.fila, plan) !== clave) continue
        const n = Number(s.repeticiones) || 0
        reps += n
        fallos += Number(s.fallos) || 0
        const maximo = maximoDe(s.fila)
        if (maximo > 0 && Number(s.peso_kg) > 0) { suma += (Number(s.peso_kg) / maximo) * 100 * n; conPct += n }
      }
      punto.categorias[clave] = { planReps: p[`${clave}_reps`], reps, planPct: p[`${clave}_pct`], pct: conPct ? Math.round(suma / conPct) : null, fallos }
    }
    return [punto]
  })
}

// La semana anterior, si quedó por debajo de dos tercios de las sesiones y aún no se decidió qué hacer.
export function sesionesPerdidas(plan, filas, logs, hoy) {
  if (!plan?.semanas?.length || hoy < plan.inicio || hoy > plan.competencia) return null
  const actual = plan.semanas.findIndex((_, i) => hoy >= fechaDeSemana(plan, i) && hoy < fechaDeSemana(plan, i + 1))
  const anterior = actual - 1
  if (anterior < 0 || plan.decisiones?.[anterior]) return null
  // Si el plan se creó con la semana ya avanzada (miércoles en adelante), esa semana no se juzga.
  if (plan.creado && plan.creado > sumarDiasISO(fechaDeSemana(plan, anterior), 1)) return null
  const porId = gobernadas(plan, filas)
  const esperadas = sesionesPorSemana(porId)
  const hechas = hechasEn(seriesDelPlan(plan, porId, logs), anterior)
  return esperadas && hechas < esperadas * FRACCION_MINIMA ? { anterior, actual, hechas, esperadas } : null
}

// «Repetir» quita una semana que no sea del afinamiento para no mover la competencia.
export function puedeRepetir(plan, actual) {
  return !FASES_FIJAS.includes(plan.semanas[actual].fase)
}

export function aplicarDecision(plan, { anterior, actual }, decision) {
  let semanas = plan.semanas
  if (decision === 'repetir' && puedeRepetir(plan, actual)) {
    semanas = [...semanas.slice(0, actual), structuredClone(semanas[anterior]), ...semanas.slice(actual)]
    // Se quita antes una descarga; si no hay, la acumulación más cercana. La intensificación es lo último.
    const libre = (fase) => semanas.findIndex((x, i) => i > actual && x.fase === fase)
    const quitar = [libre('Descarga'), libre('Acumulación'), libre('Intensificación')].find((i) => i >= 0)
    semanas.splice(quitar, 1)
  } else if (decision === 'bajar') {
    semanas = semanas.map((s, i) => (i !== actual ? s : {
      ...s,
      ...Object.fromEntries(['olimpicos', 'tirones', 'sentadilla'].map((c) => [c, { ...s[c], pct: Math.max(30, s[c].pct - BAJA_PCT) }])),
    }))
  }
  return { ...plan, semanas, decisiones: { ...plan.decisiones, [anterior]: decision } }
}
