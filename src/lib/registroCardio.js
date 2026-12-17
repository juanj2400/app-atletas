// =====================================================================
// src/lib/registroCardio.js — lo que el atleta confirmó del cardio (tabla `cardio_logs`, migración 65).
// El estado se deduce de los minutos: no se guarda aparte.
// =====================================================================
import { aNumero } from './numeros'

export function textoRegistro({ minutos_hechos: hechos, minutos_plan: plan }) {
  if (hechos === 0) return 'No lo hizo'
  if (hechos === plan) return `Completo: ${hechos} min`
  return `${hechos < plan ? 'Hizo menos' : 'Hizo más'}: ${hechos} de ${plan} min`
}

export function validarMinutos(texto) {
  const n = aNumero(texto)
  if (!Number.isInteger(n) || n < 1 || n > 600) return { error: 'Escribe los minutos (entero entre 1 y 600).' }
  return { minutos: n }
}
