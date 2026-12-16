// =====================================================================
// motores/valoresPorMotor.js — lo primero que se decide de un ejercicio es su SISTEMA de progresión
// (motor); según el sistema, la app rellena sola lo que falta (series, repeticiones, descanso...).
// Funciones y constantes puras. Los valores de partida son CRITERIO PROPIO (ajústalos aquí) y siempre
// se pueden cambiar a mano en el ejercicio; nunca pisan lo que el entrenador ya escribió.
// =====================================================================
import { ESQUEMA_POR_DEFECTO, SEMANA_INICIAL_POR_DEFECTO, seriesMaxEsquema } from './fuerza.js'

export const MOTORES = [
  { valor: 'hipertrofia', titulo: 'Hipertrofia', descripcion: 'Rango de repeticiones: sube el peso al llegar al máximo en todas las series.' },
  { valor: 'triple', titulo: 'Series → reps → peso', descripcion: 'Sube primero series, luego repeticiones y al final peso.' },
  { valor: 'fuerza', titulo: 'Fuerza', descripcion: 'Ciclo de 4 semanas con % del Training Max. Series y repeticiones salen del esquema.' },
  { valor: 'halterofilia', titulo: 'Halterofilia', descripcion: '% del RM con repeticiones fijas; baja la carga si hay fallos técnicos.' },
  { valor: 'ninguna', titulo: 'Sin progresión', descripcion: 'Tú fijas series, repeticiones y peso; la app no calcula metas.' },
]

// Isométricos: solo se progresa por peso (al completar el tiempo en todas las series) o no se progresa.
export const MOTORES_ISOMETRICO = [
  { valor: 'carga', titulo: 'Por peso', descripcion: 'Series y tiempo fijos; sube el peso al completar el tiempo en todas las series.' },
  { valor: 'ninguna', titulo: 'Sin progresión', descripcion: 'Series y tiempo fijos; el peso lo decides tú.' },
]

export const RANGO_REPS_POR_DEFECTO = { min: 8, max: 12 }
export const TIEMPO_ISOMETRICO_POR_DEFECTO_SEG = 30

// Valores de partida por motor. Texto = lo que se escribe en el formulario del editor.
export const VALORES_POR_MOTOR = {
  hipertrofia: { series: '3', repsMin: '8', repsMax: '12', descanso: '90' },
  triple: { series: '5', repsMin: '3', repsMax: '6', descanso: '180' },
  fuerza: { series: String(seriesMaxEsquema(ESQUEMA_POR_DEFECTO)), descanso: '180' },
  halterofilia: { series: '5', reps: '2', descanso: '120' },
  ninguna: { series: '3', repsMin: '8', repsMax: '12', descanso: '90' },
  carga: { series: '3', descanso: '60' },
}

const vacio = (v) => v === undefined || v === null || String(v).trim() === ''

// Motores que se pueden elegir según el ejercicio. En halterofilia (bloque o tipo del ejercicio) solo caben el
// motor de halterofilia y «Sin progresión»: el resto necesita un rango de repeticiones que ahí no se usa.
// Devuelve [{ valor, titulo, descripcion, disponible, motivo }].
export function motoresDisponibles({ esIsometrico = false, esHalterofilia = false } = {}) {
  if (esIsometrico) return MOTORES_ISOMETRICO.map((m) => ({ ...m, disponible: true, motivo: null }))
  return MOTORES.map((m) => {
    if (m.valor === 'halterofilia' && !esHalterofilia) {
      return { ...m, disponible: false, motivo: 'Solo para ejercicios de halterofilia (por su tipo o por el bloque de una rutina híbrida).' }
    }
    if (esHalterofilia && (['hipertrofia', 'triple', 'fuerza'].includes(m.valor))) {
      return { ...m, disponible: false, motivo: 'En halterofilia se trabaja con % del RM y repeticiones fijas.' }
    }
    return { ...m, disponible: true, motivo: null }
  })
}

// Rellena SOLO lo que falta al elegir un motor. `f` es el formulario del editor (todo en texto).
// Devuelve un objeto con los campos que cambian (puede estar vacío).
export function completarPorMotor(motor, f) {
  const base = VALORES_POR_MOTOR[motor]
  if (!base) return {}
  const cambios = {}
  if (vacio(f.series) && base.series) cambios.series = base.series
  if (vacio(f.descanso) && base.descanso) cambios.descanso = base.descanso
  if ((motor === 'hipertrofia' || motor === 'triple' || motor === 'ninguna') && vacio(f.repsMin) && vacio(f.repsMax)) {
    cambios.repsMin = base.repsMin
    cambios.repsMax = base.repsMax
  }
  if (motor === 'hipertrofia' || motor === 'triple') {
    // El motor necesita un rango (máximo mayor que el mínimo): si lo que hay no sirve, se propone el de partida.
    const min = Number(f.repsMin)
    const max = Number(f.repsMax)
    if (!(min >= 1 && max > min) && !('repsMin' in cambios)) {
      cambios.repsMin = base.repsMin
      cambios.repsMax = base.repsMax
    }
  }
  if (motor === 'fuerza') {
    cambios.fuerzaEsquema = f.fuerzaEsquema || ESQUEMA_POR_DEFECTO
    cambios.fuerzaSemana = f.fuerzaSemana || String(SEMANA_INICIAL_POR_DEFECTO)
  }
  if (motor === 'halterofilia' && vacio(f.repsMin) && vacio(f.repsMax)) {
    cambios.repsMin = base.reps
    cambios.repsMax = base.reps
  }
  return cambios
}
