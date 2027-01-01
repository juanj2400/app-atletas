// =====================================================================
// src/lib/metodologias.js — estilos de planificación de halterofilia y las condiciones del entrenador. Puro.
// Producen las MISMAS semanas que lib/planCompetencia.js (pct, series, reps por categoría), así que la meta del
// atleta, las gráficas y el seguimiento no cambian.
// NO existe una tabla oficial de estos métodos: son ESTILOS inspirados en sus rasgos generales (ruso: volumen en
// cargas medias y ondas; búlgaro: sencillos y dobles muy altos, pocos ejercicios; chino: fuerza, tirones y
// accesorios altos; clásico: sube la intensidad y baja el volumen). Los números son criterio propio de partida.
// =====================================================================
import { MAX_SEMANAS_COMPETENCIA, MIN_SEMANAS_COMPETENCIA, generarPlanCompetencia } from './planCompetencia.js'
import { diasEntre } from './ciclos.js'
import { sumarDiasISO } from './fechas.js'

const o = (pct, series, reps, total) => ({ pct, series, reps, total })
const c = (pct, series, reps) => ({ pct, series, reps })
const s = (fase, accesorios_pct, olimpicos, tirones, sentadilla) => ({ fase, accesorios_pct, olimpicos, tirones, sentadilla })

// `ciclo`: semanas de carga en orden. `descarga`: la semana suave. `final`: afinamiento si hay competencia.
export const METODOS = [
  { clave: 'estandar', etiqueta: 'Estándar de la app', resumen: 'La onda de acumulación e intensificación de siempre.' },
  {
    clave: 'ruso', etiqueta: 'Estilo ruso', resumen: 'Mucho volumen al 70–82 %, en ondas. Admite más ejercicios de asistencia.',
    ciclo: [
      s('Acumulación', 100, o(70, 6, 3, 40), c(90, 4, 3), c(72, 5, 4)),
      s('Carga', 100, o(75, 6, 3, 48), c(95, 5, 3), c(77, 5, 4)),
      s('Intensificación', 90, o(82, 5, 2, 30), c(100, 4, 3), c(82, 5, 3)),
    ],
    descarga: s('Descarga', 60, o(65, 4, 2, 20), c(80, 3, 3), c(65, 3, 3)),
    final: [
      s('Pico', 70, o(90, 5, 1, 18), c(100, 3, 2), c(87, 4, 2)),
      s('Afinación', 50, o(82, 4, 2, 16), c(90, 2, 2), c(78, 3, 2)),
      s('Competencia', 30, o(65, 4, 1, 8), c(70, 2, 2), c(60, 2, 2)),
    ],
  },
  {
    clave: 'bulgaro', etiqueta: 'Estilo búlgaro', avanzado: true,
    resumen: 'Sencillos y dobles muy pesados, pocos ejercicios y el máximo del día. Solo atletas avanzados y sin lesiones.',
    ciclo: [
      s('Carga', 40, o(85, 6, 2, 36), c(90, 3, 2), c(85, 5, 2)),
      s('Intensificación', 40, o(88, 7, 1, 30), c(95, 3, 2), c(88, 6, 2)),
      s('Máximos', 40, o(92, 8, 1, 24), c(95, 3, 2), c(90, 5, 1)),
    ],
    descarga: s('Descarga', 30, o(75, 4, 2, 16), c(80, 2, 2), c(72, 3, 2)),
    final: [
      s('Pico', 30, o(93, 6, 1, 18), c(90, 2, 2), c(88, 4, 1)),
      s('Afinación', 30, o(87, 4, 1, 10), c(85, 2, 2), c(80, 3, 1)),
      s('Competencia', 20, o(70, 4, 1, 8), c(70, 2, 2), c(65, 2, 2)),
    ],
  },
  {
    clave: 'chino', etiqueta: 'Estilo chino', resumen: 'Sentadilla y tirones pesados, y mucho trabajo de accesorios.',
    ciclo: [
      s('Volumen', 100, o(75, 6, 3, 42), c(100, 5, 3), c(75, 5, 5)),
      s('Volumen', 100, o(78, 6, 2, 36), c(105, 5, 3), c(78, 5, 5)),
      s('Fuerza', 100, o(83, 6, 2, 30), c(110, 4, 3), c(83, 5, 3)),
    ],
    descarga: s('Descarga', 60, o(68, 4, 2, 20), c(90, 3, 3), c(65, 3, 5)),
    final: [
      s('Pico', 60, o(90, 6, 1, 18), c(105, 3, 2), c(88, 4, 2)),
      s('Afinación', 40, o(85, 4, 1, 10), c(95, 2, 2), c(78, 3, 2)),
      s('Competencia', 30, o(65, 4, 1, 8), c(70, 2, 2), c(60, 2, 2)),
    ],
  },
  {
    clave: 'clasico', etiqueta: 'Periodización clásica', resumen: 'Empieza con más repeticiones y termina con más peso.',
    ciclo: [
      s('Acumulación', 100, o(70, 5, 3, 45), c(90, 4, 4), c(70, 4, 5)),
      s('Transmutación', 90, o(80, 5, 2, 30), c(100, 4, 3), c(80, 4, 3)),
      s('Realización', 70, o(88, 5, 1, 18), c(105, 3, 2), c(87, 4, 2)),
    ],
    descarga: s('Descarga', 60, o(60, 3, 2, 16), c(80, 3, 2), c(60, 3, 3)),
    final: [
      s('Pico', 60, o(92, 5, 1, 15), c(100, 3, 2), c(88, 3, 2)),
      s('Afinación', 40, o(85, 4, 1, 10), c(90, 2, 2), c(78, 3, 2)),
      s('Competencia', 30, o(65, 4, 1, 8), c(70, 2, 2), c(60, 2, 2)),
    ],
  },
]
// Orientación para elegir (criterio general, no reglas): se muestra en admin/GuiaMetodos.jsx.
export const GUIA = {
  estandar: {
    mejor: 'La primera planificación de un atleta, o cuando no hay un motivo claro para otra.',
    evitar: 'Si buscas un énfasis concreto (más volumen, más fuerza o más intensidad).',
    sesion: 'Arranque o envión y su despegue, más tu musculación de siempre.',
  },
  ruso: {
    mejor: 'Nivel intermedio con técnica estable que necesita acumular trabajo y tolera bien el volumen. Lejos de una competencia.',
    evitar: 'Sesiones cortas, poca recuperación o alguien que aún está aprendiendo la técnica.',
    sesion: 'Levantamiento, su variante de potencia, tirón y sentadilla.',
  },
  bulgaro: {
    mejor: 'Atletas avanzados, sin lesiones, que duermen y comen bien y entrenan con alguien que vigile la técnica.',
    evitar: 'Principiantes, lesiones o molestias, dieta de bajada de peso o poco descanso.',
    sesion: 'Arranque y envión en cada sesión, y sentadilla frontal o trasera.',
  },
  chino: {
    mejor: 'Quien falla por fuerza (no sube la sentadilla o pierde el tirón) y tiene tiempo para sesiones largas.',
    evitar: 'Poco tiempo, mucha fatiga acumulada o sentadilla ya muy cargada por otro trabajo.',
    sesion: 'Levantamiento, tirón pesado, despegue, sentadilla y accesorios completos.',
  },
  clasico: {
    mejor: 'Principiantes e intermedios con una fecha clara: la subida es gradual y fácil de seguir.',
    evitar: 'Varias competencias seguidas: está pensado para llegar fuerte a un solo momento.',
    sesion: 'Levantamiento, su variante colgante, tirón y sentadilla.',
  },
}

export const metodoDe = (clave) => METODOS.find((m) => m.clave === clave) ?? METODOS[0]

// --- Condiciones -----------------------------------------------------
export const CONDICIONES_POR_DEFECTO = {
  maxRepsOlimpicos: '', minRepsTirones: '', maxRepsTirones: '', minRepsSentadilla: '', maxRepsSentadilla: '', maxIntensidad: '', maxSeries: '', maxAccesorios: '',
  volumen: 'normal', descargaCada: 4,
}
export const VOLUMENES = [
  { clave: 'bajo', etiqueta: 'Menos (−20 %)', factor: 0.8 },
  { clave: 'normal', etiqueta: 'Normal', factor: 1 },
  { clave: 'alto', etiqueta: 'Más (+20 %)', factor: 1.2 },
]
const LIMITES = {
  maxRepsOlimpicos: [1, 5, 'Repeticiones en arranque y envión'], minRepsTirones: [1, 8, 'Mínimo de repeticiones en tirones'],
  maxRepsTirones: [1, 8, 'Máximo de repeticiones en tirones'], minRepsSentadilla: [1, 10, 'Mínimo de repeticiones en sentadilla'],
  maxRepsSentadilla: [1, 10, 'Máximo de repeticiones en sentadilla'], maxIntensidad: [60, 100, '% máximo'],
  maxSeries: [2, 10, 'Series por ejercicio'], maxAccesorios: [10, 100, '% de accesorios'],
}
const leer = (cond, clave) => {
  const n = Number(cond?.[clave])
  const [min, max] = LIMITES[clave]
  return Number.isInteger(n) && n >= min && n <= max ? n : null
}
// Puntos de % que se mueve la carga por cada repetición que el rango suma o quita (regla propia, aproximada).
const PCT_POR_REP = 2.5
const RANGOS = [['minRepsSentadilla', 'maxRepsSentadilla', 'sentadilla'], ['minRepsTirones', 'maxRepsTirones', 'tirones']]
export function erroresCondiciones(cond) {
  const cruzados = RANGOS.filter(([min, max]) => leer(cond, min) !== null && leer(cond, max) !== null && leer(cond, min) > leer(cond, max))
    .map(([, , nombre]) => `En ${nombre}, el mínimo de repeticiones no puede superar al máximo.`)
  return [...cruzados, ...Object.entries(LIMITES)
    .filter(([clave]) => cond?.[clave] !== '' && cond?.[clave] != null && leer(cond, clave) === null)
    .map(([, [min, max, etiqueta]]) => `${etiqueta}: un número entero de ${min} a ${max}.`)]
}

// Aplica las condiciones a una semana. Al bajar repeticiones se suben series para conservar el volumen.
// `recortado` = el tope de series no dejó conservarlo.
export function aplicarCondiciones(semana, cond = {}) {
  const factor = VOLUMENES.find((v) => v.clave === cond.volumen)?.factor ?? 1
  const maxSeries = leer(cond, 'maxSeries') ?? 10
  const maxPct = leer(cond, 'maxIntensidad')
  let recortado = false
  // En las semanas suaves no se obliga a hacer más repeticiones: solo vale el máximo.
  const suave = ['Descarga', 'Pico', 'Afinación', 'Competencia'].includes(semana.fase)
  // `compensar`: en fuerza, al cambiar las repeticiones se mueve el % para mantener un esfuerzo parecido.
  const ajustar = (q, maxReps, topePct, minReps = null, compensar = false) => {
    let { series, reps } = q
    const volumen = series * factor * reps
    series = Math.max(1, Math.round(series * factor))
    const repsPedidas = !suave && minReps !== null && reps < minReps ? minReps : maxReps !== null && reps > maxReps ? maxReps : reps
    if (repsPedidas !== reps) { reps = repsPedidas; series = Math.max(1, Math.round(volumen / reps + 0.25)) }
    if (series > maxSeries) { series = maxSeries; if (series * reps < volumen) recortado = true }
    const pct = compensar ? Math.max(30, Math.min(130, q.pct + (q.reps - reps) * PCT_POR_REP)) : q.pct
    const salida = { ...q, series, reps, pct: topePct === null ? pct : Math.min(pct, topePct) }
    if (q.total) salida.total = Math.max(1, Math.min(200, Math.round(q.total * factor)))
    return salida
  }
  const maxAcc = leer(cond, 'maxAccesorios')
  return {
    semana: {
      ...semana,
      accesorios_pct: Math.max(10, Math.min(semana.accesorios_pct, maxAcc ?? 100)),
      olimpicos: ajustar(semana.olimpicos, leer(cond, 'maxRepsOlimpicos'), maxPct),
      // Los tirones suelen ir por encima del 100 % del levantamiento: el % máximo no los toca.
      tirones: ajustar(semana.tirones, leer(cond, 'maxRepsTirones'), null, leer(cond, 'minRepsTirones'), true),
      sentadilla: ajustar(semana.sentadilla, leer(cond, 'maxRepsSentadilla'), maxPct, leer(cond, 'minRepsSentadilla'), true),
    },
    recortado,
  }
}

// Semanas de carga y descarga, armadas hacia atrás desde la última para que el plan termine en lo más fuerte.
function semanasDeCarga(metodo, n, cada, cerrarConDescarga) {
  const salida = []
  let carga = metodo.ciclo.length - 1
  let seguidas = 0
  if (cerrarConDescarga && n >= 4) salida.push(metodo.descarga)
  while (salida.length < n) {
    // Una descarga pide antes al menos 2 semanas de trabajo.
    if (cada > 0 && seguidas === cada - 1 && n - salida.length > 2) { salida.push(metodo.descarga); seguidas = 0; continue }
    salida.push(metodo.ciclo[((carga % metodo.ciclo.length) + metodo.ciclo.length) % metodo.ciclo.length])
    carga--
    seguidas++
  }
  return salida.reverse()
}

// { plan, avisos } o { error }. `inicio` es un lunes. Con `competencia` (fecha) afina al final; sin ella dura `semanas`.
export function generarPlanMetodo({ metodo: clave = 'estandar', inicio, competencia = '', semanas = 8, condiciones = CONDICIONES_POR_DEFECTO }) {
  const metodo = metodoDe(clave)
  const errores = erroresCondiciones(condiciones)
  if (errores.length) return { error: errores[0] }
  const compite = Boolean(competencia)
  let n = Number(semanas)
  if (compite) {
    n = Math.floor(diasEntre(inicio, competencia) / 7) + 1
    if (competencia < inicio || n < MIN_SEMANAS_COMPETENCIA) return { error: `La competencia debe estar al menos ${MIN_SEMANAS_COMPETENCIA} semanas después (contando esta).` }
  }
  if (!Number.isInteger(n) || n < MIN_SEMANAS_COMPETENCIA || n > MAX_SEMANAS_COMPETENCIA) return { error: `El plan dura de ${MIN_SEMANAS_COMPETENCIA} a ${MAX_SEMANAS_COMPETENCIA} semanas.` }
  const fin = compite ? competencia : sumarDiasISO(inicio, n * 7 - 1)
  const cada = Number(condiciones.descargaCada) || 0
  let base
  if (metodo.ciclo) {
    base = compite
      ? [...semanasDeCarga(metodo, n - metodo.final.length, cada, false), ...metodo.final]
      : semanasDeCarga(metodo, n, cada, cada > 0)
  } else {
    // Estándar: la onda de siempre. Sin competencia no hay afinamiento: se usan sus semanas de carga.
    const r = generarPlanCompetencia(inicio, compite ? competencia : sumarDiasISO(inicio, Math.min(n + 3, MAX_SEMANAS_COMPETENCIA) * 7 - 1))
    if (r.error) return r
    base = r.plan.semanas
    if (!compite) {
      const carga = base.slice(0, -3)
      // Más de 13 semanas no caben con afinamiento: se repiten las primeras, conservando el final.
      base = Array.from({ length: n }, (_, i) => carga[(i - (n - carga.length) + carga.length * 2) % carga.length])
    }
  }
  let recortado = false
  const conCondiciones = base.map((sem) => {
    const a = aplicarCondiciones(structuredClone(sem), condiciones)
    recortado ||= a.recortado
    return a.semana
  })
  const avisos = []
  if (recortado) avisos.push('El tope de series no dejó conservar todo el volumen en algunas semanas.')
  const tope = leer(condiciones, 'maxIntensidad')
  if (tope !== null && clave === 'bulgaro' && tope < 85) avisos.push('Con ese % máximo deja de parecerse al estilo búlgaro.')
  return { plan: { inicio, competencia: fin, compite, metodo: clave, condiciones: { ...condiciones }, semanas: conCondiciones }, avisos }
}
