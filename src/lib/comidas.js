// =====================================================================
// src/lib/comidas.js — lógica PURA de las comidas del día (el menú manual del atleta).
//
// El entrenador arma, para cada atleta, una lista de comidas (desayuno, almuerzo, cena,
// snacks...) y, dentro de cada una, los alimentos con su cantidad exacta. Aquí vive todo
// lo que se puede calcular sin tocar la base de datos ni la pantalla: validar, convertir
// entre el formato de la base y el del formulario, y escribir las cantidades en español.
//
// Formas de los datos:
//   - "comidas" (lo que se LEE de la base): [{ id, nombre, notas, created_at,
//        alimentos: [{ id, alimento, cantidad (número), unidad, nota,
//                      foodId, estado, base, asignado }] }]
//        Los 4 últimos son el SNAPSHOT de la migración 25: de qué alimento del catálogo viene,
//        su estado (crudo/cocido/n/a), sus macros por 100 g (`base`) y los macros de esos
//        gramos exactos (`asignado`). Son null/'' en los alimentos manuales y en los menús
//        guardados antes de la migración 25.
//        Desde la migración 26 cada alimento trae también `rol` (macro que cubre en el
//        autocálculo; '' = su macro dominante) y `fijo` (gramos fijados a mano), y cada comida
//        `pesoReparto` (su peso al repartir el día entre comidas; por defecto 1).
//        Desde la migración 31 cada comida puede tener hasta 3 OPCIONES. `alimentos` son los de la
//        opción 1 (la principal: define las kcal y macros de la comida y la que cuentan los totales
//        del día) y `alternativas` es una lista [{ opcion: 2, alimentos }, { opcion: 3, alimentos }]
//        (vacía si la comida no tiene alternativas; el índice 0 es la opción 2 y el 1, la 3).
//   - "borrador" (lo que se EDITA en el formulario): igual, pero sin ids de base de datos,
//        con una `clave` local para React y la cantidad como TEXTO (el usuario escribe "1,5").
//        Cada comida del borrador lleva `peso` (texto) y cada alimento `rol` y `fijo`: son los
//        ajustes del autocálculo de lib/dieta.js y SÍ se guardan (migración 26), para que el
//        ajuste automático respete lo que el entrenador fijó a mano.
// =====================================================================
import { aNumero } from './numeros'
import { sumarMacros } from './dieta'

// Mismos límites que la migración 23 (la base de datos es la barrera real).
export const MAX_COMIDAS = 10
export const MAX_ALIMENTOS = 30
export const MAX_CANTIDAD = 10000
// Opciones por comida (migración 31): la principal + hasta 2 alternativas. El tope de 30 alimentos es por opción.
export const MAX_OPCIONES = 3
export const MAX_ALTERNATIVAS = MAX_OPCIONES - 1

// Lo que se guarda es el texto simple ('g', 'porcion'...) y lo que se muestra, la etiqueta.
export const UNIDADES = [
  { valor: 'g', etiqueta: 'Gramos (g)' },
  { valor: 'ml', etiqueta: 'Mililitros (ml)' },
  { valor: 'unidad', etiqueta: 'Unidades' },
  { valor: 'porcion', etiqueta: 'Porciones' },
]

// Botones rápidos para agregar una comida; el entrenador puede escribir cualquier otro nombre.
export const COMIDAS_SUGERIDAS = ['Desayuno', 'Almuerzo', 'Cena', 'Snack']

const formatoNumero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

// 150 g · 3 unidades · 1 porción · 1,5 porciones · 250,5 ml
export function textoCantidad(cantidad, unidad) {
  const n = Number(cantidad)
  const numero = formatoNumero.format(n)
  if (unidad === 'g' || unidad === 'ml') return `${numero} ${unidad}`
  if (unidad === 'unidad') return `${numero} ${n === 1 ? 'unidad' : 'unidades'}`
  if (unidad === 'porcion') return `${numero} ${n === 1 ? 'porción' : 'porciones'}`
  return numero
}

// "3 comidas · 9 alimentos"
export function resumenComidas(comidas) {
  const alimentos = comidas.reduce((total, c) => total + c.alimentos.length, 0)
  const textoComidas = `${comidas.length} ${comidas.length === 1 ? 'comida' : 'comidas'}`
  const textoAlimentos = `${alimentos} ${alimentos === 1 ? 'alimento' : 'alimentos'}`
  // Los alimentos se cuentan en la opción principal; las alternativas se mencionan aparte.
  const conOpciones = comidas.filter((c) => opcionesConAlimentos(c).length > 1).length
  return `${textoComidas} · ${textoAlimentos}${conOpciones > 0 ? ` · ${conOpciones} con opciones` : ''}`
}

// ---------------------------------------------------------------------
// Opciones de una comida (principal + alternativas)
// ---------------------------------------------------------------------
// Índice de opción: 0 = opción 1 (principal), 1 = opción 2, 2 = opción 3.
export const numeroDeOpcion = (indice) => indice + 1

// Alimentos de la opción `indice`.
export const alimentosDeOpcion = (comida, indice) =>
  (indice === 0 ? comida.alimentos : (comida.alternativas?.[indice - 1]?.alimentos ?? []))

// Opciones de la comida que SÍ tienen alimentos: [{ opcion: 1|2|3, indice, alimentos }]. Es lo que
// ve el atleta (una opción vacía no se ofrece). Con una sola opción no hay nada que elegir.
export function opcionesConAlimentos(comida) {
  return [0, 1, 2]
    .map((indice) => ({ opcion: numeroDeOpcion(indice), indice, alimentos: alimentosDeOpcion(comida, indice) }))
    .filter((o) => o.alimentos.length > 0)
}

// Une las filas de `meals` y de `meal_foods` (dos consultas planas) en una lista anidada y
// ordenada. Copia antes de ordenar: nunca se muta lo que llega.
export function armarComidas(filasComidas, filasAlimentos) {
  const alimentosDe = new Map() // meal_id -> Map(opcion -> [alimentos])
  for (const a of [...filasAlimentos].sort((x, y) => x.orden - y.orden)) {
    if (!alimentosDe.has(a.meal_id)) alimentosDe.set(a.meal_id, new Map())
    // Filas sin `opcion` (antes de la migración 31) son de la opción 1.
    const opcion = [1, 2, 3].includes(Number(a.opcion)) ? Number(a.opcion) : 1
    const porOpcion = alimentosDe.get(a.meal_id)
    if (!porOpcion.has(opcion)) porOpcion.set(opcion, [])
    const conSnapshot = a.base_calorias !== null && a.base_calorias !== undefined
    porOpcion.get(opcion).push({
      id: a.id,
      alimento: a.alimento,
      cantidad: Number(a.cantidad), // la base entrega numeric; aquí queda como número
      unidad: a.unidad,
      nota: a.nota ?? '',
      foodId: a.food_id ?? null,
      estado: a.estado ?? '',
      base: conSnapshot ? {
        calorias: Number(a.base_calorias),
        proteina_g: Number(a.base_proteina_g),
        carbohidratos_g: Number(a.base_carbohidratos_g),
        grasas_g: Number(a.base_grasas_g),
      } : null,
      rol: a.rol_macro ?? '',
      fijo: Boolean(a.gramos_fijos),
      asignado: conSnapshot ? {
        calorias: Number(a.calorias),
        proteina: Number(a.proteina_g),
        carbohidratos: Number(a.carbohidratos_g),
        grasas: Number(a.grasas_g),
      } : null,
    })
  }
  return [...filasComidas]
    .sort((x, y) => x.orden - y.orden)
    .map((c) => {
      const porOpcion = alimentosDe.get(c.id) ?? new Map()
      // Alternativas = opciones 2 y 3; se quitan las vacías del final (el índice 0 es siempre la opción 2).
      const alternativas = [2, 3].map((opcion) => ({ opcion, alimentos: porOpcion.get(opcion) ?? [] }))
      while (alternativas.length > 0 && alternativas.at(-1).alimentos.length === 0) alternativas.pop()
      return {
        id: c.id,
        nombre: c.nombre,
        notas: c.notas ?? '',
        created_at: c.created_at,
        pesoReparto: c.peso_reparto === null || c.peso_reparto === undefined ? 1 : Number(c.peso_reparto),
        alimentos: porOpcion.get(1) ?? [],
        alternativas,
      }
    })
}

// Totales (kcal y macros) de una lista de alimentos LEÍDOS de la base, sumando los macros
// asignados que se guardaron (snapshot). `sinMacros` = alimentos manuales que no suman.
export function totalesAsignados(alimentos) {
  return {
    ...sumarMacros(alimentos.map((a) => a.asignado)),
    sinMacros: alimentos.filter((a) => !a.asignado).length,
  }
}

// ¿Esta lista de comidas tiene al menos un alimento con macros guardados?
export const hayMacros = (comidas) => comidas.some((c) => c.alimentos.some((a) => a.asignado))

// "Actualizado" = la fecha más reciente entre las comidas (cada guardado las recrea todas).
export function ultimaActualizacion(comidas) {
  const marcas = comidas.map((c) => c.created_at).filter(Boolean).sort()
  return marcas.length > 0 ? marcas[marcas.length - 1] : null
}

// ---------------------------------------------------------------------
// Borrador del formulario del entrenador
// ---------------------------------------------------------------------

// Las claves solo sirven para que React distinga cada fila y para los `id` de los campos;
// no se guardan en ningún sitio.
let contador = 0
const nuevaClave = () => `k${++contador}`

export function alimentoNuevo(unidad = 'g') {
  return {
    clave: nuevaClave(), alimento: '', cantidad: '', unidad, nota: '',
    foodId: null, estado: '', base: null, rol: '', fijo: false,
  }
}

// Datos del catálogo (fila de `foods`) que se copian a la fila del borrador. La unidad pasa a
// gramos: los macros del catálogo son por 100 g.
function datosDeCatalogo(alimento) {
  return {
    alimento: alimento.nombre,
    unidad: 'g',
    foodId: alimento.id,
    estado: alimento.estado,
    base: {
      calorias: Number(alimento.calorias),
      proteina_g: Number(alimento.proteina_g),
      carbohidratos_g: Number(alimento.carbohidratos_g),
      grasas_g: Number(alimento.grasas_g),
    },
    rol: '', // al cambiar de alimento vuelve a su macro dominante
  }
}

// Fila nueva a partir de un alimento del catálogo (sin gramos todavía).
export function filaDeCatalogo(alimento) {
  return { ...alimentoNuevo('g'), ...datosDeCatalogo(alimento) }
}

// INTERCAMBIO: la misma fila (misma posición, gramos, nota y "fijo") pasa a otro alimento
// del catálogo. Devuelve una fila nueva; no muta la original.
export function aplicarAlimentoCatalogo(fila, alimento) {
  return { ...fila, ...datosDeCatalogo(alimento) }
}

export function comidaNueva(nombre = '') {
  return { clave: nuevaClave(), nombre, notas: '', peso: '1', alimentos: [], alternativas: [] }
}

// Alternativa vacía del borrador (opción 2 o 3).
export const alternativaNueva = () => ({ clave: nuevaClave(), alimentos: [] })

// Devuelve una comida NUEVA con la lista de alimentos de la opción `indice` reemplazada (0 = principal).
// Si la alternativa aún no existe se crea (rellenando las anteriores vacías). No muta la original.
export function conAlimentosDeOpcion(comida, indice, alimentos) {
  if (indice === 0) return { ...comida, alimentos }
  const alternativas = [...(comida.alternativas ?? [])]
  while (alternativas.length < indice) alternativas.push(alternativaNueva())
  alternativas[indice - 1] = { ...alternativas[indice - 1], alimentos }
  return { ...comida, alternativas }
}

// Devuelve una comida NUEVA sin la alternativa `indice` (1 o 2). Si era la opción 2 y existe la 3,
// la 3 pasa a ser la 2 (el atleta siempre ve las opciones seguidas).
export function sinAlternativa(comida, indice) {
  const alternativas = (comida.alternativas ?? []).filter((_, i) => i !== indice - 1)
  return { ...comida, alternativas }
}

// Copia los alimentos de una lista con claves nuevas, para partir de la opción 1 al armar una
// alternativa. Los gramos quedan sin fijar: el ajuste automático los calcula con el plan.
export const copiarAlimentos = (alimentos) =>
  alimentos.map((a) => ({ ...a, clave: nuevaClave(), fijo: false }))

// De "comidas" (base de datos) a borrador (formulario). La cantidad pasa a texto con coma
// decimal, como la escribiría el entrenador.
const alimentoABorrador = (a) => ({
  clave: nuevaClave(),
  alimento: a.alimento,
  cantidad: String(a.cantidad).replace('.', ','),
  unidad: a.unidad,
  nota: a.nota,
  foodId: a.foodId,
  estado: a.estado,
  base: a.base,
  rol: a.rol ?? '',
  fijo: Boolean(a.fijo),
})

export function aBorrador(comidas) {
  return comidas.map((c) => ({
    clave: nuevaClave(),
    nombre: c.nombre,
    notas: c.notas,
    peso: String(c.pesoReparto ?? 1).replace('.', ','),
    alimentos: c.alimentos.map(alimentoABorrador),
    alternativas: (c.alternativas ?? []).map((alt) => ({ clave: nuevaClave(), alimentos: alt.alimentos.map(alimentoABorrador) })),
  }))
}

// Copia del borrador con claves locales NUEVAS en comidas, opciones y alimentos. Sirve para pasar un
// borrador a otro atleta o restaurarlo sin que choque con las claves de este formulario (React y los
// `id` de los campos las necesitan únicas). No muta el original.
export function conClavesNuevas(borrador) {
  const alimentos = (lista) => (lista ?? []).map((a) => ({ ...a, clave: nuevaClave() }))
  return borrador.map((c) => ({
    ...c,
    clave: nuevaClave(),
    alimentos: alimentos(c.alimentos),
    alternativas: (c.alternativas ?? []).map((alt) => ({ ...alt, clave: nuevaClave(), alimentos: alimentos(alt.alimentos) })),
  }))
}

// Huella del contenido (sin las claves locales): sirve para saber si hay cambios sin guardar
// comparándola con la del último guardado, sin llevar una bandera aparte que se desincronice.
export function huellaBorrador(borrador) {
  const huellaAlimentos = (lista) =>
    lista.map((a) => [a.alimento, a.cantidad, a.unidad, a.nota, a.foodId, a.estado, a.base, a.rol, a.fijo])
  // Una alternativa vacía al final no cuenta (no se guarda), igual que en aPayload.
  const alternativas = (c) => alternativasAGuardar(c).map((alt) => huellaAlimentos(alt.alimentos))
  return JSON.stringify(
    borrador.map((c) => [c.nombre, c.notas, c.peso, huellaAlimentos(c.alimentos), alternativas(c)])
  )
}

// Alternativas del borrador sin las vacías del final (una alternativa vacía en medio se conserva
// para que la opción 3 siga siendo la 3).
export function alternativasAGuardar(comida) {
  const alternativas = [...(comida.alternativas ?? [])]
  while (alternativas.length > 0 && alternativas.at(-1).alimentos.length === 0) alternativas.pop()
  return alternativas
}

// Devuelve una lista NUEVA con la comida de `indice` movida `delta` posiciones (-1 sube, +1 baja).
// Si no se puede mover (ya está en el borde), devuelve la lista tal cual.
export function moverComida(lista, indice, delta) {
  const destino = indice + delta
  if (destino < 0 || destino >= lista.length) return lista
  const copia = [...lista]
  ;[copia[indice], copia[destino]] = [copia[destino], copia[indice]]
  return copia
}

// Revisa una lista de alimentos (de una opción). `et` es cómo se nombra la comida en el mensaje:
// «Desayuno» o «Desayuno» (opción 2). Devuelve el primer error o ''.
function validarAlimentos(lista, et) {
  if (lista.length > MAX_ALIMENTOS) return `${et} puede tener como máximo ${MAX_ALIMENTOS} alimentos.`
  for (let j = 0; j < lista.length; j++) {
    const a = lista[j]
    const alimento = a.alimento.trim()
    if (alimento.length < 2 || alimento.length > 80) {
      return `En ${et}, el alimento ${j + 1} necesita un nombre de 2 a 80 letras.`
    }
    const cantidad = aNumero(a.cantidad)
    if (cantidad === null) return `En ${et}, escribe la cantidad de «${alimento}».`
    if (Number.isNaN(cantidad)) return `En ${et}, la cantidad de «${alimento}» debe ser solo un número.`
    if (cantidad <= 0 || cantidad > MAX_CANTIDAD) {
      return `En ${et}, la cantidad de «${alimento}» debe ser mayor que 0 y hasta 10.000.`
    }
    // La base guarda 2 decimales: se avisa aquí para que lo guardado coincida con lo escrito.
    if (Math.round(cantidad * 100) / 100 !== cantidad) {
      return `En ${et}, la cantidad de «${alimento}» admite como máximo 2 decimales.`
    }
    if (!UNIDADES.some((u) => u.valor === a.unidad)) {
      return `En ${et}, elige la unidad de «${alimento}».`
    }
    // Los macros del catálogo son por 100 g: un alimento del catálogo solo se mide en gramos.
    if (a.base && a.unidad !== 'g') {
      return `En ${et}, «${alimento}» es del catálogo y debe medirse en gramos.`
    }
    if (a.nota.trim().length > 120) {
      return `En ${et}, la nota de «${alimento}» no puede pasar de 120 caracteres.`
    }
  }
  return ''
}

// Revisa el borrador y devuelve el PRIMER error en español, o '' si todo está bien.
// (La base de datos vuelve a validar lo mismo: esto es comodidad para el entrenador.)
export function validarComidas(borrador) {
  if (borrador.length > MAX_COMIDAS) return `Un día puede tener como máximo ${MAX_COMIDAS} comidas.`

  for (let i = 0; i < borrador.length; i++) {
    const c = borrador[i]
    const nombre = c.nombre.trim()
    if (nombre.length < 2 || nombre.length > 40) {
      return `La comida ${i + 1} necesita un nombre de 2 a 40 letras.`
    }
    const peso = aNumero(c.peso ?? '1')
    if (peso !== null && (Number.isNaN(peso) || peso < 0 || peso > 100)) {
      return `El peso de reparto de «${nombre}» debe ser un número entre 0 y 100.`
    }
    if (peso !== null && Math.round(peso * 10) / 10 !== peso) {
      return `El peso de reparto de «${nombre}» admite como máximo 1 decimal.`
    }
    if (c.notas.trim().length > 200) return `Las notas de «${nombre}» no pueden pasar de 200 caracteres.`

    const errorPrincipal = validarAlimentos(c.alimentos, `«${nombre}»`)
    if (errorPrincipal) return errorPrincipal

    const alternativas = alternativasAGuardar(c)
    if (alternativas.length > MAX_ALTERNATIVAS) {
      return `«${nombre}» puede tener como máximo ${MAX_ALTERNATIVAS} alternativas (${MAX_OPCIONES} opciones).`
    }
    // La opción 1 define las kcal y macros de la comida: sin ella las alternativas no tienen referencia.
    if (alternativas.some((alt) => alt.alimentos.length > 0) && c.alimentos.length === 0) {
      return `«${nombre}» tiene alternativas pero la opción 1 está vacía: arma primero la opción 1.`
    }
    for (let k = 0; k < alternativas.length; k++) {
      const errorAlt = validarAlimentos(alternativas[k].alimentos, `«${nombre}» (opción ${k + 2})`)
      if (errorAlt) return errorAlt
    }
  }
  return ''
}

// Un alimento del borrador al formato de set_meal_plan.
const alimentoAPayload = (a) => ({
  alimento: a.alimento.trim(),
  cantidad: aNumero(a.cantidad), // número, no texto: la función SQL lo exige así
  unidad: a.unidad,
  nota: a.nota.trim() || null,
  // Snapshot (migración 25): solo los alimentos del catálogo lo llevan. La base de datos
  // calcula los macros asignados a partir de esta base y de los gramos.
  ...(a.base ? {
    food_id: a.foodId, estado: a.estado || 'n/a', base: a.base,
    // Ajustes del autocálculo (migración 26): solo los alimentos del catálogo los llevan.
    rol_macro: a.rol || null, gramos_fijos: Boolean(a.fijo),
  } : {}),
})

// Del borrador al formato que espera la función set_meal_plan de la base de datos.
// Llamar solo con un borrador ya validado (validarComidas devuelve '').
// Las alternativas (migración 31) solo se envían si existen: así un menú sin alternativas
// produce exactamente el mismo payload de antes.
export function aPayload(borrador) {
  return borrador.map((c) => {
    const alternativas = alternativasAGuardar(c)
    return {
      nombre: c.nombre.trim(),
      notas: c.notas.trim() || null,
      peso_reparto: aNumero(c.peso ?? '1') ?? 1, // número, no texto; vacío = 1
      alimentos: c.alimentos.map(alimentoAPayload),
      ...(alternativas.length > 0 ? { alternativas: alternativas.map((alt) => ({ alimentos: alt.alimentos.map(alimentoAPayload) })) } : {}),
    }
  })
}
