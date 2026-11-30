// =====================================================================
// src/lib/armarComidas.js — ARMADO AUTOMÁTICO de desayuno, almuerzo y cena con 3 opciones por comida
// (100 % JavaScript, determinista, sin IA ni consultas a la base de datos).
//
// Qué resuelve: el entrenador elige una LISTA de alimentos del catálogo y este módulo propone, para
// cada comida principal, las opciones coherentes que pida (de 1 hasta el tope de la app, MAX_OPCIONES:
// opción 1 + alternativas) que cumplen el Plan nutricional vigente. Lo propuesto es un BORRADOR: el entrenador lo revisa y lo ajusta con las
// herramientas de siempre y nada llega al atleta hasta pulsar «Guardar comidas».
//
// Cómo decide (explicado simple):
//   1. CLASIFICA cada alimento por su nombre y categoría: ¿qué función cumple en un plato (proteína
//      principal, base de carbohidrato, verdura, fruta, grasa o plato ya preparado) y en qué comidas
//      tiene sentido (p. ej. avena solo en el desayuno; lentejas o sopa solo en almuerzo y cena).
//      Es una HEURÍSTICA por palabras del nombre: el catálogo no guarda "momento del día".
//   2. ARMA combinaciones válidas por comida con una plantilla:
//        desayuno  = proteína o lácteo + base de carbohidrato + fruta (opcional) + grasa (opcional)
//        almuerzo  = proteína + base + verdura + grasa (opcional)   |  plato preparado + verdura
//        cena      = igual que el almuerzo
//      con reglas de sinergia (un solo alimento principal y una sola base por plato; lo dulce solo con
//      lácteos en el desayuno; el plato preparado no se mezcla con otra proteína ni base; no se repiten
//      dos frituras...).
//   3. PUNTÚA cada combinación calculando sus gramos con el MISMO motor del autocálculo
//      (lib/dieta.js) y comparando lo que logra contra su parte del día; castiga porciones poco
//      realistas (200 g de aceite, 15 g de pollo...), frituras y comida rápida.
//   4. ELIGE las opciones de cada comida con VARIEDAD: no repite proteína ni base entre opciones
//      y evita repetir la misma proteína en las opciones 1 de comidas distintas.
//   5. Deja el resultado en el formato de borrador de lib/comidas.js y corre `ajustarAlPlan`, así que
//      los gramos finales salen igual que cuando el entrenador pulsa «Reajustar al plan»: la opción 1
//      reparte el día y las alternativas igualan las kcal y macros de la opción 1.
//
// Verduras y frutas van con gramos FIJOS (su porción del catálogo o una estándar): aportan casi
// nada y, si fueran variables, el motor les asignaría cientos de gramos para "cubrir" carbohidratos.
//
// Límites: solo desayuno, almuerzo y cena (los snacks no se generan) y los objetivos del día son
// los del Plan nutricional, repartidos entre las comidas generadas.
// =====================================================================
import {
  aplicarGramos, ajustarAlPlan, calcularGramos, desviacionAlternativa, objetivoDePlan, totalesComida,
} from './dieta'
import { alternativaNueva, comidaNueva, filaDeCatalogo, MAX_OPCIONES } from './comidas'

export const MAX_ALIMENTOS_LISTA = 40

// Comidas que sabe armar: nombre en pantalla y peso en el reparto del día (el almuerzo pesa más).
export const COMIDAS_ARMABLES = [
  { clave: 'desayuno', nombre: 'Desayuno', peso: 1 },
  { clave: 'almuerzo', nombre: 'Almuerzo', peso: 1.4 },
  { clave: 'cena', nombre: 'Cena', peso: 1.1 },
]

const MAX_POR_GRUPO = 10      // candidatos por función que se prueban (los de mejor densidad del macro)
const MAX_GRASAS = 4
const PORCION_VERDURA_G = { almuerzo: 120, cena: 100 }
const PORCION_FRUTA_G = 150
const PUNTAJE_ACEPTABLE = 0.45 // por encima, la opción se avisa como «no logra cubrir bien su parte»

// ---------------------------------------------------------------------
// 1. Clasificación de alimentos
// ---------------------------------------------------------------------
const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const TODAS = ['desayuno', 'almuerzo', 'cena']
const AC = ['almuerzo', 'cena']
const DC = ['desayuno', 'cena']
const D = ['desayuno']

// [expresión sobre el nombre sin tildes, comidas donde tiene sentido]. Gana la PRIMERA que coincida,
// así que los casos específicos van antes que los generales («arroz con leche» antes que «arroz»).
const REGLAS_COMIDA = [
  [/hamburguesa|pizza|perro caliente|salchipapa|nuggets/, AC],
  [/sopa|sancocho|ajiaco|caldo/, AC],
  [/arroz con leche|ponque|dona\b|panqueque|hot cake|tostada francesa|bunuelo|almojabana|miel\b|mermelada|panela|chocolate|galleta|pan de bono/, D],
  [/avena|cereal|granola|muesli|batido|calentado|croissant/, D],
  [/mantequilla de mani|\bmani\b|nuez|nueces|almendra|semilla|chia|linaza/, DC],
  [/arepa|tostada|\bpan\b|tamal|empanada/, DC],
  [/carimanola|papa rellena|lasana|pasta|espagueti|fideo|arroz|\bpapas?\b|yuca|quinoa|lenteja|frijol|garbanzo|tortilla|burrito|\btacos?\b|quesadilla/, AC],
  [/platano/, TODAS],
  [/huevo|omelette|pericos/, DC],
  [/jamon|salchicha|tocino|chorizo|whey|proteina en polvo/, D],
  [/yogur|kefir|cuajada|requeson|leche/, D],
  [/queso/, DC],
  [/aguacate/, TODAS],
  [/aceite|margarina|mantequilla/, AC],
]

// Comidas por defecto cuando ninguna regla de nombre aplica.
const COMIDAS_POR_CATEGORIA = {
  proteina: AC, carbohidrato: AC, legumbre: AC, otro: AC, lacteo: DC, fruta: ['desayuno', 'almuerzo'], grasa: AC, verdura: AC,
}

const FUNCION_POR_CATEGORIA = {
  proteina: 'principal', lacteo: 'principal', carbohidrato: 'base', legumbre: 'base',
  fruta: 'fruta', verdura: 'verdura', grasa: 'grasa', otro: 'plato',
}

// Clasifica un alimento del catálogo: { funcion, comidas, tags, base } o null si no sirve (sin macros).
//   funcion: 'principal' | 'base' | 'plato' | 'verdura' | 'fruta' | 'grasa'
//   tags:    rapida, frito, dulce, aceite, pescado
export function clasificarAlimento(alimento) {
  const macros = [alimento.calorias, alimento.proteina_g, alimento.carbohidratos_g, alimento.grasas_g].map(Number)
  if (!alimento.id || macros.some((n) => !Number.isFinite(n) || n < 0) || !(macros[0] > 0)) return null
  const n = norm(alimento.nombre)
  const categoria = alimento.categoria || 'otro'

  let funcion = FUNCION_POR_CATEGORIA[categoria] ?? 'plato'
  if (/sopa|sancocho|ajiaco|caldo|batido|calentado/.test(n)) funcion = 'plato'
  // Un lácteo con poca proteína (leche de almendra o de coco, crema) no sirve como fuente principal.
  if (funcion === 'principal' && categoria === 'lacteo' && macros[1] < 5) funcion = 'complemento'

  // Frutas y verduras se rigen por su categoría: el nombre no las mueve de comida.
  let comidas = COMIDAS_POR_CATEGORIA[categoria] ?? AC
  if (categoria !== 'fruta' && categoria !== 'verdura') {
    const regla = REGLAS_COMIDA.find(([re]) => re.test(n))
    if (regla) comidas = regla[1]
  }

  const tags = new Set()
  if (/hamburguesa|pizza|perro caliente|salchipapa|nuggets/.test(n)) tags.add('rapida')
  if (/apanad|frit|salchipapa|nuggets|bunuelo|empanada|dona\b/.test(n) && !/horneada/.test(n)) tags.add('frito')
  if (/arroz con leche|ponque|dona\b|panqueque|hot cake|tostada francesa|bunuelo|almojabana|miel\b|mermelada|panela|chocolate|galleta|pan de bono/.test(n)) tags.add('dulce')
  if (/aceite|margarina|mantequilla$/.test(n) || /^mantequilla\b(?! de mani)/.test(n)) tags.add('aceite')
  if (/aguacate/.test(n)) tags.add('aguacate')
  if (/atun|salmon|tilapia|pescado|trucha|camaron|sardina|bagre|mojarra/.test(n)) tags.add('pescado')

  return { funcion, comidas, tags, base: macros }
}

// Rango de gramos razonable (por porción) según la función del alimento. Fuera de él, la combinación
// se castiga (un plato con 20 g de pollo o 600 g de arroz no es realista).
function rangoGramos(item) {
  if (item.clase.tags.has('aceite')) return [3, 25]
  switch (item.clase.funcion) {
    case 'principal': return [50, 300]
    case 'base': return [40, 400]
    case 'plato': return [120, 500]
    case 'grasa': return [5, 100]
    default: return [0, Infinity]
  }
}

// ---------------------------------------------------------------------
// 2. Filas del borrador y evaluación de combinaciones
// ---------------------------------------------------------------------
const aTexto = (n) => String(n).replace('.', ',')

// Fila del borrador para un alimento de la lista, según su función en el plato.
function filaPara(item, comida) {
  const fila = filaDeCatalogo(item.alimento)
  switch (item.clase.funcion) {
    case 'principal': return { ...fila, rol: 'proteina' }
    case 'base': return { ...fila, rol: 'carbohidratos' }
    case 'grasa': return { ...fila, rol: 'grasas' }
    case 'verdura': {
      const g = Number(item.alimento.porcion_g) > 0 ? Number(item.alimento.porcion_g) : (PORCION_VERDURA_G[comida] ?? 100)
      return { ...fila, fijo: true, cantidad: aTexto(Math.min(g, 300)) }
    }
    case 'fruta': {
      const g = Number(item.alimento.porcion_g) > 0 ? Number(item.alimento.porcion_g) : PORCION_FRUTA_G
      return { ...fila, fijo: true, cantidad: aTexto(Math.min(g, 300)) }
    }
    default: return fila // plato preparado: su macro dominante
  }
}

// ¿Pueden ir juntos? Reglas de sinergia entre el principal y la base del mismo plato.
function sonCompatibles(principal, base) {
  if (!principal || !base) return true
  // Lo dulce (ponqué, dona, panqueque...) solo acompaña a un lácteo, no a una proteína salada.
  if (base.clase.tags.has('dulce') && principal.alimento.categoria !== 'lacteo') return false
  // Un lácteo principal con una base salada de comida de sal (arepa, pan) sí; con frituras no.
  if (principal.alimento.categoria === 'lacteo' && base.clase.tags.has('frito')) return false
  return true
}

// Penalización por cuestiones de coherencia que no son de macros.
function penalizacion(partes, comida) {
  let p = 0
  const todos = partes.filter(Boolean)
  const fritos = todos.filter((x) => x.clase.tags.has('frito')).length
  if (fritos >= 2) p += 0.4
  else if (fritos === 1) p += 0.08
  if (todos.some((x) => x.clase.tags.has('rapida'))) p += comida === 'cena' ? 0.3 : 0.2
  return p
}

// Puntaje de una combinación (menor = mejor): error relativo de kcal y macros frente a su parte del día
// + castigo por porciones fuera de rango. Calcula los gramos con el motor de dieta.js.
function evaluar(partes, comida, objetivo, paso) {
  const filas = partes.map((x) => ({ item: x, fila: filaPara(x, comida) }))
  const borrador = { clave: 'ev', nombre: 'ev', alimentos: filas.map((f) => f.fila) }
  const { gramos } = calcularGramos({ comidas: [borrador], objetivo, paso })
  const resultado = aplicarGramos([borrador], gramos)[0]
  const tot = totalesComida(resultado)

  const kcalObj = objetivo.proteina * 4 + objetivo.carbohidratos * 4 + objetivo.grasas * 9
  let puntaje = Math.abs(tot.calorias - kcalObj) / Math.max(kcalObj, 1)
  puntaje += (
    Math.abs(tot.proteina - objetivo.proteina) / Math.max(objetivo.proteina, 10)
    + Math.abs(tot.carbohidratos - objetivo.carbohidratos) / Math.max(objetivo.carbohidratos, 10)
    + Math.abs(tot.grasas - objetivo.grasas) / Math.max(objetivo.grasas, 5)
  ) / 3

  for (const { item, fila } of filas) {
    if (fila.fijo) continue
    const g = Number(gramos[fila.clave] ?? 0)
    if (!(g > 0)) { puntaje += 5; continue }
    const [min, max] = rangoGramos(item)
    if (g < min) puntaje += Math.min(1, (min - g) / min) * 0.5
    if (g > max) puntaje += Math.min(1, (g - max) / max) * 0.5
  }
  return puntaje
}

// Los N mejores por densidad del macro que cubren (los de más proteína por 100 g, etc.). Orden estable.
const masDensos = (lista, campo, n) =>
  [...lista].sort((a, b) => (b.alimento[campo] - a.alimento[campo]) || a.alimento.nombre.localeCompare(b.alimento.nombre, 'es')).slice(0, n)

// ---------------------------------------------------------------------
// 3. Armado de una comida
// ---------------------------------------------------------------------
// Combinaciones válidas de la comida `slot` con su puntaje. Devuelve { combos, avisos }.
function combinacionesDeComida(slot, grupos, objetivo, paso, nombre) {
  const avisos = []
  const principales = masDensos(grupos.principal, 'proteina_g', MAX_POR_GRUPO)
  const bases = masDensos(grupos.base, 'carbohidratos_g', MAX_POR_GRUPO)
  const platos = grupos.plato.slice(0, MAX_POR_GRUPO)
  const grasas = masDensos(grupos.grasa, 'grasas_g', MAX_GRASAS)
  const verdura = slot === 'desayuno' ? null : grupos.verdura[0] ?? null
  const fruta = slot === 'desayuno' ? grupos.fruta[0] ?? null : null

  if (principales.length === 0 && platos.length === 0) avisos.push(`${nombre}: ninguna fuente de proteína de tu lista tiene sentido en esta comida; la proteína quedará sin cubrir.`)
  if (bases.length === 0 && principales.length > 0) avisos.push(`${nombre}: tu lista no trae una base de carbohidrato adecuada (${slot === 'desayuno' ? 'pan, arepa, avena...' : 'arroz, papa, pasta...'}); los carbohidratos quedarán bajos.`)
  if (!verdura && slot !== 'desayuno') avisos.push(`${nombre}: agrega una verdura a tu lista para completar el plato.`)

  const complementos = [verdura, fruta]
  const combos = []
  const agregar = (partes, comida) => {
    const principal = partes.find((x) => x?.clase.funcion === 'principal')
    const base = partes.find((x) => x?.clase.funcion === 'base')
    const plato = partes.find((x) => x?.clase.funcion === 'plato')
    combos.push({
      partes,
      principalId: principal?.alimento.id ?? null,
      baseId: base?.alimento.id ?? null,
      platoId: plato?.alimento.id ?? null,
      score: evaluar(partes, comida, objetivo, paso),
      penal: penalizacion(partes, comida),
    })
  }

  for (const principal of principales.length > 0 ? principales : [null]) {
    for (const base of bases.length > 0 ? bases : [null]) {
      if (!principal && !base) continue
      if (!sonCompatibles(principal, base)) continue
      for (const grasa of [null, ...grasas]) {
        // La grasa de cocina (aceite) y los frutos secos suman al plato; no se mezcla con dulces.
        if (grasa && base?.clase.tags.has('dulce')) continue
        // El yogur o el queso no llevan aceite ni aguacate (combinación fuera de contexto).
        if (grasa && principal?.alimento.categoria === 'lacteo' && (grasa.clase.tags.has('aceite') || grasa.clase.tags.has('aguacate'))) continue
        agregar([principal, base, ...complementos, grasa].filter(Boolean), slot)
      }
    }
  }
  // Plato preparado (hamburguesa, sopa, empanada...): va solo, con su complemento de verdura o fruta.
  for (const plato of platos) agregar([plato, ...complementos].filter(Boolean), slot)

  return { combos, avisos }
}

// Elige hasta `cantidad` combinaciones: las de mejor puntaje, con variedad entre opciones y frente a
// las demás comidas del día (`usados`: ids de proteína y de base ya usados en la opción 1 de otras comidas).
function elegirOpciones(combos, cantidad, usados) {
  const elegidos = []
  for (let k = 0; k < cantidad; k++) {
    let mejor = null
    let mejorPuntaje = Infinity
    for (const c of combos) {
      if (elegidos.includes(c)) continue
      let s = c.score + c.penal
      if (k === 0) {
        if (c.principalId && usados.principal.has(c.principalId)) s += 0.3
        if (c.baseId && usados.base.has(c.baseId)) s += 0.15
        if (c.platoId && usados.plato.has(c.platoId)) s += 0.3
        // Un plato preparado como opción 1 en varias comidas deja al día sin proteína o grasa "ajustable".
        if (c.platoId && usados.platosOpcion1 > 0) s += 0.35
      }
      for (const e of elegidos) {
        if (c.principalId && c.principalId === e.principalId) s += 0.4
        if (c.baseId && c.baseId === e.baseId) s += 0.2
        if (c.platoId && c.platoId === e.platoId) s += 5
      }
      if (s < mejorPuntaje) { mejorPuntaje = s; mejor = c }
    }
    if (!mejor) break
    elegidos.push(mejor)
  }
  return elegidos
}

// ---------------------------------------------------------------------
// 4. API pública
// ---------------------------------------------------------------------
// Agrupa la lista de alimentos por función y por comida. Devuelve { items, descartados }.
export function prepararLista(alimentos) {
  const vistos = new Set()
  const items = []
  const descartados = []
  for (const alimento of alimentos) {
    if (vistos.has(alimento.id)) continue
    vistos.add(alimento.id)
    const clase = clasificarAlimento(alimento)
    if (clase) items.push({ alimento, clase })
    else descartados.push(alimento.nombre)
  }
  return { items, descartados }
}

// Arma las comidas pedidas con las opciones que se pidan.
//   alimentos  filas de `foods` (id, nombre, categoria, estado, calorias, proteina_g, carbohidratos_g, grasas_g, porcion_g)
//   plan       plan nutricional vigente (se usa objetivoDePlan: proteína, carbohidratos y grasas del día)
//   comidas    claves de COMIDAS_ARMABLES a generar (por defecto, las tres)
//   opciones   opciones por comida, de 1 a MAX_OPCIONES (por defecto, el máximo); con 1 no hay alternativas
//   paso       redondeo de gramos (1, 5 o 10)
// Devuelve { comidas (borrador listo para el formulario), avisos } o { error } en español.
export function armarComidas({ alimentos, plan, comidas = COMIDAS_ARMABLES.map((c) => c.clave), opciones = MAX_OPCIONES, paso = 1 }) {
  const cantidadOpciones = Math.min(MAX_OPCIONES, Math.max(1, Math.floor(Number(opciones)) || MAX_OPCIONES))
  const objetivoDia = objetivoDePlan(plan)
  if (!objetivoDia) return { error: 'Primero define el Plan nutricional del atleta (con calorías y macros): de ahí salen los objetivos del día.' }
  if (!Array.isArray(alimentos) || alimentos.length === 0) return { error: 'Agrega alimentos a tu lista para armar las comidas.' }
  const pedidas = COMIDAS_ARMABLES.filter((c) => comidas.includes(c.clave))
  if (pedidas.length === 0) return { error: 'Elige al menos una comida para armar.' }

  const { items, descartados } = prepararLista(alimentos)
  if (items.length === 0) return { error: 'Ninguno de los alimentos de tu lista tiene calorías y macros válidos.' }
  const avisos = []
  if (descartados.length > 0) avisos.push(`Se ignoraron por no tener calorías o macros válidos: ${descartados.join(', ')}.`)

  const sumaPesos = pedidas.reduce((s, c) => s + c.peso, 0)
  const usados = { principal: new Set(), base: new Set(), plato: new Set(), platosOpcion1: 0 }
  const armadas = []

  for (const [indice, def] of pedidas.entries()) {
    const delSlot = items.filter((x) => x.clase.comidas.includes(def.clave))
    const grupos = Object.fromEntries(['principal', 'base', 'plato', 'grasa', 'verdura', 'fruta'].map((f) => [f, delSlot.filter((x) => x.clase.funcion === f)]))
    if (grupos.principal.length + grupos.base.length + grupos.plato.length === 0) {
      avisos.push(`${def.nombre}: ningún alimento de tu lista encaja en esta comida (pan, arepa, avena, huevo, yogur... para el desayuno; arroz, pollo, carne, verduras... para almuerzo y cena). Se omitió.`)
      continue
    }
    const parte = def.peso / sumaPesos
    const objetivo = {
      proteina: objetivoDia.proteina * parte,
      carbohidratos: objetivoDia.carbohidratos * parte,
      grasas: objetivoDia.grasas * parte,
    }
    const { combos, avisos: avisosCombo } = combinacionesDeComida(def.clave, grupos, objetivo, paso, def.nombre)
    avisos.push(...avisosCombo)
    if (combos.length === 0) {
      avisos.push(`${def.nombre}: no se pudo formar un plato coherente con tu lista. Se omitió.`)
      continue
    }

    const elegidos = elegirOpciones(combos, cantidadOpciones, usados)
    const principal = elegidos[0]
    if (principal.principalId) usados.principal.add(principal.principalId)
    if (principal.baseId) usados.base.add(principal.baseId)
    if (principal.platoId) { usados.plato.add(principal.platoId); usados.platosOpcion1 += 1 }
    if (elegidos.length < cantidadOpciones) {
      avisos.push(`${def.nombre}: con tu lista solo salen ${elegidos.length} ${elegidos.length === 1 ? 'opción' : 'opciones'} de las ${cantidadOpciones} pedidas. Agrega más alimentos (proteínas y bases distintas) para tener más.`)
    }
    elegidos.forEach((c, i) => {
      if (c.score > PUNTAJE_ACEPTABLE) avisos.push(`${def.nombre} (opción ${i + 1}): no logra cubrir bien su parte del día con estos alimentos. Revisa los gramos o cambia algún alimento.`)
    })

    // Verdura y fruta rotan entre opciones para dar variedad (los gramos fijos no cambian el reparto).
    const rotar = (lista, i) => (lista.length > 0 ? lista[(i + indice) % lista.length] : null)
    const filasDeOpcion = (c, i) => {
      const partes = c.partes.map((x) => {
        if (x.clase.funcion === 'verdura') return rotar(grupos.verdura, i) ?? x
        if (x.clase.funcion === 'fruta') return rotar(grupos.fruta, i) ?? x
        return x
      })
      return partes.map((x) => filaPara(x, def.clave))
    }
    const comida = comidaNueva(def.nombre)
    comida.peso = aTexto(def.peso)
    comida.alimentos = filasDeOpcion(elegidos[0], 0)
    comida.alternativas = elegidos.slice(1).map((c, i) => ({ ...alternativaNueva(), alimentos: filasDeOpcion(c, i + 1) }))
    armadas.push(comida)
  }

  if (armadas.length === 0) return { error: avisos.join(' ') || 'No se pudo armar ninguna comida con esa lista.' }

  // Mismo ajuste que el botón «Reajustar al plan»: opción 1 reparte el día, alternativas igualan la opción 1.
  const ajuste = ajustarAlPlan({ comidas: armadas, plan, paso })
  // «Ningún alimento cubre X» es del motor y se repetiría por cada opción: más abajo se avisa una vez, en claro.
  avisos.push(...ajuste.avisos.filter((a) => !a.includes('Ningún alimento cubre')))
  for (const c of ajuste.comidas) {
    c.alternativas.forEach((alt, i) => {
      const d = desviacionAlternativa(c, alt)
      if (d?.fuera) avisos.push(`${c.nombre} (opción ${i + 2}): quedó a más de un 5 % de la opción 1. Revisa sus gramos o cambia algún alimento.`)
    })
  }

  // Revisión del día: lo que logró la opción 1 frente al Plan nutricional.
  const dia = totalesComida({ alimentos: ajuste.comidas.flatMap((c) => c.alimentos) })
  for (const [clave, texto] of [['proteina', 'proteína'], ['carbohidratos', 'carbohidratos'], ['grasas', 'grasas']]) {
    const meta = objetivoDia[clave]
    const dif = dia[clave] - meta
    if (Math.abs(dif) > Math.max(meta * 0.1, 5)) {
      avisos.push(`El día queda en ${Math.round(dia[clave])} g de ${texto} frente a ${Math.round(meta)} g del plan (${dif < 0 ? 'faltan' : 'sobran'} ${Math.abs(Math.round(dif))} g). ${dif < 0 ? `Agrega a tu lista alimentos que aporten ${texto}.` : 'Revisa los gramos de la opción 1.'}`)
    }
  }
  // Revisión del reparto: ninguna comida debería llevarse mucho más (o menos) de su parte de las kcal.
  const kcalDia = dia.calorias
  const sumaArmadas = ajuste.comidas.reduce((s, c) => s + (Number(String(c.peso).replace(',', '.')) || 1), 0)
  for (const c of ajuste.comidas) {
    const parte = (Number(String(c.peso).replace(',', '.')) || 1) / sumaArmadas
    const kcal = totalesComida(c).calorias
    if (kcalDia > 0 && Math.abs(kcal / kcalDia - parte) > 0.12) {
      avisos.push(`${c.nombre} concentra el ${Math.round((kcal / kcalDia) * 100)} % de las kcal del día (lo previsto era ~${Math.round(parte * 100)} %). Agrega más variedad de proteínas y bases a tu lista, o ajusta el peso de las comidas.`)
    }
  }
  return { comidas: ajuste.comidas, avisos }
}
