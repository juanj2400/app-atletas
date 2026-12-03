// =====================================================================
// motores/halterofilia.js — porcentajes sobre el 1RM y semáforo técnico.
//   Sesión: 3 o más fallos, o fallos en carga alta dos sesiones seguidas -> la siguiente baja 5 %.
//   Bloque: sin ningún fallo -> el 1RM de referencia sube 2,5 kg; con fallos -> se mantiene.
// "Carga alta" (desde 85 %) es criterio propio: la especificación no la define.
// =====================================================================
import { redondearACarga, rebajarCarga, seriesValidas, sesionValida } from './comun.js'

export const PCT_CARGA_ALTA = 85
export const FALLOS_PARA_BAJAR = 3
export const REBAJA_PCT = 5
export const SUBIDA_1RM_KG = 2.5

const contarFallos = (sesion) => seriesValidas(sesion).reduce((t, s) => t + (Number(s.fallos) || 0), 0)

// Peso de la siguiente sesión: % del 1RM y, si quedó pendiente, la rebaja (una sola vez).
export function prescribirHalterofilia(estado, porcentaje, incrementoKg) {
  if (estado.estimado_1rm_kg == null) return null
  const peso = redondearACarga((Number(estado.estimado_1rm_kg) * porcentaje) / 100, incrementoKg)
  const ajuste = Number(estado.ajuste_siguiente_pct) || 0
  return ajuste < 0 ? rebajarCarga(peso, -ajuste, incrementoKg) : peso
}

// prescripcion: { series, porcentaje }
export function progresarSesionHalterofilia(estado, prescripcion, sesion) {
  if (!sesionValida(sesion, prescripcion.series)) return { estado, decision: 'sin_cambio' }
  const fallos = contarFallos(sesion)
  const altos = fallos > 0 && prescripcion.porcentaje >= PCT_CARGA_ALTA
  const bajar = fallos >= FALLOS_PARA_BAJAR || (altos && estado.fallos_altos_previos === true)
  return {
    estado: {
      ...estado,
      sesiones_aplicadas: (estado.sesiones_aplicadas ?? 0) + 1,
      fallos_ultima_sesion: fallos,
      fallos_recientes: fallos + (estado.fallos_ultima_sesion ?? 0), // las dos últimas sesiones
      fallos_altos_previos: bajar ? false : altos,
      ajuste_siguiente_pct: bajar ? -REBAJA_PCT : 0,
    },
    decision: bajar ? 'bajar_carga' : fallos > 0 ? 'consolidar' : 'limpia',
  }
}

// sesiones: todas las planificadas del bloque para el ejercicio, cada una con { estado, series, seriesPrescritas }.
export function cerrarBloqueHalterofilia(estado, sesiones) {
  const lista = sesiones ?? []
  const completas = lista.filter((s) => sesionValida(s, s.seriesPrescritas))
  if (completas.length === 0 || completas.length < lista.length || estado.estimado_1rm_kg == null) {
    return { estado, decision: 'sin_cambio' }
  }
  if (completas.some((s) => contarFallos(s) > 0)) return { estado, decision: 'mantener' }
  return {
    estado: { ...estado, estimado_1rm_kg: Number(estado.estimado_1rm_kg) + SUBIDA_1RM_KG },
    decision: 'subir_1rm',
  }
}
