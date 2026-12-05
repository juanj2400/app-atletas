// =====================================================================
// ListaOrdenable — la lista (<ul>) de ejercicios de un día. Con `activo` cada tarjeta recibe un asa para
// arrastrarla (ver lib/useOrdenArrastrable.js); sin `activo` es una lista normal.
//   filas       ejercicios en el orden que llega de la base de datos.
//   alSoltar    async (idsNuevos) => boolean: guarda el orden nuevo (si devuelve false se deshace).
//   renderFila  (fila, indice, ordenable) => <li>: `ordenable` es null si el modo está apagado.
// =====================================================================
import useOrdenArrastrable from '../lib/useOrdenArrastrable'

export default function ListaOrdenable({ filas, activo, alSoltar, renderFila }) {
  const { orden, propsDe } = useOrdenArrastrable({ ids: filas.map((f) => f.id), activo, alSoltar })
  const porId = new Map(filas.map((f) => [f.id, f]))
  const visibles = orden.map((id) => porId.get(id)).filter(Boolean)
  return (
    <ul className="flex flex-col gap-3">
      {visibles.map((fila, i) => renderFila(fila, i, propsDe(fila.id)))}
    </ul>
  )
}
