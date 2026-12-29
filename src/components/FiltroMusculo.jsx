// Selector para ver solo los ejercicios que trabajan un músculo como principal (factor 1).
import { CAMPO } from '../lib/estilos'

export default function FiltroMusculo({ grupos, valor, onCambiar }) {
  return (
    <select value={valor} onChange={(e) => onCambiar(e.target.value)} aria-label="Músculo principal" className={CAMPO}>
      <option value="">Todos los músculos</option>
      {grupos.map((g) => <option key={g.codigo} value={g.codigo}>{g.nombre}</option>)}
    </select>
  )
}
