// =====================================================================
// motores/frecuenciaFuerza.js — un mismo ejercicio de fuerza en VARIOS días de la rutina.
// Funciones puras. El sistema lo detecta solo: cuenta en cuántos días de la rutina está el ejercicio
// con el motor de fuerza y reparte un papel a cada día, en el orden de los días:
//   1 día  -> «único»: el plan de la semana tal cual.
//   2 días -> pesado, ligero.
//   3 días -> pesado, ligero, medio.
//   4 días -> pesado, ligero, medio, ligero (y «ligero» para los siguientes).
// El día PESADO manda: es el único que sube o mantiene el Training Max (los otros días lo usan, sin
// sumar). Así el TM no se triplica y no se separa entre días.
// Los papeles y los descuentos (AJUSTE_POR_ROL) son CRITERIO PROPIO de partida: ajústalos aquí.
// Lo de la descarga no se ajusta: en la semana 4 todos los días hacen lo mismo.
// =====================================================================

export const ROLES = ['unico', 'pesado', 'medio', 'ligero']

// Puntos de porcentaje (sobre el % del plan de la semana) y series que se restan.
export const AJUSTE_POR_ROL = {
  unico: { pct: 0, series: 0 },
  pesado: { pct: 0, series: 0 },
  medio: { pct: -5, series: 0 },
  ligero: { pct: -15, series: -1 },
}

const SECUENCIA = ['pesado', 'ligero', 'medio', 'ligero']

// Papel de cada día para un ejercicio que está en `n` días (del primero al último).
export function rolesParaFrecuencia(n) {
  if (!(n > 1)) return ['unico']
  return Array.from({ length: n }, (_, i) => SECUENCIA[i] ?? 'ligero')
}

const opcionDe = (fila) => fila?.opcion ?? 'A'

// filas: filas de fuerza de UNA rutina, cada una con { id, exercise_id, opcion, orden, diaOrden } (diaOrden = orden del día).
// Devuelve Map(id de la fila -> { rol, posicion, total, autoridadId, hermanas }) con `posicion` desde 1.
// Se agrupa por ejercicio y opción (A/B): la opción B es otra versión del mismo día, no otro día.
export function frecuenciaFuerzaPorFila(filas) {
  const grupos = new Map()
  for (const f of filas ?? []) {
    const clave = `${f.exercise_id}|${opcionDe(f)}`
    if (!grupos.has(clave)) grupos.set(clave, [])
    grupos.get(clave).push(f)
  }
  const salida = new Map()
  for (const lista of grupos.values()) {
    const ordenadas = [...lista].sort((a, b) => (a.diaOrden ?? 0) - (b.diaOrden ?? 0) || (a.orden ?? 0) - (b.orden ?? 0) || String(a.id).localeCompare(String(b.id)))
    const roles = rolesParaFrecuencia(ordenadas.length)
    ordenadas.forEach((f, i) => {
      salida.set(f.id, { rol: roles[i], posicion: i + 1, total: ordenadas.length, autoridadId: ordenadas[0].id, hermanas: ordenadas })
    })
  }
  return salida
}

// Filas de fuerza de una rutina (con routine_days -> routine_exercises) listas para frecuenciaFuerzaPorFila.
export const filasFuerzaDeRutina = (rutina) => (rutina?.routine_days ?? []).flatMap((d) =>
  (d.routine_exercises ?? []).filter((f) => f.progresion_tipo === 'fuerza').map((f) => ({ ...f, diaOrden: d.orden })))

export const ajusteDeRol = (rol) => AJUSTE_POR_ROL[rol] ?? AJUSTE_POR_ROL.unico

const TEXTO_ROL = { pesado: 'pesado', medio: 'medio', ligero: 'ligero' }

// «Día pesado (1 de 3)» / null si el ejercicio solo está en un día
export function textoRolFuerza(frecuencia) {
  if (!frecuencia || frecuencia.total < 2) return null
  return `Día ${TEXTO_ROL[frecuencia.rol]} (${frecuencia.posicion} de ${frecuencia.total})`
}

// Qué significa el papel, en una frase para el entrenador y el atleta.
export function explicarRolFuerza(frecuencia) {
  if (!frecuencia || frecuencia.total < 2) return null
  const { rol } = frecuencia
  if (rol === 'pesado') return 'Es el día pesado: sigue el plan completo de la semana y es el que hace subir tu Training Max.'
  const aj = AJUSTE_POR_ROL[rol]
  const partes = [`${Math.abs(aj.pct)} puntos menos de porcentaje`]
  if (aj.series !== 0) partes.push(`${Math.abs(aj.series)} ${Math.abs(aj.series) === 1 ? 'serie' : 'series'} menos`)
  return `Es un día ${TEXTO_ROL[rol]}: ${partes.join(' y ')} que el día pesado (no cuenta para subir el Training Max).`
}
