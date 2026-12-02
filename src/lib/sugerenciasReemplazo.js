// =====================================================================
// src/lib/sugerenciasReemplazo.js — qué alimentos se SUGIEREN al atleta al reemplazar uno (migración 45).
// Funciones PURAS (sin IA, sin base de datos).
//
// El atleta puede elegir CUALQUIER alimento del catálogo; aquí solo se decide cuáles van primero y con la
// marca «Sugerido». Un alimento es sugerido cuando cumple las dos cosas:
//   1. Es PARECIDO al original: la base de datos ya lo marca (`sugerido` = misma categoría y mismo macro
//      dominante, p. ej. pollo -> pavo o atún, no pollo -> banano).
//   2. ENCAJA con la comida: desayuno, almuerzo o cena según la heurística por nombre y categoría de
//      `clasificarAlimento` (la misma del armado automático; el catálogo no guarda el momento del día).
//      Si la comida tiene otro nombre (merienda, media mañana...) este criterio se omite.
// Los sugeridos se ordenan por cercanía al original en su macro dominante (g por 100 g). Es criterio
// propio, no una norma nutricional: por eso el atleta siempre puede elegir otro.
// =====================================================================
import { clasificarAlimento } from './armarComidas'
import { criterioDeReemplazo } from './reemplazos'

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Campo de `foods` (por 100 g) de cada criterio de reemplazo.
const CAMPO_POR_CRITERIO = { calorias: 'calorias', proteina: 'proteina_g', carbohidratos: 'carbohidratos_g', grasas: 'grasas_g' }

// «Desayuno», «  almuerzo » o «Cena» -> 'desayuno' | 'almuerzo' | 'cena'; cualquier otro nombre -> null.
export function comidaDeNombre(nombre) {
  const n = norm(nombre)
  if (/\bdesayuno\b/.test(n)) return 'desayuno'
  if (/\balmuerzo\b/.test(n)) return 'almuerzo'
  if (/\bcena\b/.test(n)) return 'cena'
  return null
}

// ¿El alimento (fila de `foods`) tiene sentido en esa comida? Sin comida conocida, sí. Sin macros válidos, no.
export function encajaEnComida(alimento, comida) {
  if (!comida) return true
  const clase = clasificarAlimento(alimento)
  return Boolean(clase) && clase.comidas.includes(comida)
}

// Ordena y marca la lista que devuelve la base (`buscar_alimentos_reemplazo`). No muta lo que recibe.
//   lista     filas de `foods` con `sugerido` (parecido, lo calcula la base)
//   original  el alimento tal como lo ve el atleta ({ base }), para medir la cercanía
//   comida    nombre de la comida donde está («Almuerzo»)
// Devuelve las mismas filas con `sugerido` final (parecido Y encaja): primero los sugeridos (más cercanos
// primero) y después el resto en el orden que ya traía (misma categoría antes que las demás).
export function ordenarReemplazos(lista, { original, comida } = {}) {
  const momento = comidaDeNombre(comida)
  const campo = CAMPO_POR_CRITERIO[criterioDeReemplazo(original)]
  const referencia = Number(original?.base?.[campo])

  const marcadas = lista.map((f) => ({ ...f, sugerido: f.sugerido === true && encajaEnComida(f, momento) }))
  const distancia = (f) => (Number.isFinite(referencia) ? Math.abs(Number(f[campo]) - referencia) : 0)

  const sugeridos = marcadas
    .filter((f) => f.sugerido)
    .sort((x, y) => distancia(x) - distancia(y) || String(x.nombre).localeCompare(String(y.nombre), 'es'))
  const otros = marcadas.filter((f) => !f.sugerido)
  return [...sugeridos, ...otros]
}
