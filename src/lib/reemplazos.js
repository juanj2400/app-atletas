// =====================================================================
// src/lib/reemplazos.js — reemplazo puntual de alimentos por el ATLETA (migración 41). Funciones PURAS.
//
// El menú del atleta tiene UNA opción por comida (la que arma el entrenador). Desde su vista, el
// atleta puede cambiar un alimento por CUALQUIERA del catálogo (los parecidos se sugieren primero, ver
// `sugerenciasReemplazo.js`), o pasarlo de crudo a cocido, y
// elegir si vale solo para un día o de hoy en adelante. La cantidad del alimento nuevo se calcula
// aquí para que aporte las MISMAS CALORÍAS que el original: así las kcal de esa comida y las del día
// no cambian. Los macros (P/C/G) del alimento nuevo pueden variar y solo se muestran como diferencia.
//
// Cada cambio es una FILA de `meal_swaps` (solo inserción; la vigente es la más reciente que cubre
// el día). El alimento original se identifica por el NOMBRE de la comida y el NOMBRE del alimento
// en el menú (`set_meal_plan` recrea las filas en cada guardado, así que no hay un id estable).
// «Volver al original» = fila con `food_id` null.
//
// AGREGAR Y QUITAR (migración 60): la misma tabla y la misma regla (vale la fila más reciente que cubre el día) sirven
// para que el atleta, además de cambiar, AGREGUE un alimento extra a una comida (`accion = 'agregar'`, lo identifica su
// propio `id`) o QUITE uno (`accion = 'quitar'`: un alimento del menú, por nombre, o un extra suyo, con `ajuste_id`).
// Lo quitado sale de `alimentos` (así los totales ya no lo cuentan) y va a `quitados`, para poder «volver a ponerlo».
// Las filas anteriores a la migración no traen `accion`: son 'reemplazar'.
// =====================================================================
import { macroAsignado } from './dieta'

export const MAX_GRAMOS = 10000 // mismo tope que la base de datos (meal_swaps.cantidad_g)
// Desde la migración 45 se puede reemplazar por cualquier alimento. Si igualar las calorías pide más de esto
// (p. ej. lechuga por pollo), la pantalla avisa que revise la cantidad. Criterio propio, no una norma.
export const GRAMOS_RAZONABLES_MAX = 1500

// Alcance elegido por el atleta (se guarda en las fechas, no como columna).
export const ALCANCES = [
  { valor: 'dia', etiqueta: 'Solo hoy' },
  { valor: 'adelante', etiqueta: 'De hoy en adelante' },
]

const MACROS = ['calorias', 'proteina', 'carbohidratos', 'grasas']
const ETIQUETA_CRITERIO = { calorias: 'calorías', proteina: 'proteína', carbohidratos: 'carbohidratos', grasas: 'grasas' }

// «Desayuno» = «  desayuno » (se compara sin mayúsculas ni espacios sobrantes).
export const claveTexto = (texto) => String(texto ?? '').trim().toLowerCase()
export const claveAlimentoMenu = (comida, alimento) => `${claveTexto(comida)}|${claveTexto(alimento)}`

// Fila de `foods` (macros por 100 g con nombres de la base) -> { calorias, proteina, carbohidratos, grasas }.
const por100 = (f) => ({
  calorias: Number(f.calorias), proteina: Number(f.proteina_g),
  carbohidratos: Number(f.carbohidratos_g), grasas: Number(f.grasas_g),
})

// Gramos del alimento `nuevo` (fila de `foods`) que aportan lo mismo que lo asignado al original
// en el criterio indicado (el reemplazo del atleta y «pasar a cocido» usan 'calorias'). Redondea al gramo. Devuelve { gramos } o { error } (texto en español).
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

// Cambio completo para mostrar y guardar: gramos que igualan las CALORÍAS del original, aporte del nuevo
// y diferencia con el original (los macros pueden cambiar; las kcal quedan iguales salvo redondeo).
// `original` es el alimento tal como lo ve el atleta ({ asignado, cantidad... }).
export function calcularReemplazo({ original, nuevo }) {
  const r = gramosEquivalentes({ aporteOriginal: original.asignado, nuevo, criterio: 'calorias' })
  if (r.error) return { error: r.error }
  const aporte = aporteDe(nuevo, r.gramos)
  return { gramos: r.gramos, aporte, diferencia: diferenciaDeAporte(original.asignado, aporte) }
}

// Recalcula el aporte cuando el atleta EDITA la cantidad a mano (1 decimal, como la base de datos).
// Devuelve { gramos, aporte, diferencia } o { error } (texto en español).
export function recalcularConGramos({ original, nuevo, gramos }) {
  if (!Number.isFinite(gramos) || gramos <= 0) return { error: 'Escribe una cantidad mayor que 0.' }
  if (gramos > MAX_GRAMOS) return { error: `La cantidad no puede pasar de ${MAX_GRAMOS} g.` }
  const g = Math.round(gramos * 10) / 10
  if (g <= 0) return { error: 'Escribe una cantidad mayor que 0.' }
  const aporte = aporteDe(nuevo, g)
  return { gramos: g, aporte, diferencia: diferenciaDeAporte(original.asignado, aporte) }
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

// Acción de una fila de `meal_swaps` (las anteriores a la migración 60 no la traen: son reemplazos).
export const accionDe = (fila) => fila.accion ?? 'reemplazar'

// A qué «objeto» se refiere la fila: un alimento del menú (por comida + nombre) o un extra agregado (por su `id`).
function claveDeFila(f) {
  const accion = accionDe(f)
  if (accion === 'agregar') return `x:${f.id}`
  if (accion === 'quitar' && f.ajuste_id) return `x:${f.ajuste_id}`
  return `m:${claveAlimentoMenu(f.comida, f.alimento_original)}`
}

// Por cada objeto, la fila que gana en `fecha`: la más reciente que cubre el día (`creado_en`; a igual hora, la
// última de la lista). Map(clave -> fila). No muta lo que recibe.
function ganadoresDelDia(filas, fecha) {
  const ganadores = new Map()
  for (const f of filas) {
    if (!cubre(f, fecha)) continue
    const clave = claveDeFila(f)
    const actual = ganadores.get(clave)
    if (!actual || ms(f.creado_en) >= ms(actual.creado_en)) ganadores.set(clave, f)
  }
  return ganadores
}

// Reemplazo vigente de cada alimento del menú en `fecha`: Map(clave del menú -> fila). Si la más reciente es
// «volver al original» (`food_id` null) o «quitar», el alimento queda sin reemplazo.
export function reemplazosVigentes(filas, fecha) {
  const salida = new Map()
  for (const [clave, f] of ganadoresDelDia(filas, fecha)) {
    if (clave.startsWith('m:') && accionDe(f) === 'reemplazar' && f.food_id != null) salida.set(clave.slice(2), f)
  }
  return salida
}

function baseDesdeAsignado(r) {
  const g = Number(r.cantidad_g)
  const a = (v) => (Number(v) * 100) / g
  return { calorias: a(r.calorias), proteina_g: a(r.proteina_g), carbohidratos_g: a(r.carbohidratos_g), grasas_g: a(r.grasas_g) }
}

const alcanceDe = (f) => (f.fecha_hasta == null ? 'adelante' : 'dia')

// Un extra agregado por el atleta, con la misma forma que un alimento del menú (para dibujarlo y sumarlo igual).
function alimentoExtra(f) {
  return {
    id: f.id,
    alimento: f.alimento,
    estado: f.estado ?? '',
    foodId: f.food_id,
    cantidad: Number(f.cantidad_g),
    unidad: 'g',
    asignado: { calorias: Number(f.calorias), proteina: Number(f.proteina_g), carbohidratos: Number(f.carbohidratos_g), grasas: Number(f.grasas_g) },
    base: baseDesdeAsignado(f),
    clave: `extra:${f.id}`,
    bloqueado: true,
    extra: { id: f.id, alcance: alcanceDe(f), pendiente: Boolean(f.pendiente) },
  }
}

// Devuelve las comidas con los cambios vigentes aplicados. `alimentos` queda con lo que el atleta come HOY: los del menú
// (con su reemplazo, si lo hay) más los extras que agregó; cada uno trae `clave` (identifica el alimento del menú) y
// `origen` (el alimento del menú tal como lo armó el entrenador; los extras no lo tienen). Si está reemplazado,
// además `reemplazo` = { id, alcance, pendiente, original, estadoOriginal }; los extras traen `extra`. Lo que el atleta
// QUITÓ sale de `alimentos` y va en `quitados` (con `quitado` = { id, alcance, pendiente }). Los totales de la pantalla
// salen de `asignado`, así que ya reflejan todo. No muta lo que recibe. Los extras se ligan a la comida por su nombre.
export function aplicarReemplazos(comidas, filas, fecha) {
  const ganadores = ganadoresDelDia(filas, fecha)
  const extrasPorComida = new Map()
  for (const [clave, f] of ganadores) {
    if (!clave.startsWith('x:') || accionDe(f) !== 'agregar') continue
    const k = claveTexto(f.comida)
    extrasPorComida.set(k, [...(extrasPorComida.get(k) ?? []), f])
  }
  return comidas.map((c) => {
    const alimentos = []
    const quitados = []
    for (const a of c.alimentos) {
      const clave = claveAlimentoMenu(c.nombre, a.alimento)
      const r = ganadores.get(`m:${clave}`)
      if (r && accionDe(r) === 'quitar') {
        quitados.push({ ...a, clave, origen: a, quitado: { id: r.id, alcance: alcanceDe(r), pendiente: Boolean(r.pendiente) } })
      } else if (!r || r.food_id == null) {
        alimentos.push({ ...a, clave, origen: a })
      } else {
        alimentos.push({
          ...a,
          clave,
          origen: a,
          bloqueado: true, // el atleta eligió su cantidad: el reajuste automático no la toca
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
          // para ordenar las sugerencias si el atleta vuelve a cambiar este alimento.
          base: baseDesdeAsignado(r),
          reemplazo: {
            id: r.id, pendiente: Boolean(r.pendiente), original: a.alimento, estadoOriginal: a.estado,
            alcance: alcanceDe(r),
          },
        })
      }
    }
    const extras = (extrasPorComida.get(claveTexto(c.nombre)) ?? [])
      .sort((x, y) => ms(x.creado_en) - ms(y.creado_en))
      .map(alimentoExtra)
    // Presupuesto de la comida = kcal que le armó el entrenador (null si algún alimento no trae macros).
    const presupuestoKcal = c.alimentos.length > 0 && c.alimentos.every((a) => a.asignado)
      ? Math.round(c.alimentos.reduce((t, a) => t + Number(a.asignado.calorias), 0) * 10) / 10
      : null
    // Al quitar o agregar, los alimentos que el atleta no tocó se reajustan solos para que la comida mantenga sus kcal.
    return { ...c, alimentos: ajustarAlPresupuesto([...alimentos, ...extras], presupuestoKcal), quitados, presupuestoKcal }
  })
}

// ---------------------------------------------------------------------
// REAJUSTE AUTOMÁTICO DE LA COMIDA
//
// La comida siempre apunta a su presupuesto. Los alimentos que el atleta NO tocó (los del menú sin reemplazo) son
// «ajustables»: se multiplican todos por el mismo factor para que la comida sume el presupuesto. Los que el atleta eligió
// (extras y reemplazos, con su cantidad) y los que el entrenador fijó (`fijo`) no se tocan. Si quita algo, los ajustables SUBEN; si agrega algo, BAJAN.
// El factor se limita (criterio propio): si no alcanza, la comida queda por debajo (nunca por encima).
// No se guarda nada: es un cálculo al mostrar, así que no hay filas nuevas y cambia solo si cambia el menú o los cambios.
// ---------------------------------------------------------------------
export const FACTOR_AJUSTE_MIN = 0.3 // los demás alimentos no bajan de 30 % de su cantidad (criterio propio)
export const FACTOR_AJUSTE_MAX = 2   // ni suben a más del doble (criterio propio)

// `fijo` = gramos fijados por el entrenador (`gramos_fijos`); `bloqueado` = cantidad elegida por el atleta (extra o reemplazo).
const esAjustable = (a) => !a.bloqueado && !a.fijo && Boolean(a.base) && a.unidad === 'g' && Boolean(a.asignado)
const sinAjuste = (a) => (a.sinAjuste ? { ...a, cantidad: a.sinAjuste.cantidad, asignado: a.sinAjuste.asignado } : a)

// Devuelve la lista con los ajustables ya multiplicados (`ajusteAuto` = { factor }, `sinAjuste` = lo de antes). Es idempotente:
// se puede volver a llamar con la lista ya ajustada. Sin presupuesto no cambia nada. No muta lo que recibe.
export function ajustarAlPresupuesto(alimentos, presupuesto) {
  const limpios = alimentos.map((a) => {
    const { ajusteAuto: _a, sinAjuste: _s, ...resto } = sinAjuste(a)
    return resto
  })
  if (presupuesto == null) return limpios
  const kcal = (a) => Number(a.asignado?.calorias ?? 0)
  const ajustables = limpios.filter(esAjustable)
  const kcalAjustables = ajustables.reduce((t, a) => t + kcal(a), 0)
  if (ajustables.length === 0 || !(kcalAjustables > 0)) return limpios
  const kcalFijos = limpios.filter((a) => !esAjustable(a)).reduce((t, a) => t + kcal(a), 0)
  const disponible = presupuesto - kcalFijos
  if (Math.abs(disponible - kcalAjustables) < 1) return limpios // ya está en el presupuesto
  const factor = Math.min(FACTOR_AJUSTE_MAX, Math.max(FACTOR_AJUSTE_MIN, disponible / kcalAjustables))
  return limpios.map((a) => {
    if (!esAjustable(a)) return a
    const gramos = Math.max(1, Math.round(Number(a.cantidad) * factor))
    const b = a.base
    return {
      ...a,
      cantidad: gramos,
      asignado: {
        calorias: macroAsignado(b.calorias, gramos), proteina: macroAsignado(b.proteina_g, gramos),
        carbohidratos: macroAsignado(b.carbohidratos_g, gramos), grasas: macroAsignado(b.grasas_g, gramos),
      },
      sinAjuste: { cantidad: a.cantidad, asignado: a.asignado },
      ajusteAuto: { factor: Math.round(factor * 100) / 100 },
    }
  })
}

// ---------------------------------------------------------------------
// TOPE DE CALORÍAS POR COMIDA (el atleta no puede subir las kcal del día)
//
// Cada comida tiene un PRESUPUESTO: las kcal que le armó el entrenador (`presupuestoKcal`). El atleta puede cambiar,
// quitar o agregar alimentos, pero la comida no puede pasar de ese presupuesto: lo que coma de más se anota en el
// check-in del día siguiente, no aquí. Bajar sí se permite. Es una regla de la pantalla (la base de datos no la impone).
// Para que un cambio «de hoy en adelante» no se pase mañana (cuando ya no valen los cambios «solo hoy»), se revisa
// también contra el estado permanente (`aplicarReemplazos` solo con las filas sin `fecha_hasta`).
// ---------------------------------------------------------------------
// Redondeo: un gramo de un alimento denso pesa varias kcal; criterio propio de holgura.
export const TOLERANCIA_KCAL = 5

// Kcal que la comida NO puede ceder si se excluye `clave`: los fijos tal cual y los ajustables en su cantidad mínima.
const kcalReservadas = (alimentos, clave) => alimentos.filter((a) => a.clave !== clave).reduce((t, a) => {
  const base = sinAjuste(a)
  const k = base.asignado ? Number(base.asignado.calorias) : 0
  return t + (esAjustable(base) ? k * FACTOR_AJUSTE_MIN : k)
}, 0)

// Filas que siguen valiendo mañana: las de «de hoy en adelante».
export const filasPermanentes = (filas) => filas.filter((f) => f.fecha_hasta == null)

// Cuántas kcal puede ocupar un alimento (o uno nuevo, con `clave` null) en `comida` sin que la comida pase de su presupuesto,
// dejando a los demás alimentos ajustables en su cantidad mínima (`FACTOR_AJUSTE_MIN`).
// `comidaHoy` y `comidaPerm` son la MISMA comida (de `aplicarReemplazos`) con todas las filas y solo con las permanentes.
// Devuelve { presupuesto, tope } o { presupuesto: null, tope: null } si la comida no tiene presupuesto calculable.
export function topeKcalDeComida({ comidaHoy, comidaPerm, clave = null, alcance = 'dia' }) {
  const presupuesto = comidaHoy?.presupuestoKcal ?? null
  if (presupuesto == null) return { presupuesto: null, tope: null }
  const tope = (comida) => {
    if (!comida) return presupuesto
    return (comida.presupuestoKcal ?? presupuesto) - kcalReservadas(comida.alimentos, clave)
  }
  const hoy = tope(comidaHoy)
  const valor = alcance === 'adelante' ? Math.min(hoy, tope(comidaPerm)) : hoy
  return { presupuesto, tope: Math.round(valor * 10) / 10 }
}

// ¿Cabe `kcal` dentro del tope (con la holgura de redondeo)?
export const cabeEnTope = (kcal, tope) => tope != null && kcal <= tope + TOLERANCIA_KCAL

// Gramos más grandes de `nuevo` (fila de `foods`) que caben en `tope` kcal. 0 si no cabe ni 1 g.
export function gramosMaximosParaTope({ nuevo, tope }) {
  const dens = por100(nuevo).calorias
  if (!(tope > 0) || !(dens > 0)) return 0
  return Math.max(0, Math.min(MAX_GRAMOS, Math.floor(((tope + TOLERANCIA_KCAL) / dens) * 100)))
}

// Cantidad con la que empieza el formulario: la porción habitual si cabe; si no, lo que cabe (redondeado).
export function gramosQueCaben({ nuevo, tope, preferidos }) {
  const max = gramosMaximosParaTope({ nuevo, tope })
  if (max < 1) return 0
  const exacto = Math.round((tope / por100(nuevo).calorias) * 100)
  return Math.max(1, Math.min(preferidos && preferidos <= max ? preferidos : exacto, max))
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

// Fila `agregar` de `meal_swaps`: un alimento EXTRA en la comida. La base recalcula nombre, estado y macros (igual
// que en los reemplazos): aquí se incluyen solo para mostrarlo al instante y sin conexión (cola).
//   comida   la comida (de `aplicarReemplazos`);  nuevo = fila de `foods` elegida;  gramos = cantidad.
export function filaDeAgregar({ userId, comida, nuevo, gramos, alcance, hoy, ahora = new Date() }) {
  return {
    id: crypto.randomUUID(),
    user_id: userId,
    accion: 'agregar',
    comida: comida.nombre,
    alimento_original: null,
    food_original_id: null,
    ajuste_id: null,
    food_id: nuevo.id,
    cantidad_g: gramos,
    ...snapshotDe(nuevo, gramos),
    fecha_desde: hoy,
    fecha_hasta: alcance === 'dia' ? hoy : null,
    creado_en: ahora.toISOString(),
  }
}

// Fila `quitar`: oculta un alimento del menú (por nombre) o un extra del atleta (con `ajuste_id`). `alimento` es el
// que se ve (de `aplicarReemplazos`: los del menú traen `origen`, los extras traen `extra`).
export function filaDeQuitar({ userId, comida, alimento, alcance, hoy, ahora = new Date() }) {
  const esExtra = Boolean(alimento.extra)
  return {
    id: crypto.randomUUID(),
    user_id: userId,
    accion: 'quitar',
    comida: comida.nombre,
    alimento_original: esExtra ? null : alimento.origen.alimento,
    food_original_id: esExtra ? null : (alimento.origen.foodId ?? null),
    ajuste_id: esExtra ? alimento.extra.id : null,
    food_id: null,
    cantidad_g: null,
    fecha_desde: hoy,
    fecha_hasta: alcance === 'dia' ? hoy : null,
    creado_en: ahora.toISOString(),
  }
}

// «Volver a poner» un alimento del menú que el atleta quitó = fila de reemplazo con `food_id` null (vuelve al original),
// de hoy en adelante. Devuelve la fila lista para guardar (usa `filaDeReemplazo`).
export const filaDeRestaurar = ({ userId, comida, quitado, hoy, ahora }) =>
  filaDeReemplazo({ userId, comida, alimento: quitado, nuevo: null, gramos: null, alcance: 'adelante', hoy, ahora })

// Aporte de `gramos` de un alimento que el atleta va a AGREGAR (no hay original con qué igualar calorías). Devuelve
// { gramos, aporte } o { error } (texto en español).
export function calcularAgregado({ nuevo, gramos }) {
  if (!Number.isFinite(gramos) || gramos <= 0) return { error: 'Escribe una cantidad mayor que 0.' }
  if (gramos > MAX_GRAMOS) return { error: `La cantidad no puede pasar de ${MAX_GRAMOS} g.` }
  const g = Math.round(gramos * 10) / 10
  if (g <= 0) return { error: 'Escribe una cantidad mayor que 0.' }
  return { gramos: g, aporte: aporteDe(nuevo, g) }
}

// Cantidad con la que empieza el formulario de agregar: la porción del catálogo si la tiene, si no 100 g.
export const gramosIniciales = (f) => (Number(f?.porcion_g) > 0 ? Number(f.porcion_g) : 100)

// ¿Se puede reemplazar este alimento? Solo los del catálogo con macros calculados (food_id y base/asignado).
export const sePuedeReemplazar = (a) => Boolean(a.origen?.foodId) && Boolean(a.origen?.asignado) && a.unidad === 'g'

// El alimento que se ve ahora (del menú o ya reemplazado) con la forma de una fila de `foods` (macros por 100 g), para
// «ajustar la cantidad» del MISMO alimento con el mismo flujo que un reemplazo (`filaDeReemplazo`, `aporteDe`).
// Solo para alimentos con `sePuedeReemplazar`.
export const alimentoComoCatalogo = (a) => ({
  id: a.foodId, nombre: a.alimento, estado: a.estado,
  calorias: a.base.calorias, proteina_g: a.base.proteina_g, carbohidratos_g: a.base.carbohidratos_g, grasas_g: a.base.grasas_g,
})
