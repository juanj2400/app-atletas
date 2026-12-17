// =====================================================================
// src/lib/intervalos.js — cardio por intervalos: fuerte + suave, repetido en rondas. Funciones puras.
// =====================================================================
export const tieneIntervalos = (c) => c?.intervalo_rondas != null

export const segundosTotales = (c) => (c.intervalo_trabajo_seg + c.intervalo_suave_seg) * c.intervalo_rondas

export const textoSegundos = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export const resumenIntervalos = (c) =>
  `${c.intervalo_rondas} × (${textoSegundos(c.intervalo_trabajo_seg)} fuerte / ${textoSegundos(c.intervalo_suave_seg)} suave)`

// En qué punto va el cronómetro tras `transcurrido` segundos.
export function faseEn(c, transcurrido) {
  if (transcurrido >= segundosTotales(c)) return { terminado: true }
  const ciclo = c.intervalo_trabajo_seg + c.intervalo_suave_seg
  const dentro = transcurrido % ciclo
  const fuerte = dentro < c.intervalo_trabajo_seg
  return {
    terminado: false,
    ronda: Math.floor(transcurrido / ciclo) + 1,
    fuerte,
    restan: (fuerte ? c.intervalo_trabajo_seg : ciclo) - dentro,
  }
}
