// =====================================================================
// src/lib/alternativas.js — ejercicios sugeridos para reemplazar uno de la propuesta. Función pura.
// Solo entran los que trabajan como principal el mismo músculo y son seguros para este atleta;
// van primero los que se pueden hacer con su equipo y los del mismo tipo.
// =====================================================================
import { cumpleRequisitos, inventarioDe } from './equipo'
import { contraindicado } from './restricciones'
import { sirveEnCasa } from './generadorRutina'

export const MAX_ALTERNATIVAS = 5

const principales = (ej) => (ej?.musculos ?? []).filter((m) => Number(m.factor) >= 1).map((m) => m.muscle)

export function alternativas(fila, biblioteca, { listaNegra = [], zonas = [], inventario = [], usados = [] } = {}) {
  const actual = biblioteca.find((e) => e.id === fila.exercise_id)
  const musculos = new Set(principales(actual))
  const fuera = new Set([...listaNegra, ...usados, fila.exercise_id])
  const casa = fila.opcion === 'B'
  const equipo = inventarioDe(inventario, casa ? 'casa' : 'gimnasio')
  const disponible = (ej) => (casa
    ? sirveEnCasa(ej, equipo)
    : !equipo || ((ej.implemento === 'peso_corporal' || equipo.has(ej.implemento)) && cumpleRequisitos(ej, equipo)))
  return biblioteca
    .filter((ej) => !fuera.has(ej.id) && !ej.restringido && !ej.es_isometrico && !ej.variante_de_id
      && (ej.tipo_ejercicio === 'halterofilia') === (actual?.tipo_ejercicio === 'halterofilia')
      && !contraindicado(ej, zonas) && disponible(ej) && principales(ej).some((m) => musculos.has(m)))
    .sort((a, b) => Number(b.tipo_ejercicio === actual.tipo_ejercicio) - Number(a.tipo_ejercicio === actual.tipo_ejercicio)
      || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, MAX_ALTERNATIVAS)
}
