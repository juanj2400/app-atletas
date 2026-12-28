// =====================================================================
// src/lib/buscarEjercicios.js — búsqueda por nombre. Función pura.
// Sin tildes ni mayúsculas y con las palabras en cualquier orden:
// «banca inclinado» encuentra «Press de banca inclinado».
// =====================================================================
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function coincideNombre(nombre, busqueda) {
  const texto = normalizar(nombre)
  return normalizar(busqueda).split(/\s+/).every((palabra) => texto.includes(palabra))
}
