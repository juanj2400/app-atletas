// Proyección semana a semana de una rutina (solo lectura, se calcula al vuelo, sin SQL).
// Escenario «cumple todo lo programado»: en fuerza y halterofilia es exacto (el plan fija la carga);
// en hipertrofia, series→reps→peso, carga o sin progresión es una simulación sin rendimiento real.
import { ESQUEMAS_FUERZA, ESQUEMA_POR_DEFECTO, planDeFila } from './motores/fuerza.js'
import { calcularVolumen } from './volumen.js'
import { opcionDe } from './opcionesRutina.js'

export const HORIZONTES = [4, 8, 12]
const FACTOR_TM = 0.9 // el esquema de fuerza usa % del Training Max (= 90 % del 1RM)

function repsBase(f) { return Number(f.reps_min ?? f.reps_max) || 0 }

// w: semana 0-based. pct = % del 1RM estimado (null si no hay referencia).
export function proyectarFila(f, w) {
  const series = Number(f.series) || 0
  const propio = planDeFila(f)
  if (propio) { const p = propio[(w + (f.progresion_tipo === 'fuerza' ? (Number(f.fuerza_semana_inicial) || 1) - 1 : 0)) % propio.length]; return { series: p.series, reps: p.reps, pct: p.pct } }
  if (f.progresion_tipo === 'fuerza') {
    const esquema = ESQUEMAS_FUERZA[f.fuerza_esquema ?? ESQUEMA_POR_DEFECTO] ?? ESQUEMAS_FUERZA[ESQUEMA_POR_DEFECTO]
    const s = esquema.semanas[((Number(f.fuerza_semana_inicial) || 1) - 1 + w) % esquema.semanas.length]
    return { series: s.series, reps: s.reps, pct: Math.round(s.pct * FACTOR_TM) }
  }
  if (f.progresion_tipo === 'halterofilia') return { series, reps: repsBase(f), pct: f.porcentaje_rm == null ? null : Number(f.porcentaje_rm) }
  const min = repsBase(f), max = Number(f.reps_max) || min
  if (f.progresion_tipo === 'hipertrofia' && max > min) return { series, reps: min + (w % (max - min + 1)), pct: null }
  if (f.progresion_tipo === 'triple' && max > min) {
    const sMin = Math.min(series, Number(f.escalera?.series_min) || Math.max(1, series - 2))
    let s = sMin, r = min
    for (let i = 0; i < w; i++) {
      if (s < series) s++
      else if (r < max) r++
      else { s = sMin; r = min }
    }
    return { series: s, reps: r, pct: null }
  }
  return { series, reps: min, pct: null }
}

// dias: [{ ejercicios: [...] }]; musculos/grupos como en calcularVolumen. Devuelve una entrada por semana.
export function proyectarRutina({ dias, semanas, musculos, grupos }) {
  const filas = dias.flatMap((d) => d.ejercicios).filter((f) => opcionDe(f) === 'A')
  return Array.from({ length: semanas }, (_, w) => {
    let nl = 0, series = 0, ponderado = 0, conPct = 0
    const porDia = dias.map((d) => ({
      routine_exercises: d.ejercicios.map((f) => {
        const p = proyectarFila(f, w)
        if (opcionDe(f) === 'A') {
          const rep = p.series * p.reps
          nl += rep; series += p.series
          if (p.pct != null && rep > 0) { ponderado += p.pct * rep; conPct += rep }
        }
        return { ...f, series: p.series }
      }),
    }))
    const musculo = Object.fromEntries(calcularVolumen({ dias: porDia, musculos, grupos }).filas.map((v) => [v.codigo, v.total]))
    return { semana: w + 1, reps: nl, series, intensidad: conPct ? Math.round(ponderado / conPct) : null, cobertura: nl ? Math.round((conPct / nl) * 100) : 0, musculo }
  })
}

export const hayFilasConPorcentaje = (dias) => dias.some((d) => d.ejercicios.some((f) => ['fuerza', 'halterofilia'].includes(f.progresion_tipo)))
