// =====================================================================
// src/lib/historialBloques.js — bloques de 4 semanas pasados y vigente, con las sesiones
// hechas y omitidas. Funciones puras.
//
// «Omitida» se calcula, no se guarda: un día de la rutina sin terminar en una semana que ya
// pasó completa. Los motores no avanzan ni penalizan por eso.
// Límite: se compara contra los días que la rutina tiene HOY.
// =====================================================================
import { sumarDiasISO } from './fechas.js'

export const SEMANAS_POR_BLOQUE = 4

export function lunesDe(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return sumarDiasISO(iso, -((new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7))
}

// Un día cuenta como sesión planificada si tiene ejercicios o cardio.
const diasPlanificados = (rutina) => [...(rutina?.routine_days ?? [])]
  .filter((d) => (d.routine_exercises?.length ?? 0) + (d.routine_cardio?.length ?? 0) > 0)
  .sort((a, b) => a.orden - b.orden)

// periodos: filas de routine_blocks con `routines` anidada. realizados: routine_day_completions.
// Devuelve los bloques del más reciente al más antiguo:
// [{ clave, rutina, desde, vigente, hechas, omitidas, semanas: [{ numero, inicio, estado, hechas, total, faltan: [nombre] }] }]
// estado: 'en_curso' | 'cerrada' | 'parcial' (la rutina no estuvo la semana entera: no cuenta omisiones)
export function historialDeBloques(periodos, realizados, hoy) {
  const hechos = new Set((realizados ?? []).map((r) => `${r.routine_day_id}|${r.semana_inicio}`))
  const semanaActual = lunesDe(hoy)
  const bloques = []
  for (const p of periodos ?? []) {
    const dias = diasPlanificados(p.routines)
    const fin = p.hasta ?? hoy
    const ultima = lunesDe(fin < hoy ? fin : hoy)
    for (let i = 0, inicio = p.desde; inicio <= ultima; i += 1, inicio = sumarDiasISO(inicio, 7)) {
      const domingo = sumarDiasISO(inicio, 6)
      const empezoTarde = i === 0 && p.abierto_el > p.desde
      const terminoAntes = p.hasta != null && p.hasta < domingo
      const estado = empezoTarde && inicio !== semanaActual ? 'parcial'
        : terminoAntes ? 'parcial'
          : inicio === semanaActual ? 'en_curso' : 'cerrada'
      const faltan = dias.filter((d) => !hechos.has(`${d.id}|${inicio}`))
      const semana = {
        numero: (i % SEMANAS_POR_BLOQUE) + 1, inicio, estado,
        total: dias.length, hechas: dias.length - faltan.length, faltan: faltan.map((d) => d.nombre),
      }
      if (i % SEMANAS_POR_BLOQUE === 0) {
        bloques.push({ clave: `${p.id}-${i}`, rutina: p.routines?.nombre ?? 'Rutina', desde: inicio, vigente: false, hechas: 0, omitidas: 0, semanas: [] })
      }
      const bloque = bloques[bloques.length - 1]
      bloque.semanas.push(semana)
      bloque.hechas += semana.hechas
      if (estado === 'cerrada') bloque.omitidas += faltan.length
      if (p.hasta == null && inicio === semanaActual) bloque.vigente = true
    }
  }
  return bloques.sort((a, b) => b.desde.localeCompare(a.desde))
}

const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export function textoSemana(s) {
  const base = `Semana ${s.numero} (${dm(s.inicio)}): ${s.hechas} de ${s.total} sesiones`
  if (s.faltan.length === 0 || s.estado === 'parcial') return `${base}${s.estado === 'parcial' ? ' · semana incompleta de la rutina' : ''}`
  return `${base} · ${s.estado === 'en_curso' ? 'pendientes' : 'omitidas'}: ${s.faltan.join(', ')}`
}
