// =====================================================================
// src/lib/rotacion.js — rotación de accesorios al empezar un bloque nuevo. Funciones puras.
//
// Solo PROPONE: cada cambio lo confirma el entrenador y se hace con la RPC
// `reemplazar_ejercicio_rutina` (migración 38), que conserva las series y récords por ejercicio.
// Rotan los accesorios (aislados). Básicos, isométricos, halterofilia y fuerza se conservan.
// SEMANAS_SIN_HACER y MAX_PROPUESTAS son criterio propio: ajústalos aquí.
// =====================================================================
import { cumpleRequisitos, inventarioDe } from './equipo.js'
import { sirveEnCasa } from './generadorRutina.js'
import { opcionDe } from './opcionesRutina.js'
import { contraindicado } from './restricciones.js'

export const SEMANAS_SIN_HACER = 12
export const MAX_PROPUESTAS = 3

export function esAccesorioRotable(fila) {
  const e = fila?.exercises
  return Boolean(e) && e.tipo_ejercicio === 'aislado' && !e.es_isometrico && !e.basico_de
    && fila.bloque !== 'halterofilia' && !['fuerza', 'halterofilia'].includes(fila.progresion_tipo)
}

const principales = (ejercicio) => (ejercicio?.musculos ?? []).filter((m) => Number(m.factor) >= 1).map((m) => m.muscle)

function disponibleEn(ejercicio, opcion, gimnasio, casa) {
  if (opcion === 'B') return sirveEnCasa(ejercicio, casa)
  if (!gimnasio) return true
  return cumpleRequisitos(ejercicio, gimnasio) && (ejercicio.implemento === 'peso_corporal' || gimnasio.has(ejercicio.implemento))
}

// rutina: la activa, con routine_days -> routine_exercises (con `exercises`).
// biblioteca: ejercicios con `musculos`. hechos: Set de exercise_id con series en las últimas semanas.
// Devuelve [{ fila, dia, opcion, candidatos: [{ ejercicio, hecho, enRutina }] }].
export function proponerRotacion({ rutina, biblioteca, listaNegra = [], inventario = [], zonas = [], hechos = new Set() }) {
  const porId = new Map(biblioteca.map((e) => [e.id, e]))
  const negra = new Set(listaNegra)
  const gimnasio = inventarioDe(inventario, 'gimnasio')
  const casa = inventarioDe(inventario, 'casa')
  const dias = [...(rutina?.routine_days ?? [])].sort((a, b) => a.orden - b.orden)
  // Sin opciones activadas, las filas B no se usan
  const filasDe = (dia) => (dia.routine_exercises ?? []).filter((f) => rutina.usa_opciones || opcionDe(f) === 'A')
  const enRutina = new Set(dias.flatMap((d) => filasDe(d).map((f) => f.exercise_id)))

  return dias.flatMap((dia) => [...filasDe(dia)]
    .sort((a, b) => opcionDe(a).localeCompare(opcionDe(b)) || a.orden - b.orden)
    .filter(esAccesorioRotable)
    .map((fila) => {
      const opcion = opcionDe(fila)
      const actual = porId.get(fila.exercise_id)
      const musculos = principales(actual)
      const delDia = new Set(filasDe(dia).filter((f) => opcionDe(f) === opcion).map((f) => f.exercise_id))
      const candidatos = biblioteca
        .filter((e) => e.tipo_ejercicio === 'aislado' && !e.es_isometrico && !e.restringido && !e.variante_de_id
          && e.grupo_muscular !== 'Cuerpo completo'
          && !negra.has(e.id) && !delDia.has(e.id) && e.id !== actual?.variante_de_id
          && principales(e).some((m) => musculos.includes(m))
          && disponibleEn(e, opcion, gimnasio, casa) && !contraindicado(e, zonas))
        .map((e) => ({ ejercicio: e, hecho: hechos.has(e.id), enRutina: enRutina.has(e.id) }))
        // Primero lo no hecho en las últimas semanas; luego lo que no está en la rutina
        .sort((a, b) => a.hecho - b.hecho || a.enRutina - b.enRutina
          || (a.ejercicio.implemento == null) - (b.ejercicio.implemento == null)
          || a.ejercicio.nombre.localeCompare(b.ejercicio.nombre, 'es'))
        .slice(0, MAX_PROPUESTAS)
      return { fila, dia: dia.nombre, opcion, candidatos }
    }))
}
