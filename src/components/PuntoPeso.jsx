// =====================================================================
// PuntoPeso — marca de quién anotó cada peso en las gráficas:
//   círculo relleno = medición del entrenador · círculo hueco = check-in del atleta ·
//   cuadrado hueco = check-in corregido por el entrenador.
// Compartido por Tendencia, Oscilación y Evolución. No importa Recharts.
// =====================================================================
import { COLOR } from '../lib/coloresGrafico'
import { AUTOR_CORREGIDO } from '../lib/pesoCombinado'

function Marca({ cx, cy, hueco, corregido }) {
  if (corregido) return <rect x={cx - 4} y={cy - 4} width={8} height={8} stroke={COLOR.peso} strokeWidth={1.5} fill={COLOR.fondo} />
  return <circle cx={cx} cy={cy} r={3.5} stroke={COLOR.peso} strokeWidth={1.5} fill={hueco ? COLOR.fondo : COLOR.peso} />
}

// Serie principal (`peso`): el relleno depende del origen del dato.
export function PuntoPeso({ cx, cy, payload }) {
  if (cx == null || cy == null || payload?.peso == null) return null
  return <Marca cx={cx} cy={cy} hueco={payload.origen === 'checkin'} corregido={payload.corregido} />
}

// Serie aparte (`pesoAtleta`): el check-in de un día que también tiene medición del entrenador.
export function PuntoAtleta({ cx, cy, payload }) {
  if (cx == null || cy == null || payload?.pesoAtleta == null) return null
  return <Marca cx={cx} cy={cy} hueco corregido={payload.atletaCorregido} />
}

export const tieneCorregidos = (filas) => filas.some((f) => f.corregido || f.atletaCorregido)

export function LeyendaAutor({ hayCorregidos = false, children }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR.peso }} />Entrenador
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ border: `1.5px solid ${COLOR.peso}` }} />Atleta (check-in)
      </li>
      {hayCorregidos && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-2 w-2" style={{ border: `1.5px solid ${COLOR.peso}` }} />{AUTOR_CORREGIDO}
        </li>
      )}
      {children}
    </ul>
  )
}
