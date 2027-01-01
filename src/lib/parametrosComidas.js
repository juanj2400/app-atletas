// =====================================================================
// src/lib/parametrosComidas.js — parámetros del generador de comidas: número de comidas, alimentos
// obligatorios, alimentos prohibidos, palabras a evitar y restricciones rápidas. Funciones PURAS.
//
// OJO: las restricciones se deducen del NOMBRE y la categoría del alimento (el catálogo no guarda
// ingredientes ni alérgenos). Es una ayuda para filtrar, NO una garantía para alergias.
// =====================================================================
export const PARAMETROS_INICIALES = { numComidas: 3, obligatorios: [], prohibidos: [], palabras: '', restricciones: [] }

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const CERDO = /cerdo|tocino|tocineta|jamon(?! de pavo)|chorizo|salchich|chicharron|costill|morcilla|longaniza/
const CARNES = /pollo|\bres\b|carne|pavo|ternera|higado|mondongo|hamburguesa|perro caliente|nuggets|salami|mortadela|pepperoni|sobrebarriga|lomo|pechuga|muslo|sancocho|ajiaco/
const PESCADO = /atun|salmon|tilapia|pescado|trucha|camaron|sardina|bagre|mojarra|marisco|calamar|pulpo|langostino|cangrejo|surimi|ceviche/
const LACTEO = /(?<!coco |almendras? |soya |avena )\bleche\b(?! de (coco|almendra|soya|avena))|queso|yogur|kefir|cuajada|requeson|whey|mantequilla(?! de mani)|crema de leche|arequipe|helado/
const HUEVO = /huevo|omelette|pericos|mayonesa|tortilla espanola/
const GLUTEN = /\bpan\b|trigo|pasta|espagueti|fideo|galleta|ponque|pizza|hamburguesa|lasana|cebada|centeno|croissant|panqueque|hot cake|tostada|avena|granola|cereal|muesli|cuscus|seitan|\bdona\b|perro caliente|apanad/
const FRUTOS_SECOS = /\bmani\b|nuez|nueces|almendra|avellana|pistacho|maranon|granola/

export const RESTRICCIONES = [
  { clave: 'sin_lacteos', etiqueta: 'Sin lácteos', choca: (n, c) => LACTEO.test(n) || (c === 'lacteo' && !/coco|almendra|soya|avena|vegetal/.test(n)) },
  { clave: 'sin_huevo', etiqueta: 'Sin huevo', choca: (n) => HUEVO.test(n) },
  { clave: 'sin_gluten', etiqueta: 'Sin gluten', choca: (n) => GLUTEN.test(n) },
  { clave: 'sin_frutos_secos', etiqueta: 'Sin frutos secos', choca: (n) => FRUTOS_SECOS.test(n) },
  { clave: 'sin_cerdo', etiqueta: 'Sin cerdo', choca: (n) => CERDO.test(n) },
  { clave: 'sin_pescado', etiqueta: 'Sin pescado ni mariscos', choca: (n) => PESCADO.test(n) },
  { clave: 'vegetariano', etiqueta: 'Vegetariano', choca: (n) => CERDO.test(n) || CARNES.test(n) || PESCADO.test(n) },
]

// Por qué un alimento no se puede usar (texto corto) o null si sí se puede.
export function motivoExclusion(alimento, { prohibidos = [], palabras = '', restricciones = [] }) {
  const n = norm(alimento.nombre)
  // Se compara también por nombre: el mismo alimento tiene otro id en crudo y en cocido.
  if (prohibidos.some((p) => p.id === alimento.id || norm(p.nombre) === n)) return 'prohibido'
  const palabra = String(palabras).split(',').map((p) => norm(p).trim()).find((p) => p.length >= 3 && n.includes(p))
  if (palabra) return `contiene «${palabra}»`
  const regla = RESTRICCIONES.find((r) => restricciones.includes(r.clave) && r.choca(n, alimento.categoria))
  return regla ? regla.etiqueta.toLowerCase() : null
}
