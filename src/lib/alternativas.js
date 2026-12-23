// =====================================================================
// src/lib/alternativas.js — ejercicios sugeridos para reemplazar uno de la propuesta. Función pura.
// Solo entran los que trabajan como principal el mismo músculo y son seguros para este atleta y posibles con su
// equipo. Se ordenan por PARECIDO DE ESTÍMULO (qué tanto se parece cómo reparten el trabajo entre músculos, el
// patrón de movimiento, el tipo y el implemento) y cada una trae el EFECTO en las series semanales por músculo.
// Criterio propio de partida (no una norma): el entrenador siempre puede buscar otro ejercicio.
// =====================================================================
import { cumpleRequisitos, inventarioDe } from './equipo'
import { contraindicado } from './restricciones'
import { sirveEnCasa } from './generadorRutina'
import { patronDe } from './patrones'

export const MAX_ALTERNATIVAS = 5

const principales = (ej) => (ej?.musculos ?? []).filter((m) => Number(m.factor) >= 1).map((m) => m.muscle)
const vectorDe = (ej) => new Map((ej?.musculos ?? []).map((m) => [m.muscle, Number(m.factor)]))

// Coseno entre los reparto de músculos de dos ejercicios: 1 = reparten igual el trabajo, 0 = nada en común.
export function similitudMusculos(a, b) {
  const va = vectorDe(a)
  const vb = vectorDe(b)
  let punto = 0
  for (const [m, f] of va) punto += f * (vb.get(m) ?? 0)
  const norma = (v) => Math.sqrt([...v.values()].reduce((t, f) => t + f * f, 0))
  const d = norma(va) * norma(vb)
  return d === 0 ? 0 : punto / d
}

// 0–100: 60 % reparto muscular, 15 % mismo patrón de movimiento, 15 % mismo tipo, 10 % mismo implemento.
export function parecidoEstimulo(actual, cand) {
  const patron = patronDe(actual)
  const mismoPatron = Boolean(patron) && patron === patronDe(cand)
  const mismoTipo = actual?.tipo_ejercicio === cand?.tipo_ejercicio
  const mismoImplemento = Boolean(actual?.implemento) && actual.implemento === cand?.implemento
  const puntos = 0.6 * similitudMusculos(actual, cand) + 0.15 * mismoPatron + 0.15 * mismoTipo + 0.1 * mismoImplemento
  return { parecido: Math.round(puntos * 100), motivos: [mismoPatron && 'mismo patrón', mismoTipo && 'mismo tipo', mismoImplemento && 'mismo implemento'].filter(Boolean) }
}

// Cambio en las series semanales de cada músculo si la fila pasa de `actual` a `cand` (las indirectas cuentan por su factor).
// Solo devuelve cambios de al menos media serie, de mayor a menor. nombres: Map codigo -> nombre (opcional).
export function efectoEnVolumen(fila, actual, cand, nombres = new Map()) {
  const va = vectorDe(actual)
  const vb = vectorDe(cand)
  const series = Number(fila?.series) || 0
  return [...new Set([...va.keys(), ...vb.keys()])]
    .map((muscle) => ({ muscle, nombre: nombres.get(muscle) ?? muscle, delta: Math.round(((vb.get(muscle) ?? 0) - (va.get(muscle) ?? 0)) * series * 10) / 10 }))
    .filter((e) => Math.abs(e.delta) >= 0.5)
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
}

export function alternativas(fila, biblioteca, { listaNegra = [], zonas = [], inventario = [], usados = [], grupos = [] } = {}) {
  const actual = biblioteca.find((e) => e.id === fila.exercise_id)
  const musculos = new Set(principales(actual))
  const fuera = new Set([...listaNegra, ...usados, fila.exercise_id])
  const casa = fila.opcion === 'B'
  const equipo = inventarioDe(inventario, casa ? 'casa' : 'gimnasio')
  const nombres = new Map(grupos.map((g) => [g.codigo, g.nombre]))
  const disponible = (ej) => (casa
    ? sirveEnCasa(ej, equipo)
    : !equipo || ((ej.implemento === 'peso_corporal' || equipo.has(ej.implemento)) && cumpleRequisitos(ej, equipo)))
  return biblioteca
    .filter((ej) => !fuera.has(ej.id) && !ej.restringido && !ej.es_isometrico && !ej.variante_de_id
      && (ej.tipo_ejercicio === 'halterofilia') === (actual?.tipo_ejercicio === 'halterofilia')
      && !contraindicado(ej, zonas) && disponible(ej) && principales(ej).some((m) => musculos.has(m)))
    .map((ej) => ({ ...ej, ...parecidoEstimulo(actual, ej), efecto: efectoEnVolumen(fila, actual, ej, nombres) }))
    .sort((a, b) => b.parecido - a.parecido || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, MAX_ALTERNATIVAS)
}
