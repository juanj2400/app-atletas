// =====================================================================
// PuntoPeso — marca de quién anotó cada peso en las gráficas:
//   punto relleno = medición del entrenador · punto hueco = check-in del atleta.
// Compartido por Tendencia, Oscilación y Evolución. No importa Recharts.
// =====================================================================
import { COLOR } from '../lib/coloresGrafico'

function Circulo({ cx, cy, hueco }) {
  return <circle cx={cx} cy={cy} r={3.5} stroke={COLOR.peso} strokeWidth={1.5} fill={hueco ? COLOR.fondo : COLOR.peso} />
}

// Serie principal (`peso`): el relleno depende del origen del dato.
export function PuntoPeso({ cx, cy, payload }) {
  if (cx == null || cy == null || payload?.peso == null) return null
  return <Circulo cx={cx} cy={cy} hueco={payload.origen === 'checkin'} />
}

// Serie aparte (`pesoAtleta`): el check-in de un día que también tiene medición del entrenador.
export function PuntoAtleta({ cx, cy, payload }) {
  if (cx == null || cy == null || payload?.pesoAtleta == null) return null
  return <Circulo cx={cx} cy={cy} hueco />
}

export function LeyendaAutor({ children }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR.peso }} />Entrenador
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ border: `1.5px solid ${COLOR.peso}` }} />Atleta (check-in)
      </li>
      {children}
    </ul>
  )
}
