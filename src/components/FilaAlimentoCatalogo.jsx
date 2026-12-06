// =====================================================================
// FilaAlimentoCatalogo — una fila de la lista de alimentos del catálogo que ve el ATLETA al reemplazar o agregar:
// nombre, estado (crudo/cocido), categoría (si no es «Sugerido»), calorías por 100 g y el botón «Elegir».
// Es de PRESENTACIÓN. `f` es una fila de las RPC `buscar_alimentos_reemplazo` / `buscar_alimentos_agregar`.
// =====================================================================
import { textoCategoria, textoEstado } from '../lib/alimentos'
import { BOTON_SEC } from '../lib/estilos'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

export default function FilaAlimentoCatalogo({ f, onElegir }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-borde bg-superficie p-3">
      <span className="min-w-0">
        <span className="block text-base font-semibold">
          {f.nombre}
          {f.estado !== 'n/a' && <span className="ml-2 text-sm font-normal text-enlace">· {textoEstado(f.estado)}</span>}
          {f.sugerido && <span className="ml-2 rounded-full bg-hundido px-2 py-0.5 align-middle text-xs font-semibold text-exito">Sugerido</span>}
        </span>
        <span className="block text-xs text-suave">
          {!f.sugerido && `${textoCategoria(f.categoria)} · `}{numero(f.calorias)} kcal por 100 g
        </span>
      </span>
      <button type="button" onClick={() => onElegir(f)} className={BOTON_SEC}>Elegir</button>
    </li>
  )
}
