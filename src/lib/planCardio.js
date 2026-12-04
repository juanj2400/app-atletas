// =====================================================================
// src/lib/planCardio.js — reparte el cardio de la semana junto a las pesas. Funciones puras.
//
// Los minutos, las zonas de pulsaciones y el umbral de «carga alta» son criterio propio de
// partida (no normas): están juntos para ajustarlos sin tocar la lógica.
// Regla: nada de intervalos ni alto impacto antes de pierna pesada o halterofilia.
// =====================================================================
import { fcMaxima } from './cardio.js'

export const MAX_DIAS_CARDIO = 7

export const OBJETIVOS_CARDIO = [
  { valor: 'salud', etiqueta: 'Salud y recuperación', minutos: 30, pct: [60, 70], intenso: false },
  { valor: 'grasa', etiqueta: 'Perder grasa', minutos: 35, pct: [65, 75], intenso: false },
  { valor: 'condicion', etiqueta: 'Condición física', minutos: 20, pct: [75, 90], intenso: true },
]
export const IMPACTOS_CARDIO = [
  { valor: 'bajo', etiqueta: 'Bajo impacto' },
  { valor: 'mixto', etiqueta: 'Mixto' },
  { valor: 'alto', etiqueta: 'Alto impacto' },
]
export const MOMENTOS_CARDIO = [
  { valor: 'despues', etiqueta: 'Después de pesas' },
  { valor: 'aparte', etiqueta: 'Otra sesión del día' },
  { valor: 'dias', etiqueta: 'Días propios' },
]

// A partir de aquí se recorta volumen de aislamiento de pierna.
export const CARGA_ALTA = { sesionesExigentes: 3, minutos: 180 }

const NOTAS_MOMENTO = {
  despues: 'Al final, después de las pesas.',
  aparte: 'En otra sesión del día, ojalá con 6 horas o más de separación de las pesas.',
  dias: 'Día solo de cardio. Si es exigente, no lo hagas el día antes de pierna pesada o halterofilia.',
}

const entre = (n, min, max) => Math.min(max, Math.max(min, n))

// Elige en qué días de pesas va el cardio: primero los que no limitan la intensidad y no son de pierna.
function elegirDias(pesados, cuantos, limitado) {
  return pesados
    .map((pesado, i) => ({ i, nota: (limitado(i) ? 2 : 0) + (pesado ? 1 : 0) }))
    .sort((a, b) => a.nota - b.nota || b.i - a.i)
    .slice(0, cuantos)
    .map((x) => x.i)
    .sort((a, b) => a - b)
}

// cardio: { dias: 0–7, objetivo, impacto, momento, minutos?, maquina? }
// pesados: un booleano por día de pesas (pierna pesada o halterofilia). edad: años o null.
// Devuelve { enDias: Map(índice -> sesión), propios: [sesión], cargaAlta, avisos }.
export function planificarCardio(cardio, pesados, edad = null) {
  const vacio = { enDias: new Map(), propios: [], cargaAlta: false, avisos: [] }
  const total = entre(Math.trunc(Number(cardio?.dias) || 0), 0, MAX_DIAS_CARDIO)
  if (total === 0) return vacio

  const objetivo = OBJETIVOS_CARDIO.find((o) => o.valor === cardio.objetivo) ?? OBJETIVOS_CARDIO[0]
  const impacto = IMPACTOS_CARDIO.some((i) => i.valor === cardio.impacto) ? cardio.impacto : 'bajo'
  const momento = MOMENTOS_CARDIO.some((m) => m.valor === cardio.momento) ? cardio.momento : 'despues'
  const minutos = entre(Math.trunc(Number(cardio.minutos) || objetivo.minutos), 1, 300)
  const maquina = cardio.maquina || 'caminadora'
  const edadValida = Number.isFinite(edad) && edad > 0
  const avisos = []

  const dias = pesados.length
  const libres = Math.max(0, MAX_DIAS_CARDIO - dias)
  let propios = momento === 'dias' ? Math.min(total, libres) : Math.max(0, total - dias)
  propios = Math.min(propios, libres)
  const conPesas = Math.min(total - propios, dias)
  if (momento === 'dias' && conPesas > 0) avisos.push(`Solo quedan ${libres} día(s) sin pesas: ${conPesas} sesión(es) de cardio van después de las pesas.`)
  if (momento !== 'dias' && propios > 0) avisos.push(`Hay más días de cardio que de pesas: ${propios} quedan como días propios.`)
  const momentoConPesas = momento === 'dias' ? 'despues' : momento

  // ¿Cardio exigente en el día de pesas i comprometería una sesión pesada que viene después?
  const limitado = (i) => Boolean(pesados[i + 1]) || (momentoConPesas === 'aparte' && pesados[i])

  let suavizadas = 0
  let exigentes = 0
  let turno = 0
  const sesion = (cuando, suavizar) => {
    const alto = impacto === 'alto' || (impacto === 'mixto' && turno % 2 === 1)
    turno += 1
    const exigente = alto || objetivo.intenso
    const suave = exigente && suavizar
    if (suave) suavizadas += 1
    else if (exigente) exigentes += 1
    const zona = suave ? OBJETIVOS_CARDIO[0].pct : objetivo.pct
    const forma = suave ? 'Hoy suave y sin impacto: viene (o hay) una sesión pesada.'
      : objetivo.intenso ? 'Intervalos: 1 minuto fuerte y 1–2 minutos suaves.'
        : 'Ritmo continuo en el que puedas hablar.'
    const conImpacto = alto && !suave
    const comun = {
      minutos,
      fc_min: edadValida ? Math.round(fcMaxima(edad) * zona[0] / 100) : null,
      fc_max: edadValida ? Math.round(fcMaxima(edad) * zona[1] / 100) : null,
      notas: `${NOTAS_MOMENTO[cuando]} ${forma}`,
    }
    return {
      exigente: exigente && !suave,
      A: conImpacto ? { ...comun, modalidad: 'caminadora', nombre: 'Trote o carrera en caminadora' } : { ...comun, modalidad: maquina },
      B: { ...comun, modalidad: 'otro', nombre: conImpacto ? 'Trote o saltos de cuerda' : 'Caminata rápida' },
    }
  }

  const enDias = new Map(elegirDias(pesados, conPesas, limitado).map((i) => [i, sesion(momentoConPesas, limitado(i))]))
  const listaPropios = Array.from({ length: propios }, () => sesion('dias', false))

  const cargaAlta = exigentes >= CARGA_ALTA.sesionesExigentes || total * minutos >= CARGA_ALTA.minutos
  if (suavizadas > 0) avisos.push(`${suavizadas} sesión(es) de cardio quedaron suaves y sin impacto para no restar a la pierna pesada o la halterofilia.`)
  if (!edadValida) avisos.push('Sin fecha de nacimiento del atleta: el cardio queda sin rango de pulsaciones.')
  return { enDias, propios: listaPropios, cargaAlta, avisos }
}
