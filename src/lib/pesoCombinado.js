// =====================================================================
// src/lib/pesoCombinado.js — une el peso OFICIAL (metrics, lo mide el entrenador) con el peso
// que el atleta DECLARA en su check-in diario (daily_check_ins), solo para MOSTRAR.
//
// Por qué se combina aquí y no en la base de datos: AGENTS.md (invariante 2) prohíbe copiar
// el peso del check-in a `metrics`, y `metrics` solo la escribe el admin. Así el atleta no
// puede crear, editar ni borrar mediciones oficiales; el dato declarado sigue siendo suyo y
// aparte, y aquí solo se suma a la vista (tendencia, oscilación y "peso actual").
//
// Regla: por cada día, si hay medición oficial CON peso, manda esa en los cálculos; el peso del
// check-in de ese día va aparte en `peso_atleta_kg`, solo para dibujarlo. Fechas: "YYYY-MM-DD" locales, se comparan como texto.
// =====================================================================

// mediciones: filas de metrics (cualquier orden). checkIns: filas { fecha, peso_corporal_kg }.
// Devuelve una lista NUEVA (no muta nada), de la fecha más reciente a la más antigua, con
// `origen`: 'oficial' (metrics) o 'checkin' (declarado). Las filas de metrics sin peso se
// conservan (cintura y calorías las siguen usando); las de check-in solo traen peso.
export function combinarPesos(mediciones, checkIns) {
  const delAtleta = new Map((checkIns ?? []).map((c) => [c.fecha, c]))
  const oficiales = (mediciones ?? []).map((m) => {
    const fila = { ...m, origen: 'oficial' }
    const declarado = delAtleta.get(m.fecha)
    if (m.peso_corporal_kg != null && declarado?.peso_corporal_kg != null) {
      fila.peso_atleta_kg = declarado.peso_corporal_kg
      if (declarado.peso_corregido_en) fila.atleta_corregido = true
    }
    return fila
  })
  const diasConPesoOficial = new Set(
    oficiales.filter((m) => m.peso_corporal_kg !== null && m.peso_corporal_kg !== undefined).map((m) => m.fecha)
  )
  const declarados = (checkIns ?? [])
    .filter((c) => c.peso_corporal_kg !== null && c.peso_corporal_kg !== undefined)
    .filter((c) => !diasConPesoOficial.has(c.fecha))
    .map((c) => ({
      id: `checkin-${c.fecha}`,
      fecha: c.fecha,
      peso_corporal_kg: c.peso_corporal_kg,
      perimetro_cintura_cm: null,
      calorias_consumidas: null,
      estado_calorico: null,
      notas: null,
      origen: 'checkin',
      ...(c.peso_corregido_en ? { corregido: true } : {}),
    }))
  // Orden estable: fecha descendente; en empate, primero la oficial.
  return [...oficiales, ...declarados].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
}

// Una sola fila por fecha para dibujar: { fecha, peso, origen, pesoAtleta, kcal }, de antigua a reciente.
// `lista` es la salida de combinarPesos (puede traer dos filas del mismo día: una oficial solo
// con calorías y el check-in con el peso).
export function filasDePeso(lista) {
  const dias = new Map()
  for (const m of lista ?? []) {
    const dia = dias.get(m.fecha) ?? { fecha: m.fecha, peso: null, origen: null, corregido: false, pesoAtleta: null, atletaCorregido: false, kcal: null }
    if (m.peso_corporal_kg != null) {
      dia.peso = Number(m.peso_corporal_kg)
      dia.origen = m.origen ?? 'oficial'
      dia.corregido = Boolean(m.corregido)
    }
    if (m.peso_atleta_kg != null) {
      dia.pesoAtleta = Number(m.peso_atleta_kg)
      dia.atletaCorregido = Boolean(m.atleta_corregido)
    }
    if (m.calorias_consumidas != null) dia.kcal = m.calorias_consumidas
    dias.set(m.fecha, dia)
  }
  return [...dias.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export const AUTOR_CORREGIDO = 'Atleta, corregido por el entrenador'
export const autorDePeso = (origen, corregido = false) => {
  if (origen !== 'checkin') return 'Entrenador'
  return corregido ? AUTOR_CORREGIDO : 'Atleta'
}
