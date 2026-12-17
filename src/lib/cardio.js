// =====================================================================
// src/lib/cardio.js — trabajo cardiovascular de un día: modalidades, validación del formulario y
// ESTIMACIÓN DETERMINISTA de calorías (sin IA). Lógica pura, sin React ni Supabase.
//
// Las calorías NO se guardan: se calculan al mostrarlas con el peso, la edad y el sexo ACTUALES del atleta.
// Son una estimación orientativa (no un medidor): por eso siempre se muestran con «≈» y con su rango.
//
// Métodos (cada uno solo se usa si hay los datos que necesita):
//   1) PULSACIONES — ecuación de Keytel et al. (2005, J Sports Sci), para cualquier máquina.
//        hombre: kJ/min = -55,0969 + 0,6309·FC + 0,1988·peso + 0,2017·edad
//        mujer : kJ/min = -20,4022 + 0,4472·FC - 0,1263·peso + 0,0740·edad       (1 kcal = 4,184 kJ)
//      FC = promedio del rango (fc_min + fc_max) / 2. Fue medida entre ~57 % y 90 % de la FC máxima
//      (FCmáx = 208 - 0,7·edad, Tanaka 2001): fuera de ese rango se avisa que es menos fiable.
//   2) CAMINADORA con velocidad — ecuaciones metabólicas del ACSM (carga mecánica: velocidad e inclinación).
//        caminar: VO2 = 0,1·v + 1,8·v·pendiente + 3,5     correr: VO2 = 0,2·v + 0,9·v·pendiente + 3,5
//      v en m/min, pendiente en fracción (5 % = 0,05), VO2 en ml/kg/min; 1 litro de O2 ≈ 5 kcal.
//      Es consumo BRUTO (incluye el reposo, como el MET). Criterio propio: hasta 7 km/h se usa la de
//      caminar y por encima la de correr (el ACSM da la de caminar para ~3–6 km/h y la de correr desde ~8).
//   3) MET de referencia — Compendio de Actividad Física 2024: kcal = MET · peso · horas.
//      Solo para modalidades con valor verificado: elíptica 5,0 (02048, esfuerzo moderado), remo 5,0
//      (02071, ergómetro < 100 W, moderado) y escaladora 9,3 (02065). Sirve cuando no hay pulsaciones.
// La cifra principal es la de PULSACIONES si existe; si no, ACSM; si no, MET. Si hay dos o más métodos se
// da el rango entre el menor y el mayor. Cambiar un método o una constante se hace aquí (y se prueba).
// =====================================================================

import { resumenIntervalos, segundosTotales, tieneIntervalos } from './intervalos.js'

// valor = lo que guarda la base (CHECK de routine_cardio.modalidad). `met` solo donde está verificado.
export const MODALIDADES = [
  { valor: 'caminadora', etiqueta: 'Caminadora', conCaminadora: true },
  { valor: 'eliptica', etiqueta: 'Elíptica', met: 5.0 },
  { valor: 'bicicleta', etiqueta: 'Bicicleta estática' },
  { valor: 'remo', etiqueta: 'Remo (máquina)', met: 5.0 },
  { valor: 'escaladora', etiqueta: 'Escaladora', met: 9.3 },
  { valor: 'otro', etiqueta: 'Otro cardio' },
]

export const LIMITES_CARDIO = {
  minutosMax: 300, fcMin: 40, fcMax: 230, inclinacionMax: 40, velocidadMin: 1, velocidadMax: 25,
}

// Tope de bloques de cardio por día (límite de pantalla, no de la base de datos).
export const MAX_CARDIO_POR_DIA = 6

const KCAL_POR_LITRO_O2 = 5
const VELOCIDAD_CORRER_KMH = 7 // a partir de aquí (exclusivo) se usa la ecuación de correr
const KJ_POR_KCAL = 4.184

export const etiquetaModalidad = (valor) => MODALIDADES.find((m) => m.valor === valor)?.etiqueta ?? 'Cardio'

// Nombre a mostrar: el que escribió el entrenador (p. ej. «Spinning») o el de la modalidad.
export const nombreCardio = (c) => (c.nombre && c.nombre.trim()) || etiquetaModalidad(c.modalidad)

const redondear = (n) => Math.round(n)
const coma = (n) => String(n).replace('.', ',')

// ---------------------------------------------------------------------
// Estimación
// ---------------------------------------------------------------------
export const fcMaxima = (edad) => 208 - 0.7 * edad // Tanaka 2001

function kcalPorPulsaciones({ sexo, edad, pesoKg, fcPromedio, minutos }) {
  const kj = sexo === 'masculino'
    ? -55.0969 + 0.6309 * fcPromedio + 0.1988 * pesoKg + 0.2017 * edad
    : -20.4022 + 0.4472 * fcPromedio - 0.1263 * pesoKg + 0.074 * edad
  return (kj / KJ_POR_KCAL) * minutos
}

function kcalPorCaminadora({ pesoKg, velocidadKmh, inclinacionPct, minutos }) {
  const v = (velocidadKmh * 1000) / 60 // m/min
  const g = inclinacionPct / 100
  const vo2 = velocidadKmh > VELOCIDAD_CORRER_KMH ? 0.2 * v + 0.9 * v * g + 3.5 : 0.1 * v + 1.8 * v * g + 3.5
  return ((vo2 * pesoKg) / 1000) * KCAL_POR_LITRO_O2 * minutos
}

const metDe = (modalidad) => MODALIDADES.find((m) => m.valor === modalidad)?.met ?? null

// Datos del atleta que hacen falta, en palabras para mostrar.
const FALTAN = { sexo: 'el sexo', edad: 'la fecha de nacimiento', pesoKg: 'el peso' }

/**
 * @param cardio   { modalidad, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh }  (nombres de la base)
 * @param atleta   { sexo: 'masculino'|'femenino'|null, edad: años|null, pesoKg: número|null }
 * @returns { ok: true, kcal, minimo, maximo, metodos: [{ id, etiqueta, kcal }], avisos: [texto] }
 *        | { ok: false, motivo: 'faltan_datos', faltan: [texto] }
 *        | { ok: false, motivo: 'sin_metodo' }   (hay datos del atleta pero la prescripción no basta)
 */
export function estimarCalorias(cardio, atleta) {
  const minutos = Number(cardio?.minutos)
  const { sexo = null, edad = null, pesoKg = null } = atleta ?? {}
  const tienePeso = Number.isFinite(pesoKg) && pesoKg > 0
  const tieneEdad = Number.isFinite(edad) && edad > 0
  const tieneSexo = sexo === 'masculino' || sexo === 'femenino'
  const tieneFc = Number.isFinite(cardio?.fc_min) && Number.isFinite(cardio?.fc_max)
  const velocidad = cardio?.velocidad_kmh == null ? null : Number(cardio.velocidad_kmh)
  const inclinacion = cardio?.inclinacion_pct == null ? 0 : Number(cardio.inclinacion_pct)
  const met = metDe(cardio?.modalidad)

  if (!Number.isFinite(minutos) || minutos <= 0) return { ok: false, motivo: 'sin_metodo' }

  const metodos = []
  const avisos = []
  const faltan = new Set()

  // 1) Pulsaciones
  if (tieneFc) {
    if (tienePeso && tieneEdad && tieneSexo) {
      const fcPromedio = (cardio.fc_min + cardio.fc_max) / 2
      const kcal = kcalPorPulsaciones({ sexo, edad, pesoKg, fcPromedio, minutos })
      if (kcal > 0) {
        metodos.push({ id: 'pulsaciones', etiqueta: 'Por pulsaciones', kcal })
        const max = fcMaxima(edad)
        if (fcPromedio < 0.57 * max || fcPromedio > 0.9 * max) {
          avisos.push('Las pulsaciones promedio están fuera del rango donde la fórmula es más fiable (57–90 % de la FC máxima).')
        }
      }
    } else {
      if (!tienePeso) faltan.add(FALTAN.pesoKg)
      if (!tieneEdad) faltan.add(FALTAN.edad)
      if (!tieneSexo) faltan.add(FALTAN.sexo)
    }
  }

  // 2) Caminadora con velocidad (la inclinación cuenta aquí)
  if (cardio?.modalidad === 'caminadora' && velocidad !== null) {
    if (tienePeso) {
      metodos.push({
        id: 'caminadora',
        etiqueta: inclinacion > 0 ? `Por velocidad e inclinación (${coma(inclinacion)} %)` : 'Por velocidad',
        kcal: kcalPorCaminadora({ pesoKg, velocidadKmh: velocidad, inclinacionPct: inclinacion, minutos }),
      })
    } else faltan.add(FALTAN.pesoKg)
  }

  // 3) MET de referencia: solo si no hay otro método y la modalidad tiene MET verificado
  if (metodos.length === 0 && met !== null && tienePeso) {
    metodos.push({ id: 'met', etiqueta: 'Por MET de referencia (esfuerzo moderado)', kcal: met * pesoKg * (minutos / 60) })
    if (!tieneFc) avisos.push('Sin rango de pulsaciones se usa un valor medio de referencia: ponlo para una estimación más ajustada.')
  } else if (metodos.length === 0 && met !== null && !tienePeso) {
    faltan.add(FALTAN.pesoKg)
  }

  if (metodos.length === 0) {
    return faltan.size > 0 ? { ok: false, motivo: 'faltan_datos', faltan: [...faltan] } : { ok: false, motivo: 'sin_metodo' }
  }

  const principal = metodos.find((m) => m.id === 'pulsaciones') ?? metodos[0]
  const valores = metodos.map((m) => m.kcal)
  return {
    ok: true,
    kcal: redondear(principal.kcal),
    minimo: redondear(Math.min(...valores)),
    maximo: redondear(Math.max(...valores)),
    metodos: metodos.map((m) => ({ ...m, kcal: redondear(m.kcal) })),
    avisos,
  }
}

// Texto corto: «≈ 310 kcal» o «≈ 280–340 kcal» (rango solo si hay 2 métodos distintos).
export function textoKcal(est) {
  if (!est?.ok) return null
  return est.minimo !== est.maximo ? `≈ ${est.minimo}–${est.maximo} kcal` : `≈ ${est.kcal} kcal`
}

// Texto para cuando no hay estimación.
export function textoSinEstimacion(est) {
  if (est?.ok) return ''
  if (est?.motivo === 'faltan_datos') return `Para estimar las calorías falta ${est.faltan.join(', ')} del atleta.`
  return 'Sin pulsaciones ni velocidad no se puede estimar las calorías de esta máquina.'
}

// Suma de varios bloques (solo los que tienen estimación). `completo` = todos la tienen.
export function totalKcal(estimaciones) {
  const oks = estimaciones.filter((e) => e?.ok)
  return {
    kcal: oks.reduce((s, e) => s + e.kcal, 0),
    minimo: oks.reduce((s, e) => s + e.minimo, 0),
    maximo: oks.reduce((s, e) => s + e.maximo, 0),
    conEstimacion: oks.length,
    completo: oks.length === estimaciones.length && oks.length > 0,
  }
}

// «30 min · 130–150 ppm · 5 % de inclinación · 5,5 km/h»
export function resumenCardio(c) {
  const partes = [`${c.minutos} min`]
  if (tieneIntervalos(c)) partes.push(resumenIntervalos(c))
  if (c.fc_min != null && c.fc_max != null) partes.push(`${c.fc_min}–${c.fc_max} ppm`)
  if (c.inclinacion_pct != null) partes.push(`${coma(Number(c.inclinacion_pct))} % de inclinación`)
  if (c.velocidad_kmh != null) partes.push(`${coma(Number(c.velocidad_kmh))} km/h`)
  return partes.join(' · ')
}

// ---------------------------------------------------------------------
// Formulario del entrenador (texto -> payload de la base)
// ---------------------------------------------------------------------
const aNum = (texto) => {
  const limpio = String(texto ?? '').trim().replace(',', '.')
  return limpio === '' ? null : Number(limpio)
}
const enteroEn = (n, min, max) => Number.isInteger(n) && n >= min && n <= max

// form: { modalidad, nombre, minutos, fcMin, fcMax, inclinacion, velocidad, notas } (todo texto)
// Devuelve { error } (en español) o { datos } con las columnas de routine_cardio (sin day_id ni orden).
export function validarCardio(form) {
  // Intervalos: los minutos totales salen de las rondas.
  let intervalos = { intervalo_trabajo_seg: null, intervalo_suave_seg: null, intervalo_rondas: null }
  if (form.porIntervalos) {
    const trabajo = aNum(form.trabajo)
    const suave = aNum(form.suave)
    const rondas = aNum(form.rondas)
    if (!enteroEn(trabajo, 5, 3600) || !enteroEn(suave, 5, 3600)) return { error: 'Los segundos fuertes y suaves van de 5 a 3600.' }
    if (!enteroEn(rondas, 1, 100)) return { error: 'Las rondas van de 1 a 100.' }
    intervalos = { intervalo_trabajo_seg: trabajo, intervalo_suave_seg: suave, intervalo_rondas: rondas }
    form = { ...form, minutos: String(Math.ceil(segundosTotales(intervalos) / 60)) }
  }
  if (!MODALIDADES.some((m) => m.valor === form.modalidad)) return { error: 'Elige el tipo de máquina.' }
  const L = LIMITES_CARDIO
  const minutos = aNum(form.minutos)
  if (!enteroEn(minutos, 1, L.minutosMax)) return { error: `Los minutos deben ser un número entero entre 1 y ${L.minutosMax}.` }

  const fcMin = aNum(form.fcMin)
  const fcMax = aNum(form.fcMax)
  if ((fcMin === null) !== (fcMax === null)) return { error: 'Escribe las pulsaciones mínima y máxima, o deja las dos vacías.' }
  if (fcMin !== null) {
    if (!enteroEn(fcMin, L.fcMin, L.fcMax) || !enteroEn(fcMax, L.fcMin, L.fcMax)) {
      return { error: `Las pulsaciones deben ser números enteros entre ${L.fcMin} y ${L.fcMax}.` }
    }
    if (fcMax < fcMin) return { error: 'La pulsación máxima no puede ser menor que la mínima.' }
  }

  let inclinacion = null
  let velocidad = null
  if (form.modalidad === 'caminadora') {
    inclinacion = aNum(form.inclinacion)
    velocidad = aNum(form.velocidad)
    if (inclinacion !== null && !(Number.isFinite(inclinacion) && inclinacion >= 0 && inclinacion <= L.inclinacionMax)) {
      return { error: `La inclinación debe estar entre 0 y ${L.inclinacionMax} %.` }
    }
    if (velocidad !== null && !(Number.isFinite(velocidad) && velocidad >= L.velocidadMin && velocidad <= L.velocidadMax)) {
      return { error: `La velocidad debe estar entre ${L.velocidadMin} y ${L.velocidadMax} km/h.` }
    }
    if (inclinacion !== null) inclinacion = Math.round(inclinacion * 10) / 10 // 1 decimal, como la columna
    if (velocidad !== null) velocidad = Math.round(velocidad * 10) / 10
  }

  const nombre = String(form.nombre ?? '').trim()
  if (nombre.length > 60) return { error: 'El nombre no puede pasar de 60 caracteres.' }
  const notas = String(form.notas ?? '').trim()
  if (notas.length > 300) return { error: 'Las notas no pueden pasar de 300 caracteres.' }

  return {
    datos: {
      modalidad: form.modalidad, nombre: nombre || null, minutos,
      fc_min: fcMin, fc_max: fcMax, inclinacion_pct: inclinacion, velocidad_kmh: velocidad, notas: notas || null,
      ...intervalos,
    },
  }
}

// Fila de la base -> texto del formulario.
export const formDeCardio = (c) => ({
  modalidad: c?.modalidad ?? 'caminadora',
  nombre: c?.nombre ?? '',
  minutos: c?.minutos != null ? String(c.minutos) : '30',
  fcMin: c?.fc_min != null ? String(c.fc_min) : '',
  fcMax: c?.fc_max != null ? String(c.fc_max) : '',
  inclinacion: c?.inclinacion_pct != null ? coma(Number(c.inclinacion_pct)) : '',
  velocidad: c?.velocidad_kmh != null ? coma(Number(c.velocidad_kmh)) : '',
  notas: c?.notas ?? '',
  porIntervalos: c?.intervalo_rondas != null,
  trabajo: String(c?.intervalo_trabajo_seg ?? 60),
  suave: String(c?.intervalo_suave_seg ?? 60),
  rondas: String(c?.intervalo_rondas ?? 10),
})
