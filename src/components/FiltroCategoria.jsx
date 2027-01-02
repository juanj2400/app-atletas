// Botones para filtrar ejercicios por categoría, con cuántos hay en cada una.
import { CATEGORIAS } from '../lib/filtrosEjercicio'

export default function FiltroCategoria({ ejercicios, valor, onCambiar }) {
  return (
    <div role="group" aria-label="Categoría de ejercicio" className="flex flex-wrap gap-2">
      {CATEGORIAS.filter((c) => c.valor === '' || valor === c.valor || ejercicios.some(c.cumple)).map((c) => (
        <button key={c.valor} type="button" aria-pressed={valor === c.valor} onClick={() => onCambiar(c.valor)}
          className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${valor === c.valor ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`}>
          {c.etiqueta} ({ejercicios.filter(c.cumple).length})
        </button>
      ))}
    </div>
  )
}
