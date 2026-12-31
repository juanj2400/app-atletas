// Proyección semana a semana de una rutina (solo lectura, se calcula al vuelo, sin SQL).
// Escenario «cumple todo lo programado»: en fuerza y halterofilia es exacto (el plan fija la carga);
// en hipertrofia, series→reps→peso, carga o sin progresión es una simulación sin rendimiento real.
import { configFuerza, planDeFila } from './motores/fuerza.js'
import { ajusteDeRol, rolesParaFrecuencia } from './motores/frecuenciaFuerza.js'
import { calcularVolumen } from './volumen.js'
import { opcionDe } from './opcionesRutina.js'

export const HORIZONTES = [4, 8, 12]
const FACTOR_TM = 0.9 // el esquema de fuerza usa % del Training Max (= 90 % del 1RM)
const a1RM = (pctTM) => Math.round(pctTM * FACTOR_TM * 10) / 10

// Fuerza repetida en varios días: el motor reparte pesado/ligero/medio y los demás días siguen la configuración
// del primero. Sin esto las gráficas contaban todos los días como pesados.
export function prepararDias(dias, clave = 'ejercicios') {
  const grupos = new Map()
  for (const d of dias) {
    for (const f of d[clave]) {
      if (f.progresion_tipo !== 'fuerza') continue
      const k = `${f.exercise_id}|${opcionDe(f)}`
      grupos.set(k, [...(grupos.get(k) ?? []), f])
    }
  }
  const marcas = new Map()
  for (const lista of grupos.values()) {
    const roles = rolesParaFrecuencia(lista.length)
    lista.forEach((f, i) => marcas.set(f, { rol: roles[i], autoridad: lista[0] }))
  }
  return dias.map((d) => ({ ...d, [clave]: d[clave].map((f) => (marcas.has(f) ? { ...f, frecuencia: marcas.get(f) } : f)) }))
}

// Semana `w` (0 = semana 1 del bloque) de una fila de fuerza sin plan propio, tal como la calcula el motor.
function proyectarFuerza(f, w) {
  const { planes, desfase } = configFuerza(f.frecuencia?.autoridad ?? f)
  const p = planes[(w + desfase) % planes.length]
  const aj = p.descarga ? { pct: 0, series: 0 } : ajusteDeRol(f.frecuencia?.rol ?? 'unico')
  return { series: aj.series ? Math.max(2, p.series + aj.series) : p.series, reps: p.reps, pct: a1RM(p.pct + aj.pct), descarga: p.descarga }
}

function repsBase(f) { return Number(f.reps_min ?? f.reps_max) || 0 }

// w: semana 0-based. pct = % del 1RM estimado (null si no hay referencia).
export function proyectarFila(f, w) {
  const series = Number(f.series) || 0
  const propio = planDeFila(f)
  if (propio) { const p = propio[(w + (f.progresion_tipo === 'fuerza' ? (Number(f.fuerza_semana_inicial) || 1) - 1 : 0)) % propio.length]; return { series: p.series, reps: p.reps, pct: p.pct, descarga: p.descarga } }
  if (f.progresion_tipo === 'fuerza') return proyectarFuerza(f, w)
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
  const preparados = prepararDias(dias)
  return Array.from({ length: semanas }, (_, w) => {
    let nl = 0, series = 0, ponderado = 0, conPct = 0
    const porDia = preparados.map((d) => ({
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
