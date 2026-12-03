// =====================================================================
// motores/servicio.js — punto de entrada de la progresión V2.
// FASE 1: todavía ninguna pantalla lo usa; la app sigue con lib/progresion.js.
// =====================================================================
import { progresarHipertrofia } from './hipertrofia.js'
import { progresarSesionHalterofilia } from './halterofilia.js'

export const MOTORES = ['HYPERTROPHY', 'STRENGTH', 'WEIGHTLIFTING']

// Aplica UNA sesión. En STRENGTH el Training Max solo cambia al cerrar el ciclo (cerrarCicloFuerza).
export function aplicarSesion(motor, estado, prescripcion, sesion) {
  if (motor === 'HYPERTROPHY') return progresarHipertrofia(estado, prescripcion, sesion)
  if (motor === 'WEIGHTLIFTING') return progresarSesionHalterofilia(estado, prescripcion, sesion)
  if (motor === 'STRENGTH') return { estado, decision: 'esperar_cierre_ciclo' }
  throw new Error(`Motor de progresión desconocido: ${motor}`)
}
