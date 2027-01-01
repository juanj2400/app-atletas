// =====================================================================
// src/lib/rmFuerza.js — RM de sentadillas, banca y peso muerto al asignar una rutina. Puro.
// =====================================================================
import { kgDePorcentaje } from './porcentajeRm.js'

const PIDE_RM = [/^sentadilla (trasera|frontal)( \(| con pausa$| · con pausa$)/, /^press de banca( plano)?$/, /^peso muerto (convencional|sumo)$/]
const PCT_PESO_INICIAL = 75 // el mismo de «Fuerza base» (criterio propio)

export const pideRm = (nombre) => PIDE_RM.some((r) => r.test((nombre ?? '').toLowerCase()))

// Ejercicios de la rutina a los que se les puede escribir el RM, sin repetir.
export function ejerciciosConRm(rutina, nombres) {
  const ids = rutina.dias.flatMap((d) => d.ejercicios)
    .filter((x) => x.porcentaje_rm == null && pideRm(nombres.get(x.exercise_id)))
    .map((x) => x.exercise_id)
  return [...new Set(ids)].map((id) => ({ id, nombre: nombres.get(id) }))
}

// `rms`: { [exercise_id]: kg (número; null = vacío) }. Con motor de fuerza basta el RM; en los demás motores
// se pone además el peso inicial. Las filas de halterofilia (con %) no cambian.
export function aplicarRm(rutina, rms) {
  return {
    ...rutina,
    dias: rutina.dias.map((d) => ({
      ...d,
      ejercicios: d.ejercicios.map((x) => {
        const rm = rms[x.exercise_id]
        if (x.porcentaje_rm != null || !(rm >= 1 && rm <= 1000)) return x
        if (x.progresion_tipo === 'fuerza') return { ...x, rm_referencia_kg: rm, peso_inicial_kg: null }
        return { ...x, rm_referencia_kg: rm, peso_inicial_kg: kgDePorcentaje(rm, PCT_PESO_INICIAL), progresion_tipo: x.progresion_tipo === 'ninguna' ? 'hipertrofia' : x.progresion_tipo }
      }),
    })),
  }
}
