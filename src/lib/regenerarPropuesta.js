// =====================================================================
// src/lib/regenerarPropuesta.js — «Fijar lo que te gusta y regenerar el resto» (vista previa del asistente).
//
// Funciones puras. El generador es determinista: para obtener otra propuesta se le pide NO elegir los ejercicios
// no fijados que ya salieron (`idsADescartar`) ni los fijados (esos se vuelven a poner a mano). Después
// `reubicarFijados` devuelve los ajustes nuevos: cada fila fijada, con TODO lo que el entrenador le ajustó
// (ejercicio, series, reps, descanso, motor, peso, calibración), cae en el espacio equivalente del mismo día y opción
// (mismo músculo principal y mismo tipo compuesto/aislado) o, si no hay, se añade como ejercicio extra del día.
// Sin SQL: todo vive en el navegador hasta pulsar «Crear rutina».
// =====================================================================
import { clavesDeDia, claveExtra } from './ajustesAsistente.js'
import { FUERZA_BASE } from './generadorRutina.js'

const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const NOMBRES_FIJOS = new Set([...FUERZA_BASE.map((f) => sinTildes(f.nombre)), 'press de banca'])
const texto = (n) => (n == null ? '' : String(n).replace('.', ','))

// Lo que se ve de una fila, en forma de ajuste (textos de campo), para poder reaplicarlo sobre otra fila base.
export function ajusteDeFila(fila, ajusteActual = {}) {
  const porcentual = fila.porcentaje_rm != null
  if (fila.tiempo_seg != null) {
    return {
      exercise_id: fila.exercise_id, series: texto(fila.series), tiempo: texto(fila.tiempo_seg), descanso: texto(fila.descanso_seg),
      progresion: fila.progresion_tipo, peso: texto(fila.peso_sugerido_kg), fijado: true,
    }
  }
  return {
    exercise_id: fila.exercise_id,
    series: texto(fila.series),
    reps_min: texto(fila.reps_min),
    reps_max: texto(fila.reps_max),
    descanso: texto(fila.descanso_seg),
    progresion: fila.progresion_tipo,
    peso: texto(porcentual ? fila.rm_referencia_kg : fila.peso_inicial_kg),
    ...(porcentual ? { porcentaje: texto(fila.porcentaje_rm) } : {}),
    ...(fila.progresion_tipo === 'fuerza' ? { esquema: fila.fuerza_esquema ?? 'estandar', semana_inicial: fila.fuerza_semana_inicial ?? 1 } : {}),
    ...(ajusteActual.plan ? { plan: ajusteActual.plan } : {}),
    calibrar: Boolean(ajusteActual.calibrar),
    fijado: true,
  }
}

// Filas fijadas de la propuesta que se ve: [{ dia, opcion, ajuste }]
export function filasFijadas({ rutina, claves, ajustes }) {
  const salida = []
  rutina.dias.forEach((d, i) => {
    const filas = d.ejercicios.filter(() => true)
    filas.forEach((x, k) => {
      const clave = claves[i]?.[k]
      if (clave && ajustes[clave]?.fijado) salida.push({ dia: i, opcion: x.opcion ?? 'A', ajuste: ajusteDeFila(x, ajustes[clave]) })
    })
  })
  return salida
}

// Ejercicios que se ven y NO están fijados, para que el generador no los repita. No toca halterofilia, fuerza base,
// ejercicios añadidos a mano ni los que el entrenador pidió incluir.
export function idsADescartar({ rutina, claves, ajustes, incluir = [] }) {
  const ids = new Set()
  rutina.dias.forEach((d, i) => d.ejercicios.forEach((x, k) => {
    const clave = claves[i]?.[k]
    if (!clave || ajustes[clave]?.fijado || clave.includes('|extra|')) return
    if (x.bloque !== 'musculacion' || x.progresion_tipo === 'halterofilia') return
    if (incluir.includes(x.exercise_id)) return
    ids.add(x.exercise_id)
  }))
  return [...ids]
}

const principales = (ej) => (ej?.musculos ?? []).filter((m) => Number(m.factor) >= 1).map((m) => m.muscle)
const esNombreFijo = (ej) => NOMBRES_FIJOS.has(sinTildes(ej?.nombre))

// `nueva`: rutina recién generada (sin ajustes). Devuelve los ajustes del entrenador ya con lo fijado puesto.
// Se conservan sus ejercicios añadidos (`__extra`) y el meta del plan; se reinician lo quitado y el orden.
export function reubicarFijados({ nueva, fijadas, ajustesPrevios, biblioteca }) {
  const porId = new Map(biblioteca.map((e) => [e.id, e]))
  const ajustes = { __extra: [...(ajustesPrevios.__extra ?? [])], ...(ajustesPrevios.__meta ? { __meta: ajustesPrevios.__meta } : {}), ...(ajustesPrevios.__cardio ? { __cardio: ajustesPrevios.__cardio } : {}) }
  const sinUbicar = []
  const tomadas = new Set()
  for (const f of fijadas) {
    const dia = nueva.dias[f.dia]
    if (!dia) { sinUbicar.push(f); continue }
    const ej = porId.get(f.ajuste.exercise_id)
    const claves = clavesDeDia(dia.ejercicios, f.dia)
    // Un isométrico solo existe como ejercicio añadido: nunca ocupa el espacio de uno por repeticiones.
    if (ej?.es_isometrico) {
      const ya = ajustes.__extra.find((x) => x.dia === f.dia && x.opcion === f.opcion && x.exercise_id === ej.id)
      const clave = ya?.clave ?? claveExtra(f.dia, f.opcion, ej.id, ajustes.__extra)
      if (!ya) ajustes.__extra.push({ clave, dia: f.dia, opcion: f.opcion, exercise_id: ej.id })
      ajustes[clave] = f.ajuste
      continue
    }
    const compuesto = ej?.tipo_ejercicio !== 'aislado'
    const musculos = principales(ej)
    const k = dia.ejercicios.findIndex((x, n) => {
      const e2 = porId.get(x.exercise_id)
      return !tomadas.has(claves[n]) && (x.opcion ?? 'A') === f.opcion && x.bloque === 'musculacion'
        && x.progresion_tipo !== 'halterofilia' && !esNombreFijo(e2)
        && (e2?.tipo_ejercicio !== 'aislado') === compuesto && principales(e2).some((m) => musculos.includes(m))
    })
    if (k >= 0) { ajustes[claves[k]] = f.ajuste; tomadas.add(claves[k]); continue }
    const clave = claveExtra(f.dia, f.opcion, f.ajuste.exercise_id, ajustes.__extra)
    ajustes.__extra.push({ clave, dia: f.dia, opcion: f.opcion, exercise_id: f.ajuste.exercise_id })
    ajustes[clave] = f.ajuste
  }
  return { ajustes, sinUbicar }
}

export const contarEjercicios = (rutina) => rutina.dias.reduce((n, d) => n + d.ejercicios.length, 0)
