import { ESQUEMAS_FUERZA, ESQUEMA_POR_DEFECTO, SEMANA_INICIAL_POR_DEFECTO, seriesMaxEsquema } from './motores/fuerza.js'
import { motoresDisponibles } from './motores/valoresPorMotor.js'
import { adaptarCambio } from './cambioHalterofilia.js'
// =====================================================================
// src/lib/ajustesAsistente.js — cambios del entrenador sobre la propuesta del asistente, ANTES de crear la rutina.
//
// Función pura. El generador se vuelve a ejecutar cada vez que cambia una respuesta, así que los cambios
// se guardan aparte (por día, opción y ejercicio propuesto) y se aplican encima. Si una respuesta hace que
// ese ejercicio ya no salga, su ajuste simplemente no se usa.
//
// ajustes = { [clave]: { exercise_id?, series?, reps_min?, reps_max?, descanso?, progresion?, calibrar?, fijado?, peso?, porcentaje? } }
// (textos del campo; `progresion` = motor, `calibrar` y `fijado` = casillas)
// =====================================================================
import { aNumero } from './numeros'
import { saltoDeImplemento } from './implementos'
import { TIEMPO_MAX_SEG, TIEMPO_MIN_SEG } from './isometricos'

export const MIN_SERIES_FUERZA = 4 // el motor de fuerza necesita 4 series o más
export const MAX_DESCANSO_SEG = 900 // criterio propio: 15 min; la base solo exige >= 0
export const MOTORES_PROPUESTA = ['hipertrofia', 'fuerza', 'halterofilia', 'ninguna'] // «triple» ya no se ofrece al crear
export const TIEMPO_NUEVO_SEG = 30 // mismo valor de partida que el trigger de la migración 46

// Cambia el motor de una fila (muta `f`, que es una copia). Respeta las reglas de motoresDisponibles.
function aplicarMotor(f, motor, ej, nombre, errores) {
  const esHalterofilia = f.bloque === 'halterofilia' || ej?.tipo_ejercicio === 'halterofilia'
  const m = motoresDisponibles({ esHalterofilia }).find((x) => x.valor === motor && MOTORES_PROPUESTA.includes(x.valor))
  if (!m || !m.disponible) return errores.push(`${nombre}: ${m?.motivo ?? 'sistema de progresión no válido.'}`)
  const sinCarga = ej?.implemento == null || ej.implemento === 'peso_corporal'
  if (motor === 'fuerza' && sinCarga) return errores.push(`${nombre}: el motor de fuerza necesita un ejercicio con carga (barra, mancuernas, máquina...).`)
  f.progresion_tipo = motor
  if (motor === 'fuerza') {
    f.fuerza_esquema = f.fuerza_esquema ?? ESQUEMA_POR_DEFECTO
    f.fuerza_semana_inicial = f.fuerza_semana_inicial ?? SEMANA_INICIAL_POR_DEFECTO
  } else {
    delete f.fuerza_esquema
    delete f.fuerza_semana_inicial
  }
}

// Una clave estable por fila de la propuesta (si el ejercicio sale dos veces en el día, se numera).
export function clavesDeDia(filas, indiceDia) {
  const vistos = new Map()
  return filas.map((f) => {
    const base = `${indiceDia}|${f.opcion ?? 'A'}|${f.bloque}|${f.exercise_id}`
    const n = vistos.get(base) ?? 0
    vistos.set(base, n + 1)
    return `${base}|${n}`
  })
}

// Al cambiar de ejercicio se reinicia lo que dependía del anterior (peso, RM, nota), como en el editor.
function cambiarEjercicio(fila, ej, anterior, contexto) {
  const nueva = { ...fila, exercise_id: ej.id }
  delete nueva.notas
  if (fila.porcentaje_rm != null && ej.tipo_ejercicio === 'halterofilia') {
    nueva.rm_referencia_kg = null
    return { ...nueva, ...adaptarCambio(fila, anterior, ej, contexto) }
  }
  delete nueva.porcentaje_rm
  delete nueva.rm_referencia_kg
  const sinCarga = ej.implemento == null || ej.implemento === 'peso_corporal'
  // Al reemplazar se conservan series, repeticiones y descanso (vienen en `fila`) y también el motor de fuerza si el
  // ejercicio nuevo lo admite (con carga y no aislado): así no se pierde el esquema ni el Training Max.
  if (fila.progresion_tipo === 'fuerza' && !sinCarga && ej.tipo_ejercicio !== 'aislado' && !ej.es_isometrico) {
    return { ...nueva, peso_inicial_kg: null, incremento_kg: saltoDeImplemento(ej.implemento) }
  }
  return { ...nueva, peso_inicial_kg: null, incremento_kg: saltoDeImplemento(ej.implemento), progresion_tipo: sinCarga ? 'ninguna' : 'hipertrofia' }
}

// Lee un campo: vacío = no cambiar. Devuelve undefined si no hay cambio y anota el error si no es válido.
function leer(texto, { min, max, entero }, etiqueta, errores) {
  const n = aNumero(texto)
  if (n === null) return undefined
  if (Number.isNaN(n) || n < min || n > max || (entero && !Number.isInteger(n))) {
    errores.push(`${etiqueta}: escribe un número${entero ? ' entero' : ''} entre ${min} y ${max}.`)
    return undefined
  }
  return n
}

const SERIES_ESQUEMA = (e) => (e === 'cinco_x_cinco' || e === 'pesado' ? 5 : 4)

export function aplicarAjuste(fila, ajuste, porId, contexto) {
  if (!ajuste) return { fila, errores: [] }
  const errores = []
  const ej = ajuste.exercise_id && ajuste.exercise_id !== fila.exercise_id ? porId.get(ajuste.exercise_id) : null
  const f = ej ? cambiarEjercicio(fila, ej, porId.get(fila.exercise_id), contexto) : { ...fila }
  const ejActual = porId.get(f.exercise_id)
  const nombre = ejActual?.nombre ?? 'Ejercicio'

  // Isométrico: series y segundos; sin repeticiones ni motores (la base solo admite 'carga' o 'ninguna').
  if (f.tiempo_seg != null) {
    const s = leer(ajuste.series, { min: 1, max: 20, entero: true }, `${nombre}, series`, errores)
    if (s !== undefined) f.series = s
    const t = leer(ajuste.tiempo, { min: TIEMPO_MIN_SEG, max: TIEMPO_MAX_SEG, entero: true }, `${nombre}, segundos`, errores)
    if (t !== undefined) f.tiempo_seg = t
    const d = leer(ajuste.descanso, { min: 0, max: MAX_DESCANSO_SEG, entero: true }, `${nombre}, descanso`, errores)
    if (d !== undefined) f.descanso_seg = d
    const kg = leer(ajuste.peso, { min: 0, max: 1000 }, `${nombre}, peso`, errores)
    if (kg !== undefined) f.peso_sugerido_kg = kg
    if (ajuste.progresion !== undefined) f.progresion_tipo = ajuste.progresion === 'carga' ? 'carga' : 'ninguna'
    return { fila: f, errores }
  }

  // El motor se decide primero: de él dependen las series mínimas y el esquema.
  if (ajuste.progresion !== undefined && ajuste.progresion !== f.progresion_tipo) aplicarMotor(f, ajuste.progresion, ejActual, nombre, errores)

  const series = leer(ajuste.series, { min: f.progresion_tipo === 'fuerza' ? MIN_SERIES_FUERZA : 1, max: 20, entero: true }, `${nombre}, series`, errores)
  if (series !== undefined) f.series = series
  const repsMin = leer(ajuste.reps_min, { min: 1, max: 100, entero: true }, `${nombre}, repeticiones mínimas`, errores)
  if (repsMin !== undefined) f.reps_min = repsMin
  const repsMax = leer(ajuste.reps_max, { min: 1, max: 100, entero: true }, `${nombre}, repeticiones máximas`, errores)
  if (repsMax !== undefined) f.reps_max = repsMax
  if (f.reps_min > f.reps_max) errores.push(`${nombre}: las repeticiones mínimas no pueden pasar de las máximas.`)
  if (f.progresion_tipo === 'hipertrofia' && f.reps_max === f.reps_min) errores.push(`${nombre}: el motor de hipertrofia necesita un rango (máximo mayor que el mínimo).`)
  const descanso = leer(ajuste.descanso, { min: 0, max: MAX_DESCANSO_SEG, entero: true }, `${nombre}, descanso`, errores)
  if (descanso !== undefined) f.descanso_seg = descanso

  if (f.progresion_tipo === 'fuerza') {
    if (ajuste.esquema !== undefined && ajuste.esquema in ESQUEMAS_FUERZA) f.fuerza_esquema = ajuste.esquema
    if (ajuste.semana_inicial !== undefined && [1, 2, 3, 4].includes(Number(ajuste.semana_inicial))) f.fuerza_semana_inicial = Number(ajuste.semana_inicial)
    // Igual que set_config_fuerza: las series suben al máximo del esquema.
    f.series = Math.max(f.series, SERIES_ESQUEMA(f.fuerza_esquema ?? 'estandar'))
  }

  if (f.porcentaje_rm != null) {
    const pct = leer(ajuste.porcentaje, { min: 1, max: 150 }, `${nombre}, % del RM`, errores)
    if (pct !== undefined) f.porcentaje_rm = pct
    const rm = leer(ajuste.peso, { min: 1, max: 1000 }, `${nombre}, RM`, errores)
    if (rm !== undefined) f.rm_referencia_kg = rm
  } else {
    const kg = leer(ajuste.peso, { min: 0, max: 1000 }, `${nombre}, peso`, errores)
    if (kg !== undefined) {
      f.peso_inicial_kg = kg
      if (f.progresion_tipo === 'ninguna' && ajuste.progresion === undefined) f.progresion_tipo = 'hipertrofia'
    }
  }
  return { fila: f, errores }
}

// Devuelve la rutina con los ajustes aplicados y la lista de errores (con errores no se debe crear).
// Claves especiales dentro de `ajustes` (no son filas): quitar, orden, extras y meta del plan por semanas.
//   __quitar: { [clave]: true }                 filas de la propuesta que el entrenador quitó
//   __orden:  { [indiceDia]: [clave, ...] }      orden elegido del día (las claves nuevas van al final)
//   __extra:  [{ clave, dia, opcion, exercise_id }]   ejercicios que el entrenador añadió
//   __meta:   { fases, objetivo }                fases y objetivo del plan por semanas
//   __cardio: { [indiceDia]: [bloques] }         cardio del día cambiado a mano (sustituye al propuesto)
const SERIES_NUEVO = 3, REPS_NUEVO = [8, 12], DESCANSO_NUEVO = 90

function filaNueva(ej, opcion) {
  const sinCarga = ej.implemento == null || ej.implemento === 'peso_corporal'
  if (ej.es_isometrico) {
    return {
      exercise_id: ej.id, bloque: 'musculacion', opcion, series: SERIES_NUEVO, reps_min: null, reps_max: null,
      tiempo_seg: TIEMPO_NUEVO_SEG, rpe_objetivo: null, pide_rpe: false, descanso_seg: DESCANSO_NUEVO,
      progresion_tipo: 'ninguna', incremento_kg: saltoDeImplemento(ej.implemento), peso_sugerido_kg: null,
    }
  }
  return {
    exercise_id: ej.id, bloque: 'musculacion', opcion, series: SERIES_NUEVO, reps_min: REPS_NUEVO[0], reps_max: REPS_NUEVO[1],
    rpe_objetivo: null, pide_rpe: false, descanso_seg: DESCANSO_NUEVO,
    ...(ej.rango ? { reps_min: ej.rango[0], reps_max: ej.rango[1] } : {}), // rango del perfil de ejercicios
    progresion_tipo: sinCarga ? 'ninguna' : 'hipertrofia', incremento_kg: saltoDeImplemento(ej.implemento), peso_inicial_kg: null,
  }
}

export function claveExtra(dia, opcion, exerciseId, existentes) {
  const base = `${dia}|${opcion}|extra|${exerciseId}`
  const n = existentes.filter((x) => x.clave.startsWith(`${base}|`)).length
  return `${base}|${n}`
}

// Plan por semanas guardado en la propuesta: se vuelve parte de la fila (escalera) y sube las series al máximo del plan.
function conPlan(fila, ajuste, meta) {
  if (!Array.isArray(ajuste?.plan) || !['fuerza', 'halterofilia'].includes(fila.progresion_tipo)) return fila
  const maxSeries = Math.max(...ajuste.plan.map((p) => Number(p.series) || 0))
  return {
    ...fila,
    escalera: { plan: ajuste.plan, ...(meta ? { meta } : {}) },
    series: Math.max(fila.series, maxSeries),
    ...(fila.progresion_tipo === 'halterofilia' ? { porcentaje_rm: ajuste.plan[0].pct } : {}),
  }
}

export function aplicarAjustes(rutina, ajustes, biblioteca, contexto) {
  const porId = new Map(biblioteca.map((e) => [e.id, e]))
  const errores = []
  const quitar = ajustes.__quitar ?? {}
  const extras = ajustes.__extra ?? []
  const claves = []
  const calibrar = new Set() // ejercicios con calibración (por atleta y ejercicio, no por fila)
  const dias = rutina.dias.map((d, i) => {
    const clavesBase = clavesDeDia(d.ejercicios, i)
    const filas = []
    d.ejercicios.forEach((x, k) => {
      if (quitar[clavesBase[k]]) return
      const r = aplicarAjuste(x, ajustes[clavesBase[k]], porId, contexto)
      errores.push(...r.errores)
      filas.push({ clave: clavesBase[k], fila: conPlan(r.fila, ajustes[clavesBase[k]], ajustes.__meta) })
      if (ajustes[clavesBase[k]]?.calibrar && ['fuerza', 'halterofilia'].includes(r.fila.progresion_tipo)) calibrar.add(r.fila.exercise_id)
    })
    for (const ex of extras.filter((e) => e.dia === i)) {
      const ej = porId.get(ex.exercise_id)
      if (!ej) continue
      const r = aplicarAjuste(filaNueva(ej, ex.opcion), ajustes[ex.clave], porId)
      errores.push(...r.errores)
      filas.push({ clave: ex.clave, fila: conPlan(r.fila, ajustes[ex.clave], ajustes.__meta) })
      if (ajustes[ex.clave]?.calibrar && ['fuerza', 'halterofilia'].includes(r.fila.progresion_tipo)) calibrar.add(r.fila.exercise_id)
    }
    const orden = ajustes.__orden?.[i]
    if (orden) {
      const pos = (c) => { const p = orden.indexOf(c); return p === -1 ? orden.length : p }
      filas.sort((a, b) => pos(a.clave) - pos(b.clave)) // estable: lo no ordenado conserva su lugar relativo
    }
    claves.push(filas.map((f) => f.clave))
    const ejercicios = filas.map((f) => f.fila)
    const vistos = new Set()
    for (const x of ejercicios) {
      const clave = `${x.opcion ?? 'A'}|${x.exercise_id}`
      if (vistos.has(clave)) errores.push(`«${porId.get(x.exercise_id)?.nombre ?? 'Ejercicio'}» está dos veces en ${d.nombre}.`)
      vistos.add(clave)
    }
    const cardio = ajustes.__cardio?.[i] ?? d.cardio ?? []
    if (ejercicios.length === 0 && cardio.length === 0) errores.push(`${d.nombre} se quedó sin ejercicios: añade uno o restaura los quitados.`)
    return { ...d, ejercicios, cardio }
  })
  return { rutina: { ...rutina, dias }, errores, claves, calibrar: [...calibrar] }
}
