// =====================================================================
// src/lib/secciones.js — pliometría y estiramientos van en su propia sección del día. Puro.
// La sección sale del EJERCICIO (grupo o nombre, lib/filtrosEjercicio.js), no de una columna nueva:
// las filas siguen en `routine_exercises` y se registran igual que siempre.
// =====================================================================
import { categoriaDe } from './filtrosEjercicio.js'

export const SECCIONES = [
  { valor: 'principal', titulo: 'Entrenamiento' },
  { valor: 'pliometria', titulo: 'Pliometría' },
  { valor: 'estiramientos', titulo: 'Estiramientos y movilidad' },
]

// Un ejercicio de halterofilia nunca se va a otra sección, aunque su nombre diga «salto».
export function seccionDe(ejercicio) {
  if (!ejercicio || ejercicio.tipo_ejercicio === 'halterofilia') return 'principal'
  const categoria = categoriaDe(ejercicio)
  return categoria === 'pliometria' || categoria === 'estiramientos' ? categoria : 'principal'
}

export const seccionDeFila = (fila) => seccionDe(fila.exercises)
