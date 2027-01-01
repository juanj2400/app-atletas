// Descanso entre series. Puro. El tiempo sale siempre del reloj (hora de fin), no de contar ticks:
// así no se atrasa si el teléfono duerme la pestaña.
export const PASO_MENOS_SEG = 15
export const PASO_MAS_SEG = 30
const CADUCA_MS = 10 * 60 * 1000 // un descanso terminado hace más de esto ya no se recupera

// Arranca si el ejercicio tiene descanso y la serie recién guardada no era la última.
export function nuevoDescanso({ filaId, segundos, serieGuardada, objetivo, ahora }) {
  const s = Number(segundos)
  if (!(s > 0) || serieGuardada >= objetivo) return null
  return { filaId, total: s, fin: ahora + s * 1000, siguiente: serieGuardada + 1 }
}

export const restanSeg = (d, ahora) => Math.max(0, Math.ceil((d.fin - ahora) / 1000))

// Sumar o quitar segundos. Si ya había terminado, sumar vuelve a contar desde ahora.
export function ajustarDescanso(d, delta, ahora) {
  const base = Math.max(d.fin, ahora)
  const fin = Math.max(ahora, base + delta * 1000)
  const restan = Math.ceil((fin - ahora) / 1000)
  return { ...d, fin, total: d.fin <= ahora ? restan : Math.max(restan, d.total + delta) }
}

export const descansoVigente = (d, ahora) =>
  Boolean(d) && Number.isFinite(d.fin) && Number.isFinite(d.total) && ahora - d.fin < CADUCA_MS
