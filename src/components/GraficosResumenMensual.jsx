// =====================================================================
// Gráficos pequeños del resumen mensual, dibujados con SVG a mano (sin Recharts: así no pesan
// ni necesitan carga perezosa). Solo usan los colores del tema (`var(--color-*)`).
// =====================================================================
import { useEffect, useId, useState } from 'react'

// Anillo de progreso: sesiones hechas frente a las planificadas.
export function AnilloSesiones({ valor, total }) {
  const R = 54
  const C = 2 * Math.PI * R
  const proporcion = total > 0 ? Math.min(1, valor / total) : 1
  const [montado, setMontado] = useState(false)
  useEffect(() => {
    const t = requestAnimationFrame(() => setMontado(true))
    return () => cancelAnimationFrame(t)
  }, [])
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0" role="img" aria-label={total ? `${valor} sesiones de ${total} planificadas` : `${valor} sesiones completadas`}>
      <circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-borde)" strokeWidth="12" />
      <circle
        cx="70" cy="70" r={R} fill="none" stroke="var(--color-exito)" strokeWidth="12" strokeLinecap="round"
        strokeDasharray={C} strokeDashoffset={montado ? C * (1 - proporcion) : C}
        transform="rotate(-90 70 70)" className="resumen-anillo"
      />
      <text x="70" y="76" textAnchor="middle" fontSize="38" fontWeight="700" fill="var(--color-texto)">{valor}</text>
      <text x="70" y="96" textAnchor="middle" fontSize="12" fill="var(--color-suave)">{total ? `de ${total}` : 'sesiones'}</text>
    </svg>
  )
}

// Línea suave del peso del mes con relleno degradado.
export function LineaPeso({ puntos }) {
  const id = useId().replace(/:/g, '')
  if (puntos.length < 2) return null
  const W = 300, H = 84, P = 8
  const dia = (p) => Number(p.fecha.slice(8, 10))
  const x0 = dia(puntos[0])
  const x1 = Math.max(dia(puntos[puntos.length - 1]), x0 + 1)
  const pesos = puntos.map((p) => p.peso)
  const min = Math.min(...pesos)
  const max = Math.max(...pesos)
  const rango = max - min || 1
  const X = (p) => P + ((dia(p) - x0) / (x1 - x0)) * (W - 2 * P)
  const Y = (p) => P + (1 - (p.peso - min) / rango) * (H - 2 * P)
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${X(p).toFixed(1)} ${Y(p).toFixed(1)}`).join(' ')
  const ultimo = puntos[puntos.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-20 w-full" role="img" aria-label="Evolución de tu peso durante el mes" preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--color-enlace)', stopOpacity: 0.35 }} />
          <stop offset="100%" style={{ stopColor: 'var(--color-enlace)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`${linea} L${X(ultimo).toFixed(1)} ${H} L${X(puntos[0]).toFixed(1)} ${H} Z`} fill={`url(#${id})`} />
      <path d={linea} fill="none" stroke="var(--color-enlace)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={X(ultimo)} cy={Y(ultimo)} r="4" fill="var(--color-enlace)" />
    </svg>
  )
}

const colorSueno = (h) => (h >= 7 ? 'var(--color-exito)' : h >= 6 ? 'var(--color-enlace)' : 'var(--color-alerta)')

// Barras del sueño promedio por bloque de 7 días, con la línea de referencia de 7 h.
export function BarrasSueno({ semanas }) {
  const W = 260, H = 118, BASE = 92, ALTO = 70, ANCHO = 38
  const paso = W / semanas.length
  const y7 = BASE - (7 / 10) * ALTO
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" role="img" aria-label={`Sueño promedio por semana: ${semanas.map((h) => (h == null ? 'sin datos' : `${h} horas`)).join(', ')}`}>
      <line x1="0" x2={W} y1={y7} y2={y7} stroke="var(--color-suave)" strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />
      <text x={W} y={y7 - 4} textAnchor="end" fontSize="10" fill="var(--color-suave)">7 h</text>
      {semanas.map((h, i) => {
        const cx = paso * i + paso / 2
        const alto = h == null ? 0 : (Math.min(h, 10) / 10) * ALTO
        return (
          <g key={i}>
            <rect x={cx - ANCHO / 2} y={BASE - 3} width={ANCHO} height="3" rx="1.5" fill="var(--color-borde)" />
            {h != null && <rect x={cx - ANCHO / 2} y={BASE - alto} width={ANCHO} height={alto} rx="6" fill={colorSueno(h)} />}
            {h != null && <text x={cx} y={BASE - alto - 5} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-texto)">{String(h).replace('.', ',')}</text>}
            <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-suave)">Sem {i + 1}</text>
          </g>
        )
      })}
    </svg>
  )
}
