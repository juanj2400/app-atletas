// =====================================================================
// src/lib/queDeboSentir.js — lógica pura de «Qué debo sentir» (vista de entrenamiento del atleta).
// Junta los músculos de un ejercicio (exercise_muscles) con sus nombres (muscle_groups).
// Factor 1 = principal; menos de 1 = ayuda (misma regla que textoFactor en admin/Ejercicios.jsx).
// =====================================================================

// filas: [{ exercise_id, muscle, factor }]; grupos: [{ codigo, nombre }].
// Devuelve { principales: [nombre], secundarios: [nombre] }, del factor mayor al menor.
export function musculosDeEjercicio(filas, grupos) {
  const nombres = new Map((grupos ?? []).map((g) => [g.codigo, g.nombre]))
  const ordenadas = [...(filas ?? [])].sort((a, b) => Number(b.factor) - Number(a.factor))
  const nombre = (f) => nombres.get(f.muscle) ?? f.muscle
  return {
    principales: ordenadas.filter((f) => Number(f.factor) >= 1).map(nombre),
    secundarios: ordenadas.filter((f) => Number(f.factor) < 1).map(nombre),
  }
}

// Devuelve el mapa exercise_id -> { principales, secundarios } para todos los ejercicios pedidos.
export function musculosPorEjercicio(filas, grupos) {
  const porEjercicio = new Map()
  for (const f of filas ?? []) {
    if (!porEjercicio.has(f.exercise_id)) porEjercicio.set(f.exercise_id, [])
    porEjercicio.get(f.exercise_id).push(f)
  }
  return new Map([...porEjercicio].map(([id, lista]) => [id, musculosDeEjercicio(lista, grupos)]))
}
