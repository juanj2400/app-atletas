// =====================================================================
// src/lib/reemplazos.js — reemplazo puntual de alimentos por el ATLETA (migración 41). Funciones PURAS.
//
// El menú del atleta tiene UNA opción por comida (la que arma el entrenador). Desde su vista, el
// atleta puede cambiar un alimento por otro de la misma categoría, o pasarlo de crudo a cocido, y
// elegir si vale solo para un día o de hoy en adelante. La cantidad del alimento nuevo se calcula
// aquí para que aporte lo mismo que el original (kcal o macro dominante).
//
// Cada cambio es una FILA de `meal_swaps` (solo inserción; la vigente es la más reciente que cubre
// el día). El alimento original se identifica por el NOMBRE de la comida y el NOMBRE del alimento
// en el menú (`set_meal_plan` recrea las filas en cada guardado, así que no hay un id estable).
// «Volver al original» = fila con `food_id` null.
// =====================================================================
import { macroAsignado } from './dieta'
import { macroDominante } from './alimentos'

export const MAX_GRAMOS = 10000 // mismo tope que la base de datos (meal_swaps.cantidad_g)

// Alcance elegido por el atleta (se guarda en las fechas, no como columna).
export const ALCANCES = [
  { valor: 'dia', etiqueta: 'Solo hoy' },
  { valor: 'adelante', etiqueta: 'De hoy en adelante' },
]

const MACROS = ['calorias', 'proteina', 'carbohidratos', 'grasas']
export const ETIQUETA_CRITERIO = { calorias: 'calorías', proteina: 'proteína', carbohidratos: 'carbohidratos', grasas: 'grasas' }

// «Desayuno» = «  desayuno » (se compara sin mayúsculas ni espacios sobrantes).
export const claveTexto = (texto) => String(texto ?? '').trim().toLowerCase()
export const claveAlimentoMenu = (comida, alimento) => `${claveTexto(comida)}|${claveTexto(alimento)}`

// Fila de `foods` (macros por 100 g con nombres de la base) -> { calorias, proteina, carbohidratos, grasas }.
const por100 = (f) => ({
  calorias: Number(f.calorias), proteina: Number(f.proteina_g),
  carbohidratos: Number(f.carbohidratos_g), grasas: Number(f.grasas_g),
})

// Macro que ordena el reemplazo: el dominante del alimento original (como en el resto de la app).
// Devuelve 'calorias' si el original no tiene macros.
export function criterioDeReemplazo(original) {
  const b = original?.base
  if (!b) return 'calorias'
  const dominante = macroDominante(b) // 'proteina' | 'carbohidratos' | 'grasas' | null
  return dominante ?? 'calorias'
}

// Gramos del alimento `nuevo` (fila de `foods`) que aportan lo mismo que lo asignado al original
// en el criterio elegido. Redondea al gramo. Devuelve { gramos } o { error } (texto en español).
export function gramosEquivalentes({ aporteOriginal, nuevo, criterio }) {
  if (!aporteOriginal) return { error: 'Este alimento no tiene macros calculados: no se puede reemplazar automáticamente.' }
  const meta = aporteOriginal[criterio]
  const densidad = por100(nuevo)[criterio]
  if (!(meta > 0)) return { error: 'No se pudo calcular la cantidad equivalente para este alimento.' }
  if (!(densidad > 0)) {
    return { error: `«${nuevo.nombre}» casi no aporta ${ETIQUETA_CRITERIO[criterio]}: elige otro alimento.` }
  }
  const gramos = Math.round((meta / densidad) * 100)
  if (gramos < 1) return { error: 'La cantidad equivalente sale menor a 1 g: elige otro alimento.' }
  if (gramos > MAX_GRAMOS) return { error: 'La cantidad equivalente sale demasiado grande: elige otro alimento.' }
  return { gramos }
}

// Lo que aportan `gramos` del alimento `nuevo`, con el mismo redondeo que la base de datos.
export function aporteDe(nuevo, gramos) {
  const d = por100(nuevo)
  return Object.fromEntries(MACROS.map((m) => [m, macroAsignado(d[m], gramos)]))
}

// Diferencia (nuevo − original) por macro y, en %, la de calorías. Para avisar al atleta cuánto cambia.
export function diferenciaDeAporte(original, nuevo) {
  const dif = Object.fromEntries(MACROS.map((m) => [m, Math.round((nuevo[m] - original[m]) * 10) / 10]))
  const pctKcal = original.calorias > 0 ? Math.round((dif.calorias / original.calorias) * 100) : null
  return { ...dif, pctKcal }
}

// Cambio completo para mostrar y guardar: gramos, aporte del nuevo y diferencia con el original.
// `criterio` por defecto = macro dominante del original; «pasar a cocido» usa 'calorias'.
// `original` es el alimento tal como lo ve el atleta ({ base, asignado, cantidad... }).
export function calcularReemplazo({ original, nuevo, criterio = criterioDeReemplazo(original) }) {
  const r = gramosEquivalentes({ aporteOriginal: original.asignado, nuevo, criterio })
  if (r.error) return r
  const aporte = aporteDe(nuevo, r.gramos)
  return { gramos: r.gramos, criterio, aporte, diferencia: diferenciaDeAporte(original.asignado, aporte) }
}

// ---------------------------------------------------------------------
// Vigencia de los reemplazos guardados
// ---------------------------------------------------------------------
const ms = (iso) => Date.parse(iso)

// Filas del servidor + las hechas sin internet (cola, tipo 'reemplazo'). Lo que ya subió (mismo id) no se repite.
export function unirReemplazosPendientes(filas, cola) {
  const pendientes = cola
    .filter((i) => i.estado === 'pendiente' && i.tipo === 'reemplazo')
    .map((i) => ({ ...i.payload, pendiente: true }))
    .filter((p) => !filas.some((f) => f.id === p.id))
  return [...filas, ...pendientes]
}

// ¿La fila cubre el día `fecha` (YYYY-MM-DD)? Las fechas ISO se comparan como texto.
const cubre = (fila, fecha) => fila.fecha_desde <= fecha && (fila.fecha_hasta == null || fila.fecha_hasta >= fecha)

// Reemplazo vigente de cada alimento del menú en `fecha`: Map(clave -> fila). Gana el más reciente
// (`creado_en`; a igual hora, el último de la lista). Si el más reciente es «volver al original»
// (`food_id` null), el alimento queda sin reemplazo. No muta lo que recibe.
export function reemplazosVigentes(filas, fecha) {
  const ganadores = new Map()
  for (const f of filas) {
    if (!cubre(f, fecha)) continue
    const clave = claveAlimentoMenu(f.comida, f.alimento_original)
    const actual = ganadores.get(clave)
    if (!actual || ms(f.creado_en) >= ms(actual.creado_en)) ganadores.set(clave, f)
  }
  for (const [clave, f] of ganadores) if (f.food_id == null) ganadores.delete(clave)
  return ganadores
}

function baseDesdeAsignado(r) {
  const g = Number(r.cantidad_g)
  const a = (v) => (Number(v) * 100) / g
  return { calorias: a(r.calorias), proteina_g: a(r.proteina_g), carbohidratos_g: a(r.carbohidratos_g), grasas_g: a(r.grasas_g) }
}

// Devuelve las comidas con los reemplazos vigentes aplicados. Cada alimento trae `clave` (identifica el
// alimento del menú) y `origen` (el alimento del menú tal como lo armó el entrenador); si está
// reemplazado, además `reemplazo` = { id, alcance, pendiente, original, estadoOriginal }. Los totales
// de la pantalla salen de `asignado`, así que ya reflejan el cambio. No muta lo que recibe.
export function aplicarReemplazos(comidas, filas, fecha) {
  const vigentes = reemplazosVigentes(filas, fecha)
  return comidas.map((c) => ({
    ...c,
    alimentos: c.alimentos.map((a) => {
      const clave = claveAlimentoMenu(c.nombre, a.alimento)
      const r = vigentes.get(clave)
      if (!r) return { ...a, clave, origen: a }
      return {
        ...a,
        clave,
        origen: a,
        alimento: r.alimento,
        estado: r.estado ?? '',
        foodId: r.food_id,
        cantidad: Number(r.cantidad_g),
        unidad: 'g',
        asignado: {
          calorias: Number(r.calorias), proteina: Number(r.proteina_g),
          carbohidratos: Number(r.carbohidratos_g), grasas: Number(r.grasas_g),
        },
        // Macros por 100 g aproximados desde lo asignado (el reemplazo no guarda la base): solo sirven
        // para saber el macro dominante si el atleta vuelve a cambiar este alimento.
        base: baseDesdeAsignado(r),
        reemplazo: {
          id: r.id, pendiente: Boolean(r.pendiente), original: a.alimento, estadoOriginal: a.estado,
          alcance: r.fecha_hasta == null ? 'adelante' : 'dia',
        },
      }
    }),
  }))
}

function snapshotDe(nuevo, gramos) {
  const a = aporteDe(nuevo, gramos)
  return { alimento: nuevo.nombre, estado: nuevo.estado, calorias: a.calorias, proteina_g: a.proteina, carbohidratos_g: a.carbohidratos, grasas_g: a.grasas }
}

// Fila de `meal_swaps` lista para guardar. El alimento nuevo y su cantidad son lo que cuenta: la base
// RECALCULA nombre, estado y macros (trigger `calcular_reemplazo`) e ignora lo que mande el cliente.
// Aquí se incluyen solo para poder mostrar el cambio al instante y sin conexión (cola).
//   alimento  alimento del menú, de `aplicarReemplazos` (trae `origen`)
//   nuevo     fila de `foods` elegida, o null para «volver al original»
//   gramos    cantidad del alimento nuevo (null si vuelve al original)
//   alcance   'dia' | 'adelante'
export function filaDeReemplazo({ userId, comida, alimento, nuevo, gramos, alcance, hoy, ahora = new Date() }) {
  return {
    id: crypto.randomUUID(),
    user_id: userId,
    comida: comida.nombre,
    alimento_original: alimento.origen.alimento,
    food_original_id: alimento.origen.foodId ?? null,
    food_id: nuevo ? nuevo.id : null,
    cantidad_g: nuevo ? gramos : null,
    ...(nuevo ? snapshotDe(nuevo, gramos) : {}),
    fecha_desde: hoy,
    fecha_hasta: alcance === 'dia' ? hoy : null,
    creado_en: ahora.toISOString(),
  }
}

// ¿Se puede reemplazar este alimento? Solo los del catálogo con macros calculados (food_id y base/asignado).
export const sePuedeReemplazar = (a) => Boolean(a.origen?.foodId) && Boolean(a.origen?.asignado) && a.unidad === 'g'
