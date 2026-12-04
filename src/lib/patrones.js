// =====================================================================
// src/lib/patrones.js — patrón de movimiento de un ejercicio y equilibrio de la semana.
// Funciones puras. La biblioteca no guarda el patrón: se deduce del NOMBRE (criterio propio).
// Los aislados no se clasifican.
// =====================================================================
const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// El orden importa: gana la primera regla que coincide.
const REGLAS = [
  ['zancada', /(zancada|bulgara|step-up|subida al cajon|desplante)/],
  ['traccion_vertical', /(dominada|jalon|pull.?up|chin.?up)/],
  ['traccion_horizontal', /(^remo(?!.*menton)|\bremo (con|en|invertido|pendlay|t-bar|yates|seal))/],
  ['empuje_vertical', /(press militar|press de hombro|push press|press arnold|empuje de potencia|press z\b|press detras de la nuca)/],
  ['empuje_horizontal', /(press de banca|press banca|press inclinado|press declinado|press de pecho|press cerrado|^flexiones|^fondos|press de suelo|press en suelo|press spoto|press larsen)/],
  ['empuje_cadera', /(hip thrust|puente de gluteo)/],
  ['bisagra', /(peso muerto|despegue|buenos dias|swing|hiperextension|rack pull)/],
  ['sentadilla', /(sentadilla|squat|prensa de piernas|prensa inclinada|prensa con pies)/],
]

export function patronDe(ejercicio) {
  if (!ejercicio || ejercicio.tipo_ejercicio === 'aislado') return null
  const nombre = sinTildes(ejercicio.nombre)
  return REGLAS.find(([, regla]) => regla.test(nombre))?.[0] ?? null
}

// Cuánto resta repetir patrón al puntuar candidatos (frente a +3 de un ejercicio básico).
export const PENALIZA_MISMO_DIA = 3
export const PENALIZA_POR_SEMANA = 0.5
// Compuestos sin patrón reconocido (pullover, JM press...): sin esto ganarían solo por no repetir nada.
export const PENALIZA_SIN_PATRON = 2

export const nuevaCuenta = () => ({ dia: new Set(), semana: new Map() })

export function anotarPatron(cuenta, ejercicio) {
  const patron = patronDe(ejercicio)
  if (!patron) return
  cuenta.dia.add(patron)
  cuenta.semana.set(patron, (cuenta.semana.get(patron) ?? 0) + 1)
}

export function penalizacionPatron(cuenta, ejercicio) {
  if (!cuenta || ejercicio.tipo_ejercicio === 'aislado') return 0
  const patron = patronDe(ejercicio)
  if (!patron) return PENALIZA_SIN_PATRON
  return (cuenta.dia.has(patron) ? PENALIZA_MISMO_DIA : 0) + PENALIZA_POR_SEMANA * (cuenta.semana.get(patron) ?? 0)
}

export const EXCESO_EMPUJE = 1.3

// filas: [{ series, exercise_id }] de la opción A de toda la semana.
export function avisosDePatrones(filas, biblioteca) {
  const porId = new Map(biblioteca.map((e) => [e.id, e]))
  const series = {}
  for (const f of filas) {
    const patron = patronDe(porId.get(f.exercise_id))
    if (patron) series[patron] = (series[patron] ?? 0) + f.series
  }
  const de = (...p) => p.reduce((t, k) => t + (series[k] ?? 0), 0)
  const empuje = de('empuje_horizontal', 'empuje_vertical')
  const traccion = de('traccion_horizontal', 'traccion_vertical')
  const avisos = []
  if (empuje > traccion * EXCESO_EMPUJE) avisos.push(`Hay más empuje (${empuje} series) que tracción (${traccion}) en los compuestos: considera añadir un remo o un jalón.`)
  const rodilla = de('sentadilla', 'zancada')
  const cadera = de('bisagra', 'empuje_cadera')
  if (rodilla > 0 && cadera === 0) avisos.push('La semana no tiene ningún compuesto de bisagra de cadera (peso muerto, hip thrust...).')
  if (cadera > 0 && rodilla === 0) avisos.push('La semana no tiene ningún compuesto de sentadilla o zancada.')
  return avisos
}
