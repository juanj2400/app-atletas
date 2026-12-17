// Motor «series → repeticiones → peso». Puro, sin RPE ni RIR.
// Cumples la meta: +1 serie; en el máximo de series, +1 rep; en ambos máximos, sube peso y reinicia.
// Máximo un avance por semana. 2 sesiones seguidas bajo la meta: retrocede un escalón.
// Una sesión con menos series que la meta no cambia nada (igual que los demás motores).
import { rebajarCarga, redondearACarga, seriesValidas, sesionValida } from './comun.js'

export const FALLOS_PARA_RETROCEDER = 2

// Con tope de peso (pesoMaxKg, casa) nunca propone más: ya en el tope, suma repeticiones.
// p: { seriesMin, seriesMax, repsMin, repsMax, incrementoKg, pesoMaxKg }; sesion.semana = lunes ISO
export function progresarTriple(estado, p, sesion) {
  const series = estado.series ?? p.seriesMin
  const reps = estado.reps ?? p.repsMin
  if (!sesionValida(sesion, series)) return estado
  const hechas = seriesValidas(sesion)
    .map((s) => ({ peso: Number(s.peso_kg), reps: Number(s.repeticiones) }))
    .sort((a, b) => b.peso - a.peso || b.reps - a.reps)
    .slice(0, series)
  const tope = p.pesoMaxKg > 0 ? Number(p.pesoMaxKg) : Infinity
  const peso = Math.min(hechas[0].peso, tope)
  const base = { ...estado, series, reps, peso }

  if (hechas.every((s) => s.peso === hechas[0].peso && s.reps >= reps)) {
    const ok = { ...base, fallos: 0 }
    if (estado.semanaAvance === sesion.semana) return ok
    const avance = { ...ok, semanaAvance: sesion.semana }
    if (series < p.seriesMax) return { ...avance, series: series + 1, decision: 'serie' }
    if (reps < p.repsMax) return { ...avance, reps: reps + 1, decision: 'rep' }
    if (peso >= tope) return { ...avance, reps: reps + 1, decision: 'tope' }
    return { ...avance, series: p.seriesMin, reps: p.repsMin, peso: Math.min(redondearACarga(peso + p.incrementoKg, p.incrementoKg), tope), decision: 'peso' }
  }

  const fallos = (estado.fallos ?? 0) + 1
  if (fallos < FALLOS_PARA_RETROCEDER) return { ...base, fallos, decision: 'repetir' }
  const atras = { ...base, fallos: 0, decision: 'retroceso' }
  if (reps > p.repsMin) return { ...atras, reps: reps - 1 }
  if (series > p.seriesMin) return { ...atras, series: series - 1 }
  return { ...atras, peso: rebajarCarga(peso, 10, p.incrementoKg) }
}
