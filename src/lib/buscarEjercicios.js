// =====================================================================
// src/lib/buscarEjercicios.js — búsqueda por nombre. Función pura.
// Sin tildes ni mayúsculas y con las palabras en cualquier orden:
// «banca inclinado» encuentra «Press de banca inclinado».
// «y» e «i» valen igual («hyperextension») y se ignoran «and», «&» y «y» («clean and jerk»).
// =====================================================================
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const CONECTORES = new Set(['and', '&', 'y'])
const equivaler = (t) => t.replace(/y/g, 'i')

export function coincideNombre(nombre, busqueda) {
  const texto = equivaler(normalizar(nombre))
  return normalizar(busqueda).split(/\s+/).filter((p) => !CONECTORES.has(p)).every((p) => texto.includes(equivaler(p)))
}

// ¿El ejercicio trabaja ese músculo como principal? `musculos`: filas de exercise_muscles de ESE ejercicio.
// Sin músculo elegido pasan todos.
export const trabajaMusculo = (musculos, codigo) =>
  !codigo || (musculos ?? []).some((m) => m.muscle === codigo && Number(m.factor) >= 1)
