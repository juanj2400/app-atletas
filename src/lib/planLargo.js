// =====================================================================
// src/lib/planLargo.js — plan largo por semanas (mesociclos, descargas, fecha final). Puro, sin IA.
//
// El entrenador elige objetivo, inicio y duración (semanas, mesociclos o fecha final) y `generarPlanLargo` arma el
// plan semana a semana: volumen (% de las series semanales de la rutina), intensidad de referencia (% del TM/RM,
// solo fuerza y halterofilia), semanas de descarga y mesociclos. Es una GUÍA del entrenador: lo que la app aplica
// sola al atleta son los mesociclos (ve en qué fase va) y las descargas programadas (reglas de lib/descarga.js);
// las cargas siguen saliendo de los motores de progresión.
// TODOS los números de las curvas son criterio propio (no vienen de una fuente): ajústalos aquí o en la tabla del plan.
// Los topes (52 semanas, 20–150 % de volumen, 30–150 % de intensidad) deben coincidir con `aplicar_plan_largo` (migración 74).
// =====================================================================
import { diasEntre } from './ciclos.js'
import { inicioSemanaISO, sumarDiasISO } from './fechas.js'

export const OBJETIVOS_PLAN = [
  { valor: 'hipertrofia', etiqueta: 'Musculación (hipertrofia)' },
  { valor: 'fuerza', etiqueta: 'Fuerza base' },
  { valor: 'halterofilia', etiqueta: 'Halterofilia' },
  { valor: 'peso', etiqueta: 'Bajada de peso' },
]
export const MAX_SEMANAS_PLAN = 52
export const SEMANAS_MESO = [3, 4, 5, 6]
export const SEMANAS_MESO_POR_DEFECTO = 4

// vol0/volPaso: volumen de la 1.ª semana de un mesociclo y cambio por semana. int0/intPaso: igual con la intensidad
// (null = no aplica). descarga: volumen e intensidad de la semana de descarga. subeMeso: puntos de intensidad que
// suma cada mesociclo nuevo (tope TOPE_INTENSIDAD).
export const CURVAS = {
  hipertrofia: { vol0: 100, volPaso: 8, int0: null, intPaso: 0, descarga: { vol: 60, int: null }, subeMeso: 0, fases: ['Acumulación'] },
  fuerza: { vol0: 100, volPaso: -5, int0: 75, intPaso: 5, descarga: { vol: 60, int: 60 }, subeMeso: 2.5, fases: ['Acumulación', 'Intensificación'] },
  halterofilia: { vol0: 100, volPaso: -5, int0: 70, intPaso: 4, descarga: { vol: 60, int: 60 }, subeMeso: 2, fases: ['Acumulación', 'Intensificación'] },
  peso: { vol0: 100, volPaso: 4, int0: null, intPaso: 0, descarga: { vol: 70, int: null }, subeMeso: 0, fases: ['Acumulación'] },
}
export const TOPE_INTENSIDAD = 95
// Últimas semanas cuando hay fecha final (competencia): se toman las últimas P de estas 3.
const PICO = [
  { fase: 'Intensificación', vol: 85 },
  { fase: 'Afinación', vol: 60 },
  { fase: 'Competencia', vol: 40 },
]

const redondear = (n) => Math.round(n * 10) / 10

// Cuántas semanas dura el plan según lo que eligió el entrenador. Devuelve { semanas, fin } o { error }.
// duracion: { tipo: 'semanas' | 'mesociclos' | 'fecha', valor: número | 'YYYY-MM-DD' }
export function semanasDelPlan({ inicio, duracion, semanasPorMeso = SEMANAS_MESO_POR_DEFECTO }) {
  const lunes = inicioSemanaISO(new Date(...inicio.split('-').map((x, i) => (i === 1 ? Number(x) - 1 : Number(x)))))
  let n
  if (duracion.tipo === 'fecha') {
    if (!duracion.valor) return { error: 'Elige la fecha final.' }
    if (duracion.valor < lunes) return { error: 'La fecha final debe ser posterior al inicio.' }
    n = Math.floor(diasEntre(lunes, duracion.valor) / 7) + 1
  } else {
    const v = Number(duracion.valor)
    if (!Number.isInteger(v) || v < 1) return { error: 'Escribe un número entero mayor que 0.' }
    n = duracion.tipo === 'mesociclos' ? v * semanasPorMeso : v
  }
  if (n > MAX_SEMANAS_PLAN) return { error: `El plan puede durar como máximo ${MAX_SEMANAS_PLAN} semanas.` }
  return { semanas: n, lunes, fin: duracion.tipo === 'fecha' ? duracion.valor : sumarDiasISO(lunes, n * 7 - 1) }
}

// Reparte `n` semanas en mesociclos de `m`: el resto se suma al último si es 1 y si no forma uno corto.
export function tamanosDeMesociclos(n, m) {
  if (n <= 0) return []
  const t = Array(Math.floor(n / m)).fill(m)
  const r = n % m
  if (r === 0) return t
  if (r === 1 && t.length > 0) t[t.length - 1] += 1
  else t.push(r)
  return t
}

// Plan completo. Devuelve { plan } o { error }.
// entrada: { objetivo, inicio: 'YYYY-MM-DD', duracion, semanasPorMeso?, nombre? }
export function generarPlanLargo(entrada) {
  const curva = CURVAS[entrada.objetivo]
  if (!curva) return { error: 'Elige un objetivo.' }
  const m = entrada.semanasPorMeso ?? SEMANAS_MESO_POR_DEFECTO
  const d = semanasDelPlan({ inicio: entrada.inicio, duracion: entrada.duracion, semanasPorMeso: m })
  if (d.error) return d
  const conFecha = entrada.duracion.tipo === 'fecha'
  // Con fecha final las últimas semanas son el pico (hasta 3); un plan de 1 semana es solo «Competencia».
  const semanasPico = !conFecha ? 0 : d.semanas === 1 ? 1 : Math.min(PICO.length, d.semanas - 1)
  const bloques = tamanosDeMesociclos(d.semanas - semanasPico, m)

  const semanas = []
  const mesociclos = []
  let intUltima = curva.int0
  bloques.forEach((largo, i) => {
    const sube = Math.min(curva.subeMeso * i, TOPE_INTENSIDAD)
    const fase = curva.fases[i % curva.fases.length]
    mesociclos.push({ nombre: `Mesociclo ${i + 1}`, fase, desde: semanas.length + 1, hasta: semanas.length + largo })
    for (let k = 1; k <= largo; k++) {
      if (largo >= 3 && k === largo) {
        semanas.push({ fase: 'Descarga', volumen_pct: curva.descarga.vol, intensidad_pct: curva.descarga.int, descarga: true, nota: '' })
        continue
      }
      const int = curva.int0 == null ? null : Math.min(TOPE_INTENSIDAD, redondear(curva.int0 + sube + curva.intPaso * (k - 1)))
      if (int != null) intUltima = int
      semanas.push({ fase, volumen_pct: Math.max(20, redondear(curva.vol0 + curva.volPaso * (k - 1))), intensidad_pct: int, descarga: false, nota: '' })
    }
  })
  if (semanasPico > 0) {
    mesociclos.push({ nombre: 'Pico y competencia', fase: 'Realización', desde: semanas.length + 1, hasta: semanas.length + semanasPico })
    PICO.slice(PICO.length - semanasPico).forEach((p) => {
      semanas.push({
        fase: p.fase, volumen_pct: p.vol, descarga: false, nota: '',
        intensidad_pct: curva.int0 == null || p.fase === 'Competencia' ? null : Math.min(TOPE_INTENSIDAD, redondear((intUltima ?? curva.int0) + 5)),
      })
    })
  }
  return {
    plan: {
      nombre: entrada.nombre?.trim() || `Plan ${OBJETIVOS_PLAN.find((o) => o.valor === entrada.objetivo).etiqueta.toLowerCase()}`,
      objetivo: entrada.objetivo, inicio: d.lunes, fin: d.fin, semanas, mesociclos,
    },
  }
}

// Revisa un plan (también tras editarlo a mano). Devuelve una lista de mensajes; vacía = válido.
export function validarPlanLargo(plan) {
  const e = []
  if (!plan?.semanas?.length) return ['El plan no tiene semanas.']
  if (plan.semanas.length > MAX_SEMANAS_PLAN) e.push(`Máximo ${MAX_SEMANAS_PLAN} semanas.`)
  plan.semanas.forEach((s, i) => {
    const v = Number(s.volumen_pct)
    const t = s.intensidad_pct === null || s.intensidad_pct === '' ? null : Number(s.intensidad_pct)
    if (!Number.isFinite(v) || v < 20 || v > 150) e.push(`Semana ${i + 1}: el volumen va de 20 a 150 %.`)
    if (t !== null && (!Number.isFinite(t) || t < 30 || t > 150)) e.push(`Semana ${i + 1}: la intensidad va de 30 a 150 %.`)
    const f = String(s.fase ?? '').trim()
    if (f.length < 2 || f.length > 40) e.push(`Semana ${i + 1}: la fase necesita de 2 a 40 letras.`)
    if (String(s.nota ?? '').length > 200) e.push(`Semana ${i + 1}: la nota admite 200 letras.`)
  })
  plan.mesociclos.forEach((m, i) => {
    const n = String(m.nombre ?? '').trim()
    if (n.length < 2 || n.length > 80) e.push(`Mesociclo ${i + 1}: el nombre necesita de 2 a 80 letras.`)
  })
  return e
}

// Lo que se manda a la RPC: números reales, sin textos vacíos.
export function planParaGuardar(plan) {
  return {
    ...plan,
    nombre: plan.nombre?.trim() || undefined,
    semanas: plan.semanas.map((s) => ({
      fase: String(s.fase).trim(), volumen_pct: Number(s.volumen_pct),
      intensidad_pct: s.intensidad_pct === null || s.intensidad_pct === '' ? null : Number(s.intensidad_pct),
      descarga: Boolean(s.descarga), ...(String(s.nota ?? '').trim() ? { nota: String(s.nota).trim() } : {}),
    })),
  }
}

// Fechas de una semana (1-based) del plan.
export const inicioDeSemana = (plan, n) => sumarDiasISO(plan.inicio, (n - 1) * 7)
