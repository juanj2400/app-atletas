// Informe de 4 semanas (lunes a domingo). Funciones puras: reciben datos ya cargados.
import { estimar1RM } from './motores/comun.js'
import { fechaLocalISO, inicioSemanaISO } from './fechas.js'

export const DIAS_INFORME = 28
export const SESIONES_PARA_ESTANCADO = 3 // criterio propio
export const SUBE = 1.005
export const BAJA = 0.975

export function sumarDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number)
  return fechaLocalISO(new Date(a, m - 1, d + n))
}

// atras = 0: las últimas 4 semanas completas. `previo` es el inicio del periodo anterior.
export function periodoInforme(atras = 0, hoy = new Date()) {
  const fin = sumarDias(inicioSemanaISO(hoy), -1 - atras * DIAS_INFORME)
  const inicio = sumarDias(fin, 1 - DIAS_INFORME)
  return { inicio, fin, previo: sumarDias(inicio, -DIAS_INFORME) }
}

// Compara el mejor 1RM estimado de cada ejercicio con el del periodo anterior.
export function fuerzaPorEjercicio(series, { inicio, fin, previo }) {
  const mapa = new Map()
  for (const s of series) {
    if (s.tiempo_seg != null || s.en_descarga || s.excluir_de_records) continue
    const fecha = fechaLocalISO(new Date(s.realizado_en))
    const valor = estimar1RM(Number(s.peso_kg), Number(s.repeticiones))
    if (valor == null || fecha < previo || fecha > fin) continue
    const e = mapa.get(s.exercise_id) ?? { nombre: s.exercises?.nombre ?? 'Ejercicio', antes: 0, ahora: 0, dias: new Set() }
    if (fecha < inicio) e.antes = Math.max(e.antes, valor)
    else { e.ahora = Math.max(e.ahora, valor); e.dias.add(fecha) }
    mapa.set(s.exercise_id, e)
  }
  return [...mapa.values()].filter((e) => e.ahora > 0).map(({ nombre, antes, ahora, dias }) => {
    let estado = 'Sin comparación'
    if (antes > 0) {
      if (ahora > antes * SUBE) estado = 'Mejoró'
      else if (ahora < antes * BAJA) estado = 'Bajó'
      else estado = dias.size >= SESIONES_PARA_ESTANCADO ? 'Estancado' : 'Igual'
    }
    return { nombre, antes, ahora, estado }
  }).sort((a, b) => a.nombre.localeCompare(b.nombre))
}

// Los días o datos sin anotar no se inventan: los promedios salen solo de lo registrado.
export function bienestar(checkIns) {
  const horas = checkIns.filter((c) => c.horas_sueno != null).map((c) => Number(c.horas_sueno))
  const rec = checkIns.filter((c) => c.se_siente_recuperado != null)
  const animo = { bien: 0, regular: 0, mal: 0 }
  for (const c of checkIns) if (c.estado_animo in animo) animo[c.estado_animo]++
  return {
    registros: checkIns.length,
    sueno: horas.length ? Math.round((horas.reduce((a, b) => a + b, 0) / horas.length) * 10) / 10 : null,
    recuperadoPct: rec.length ? Math.round((rec.filter((c) => c.se_siente_recuperado).length / rec.length) * 100) : null,
    animo,
  }
}

// Promedio de peso de la primera y la última semana del periodo (suaviza la oscilación diaria).
export function cambioPeso(checkIns, { inicio, fin }) {
  const media = (desde, hasta) => {
    const v = checkIns.filter((c) => c.peso_corporal_kg != null && c.fecha >= desde && c.fecha <= hasta).map((c) => Number(c.peso_corporal_kg))
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  const de = media(inicio, sumarDias(inicio, 6))
  const a = media(sumarDias(fin, -6), fin)
  return de == null || a == null ? null : { de: Math.round(de * 10) / 10, a: Math.round(a * 10) / 10 }
}

export function calorias(checkIns) {
  const r = checkIns.filter((c) => c.cumplimiento_calorias)
  const n = (v) => r.filter((c) => c.cumplimiento_calorias === v).length
  return { respondidos: r.length, cumplio: n('cumplio'), menos: n('menos'), mas: n('mas') }
}

// Tres frases con reglas fijas (umbrales: criterio propio).
export function conclusiones({ dias, planificados, fuerza, cal }) {
  const cuantos = (estado) => fuerza.filter((f) => f.estado === estado).map((f) => f.nombre)
  const mejor = cuantos('Mejoró')
  const frenado = [...cuantos('Estancado'), ...cuantos('Bajó')]
  const revisar = planificados && dias < planificados * 0.75 ? 'la asistencia: hizo menos del 75 % de los días.'
    : cal.respondidos && cal.cumplio < cal.respondidos * 0.7 ? 'la alimentación: cumplió menos del 70 % de los días respondidos.'
    : frenado.length ? 'los ejercicios frenados: series, repeticiones o descarga.'
    : 'nada urgente con los datos registrados.'
  return [
    mejor.length ? `Va bien: mejoró en ${mejor.slice(0, 3).join(', ')}.` : 'Aún no hay mejoras de fuerza comparables.',
    frenado.length ? `Frenado: ${frenado.slice(0, 3).join(', ')}.` : 'Ningún ejercicio frenado.',
    `Revisar ${revisar}`,
  ]
}
