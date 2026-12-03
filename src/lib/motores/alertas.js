// =====================================================================
// motores/alertas.js — avisos para el entrenador a partir de user_exercise_state.
// =====================================================================
export const UMBRAL_ESTANCAMIENTO = 2
export const UMBRAL_FALLOS = 3

export function alertasEntrenador(estados) {
  const alertas = []
  for (const e of estados ?? []) {
    const base = { user_id: e.user_id, exercise_id: e.exercise_id, con_pausa: e.con_pausa }
    if (e.sesiones_estancadas >= UMBRAL_ESTANCAMIENTO) {
      alertas.push({ ...base, tipo: 'estancamiento', texto: `${e.sesiones_estancadas} sesiones seguidas sin avanzar.` })
    }
    if (e.fallos_recientes >= UMBRAL_FALLOS) {
      alertas.push({ ...base, tipo: 'fallos_tecnicos', texto: `${e.fallos_recientes} fallos técnicos en las dos últimas sesiones.` })
    }
  }
  return alertas
}
