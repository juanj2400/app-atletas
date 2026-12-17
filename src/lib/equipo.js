// =====================================================================
// src/lib/equipo.js — inventario de equipo por lugar (migración 53). Funciones puras.
//
// La biblioteca solo guarda el implemento de cada ejercicio. Lo demás que hace falta por
// seguridad (rack, banco, barra de dominadas, máquina Smith) se deduce del NOMBRE: es un
// criterio conservador propio, junto aquí para poder ajustarlo.
// =====================================================================
export const UBICACIONES = [
  { valor: 'gimnasio', etiqueta: 'Gimnasio', opcion: 'A' },
  { valor: 'casa', etiqueta: 'Casa', opcion: 'B' },
]

export const EQUIPOS = [
  { valor: 'barra', etiqueta: 'Barra y discos', conPeso: true, ayudaPeso: 'kg totales' },
  { valor: 'rack', etiqueta: 'Rack o soportes' },
  { valor: 'banco', etiqueta: 'Banco' },
  { valor: 'mancuernas', etiqueta: 'Mancuernas', conPeso: true, ayudaPeso: 'kg por mancuerna' },
  { valor: 'dominadas', etiqueta: 'Barra de dominadas o paralelas' },
  { valor: 'polea', etiqueta: 'Polea' },
  { valor: 'maquina', etiqueta: 'Máquinas' },
  { valor: 'disco', etiqueta: 'Discos sueltos', conPeso: true, ayudaPeso: 'kg del mayor' },
  { valor: 'otro', etiqueta: 'Kettlebell o bandas', conPeso: true, ayudaPeso: 'kg máximos' },
  { valor: 'peso_corporal', etiqueta: 'Peso corporal' },
]

export const PESO_MAX_KG = 1000

const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const NECESITA_RACK = /(sentadilla|press de banca|press banca|press inclinado|press declinado|press cerrado|buenos dias|zancada|bulgara|step-up|subida al cajon|desde pines|desde soportes|rack pull|rack jerk|detras de la nuca)/
const NECESITA_BANCO = /(press de banca|press banca|press inclinado|press declinado|press cerrado|press frances|rompecraneos|(press|curl|aperturas|elevaciones|abdominales).*(inclinad|declinad|sentad)|aperturas con|pullover con|pies elevados|banco|hip thrust|bulgara|scott|predicador)/
const NECESITA_DOMINADAS = /(dominada|fondos en paralelas|fondos con lastre|^fondos$|remo invertido|muscle.?up|colgad[oa] en barra|elevacion de (piernas|rodillas) colgado|toes to bar)/

// Equipo que exige un ejercicio, además de su implemento.
export function requisitosDe(ejercicio) {
  const nombre = sinTildes(ejercicio?.nombre)
  const implemento = ejercicio?.implemento
  const requisitos = []
  if (implemento === 'barra' && nombre.includes('smith')) requisitos.push('maquina')
  else if (implemento === 'barra' && NECESITA_RACK.test(nombre)) requisitos.push('rack')
  // «sentado» solo pide banco con peso libre: en máquina o polea el asiento ya viene
  const libre = implemento === 'barra' || implemento === 'mancuernas' || implemento == null
  if (nombre.includes('banco romano') || nombre.startsWith('hiperextension')) requisitos.push('maquina')
  else if (implemento !== 'maquina' && NECESITA_BANCO.test(libre ? nombre : nombre.replace(/sentad/g, ''))) requisitos.push('banco') // la máquina trae su apoyo
  if (NECESITA_DOMINADAS.test(nombre)) requisitos.push('dominadas')
  if (nombre.includes('goblet')) requisitos.push('carga')
  return requisitos
}

// «carga» = cualquier peso que se pueda sostener en las manos.
const tiene = (inventario, requisito) => (requisito === 'carga'
  ? ['mancuernas', 'otro', 'disco'].some((e) => inventario.has(e))
  : inventario.has(requisito))

// filas de athlete_equipment de UN lugar -> Map(equipo -> peso_max_kg | null), o null si no hay inventario.
export function inventarioDe(filas, ubicacion) {
  const propias = (filas ?? []).filter((f) => f.ubicacion === ubicacion)
  if (propias.length === 0) return null
  return new Map(propias.map((f) => [f.equipo, f.peso_max_kg == null ? null : Number(f.peso_max_kg)]))
}

// ¿Está todo lo que el ejercicio exige? (el implemento se filtra aparte). Sin inventario no se restringe.
export const cumpleRequisitos = (ejercicio, inventario) =>
  !inventario || requisitosDe(ejercicio).every((r) => tiene(inventario, r))

// Tope de kg del implemento del ejercicio en ese lugar (null = sin tope declarado).
export const pesoMaximoDe = (ejercicio, inventario) => inventario?.get(ejercicio?.implemento) ?? null

// Tope que debe respetar el motor en una fila de la rutina: hipertrofia y series→reps→peso, en la opción B (casa).
// filasEquipo: athlete_equipment del atleta. Mancuernas: kg por mancuerna, igual que se anota la serie.
export function topeEnCasa(fila, implemento, filasEquipo) {
  if (!['hipertrofia', 'triple'].includes(fila?.progresion_tipo) || fila.opcion !== 'B') return null
  return pesoMaximoDe({ implemento }, inventarioDe(filasEquipo, 'casa'))
}

export const PATRON_UNILATERAL = /(unilateral|a una pierna|a un brazo|a una mano|una pierna|zancada|bulgara|step-up|pistol|concentrado)/
export const esUnilateral = (ejercicio) => PATRON_UNILATERAL.test(sinTildes(ejercicio?.nombre))
