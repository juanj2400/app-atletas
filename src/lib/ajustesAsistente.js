import { ESQUEMAS_FUERZA } from './motores/fuerza.js'
// =====================================================================
// src/lib/ajustesAsistente.js — cambios del entrenador sobre la propuesta del asistente, ANTES de crear la rutina.
//
// Función pura. El generador se vuelve a ejecutar cada vez que cambia una respuesta, así que los cambios
// se guardan aparte (por día, opción y ejercicio propuesto) y se aplican encima. Si una respuesta hace que
// ese ejercicio ya no salga, su ajuste simplemente no se usa.
//
// ajustes = { [clave]: { exercise_id?, series?, reps_min?, reps_max?, peso?, porcentaje? } }  (textos del campo)
// =====================================================================
import { aNumero } from './numeros'
import { saltoDeImplemento } from './implementos'

export const MIN_SERIES_FUERZA = 4 // el motor de fuerza necesita 4 series o más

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
function cambiarEjercicio(fila, ej) {
  const nueva = { ...fila, exercise_id: ej.id }
  delete nueva.notas
  if (fila.porcentaje_rm != null && ej.tipo_ejercicio === 'halterofilia') {
    nueva.rm_referencia_kg = null
    return nueva
  }
  delete nueva.porcentaje_rm
  delete nueva.rm_referencia_kg
  const sinCarga = ej.implemento == null || ej.implemento === 'peso_corporal'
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

export function aplicarAjuste(fila, ajuste, porId) {
  if (!ajuste) return { fila, errores: [] }
  const errores = []
  const ej = ajuste.exercise_id && ajuste.exercise_id !== fila.exercise_id ? porId.get(ajuste.exercise_id) : null
  const f = ej ? cambiarEjercicio(fila, ej) : { ...fila }
  const nombre = porId.get(f.exercise_id)?.nombre ?? 'Ejercicio'

  const series = leer(ajuste.series, { min: f.progresion_tipo === 'fuerza' ? MIN_SERIES_FUERZA : 1, max: 20, entero: true }, `${nombre}, series`, errores)
  if (series !== undefined) f.series = series
  const repsMin = leer(ajuste.reps_min, { min: 1, max: 100, entero: true }, `${nombre}, repeticiones mínimas`, errores)
  if (repsMin !== undefined) f.reps_min = repsMin
  const repsMax = leer(ajuste.reps_max, { min: 1, max: 100, entero: true }, `${nombre}, repeticiones máximas`, errores)
  if (repsMax !== undefined) f.reps_max = repsMax
  if (f.reps_min > f.reps_max) errores.push(`${nombre}: las repeticiones mínimas no pueden pasar de las máximas.`)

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
      if (f.progresion_tipo === 'ninguna') f.progresion_tipo = 'hipertrofia'
    }
  }
  return { fila: f, errores }
}

// Devuelve la rutina con los ajustes aplicados y la lista de errores (con errores no se debe crear).
export function aplicarAjustes(rutina, ajustes, biblioteca) {
  const porId = new Map(biblioteca.map((e) => [e.id, e]))
  const errores = []
  const dias = rutina.dias.map((d, i) => {
    const claves = clavesDeDia(d.ejercicios, i)
    const ejercicios = d.ejercicios.map((x, k) => {
      const r = aplicarAjuste(x, ajustes[claves[k]], porId)
      errores.push(...r.errores)
      return r.fila
    })
    const vistos = new Set()
    for (const x of ejercicios) {
      const clave = `${x.opcion ?? 'A'}|${x.exercise_id}`
      if (vistos.has(clave)) errores.push(`«${porId.get(x.exercise_id)?.nombre ?? 'Ejercicio'}» está dos veces en ${d.nombre}.`)
      vistos.add(clave)
    }
    return { ...d, ejercicios }
  })
  return { rutina: { ...rutina, dias }, errores }
}
