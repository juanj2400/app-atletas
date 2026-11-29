// =====================================================================
// src/lib/eleccionesComidas.js — qué opción de cada comida eligió el atleta (funciones PURAS).
//
// Cada elección es una FILA de `meal_choices` (migración 32): { id, fecha, comida, opcion,
// elegido_en }. Cambiar de opción es una fila nueva; la vigente de cada comida y día es la más
// reciente (`elegido_en`). Las elecciones hechas sin internet viven en la cola (tipo 'comida') y
// se suman encima con `pendiente: true`, igual que el resto de registros del atleta.
// La comida se identifica por su NOMBRE (set_meal_plan recrea las comidas en cada guardado).
// =====================================================================

// "Desayuno" = " desayuno " (se compara sin mayúsculas ni espacios sobrantes).
export const claveComida = (nombre) => String(nombre ?? '').trim().toLowerCase()

const ms = (iso) => Date.parse(iso)

// Filas del servidor + elecciones pendientes en la cola. Lo que ya subió (mismo id) no se repite.
export function unirEleccionesPendientes(filas, cola) {
  const pendientes = cola
    .filter((i) => i.estado === 'pendiente' && i.tipo === 'comida')
    .map((i) => ({ ...i.payload, pendiente: true }))
    .filter((p) => !filas.some((f) => f.id === p.id))
  return [...filas, ...pendientes]
}

// Elección vigente de cada comida en `fecha`: { [claveComida]: { comida, opcion, pendiente } }.
// A igual hora gana la última de la lista (el orden de llegada). No muta lo que recibe.
export function eleccionesVigentes(filas, fecha) {
  const vigentes = {}
  const marcas = {}
  for (const f of filas) {
    if (f.fecha !== fecha) continue
    const clave = claveComida(f.comida)
    const marca = ms(f.elegido_en)
    if (!(clave in vigentes) || marca >= marcas[clave]) {
      vigentes[clave] = { comida: f.comida, opcion: Number(f.opcion), pendiente: Boolean(f.pendiente) }
      marcas[clave] = marca
    }
  }
  return vigentes
}

// Para el entrenador: la última elección de cada comida por día, de los días más recientes a los más
// antiguos: [{ fecha, items: [{ comida, opcion }] }]. Los items quedan en orden alfabético por comida.
export function eleccionesPorDia(filas) {
  const dias = new Map()
  for (const f of filas) {
    if (!dias.has(f.fecha)) dias.set(f.fecha, [])
    dias.get(f.fecha).push(f)
  }
  return [...dias.keys()].sort().reverse().map((fecha) => {
    const vigentes = eleccionesVigentes(dias.get(fecha), fecha)
    return { fecha, items: Object.values(vigentes).map(({ comida, opcion }) => ({ comida, opcion })).sort((a, b) => a.comida.localeCompare(b.comida, 'es')) }
  })
}
