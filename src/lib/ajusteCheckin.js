// =====================================================================
// src/lib/ajusteCheckin.js — alimentos que el atleta anota en el check-in para explicar por qué
// consumió MÁS o MENOS calorías de las estipuladas ayer (migración 28).
//
// Funciones puras (sin pantalla ni base de datos).
//   'mas'   -> lo que comió DE MÁS (suma a su plan)      'menos' -> lo que dejó de comer (resta)
// Cada alimento sale del catálogo (RPC buscar_alimentos_checkin) y se mide en GRAMOS o en
// PORCIONES genéricas ("2 huevos"). Las calorías que se ven aquí son una VISTA PREVIA: la base
// de datos las vuelve a calcular al guardar (trigger calcular_ajuste_checkin) y manda ella.
// =====================================================================
import { aNumero } from './numeros'

export const MAX_ALIMENTOS_AJUSTE = 30
export const MAX_GRAMOS_AJUSTE = 5000
export const MAX_PORCIONES_AJUSTE = 50

let contador = 0
const nuevaClave = () => `aj${++contador}`

const redondear1 = (n) => Math.round(n * 10) / 10

// { modo: 'gramos' | 'porciones', cantidad } -> gramos
export function gramosDeItem(item) {
  return item.modo === 'porciones' ? redondear1(item.cantidad * item.porcionG) : item.cantidad
}

// Calorías de un alimento anotado (1 decimal, igual que la base de datos).
export function caloriasDeItem(item) {
  return redondear1((item.calorias * gramosDeItem(item)) / 100)
}

export function totalAjuste(items) {
  return redondear1(items.reduce((s, it) => s + caloriasDeItem(it), 0))
}

// Lee la cantidad escrita. Devuelve { valor } o { error } (en español).
export function leerCantidad({ modo, texto, alimento }) {
  const n = aNumero(texto)
  if (n === null) return { error: modo === 'porciones' ? 'Escribe cuántas porciones.' : 'Escribe los gramos.' }
  if (Number.isNaN(n) || n <= 0) return { error: 'Escribe un número mayor que 0.' }
  if (modo === 'porciones') {
    if (alimento.porcion_g == null) return { error: 'Este alimento no tiene porción definida: anótalo en gramos.' }
    if (n > MAX_PORCIONES_AJUSTE) return { error: `Las porciones no pueden pasar de ${MAX_PORCIONES_AJUSTE}.` }
    if (Math.round(n * 4) / 4 !== n) return { error: 'Usa porciones enteras o en cuartos (0,25 · 0,5 · 0,75).' }
  } else if (n > MAX_GRAMOS_AJUSTE) {
    return { error: `Los gramos no pueden pasar de ${MAX_GRAMOS_AJUSTE.toLocaleString('es-CO')}.` }
  }
  return { valor: n }
}

// Fila de la lista a partir de un alimento devuelto por la búsqueda y la cantidad ya validada.
export function itemDeAlimento(alimento, modo, cantidad) {
  return {
    clave: nuevaClave(),
    foodId: alimento.id,
    nombre: alimento.nombre,
    estado: alimento.estado,
    calorias: Number(alimento.calorias),
    porcionG: alimento.porcion_g == null ? null : Number(alimento.porcion_g),
    porcionNombre: alimento.porcion_nombre ?? null,
    modo,
    cantidad,
  }
}

// "2 × 1 huevo mediano (100 g)" o "150 g"
export function textoCantidadItem(item) {
  const g = gramosDeItem(item).toLocaleString('es-CO', { maximumFractionDigits: 1 })
  if (item.modo === 'porciones') {
    const n = item.cantidad.toLocaleString('es-CO', { maximumFractionDigits: 2 })
    return `${n} × ${item.porcionNombre} (${g} g)`
  }
  return `${g} g`
}

// Lo que se envía en el check-in: SOLO el alimento y la cantidad (la base calcula las calorías).
export function aPayloadAjuste(items) {
  return items.map((it) => (
    it.modo === 'porciones' ? { food_id: it.foodId, porciones: it.cantidad } : { food_id: it.foodId, gramos: it.cantidad }
  ))
}

// ¿Se puede anotar alimentos con esta respuesta de calorías?
export const admiteAlimentos = (cumplimiento) => cumplimiento === 'mas' || cumplimiento === 'menos'
