// =====================================================================
// src/lib/planCompetencia.js — porcentajes por semana hasta una fecha de competencia. Puro.
// Mientras está vigente manda sobre el bloque de 4 semanas en halterofilia y sentadilla, reduce los accesorios
// y reemplaza las descargas. La pantalla y las gráficas del entrenador y la meta del atleta usan ESTAS funciones.
// TODOS los números son criterio propio de partida (no son norma científica): se editan en la pantalla.
// Los porcentajes son sobre el 1RM de cada ejercicio.
// =====================================================================
import { ajusteDeRol } from './motores/frecuenciaFuerza.js'
import { diasEntre } from './ciclos.js'
import { sumarDiasISO } from './fechas.js'

export const MIN_SEMANAS_COMPETENCIA = 3
export const MAX_SEMANAS_COMPETENCIA = 16
export const CATEGORIAS = [
  { clave: 'olimpicos', etiqueta: 'Arranque y envión', color: 'var(--color-enlace)' },
  { clave: 'tirones', etiqueta: 'Despegues y tirones', color: 'var(--color-texto)' },
  { clave: 'sentadilla', etiqueta: 'Sentadilla y peso muerto', color: '#f47230' },
]

// `total` (solo arranque/envión): tope de repeticiones de la SEMANA, repartido entre competitivos y variantes.
const p = (pct, series, reps, total) => (total ? { pct, series, reps, total } : { pct, series, reps })
const semana = (fase, accesorios_pct, olimpicos, tirones, sentadilla) => ({ fase, accesorios_pct, olimpicos, tirones, sentadilla })
// Las tres últimas semanas (afinamiento) y la onda de 4 que se repite hacia atrás.
const FINAL = [
  semana('Pico', 70, p(90, 5, 1, 15), p(100, 3, 2), p(85, 4, 2)),
  semana('Afinación', 50, p(85, 4, 1, 10), p(90, 2, 2), p(78, 3, 2)),
  semana('Competencia', 30, p(65, 4, 1, 8), p(70, 2, 2), p(60, 2, 2)),
]
const ONDA = [ // en orden hacia atrás desde el pico
  semana('Intensificación', 100, p(82, 5, 2, 30), p(95, 4, 3), p(80, 4, 3)),
  semana('Acumulación', 100, p(75, 6, 2, 36), p(92, 4, 3), p(75, 5, 4)),
  semana('Acumulación', 100, p(70, 6, 2, 36), p(90, 4, 3), p(70, 4, 5)),
  semana('Descarga', 60, p(60, 3, 2, 16), p(80, 3, 2), p(60, 3, 3)),
]

// { plan } o { error }. `inicio` es el lunes de la primera semana.
export function generarPlanCompetencia(inicio, competencia) {
  if (!competencia) return { error: 'Elige la fecha de la competencia.' }
  const n = Math.floor(diasEntre(inicio, competencia) / 7) + 1
  if (competencia < inicio || n < MIN_SEMANAS_COMPETENCIA) return { error: `La competencia debe estar al menos ${MIN_SEMANAS_COMPETENCIA} semanas después (contando esta).` }
  if (n > MAX_SEMANAS_COMPETENCIA) return { error: `El plan dura como máximo ${MAX_SEMANAS_COMPETENCIA} semanas: créalo más cerca de la fecha.` }
  const antes = n - FINAL.length
  // Una descarga necesita al menos 3 semanas de trabajo antes; si no, esas semanas son de acumulación.
  const hayDescarga = (i) => antes - 1 - i >= 3
  const previas = Array.from({ length: antes }, (_, i) => {
    const corte = Math.floor(i / ONDA.length) * ONDA.length - 1 // descarga que separa esta onda de la siguiente
    const sinSitio = (corte > 0 && !hayDescarga(corte)) || (ONDA[i % ONDA.length].fase === 'Descarga' && !hayDescarga(i))
    return ONDA[sinSitio ? 2 : i % ONDA.length]
  }).reverse()
  return { plan: { inicio, competencia, semanas: structuredClone([...previas, ...FINAL]) } }
}

// Semana vigente en `hoy` (del inicio al día de la competencia), o null.
export function semanaDelPlan(plan, hoy) {
  if (!plan?.semanas?.length || hoy < plan.inicio || hoy > plan.competencia) return null
  const indice = Math.floor(diasEntre(plan.inicio, hoy) / 7)
  const s = plan.semanas[indice]
  return s ? { ...s, indice, total: plan.semanas.length } : null
}

export const enFechasDelPlan = (plan, fecha) => Boolean(plan) && fecha >= plan.inicio && fecha <= plan.competencia

// --- Papel de cada ejercicio de halterofilia --------------------------
export const PAPELES = [
  { clave: 'competitivo', etiqueta: 'Competitivo' },
  { clave: 'variante', etiqueta: 'Variante' },
  { clave: 'auxiliar', etiqueta: 'Auxiliar' },
  { clave: 'tiron', etiqueta: 'Tirón o despegue' },
]
export const REFERENCIAS = [
  { clave: 'propia', etiqueta: 'Su propio RM' },
  { clave: 'arranque', etiqueta: 'RM de arranque' },
  { clave: 'envion', etiqueta: 'RM de envión' },
]
const normal = (t) => (t ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
const nombreDe = (fila) => normal(fila?.exercises?.nombre)

// Sugerencia por el nombre; el entrenador la cambia en la pantalla.
export function papelPorDefecto(fila) {
  const n = nombreDe(fila)
  if (/push press|empuje de potencia|press|jerk dip|del jerk|recuperacion|sentadilla|squat \(|overhead|snatch balance|muscul|muscle/.test(n) && !/jerk en sentadilla/.test(n)) return 'auxiliar'
  if (/despegue|tiron|pull|deadlift/.test(n)) return 'tiron'
  if (/^arranque completo|^envion \(clean|^snatch$|^clean (and|&|y) jerk$|^arranque$|^envion$/.test(n)) return 'competitivo'
  return 'variante'
}
const levantamientoDe = (fila) => (/envion|cargada|clean|jerk/.test(nombreDe(fila)) ? 'envion' : 'arranque')

// Papel, RM de referencia y % de ese RM (los por defecto más lo que haya cambiado el entrenador).
export function ajusteFila(fila, plan) {
  const propio = plan?.ejercicios?.[fila.exercise_id] ?? {}
  const papel = propio.papel ?? papelPorDefecto(fila)
  const referencia = propio.referencia ?? levantamientoDe(fila)
  const jerk = /jerk/.test(nombreDe(fila)) && !/envion/.test(nombreDe(fila))
  const factor = propio.factor ?? (papel === 'variante' ? (jerk ? 90 : 80) : 100)
  return { papel, referencia, factor }
}

// De dónde sale el máximo: la marca del plan × factor, o el RM propio del ejercicio si no hay marca.
export function referenciaFila(fila, plan) {
  if (fila.progresion_tipo !== 'halterofilia') return { marca: null, factor: 100, referencia: 'propia' }
  const { referencia, factor } = ajusteFila(fila, plan)
  const marca = Number(plan?.marcas?.[referencia])
  return marca > 0 ? { marca, factor, referencia } : { marca: null, factor: 100, referencia: 'propia' }
}

// Levantamientos de fuerza que el plan toma aunque su fila esté en hipertrofia o triple progresión.
const SENTADILLA_BASE = /^sentadilla (trasera|frontal) \(/
const PESO_MUERTO_BASE = /^peso muerto (convencional|sumo)$/

// Qué parte del plan gobierna una fila (null = accesorio: sigue su progresión de siempre).
export function categoriaPlan(fila, plan) {
  if (fila?.progresion_tipo === 'halterofilia') {
    const { papel } = ajusteFila(fila, plan)
    return papel === 'auxiliar' ? null : papel === 'tiron' ? 'tirones' : 'olimpicos'
  }
  const n = nombreDe(fila)
  if (fila?.progresion_tipo === 'fuerza' && /sentadilla|squat/.test(n)) return 'sentadilla'
  if (['fuerza', 'hipertrofia', 'triple'].includes(fila?.progresion_tipo) && (SENTADILLA_BASE.test(n) || PESO_MUERTO_BASE.test(n))) return 'sentadilla'
  return null
}

// Los auxiliares de halterofilia no se hacen en la semana de competencia.
export const auxiliarFuera = (fila, sem, plan) =>
  sem?.fase === 'Competencia' && fila.progresion_tipo === 'halterofilia' && ajusteFila(fila, plan).papel === 'auxiliar'

// Series de arranque/envión de cada fila respetando el tope semanal. `filas` = las de UNA opción (A o B).
// Todos conservan al menos 1 serie; el resto va primero a los competitivos. 0 = no se hace.
export function repartirSeries(sem, filas, plan) {
  const lista = filas.filter((f) => categoriaPlan(f, plan) === 'olimpicos')
    .sort((a, b) => (a.diaOrden ?? 0) - (b.diaOrden ?? 0) || (a.orden ?? 0) - (b.orden ?? 0) || String(a.id).localeCompare(String(b.id)))
  const esCompetitivo = (f) => ajusteFila(f, plan).papel === 'competitivo'
  // En competencia salen las variantes (si no hay ningún competitivo, se quedan).
  const activas = sem.fase === 'Competencia' && lista.some(esCompetitivo) ? lista.filter(esCompetitivo) : lista
  const series = new Map(lista.map((f) => [f.id, activas.includes(f) ? 1 : 0]))
  const { series: maximo, reps, total } = sem.olimpicos
  let libres = (total ? Math.floor(total / reps) : Infinity) - activas.length
  for (const grupo of [activas.filter(esCompetitivo), activas.filter((f) => !esCompetitivo(f))]) {
    for (let vuelta = 1; vuelta < maximo; vuelta++) {
      for (const f of grupo) {
        if (libres <= 0) break
        series.set(f.id, series.get(f.id) + 1)
        libres--
      }
    }
  }
  return series
}

// Lo que toca de una categoría esa semana. En sentadilla repetida en varios días se respeta pesado/ligero/medio.
export function prescripcionPlan(sem, categoria, rol = 'unico') {
  const base = sem?.[categoria]
  if (!base) return null
  const aj = categoria === 'sentadilla' && sem.fase !== 'Descarga' && sem.fase !== 'Competencia' ? ajusteDeRol(rol) : { pct: 0, series: 0 }
  return { pct: base.pct + aj.pct, series: aj.series ? Math.max(1, base.series + aj.series) : base.series, reps: base.reps }
}

// Lo que toca de una fila gobernada por el plan, o null si es accesorio. `filas` = todas las de la rutina.
export function prescripcionFila(sem, fila, plan, filas, rol) {
  const categoria = categoriaPlan(fila, plan)
  if (!categoria) return null
  const q = prescripcionPlan(sem, categoria, rol)
  const series = categoria === 'olimpicos'
    ? repartirSeries(sem, filas.filter((f) => (f.opcion ?? 'A') === (fila.opcion ?? 'A')), plan).get(fila.id) ?? q.series
    // El peso muerto sigue el % y las repeticiones de la sentadilla con la mitad de series: ya hay tirones en el plan.
    : PESO_MUERTO_BASE.test(nombreDe(fila)) ? Math.ceil(q.series / 2) : q.series
  return { ...q, ...referenciaFila(fila, plan), categoria, series, omitido: series === 0 }
}

export const seriesAccesorio = (series, pct) => Math.max(1, Math.round((Number(series) * Number(pct ?? 100)) / 100))
export const fechaDeSemana = (plan, i) => sumarDiasISO(plan.inicio, i * 7)

// Datos de las gráficas: % y repeticiones por categoría y semana. `filas` = filas de la opción A de toda la
// rutina, ya pasadas por `prepararDias` (traen `frecuencia`). El % de una variante calculada sobre arranque o
// envión se muestra respecto a ese levantamiento (% del plan × factor).
export function proyectarPlan(plan, filas) {
  return plan.semanas.map((sem, i) => {
    const punto = { semana: i + 1, fase: sem.fase }
    for (const { clave } of CATEGORIAS) {
      let reps = 0, suma = 0
      for (const f of filas) {
        const q = prescripcionFila(sem, f, plan, filas, f.frecuencia?.rol)
        if (q?.categoria !== clave) continue
        reps += q.series * q.reps
        suma += ((q.pct * q.factor) / 100) * q.series * q.reps
      }
      punto[`${clave}_pct`] = reps ? Math.round(suma / reps) : null
      punto[`${clave}_reps`] = reps
    }
    return punto
  })
}

export function validarPlanCompetencia(plan) {
  const errores = []
  if (Object.values(plan.ejercicios ?? {}).some((x) => x.factor != null && !(x.factor >= 40 && x.factor <= 130))) errores.push('El % del RM de referencia va de 40 a 130.')
  plan.semanas.forEach((s, i) => {
    const t = s.olimpicos.total
    if (t != null && !(Number.isInteger(t) && t >= 1 && t <= 200)) errores.push(`Semana ${i + 1}: el tope de repeticiones va de 1 a 200.`)
    if (!(s.accesorios_pct >= 10 && s.accesorios_pct <= 100)) errores.push(`Semana ${i + 1}: los accesorios van de 10 a 100 %.`)
    for (const { clave, etiqueta } of CATEGORIAS) {
      const x = s[clave]
      if (!(x.pct >= 30 && x.pct <= 130 && Number.isInteger(x.series) && x.series >= 1 && x.series <= 10 && Number.isInteger(x.reps) && x.reps >= 1 && x.reps <= 20)) {
        errores.push(`Semana ${i + 1}, ${etiqueta}: % de 30 a 130, series de 1 a 10 y repeticiones de 1 a 20.`)
      }
    }
  })
  return errores
}
