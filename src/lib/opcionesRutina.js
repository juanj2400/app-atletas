// =====================================================================
// src/lib/opcionesRutina.js — opciones A y B de una rutina (migración 43). Funciones puras.
//
// Idea: cada día puede tener dos VARIANTES del mismo entrenamiento (p. ej. A = gimnasio, B = casa
// con bandas y mancuernas). El atleta ve las dos y elige cuál trabaja ese día. La opción vive en
// cada ejercicio (`routine_exercises.opcion`) y en cada bloque de cardio (`routine_cardio.opcion`).
//
// Reglas:
//   * Sin opciones (`routines.usa_opciones = false`) todo es opción A: la rutina funciona como siempre.
//   * Una fila sin `opcion` (copias guardadas antes de la migración 43) se lee como A.
//   * Hacer A o B completa el MISMO día de la semana (`routine_day_completions`).
//   * El volumen semanal cuenta solo la opción A (B es el reemplazo del mismo día, no se suma).
//
// Aquí no se toca la pantalla ni la base de datos.
// =====================================================================

export const OPCIONES = ['A', 'B']
export const MAX_LARGO_NOMBRE_OPCION = 30 // sincronizado con el CHECK de routines.opcion_a_nombre / opcion_b_nombre

// 'A' o 'B' de una fila (ejercicio o cardio). Lo que no sea 'B' cuenta como A.
export const opcionDe = (fila) => (fila?.opcion === 'B' ? 'B' : 'A')

export const usaOpciones = (rutina) => Boolean(rutina?.usa_opciones)

// Nombre corto que puso el entrenador ('' si no puso ninguno).
function nombrePropio(rutina, opcion) {
  return String((opcion === 'B' ? rutina?.opcion_b_nombre : rutina?.opcion_a_nombre) ?? '').trim()
}

// "Opción A · Gimnasio" (o solo "Opción A" si no tiene nombre).
export function etiquetaOpcion(rutina, opcion) {
  const propio = nombrePropio(rutina, opcion)
  return propio ? `Opción ${opcion} · ${propio}` : `Opción ${opcion}`
}

// Filas (ejercicios o cardio) de una opción. No muta la lista.
export const filasDeOpcion = (filas, opcion) => (filas ?? []).filter((f) => opcionDe(f) === opcion)

// Cuántos ejercicios y bloques de cardio tiene un día en una opción.
export function conteoOpcion(dia, opcion) {
  return {
    ejercicios: filasDeOpcion(dia?.routine_exercises, opcion).length,
    cardio: filasDeOpcion(dia?.routine_cardio, opcion).length,
  }
}

// Opciones que el atleta puede elegir en un día: solo las que tienen contenido. Sin opciones en la
// rutina, o con una sola con contenido, no hay nada que elegir. Nunca devuelve una lista vacía.
export function opcionesDelDia(dia, rutina) {
  if (!usaOpciones(rutina)) return ['A']
  const conContenido = OPCIONES.filter((o) => {
    const c = conteoOpcion(dia, o)
    return c.ejercicios + c.cardio > 0
  })
  return conContenido.length > 0 ? conContenido : ['A']
}

// Opción en la que el atleta ya anotó series hoy (null si no hay ninguna).
// filas: ejercicios del día (con `id` y `opcion`); logs: series de hoy (con `routine_exercise_id`).
export function opcionConSeries(filas, logs) {
  const opcionPorFila = new Map((filas ?? []).map((f) => [f.id, opcionDe(f)]))
  for (const l of logs ?? []) {
    const opcion = opcionPorFila.get(l.routine_exercise_id)
    if (opcion) return opcion
  }
  return null
}

// Qué opción se muestra: la que ya tiene series hoy manda (no se mezclan A y B en un mismo
// entrenamiento); si no, la que eligió el atleta; si no, la primera disponible.
export function opcionVigente({ opciones, elegida = null, conSeries = null }) {
  if (conSeries && opciones.includes(conSeries)) return conSeries
  if (elegida && opciones.includes(elegida)) return elegida
  return opciones[0] ?? 'A'
}

// "5 ejercicios · 1 bloque de cardio" (solo lo que hay).
export function textoConteo({ ejercicios, cardio }) {
  const partes = []
  if (ejercicios > 0 || cardio === 0) partes.push(`${ejercicios} ${ejercicios === 1 ? 'ejercicio' : 'ejercicios'}`)
  if (cardio > 0) partes.push(`${cardio} ${cardio === 1 ? 'bloque de cardio' : 'bloques de cardio'}`)
  return partes.join(' · ')
}

// Texto de la opción de un día terminado: 'Opción B · Casa', o null si la rutina no usa opciones
// o el día se terminó antes de existir las opciones (opcion = null).
export function textoOpcionHecha(rutina, opcion) {
  if (!usaOpciones(rutina) || !opcion) return null
  return etiquetaOpcion(rutina, opcion === 'B' ? 'B' : 'A')
}

// ¿Una elección guardada del navegador es válida? Devuelve 'A', 'B' o null.
export const opcionValida = (valor) => (valor === 'A' || valor === 'B' ? valor : null)
