// =====================================================================
// src/lib/caloriasSemana.js — calorías por día, total semanal y déficit/superávit semanal
// a partir de los CHECK-INS del atleta (migración 28). Funciones puras.
//
// Cómo se estima un día (el check-in pregunta por las calorías de AYER):
//   · 'cumplio' -> consumió su plan: diferencia 0.
//   · 'mas'     -> plan + las kcal de los alimentos que anotó de más.
//   · 'menos'   -> plan − las kcal de los alimentos que anotó que dejó de comer.
//   · 'mas'/'menos' SIN alimentos anotados: se sabe la dirección pero no cuánto; ese día se
//     muestra «sin detalle» y NO entra en el balance (no se inventa ninguna cifra).
//   · Sin check-in al día siguiente, o sin respuesta: «sin dato».
// Con días de entreno/trabajo y reducción en el plan, «plan» de cada día es el objetivo de ese día.
// El balance semanal es frente al PLAN (objetivo del entrenador), no frente al gasto real:
// suma de las diferencias de los días con dato. Es una ESTIMACIÓN con lo que el atleta anotó.
// =====================================================================
import { fechaLocalISO, sumarDiasISO } from './fechas'
import { objetivoDeFecha } from './planNutricional'

// Los 7 días lunes–domingo de la semana que empieza en `lunesISO`.
export const diasDeSemana = (lunesISO) => Array.from({ length: 7 }, (_, i) => sumarDiasISO(lunesISO, i))

// El plan vigente EN esa fecha (los planes guardan vigente_desde/hasta como instantes).
export function planDelDia(planes, fechaISO) {
  return (planes ?? []).find((p) => {
    const desde = fechaLocalISO(new Date(p.vigente_desde))
    const hasta = p.vigente_hasta ? fechaLocalISO(new Date(p.vigente_hasta)) : null
    return desde <= fechaISO && (hasta === null || hasta >= fechaISO)
  }) ?? null
}

const redondear = (n) => Math.round(n * 10) / 10

// checkIns: filas { fecha, cumplimiento_calorias, calorias_ajuste, alimentos_ajuste }.
// `hoy`: los días desde hoy en adelante aún no tienen check-in posible (se marcan 'pendiente').
export function resumenSemana({ lunesISO, checkIns, planes, hoy }) {
  // El check-in del día D+1 habla del consumo del día D.
  const porDiaConsumo = new Map((checkIns ?? []).map((c) => [sumarDiasISO(c.fecha, -1), c]))

  const dias = diasDeSemana(lunesISO).map((fecha) => {
    const plan = planDelDia(planes, fecha)
    // Objetivo DE ESE DÍA: si el plan tiene días libres con reducción, ese día pide menos kcal.
    const planKcal = plan ? objetivoDeFecha(plan, fecha).kcal : null
    const c = porDiaConsumo.get(fecha)
    const base = { fecha, planKcal, alimentos: [] }

    if (!c) return { ...base, estado: fecha >= hoy ? 'pendiente' : 'sin_dato', delta: null, estimadas: null }
    const cumpl = c.cumplimiento_calorias
    const alimentos = Array.isArray(c.alimentos_ajuste) ? c.alimentos_ajuste : []
    const ajuste = Number(c.calorias_ajuste) || 0

    let delta = null
    let estado = 'sin_dato'
    if (cumpl === 'cumplio') { delta = 0; estado = 'cumplio' }
    else if (cumpl === 'mas' || cumpl === 'menos') {
      estado = cumpl
      if (ajuste > 0) delta = cumpl === 'mas' ? ajuste : -ajuste
      else estado = cumpl === 'mas' ? 'mas_sin_detalle' : 'menos_sin_detalle'
    }
    const estimadas = delta !== null && planKcal !== null ? redondear(planKcal + delta) : null
    return { ...base, estado, delta, estimadas, alimentos }
  })

  const conDato = dias.filter((d) => d.delta !== null)
  const balance = redondear(conDato.reduce((s, d) => s + d.delta, 0))
  const conPlan = conDato.filter((d) => d.estimadas !== null)
  return {
    dias,
    diasConDato: conDato.length,
    diasSinDetalle: dias.filter((d) => d.estado === 'mas_sin_detalle' || d.estado === 'menos_sin_detalle').length,
    balance,
    // 'deficit' | 'superavit' | 'equilibrio' | null (sin ningún día con dato)
    tendencia: conDato.length === 0 ? null : balance < 0 ? 'deficit' : balance > 0 ? 'superavit' : 'equilibrio',
    totalPlan: conPlan.reduce((s, d) => s + d.planKcal, 0),
    totalEstimado: redondear(conPlan.reduce((s, d) => s + d.estimadas, 0)),
    diasConPlan: conPlan.length,
  }
}
