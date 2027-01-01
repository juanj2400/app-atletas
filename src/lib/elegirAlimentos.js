// =====================================================================
// src/lib/elegirAlimentos.js — «Armar por cantidades»: el entrenador dice CUÁNTOS alimentos de cada grupo
// quiere para el día (p. ej. 3 proteínas, 2 carbohidratos, 1 grasa, 2 verduras, 1 fruta) y este módulo
// ESCOGE los alimentos del catálogo. La lista resultante se le pasa a `armarComidas` (lib/armarComidas.js),
// que arma el desayuno, el almuerzo y la cena como siempre: aquí NO se calculan gramos ni platos.
// (100 % JavaScript, sin IA ni consultas a la base de datos; el padre le entrega el `pool` ya cargado.)
//
// Cómo elige (explicado simple):
//   1. CANDIDATOS: del catálogo activo (y sin duplicar crudo/cocido: lo decide la consulta) solo entran los
//      alimentos que el generador sabe usar en el grupo (misma clasificación `clasificarAlimento`), sin
//      comida rápida, fritos ni dulces (esos se agregan a mano con «Con mi lista»).
//   2. FILTRO DE DENSIDAD: en proteínas, carbohidratos y grasas se prefieren los que de verdad aportan esa
//      macro (p. ej. ≥ 50 % de sus calorías en los carbohidratos). Si quedan pocos, se relaja.
//   3. COBERTURA: cada comida necesita alimentos aptos. La 1.ª proteína y la 1.ª base se piden aptas para el
//      desayuno, la 2.ª para el almuerzo y la 3.ª para la cena (verduras: almuerzo y cena; fruta: desayuno y
//      almuerzo). Así no se elige «lentejas» como única base y el desayuno se queda sin plato.
//   4. VARIEDAD con SEMILLA: dentro de cada grupo se sortea con una semilla numérica. La misma semilla da
//      siempre la misma elección (reproducible); otra semilla da otra combinación.
//   5. FIJOS: los alimentos que el entrenador fija se conservan y cuentan para su grupo.
// =====================================================================
import { clasificarAlimento, COMIDAS_ARMABLES } from './armarComidas'

// Tus 5 grupos frente a las 8 categorías del catálogo (migración 25): los lácteos cuentan como proteína y las
// legumbres como carbohidrato; «otros» nunca se elige solo.
export const GRUPOS_CANTIDAD = [
  { clave: 'proteina', etiqueta: 'Proteínas', categorias: ['proteina', 'lacteo'], funcion: 'principal', macro: 'proteina_g', kcalPorG: 4, minPorcion: 0.3, defecto: 3, max: 8, comidas: ['desayuno', 'almuerzo', 'cena'] },
  { clave: 'carbohidrato', etiqueta: 'Carbohidratos', categorias: ['carbohidrato', 'legumbre'], funcion: 'base', macro: 'carbohidratos_g', kcalPorG: 4, minPorcion: 0.5, defecto: 2, max: 8, comidas: ['desayuno', 'almuerzo', 'cena'] },
  { clave: 'grasa', etiqueta: 'Grasas', categorias: ['grasa'], funcion: 'grasa', macro: 'grasas_g', kcalPorG: 9, minPorcion: 0.5, defecto: 1, max: 4, comidas: [] },
  { clave: 'verdura', etiqueta: 'Verduras', categorias: ['verdura'], funcion: 'verdura', macro: null, kcalPorG: 0, minPorcion: 0, defecto: 2, max: 6, comidas: ['almuerzo', 'cena'] },
  { clave: 'fruta', etiqueta: 'Frutas', categorias: ['fruta'], funcion: 'fruta', macro: null, kcalPorG: 0, minPorcion: 0, defecto: 1, max: 4, comidas: ['desayuno', 'almuerzo'] },
]

// Categorías del catálogo que hay que consultar para armar el `pool` (una consulta con límite por cada una).
export const CATEGORIAS_DEL_POOL = GRUPOS_CANTIDAD.flatMap((g) => g.categorias)

// Lo que no se elige solo: comida rápida, fritos y dulces.
const TAGS_EXCLUIDOS = ['rapida', 'frito', 'dulce']

export const cantidadesIniciales = () => Object.fromEntries(GRUPOS_CANTIDAD.map((g) => [g.clave, g.defecto]))

// Valida las cantidades. Devuelve { ok: true } o { error } en español.
export function validarCantidades(cantidades) {
  for (const g of GRUPOS_CANTIDAD) {
    const n = cantidades?.[g.clave]
    if (!Number.isInteger(n) || n < 0 || n > g.max) return { error: `${g.etiqueta}: elige entre 0 y ${g.max}.` }
  }
  if (cantidades.proteina < 1) return { error: 'Elige al menos 1 proteína.' }
  if (cantidades.carbohidrato < 1) return { error: 'Elige al menos 1 carbohidrato.' }
  if (cantidades.verdura < 1) return { error: 'Elige al menos 1 verdura (el almuerzo y la cena llevan verdura).' }
  return { ok: true }
}

// ---------------------------------------------------------------------
// Azar con semilla (mulberry32): misma semilla -> mismo resultado
// ---------------------------------------------------------------------
function generador(semilla) {
  let a = (Number(semilla) || 0) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function barajar(lista, semilla) {
  const azar = generador(semilla)
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(azar() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

// ---------------------------------------------------------------------
// Candidatos de un grupo
// ---------------------------------------------------------------------
const clasificado = (alimento) => ({ alimento, clase: clasificarAlimento(alimento) })

// Parte de las calorías del alimento que viene de la macro del grupo (0 a 1).
const porcionDeMacro = (alimento, grupo) => {
  const kcal = Number(alimento.calorias)
  return kcal > 0 ? (Number(alimento[grupo.macro]) * grupo.kcalPorG) / kcal : 0
}

// Alimentos del pool que sirven para el grupo: { densos, todos } (cada uno { alimento, clase }).
function candidatosDelGrupo(pool, grupo) {
  const vistos = new Set()
  const todos = []
  for (const alimento of pool) {
    if (vistos.has(alimento.id) || !grupo.categorias.includes(alimento.categoria)) continue
    vistos.add(alimento.id)
    const item = clasificado(alimento)
    if (!item.clase || item.clase.funcion !== grupo.funcion) continue
    if (TAGS_EXCLUIDOS.some((t) => item.clase.tags.has(t))) continue
    todos.push(item)
  }
  const densos = grupo.macro ? todos.filter((x) => porcionDeMacro(x.alimento, grupo) >= grupo.minPorcion) : todos
  return { densos, todos }
}

// Elige `cuantos` candidatos nuevos intentando cubrir las comidas pendientes (`franjas`), en orden.
function escoger({ candidatos, cuantos, franjas, excluidos }) {
  const elegidos = []
  const libres = candidatos.filter((x) => !excluidos.has(x.alimento.id))
  const pendientes = [...franjas]
  while (elegidos.length < cuantos && libres.length > 0) {
    const franja = pendientes.shift()
    let indice = franja ? libres.findIndex((x) => x.clase.comidas.includes(franja)) : -1
    if (indice < 0) indice = 0
    elegidos.push(libres[indice])
    libres.splice(indice, 1)
  }
  return elegidos
}

// Quita de las franjas pendientes la primera comida que cubre un alimento ya elegido (fijo o no).
const consumirFranja = (franjas, item) => {
  const i = franjas.findIndex((f) => item.clase.comidas.includes(f))
  if (i >= 0) franjas.splice(i, 1)
}

// ---------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------
// Escoge los alimentos del día.
//   pool         alimentos del catálogo (filas de `foods`) de CATEGORIAS_DEL_POOL, ya cargados
//   cantidades   { proteina, carbohidrato, grasa, verdura, fruta } (enteros)
//   semilla      número: misma semilla = misma elección
//   fijos        [{ alimento, grupo }] que se conservan y cuentan para su grupo
// Devuelve { seleccion: [{ alimento, grupo, fijo }], avisos } o { error } en español.
export function elegirAlimentos({ pool, cantidades, semilla = 1, fijos = [], comidas = ['desayuno', 'almuerzo', 'cena'] }) {
  const v = validarCantidades(cantidades)
  if (v.error) return { error: v.error }
  if (!Array.isArray(pool) || pool.length === 0) return { error: 'No hay alimentos en el catálogo para elegir.' }

  const seleccion = []
  const avisos = []
  for (const [indice, grupo] of GRUPOS_CANTIDAD.entries()) {
    const pedidos = cantidades[grupo.clave]
    const fijosDelGrupo = fijos.filter((f) => f.grupo === grupo.clave)
    for (const f of fijosDelGrupo) seleccion.push({ alimento: f.alimento, grupo: grupo.clave, fijo: true })
    if (fijosDelGrupo.length > pedidos) {
      avisos.push(`${grupo.etiqueta}: tienes ${fijosDelGrupo.length} fijados y pediste ${pedidos}. Se mantienen los fijados.`)
    }
    const faltan = pedidos - fijosDelGrupo.length
    if (faltan <= 0) continue

    const { densos, todos } = candidatosDelGrupo(pool, grupo)
    const excluidos = new Set(fijosDelGrupo.map((f) => f.alimento.id))
    // Si con el filtro de densidad quedan muy pocos, se usan todos los candidatos del grupo.
    const base = densos.filter((x) => !excluidos.has(x.alimento.id)).length >= faltan ? densos : todos
    const barajados = barajar(base, Number(semilla) * 7919 + indice * 104729)

    const franjas = grupo.comidas.filter((c) => comidas.includes(c))
    for (const f of fijosDelGrupo) {
      const c = clasificarAlimento(f.alimento)
      if (c) consumirFranja(franjas, { clase: c })
    }
    // Primero se cubren las comidas pendientes (franjas) y luego se completa con lo que haya.
    const elegidos = escoger({ candidatos: barajados, cuantos: faltan, franjas, excluidos })
    for (const item of elegidos) seleccion.push({ alimento: item.alimento, grupo: grupo.clave, fijo: false })
    if (fijosDelGrupo.length + elegidos.length < pedidos) {
      avisos.push(`${grupo.etiqueta}: pediste ${pedidos} pero solo hay ${fijosDelGrupo.length + elegidos.length} disponibles en el catálogo (sin comida rápida, fritos ni dulces).`)
    }
  }
  return { seleccion, avisos }
}

// Cambia UN alimento de la selección por otro del mismo grupo (el nuevo no está ya elegido). Prefiere uno que
// sirva en las mismas comidas que el que sale. Devuelve { seleccion } o { error } en español.
export function reemplazarAlimento({ pool, seleccion, id, semilla = 1 }) {
  const posicion = seleccion.findIndex((s) => s.alimento.id === id)
  if (posicion < 0) return { error: 'Ese alimento ya no está en la selección.' }
  const actual = seleccion[posicion]
  const grupo = GRUPOS_CANTIDAD.find((g) => g.clave === actual.grupo)
  const { densos, todos } = candidatosDelGrupo(pool, grupo)
  const enUso = new Set(seleccion.map((s) => s.alimento.id))
  const libres = (lista) => lista.filter((x) => !enUso.has(x.alimento.id))
  const claseActual = clasificarAlimento(actual.alimento)
  const sirveIgual = (x) => (claseActual ? claseActual.comidas.every((c) => x.clase.comidas.includes(c)) : true)
  const origen = libres(densos).length > 0 ? densos : todos
  const barajados = barajar(libres(origen), Number(semilla) * 31 + posicion)
  const nuevo = barajados.find(sirveIgual) ?? barajados[0]
  if (!nuevo) return { error: `No hay otro alimento disponible en ${grupo.etiqueta.toLowerCase()}.` }
  const copia = [...seleccion]
  copia[posicion] = { alimento: nuevo.alimento, grupo: actual.grupo, fijo: false }
  return { seleccion: copia }
}

// Avisos de COBERTURA: ¿cada comida tiene con qué armar un plato? (misma clasificación que el generador).
// Devuelve una lista de textos en español (vacía si todo cubre).
export function coberturaPorComida(alimentos, comidas = COMIDAS_ARMABLES.map((c) => c.clave)) {
  const clases = alimentos.map((a) => clasificarAlimento(a)).filter(Boolean)
  const avisos = []
  for (const comida of COMIDAS_ARMABLES.filter((c) => comidas.includes(c.clave))) {
    const deLaComida = clases.filter((c) => c.comidas.includes(comida.clave))
    if (deLaComida.some((c) => c.funcion === 'plato')) continue
    const faltan = []
    if (!deLaComida.some((c) => c.funcion === 'principal')) faltan.push('una proteína')
    if (!deLaComida.some((c) => c.funcion === 'base')) faltan.push('una base de carbohidrato')
    if (faltan.length > 0) avisos.push(`${comida.nombre}: no hay ${faltan.join(' ni ')} apta para esta comida, así que se omitiría.`)
  }
  return avisos
}
