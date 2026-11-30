// =====================================================================
// src/lib/filtrarAtletas.js — filtra la lista de atletas por nombre (puro, sin red).
// Sin tildes ni mayúsculas: escribir "JOSE" encuentra "José Pérez". Cada palabra escrita
// debe aparecer en el nombre (en cualquier orden): "perez jo" encuentra "José Pérez".
// Con el cuadro vacío devuelve la lista completa. No muta la lista recibida.
// =====================================================================
import { normalizarBusqueda } from './records'

export function filtrarAtletasPorNombre(atletas, texto) {
  const palabras = normalizarBusqueda(texto).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return atletas
  return atletas.filter((a) => {
    const nombre = normalizarBusqueda(a.nombre_completo)
    return palabras.every((p) => nombre.includes(p))
  })
}
