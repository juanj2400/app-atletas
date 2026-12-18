// =====================================================================
// src/lib/resumenMensual.js — resumen del MES CALENDARIO anterior para el atleta (y el entrenador).
//
// Funciones PURAS: reciben datos ya cargados y devuelven el resumen listo para dibujar.
// Sin IA: las conclusiones salen de reglas fijas y usan lenguaje prudente («pudo influir»),
// porque cruzar sueño o calorías con resultados muestra una relación, no una causa.
//
// «Descanso» = horas de sueño del check-in (`horas_sueno`), no el descanso entre series.
// Reutiliza las funciones de `informe.js` (peso, bienestar, calorías) para no duplicar reglas.
// Fechas siempre "YYYY-MM-DD" locales (nada de new Date("YYYY-MM-DD")).
// =====================================================================
import { estimar1RM } from './motores/comun.js'
import { fechaLocalISO } from './fechas.js'
import { BAJA, SESIONES_PARA_ESTANCADO, SUBE, bienestar, calorias, cambioPeso } from './informe.js'

// --- Umbrales (criterio propio, no son rangos clínicos) ---------------------------------
export const MIN_SESIONES = 3        // con menos sesiones no se muestra el resumen (atletas nuevos)
export const MIN_CHECKINS = 8        // con menos check-ins en el mes tampoco
export const MIN_DATOS_SUENO = 5     // días con horas de sueño para hablar del promedio
export const MIN_DATOS_CALORIAS = 5  // días respondidos para hablar de calorías
export const SUENO_BAJO_H = 6        // promedio por debajo: «poco»
export const SUENO_BUENO_H = 7       // promedio desde aquí: «bien»
export const CONSTANCIA_MIN_PCT = 75 // por debajo: pocas sesiones frente a lo planificado
export const CALORIAS_BAJO_PCT = 70
export const CALORIAS_BUENO_PCT = 85
export const PESO_ESTABLE_KG = 0.3   // cambios menores se consideran «estable»

const NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const dos = (n) => String(n).padStart(2, '0')

// ---------------------------------------------------------------------
// Meses
// ---------------------------------------------------------------------
// Un mes se identifica por un índice (año × 12 + mes − 1): sumar o restar meses es solo aritmética.
function mesPorIndice(indice) {
  const anio = Math.floor(indice / 12)
  const mes = (indice % 12) + 1
  const dias = new Date(anio, mes, 0).getDate() // día 0 del mes siguiente = último día de este
  const previo = indice - 1
  const anioPrevio = Math.floor(previo / 12)
  const mesPrevio = (previo % 12) + 1
  return {
    indice, anio, mes, dias,
    clave: `${anio}-${dos(mes)}`,
    nombre: NOMBRES_MES[mes - 1],
    inicio: `${anio}-${dos(mes)}-01`,
    fin: `${anio}-${dos(mes)}-${dos(dias)}`,
    previoInicio: `${anioPrevio}-${dos(mesPrevio)}-01`,
  }
}

const indiceDeClave = (clave) => {
  const [anio, mes] = clave.split('-').map(Number)
  return anio * 12 + mes - 1
}

export const mesDeClave = (clave) => mesPorIndice(indiceDeClave(clave))
// El mes anterior al día `hoy` ("YYYY-MM-DD"): es el que se resume.
export const mesAnterior = (hoy) => mesPorIndice(indiceDeClave(hoy.slice(0, 7)) - 1)
export const desplazarMes = (mes, n) => mesPorIndice(mes.indice + n)

// ---------------------------------------------------------------------
// Fuerza: mejor 1RM estimado del mes frente al mes anterior
// ---------------------------------------------------------------------
// Si el ejercicio no tuvo series el mes anterior, se compara con su primer día del mes
// (siempre que haya al menos 2 días de entrenamiento): así el primer mes también muestra avance.
export function mejorasDelMes(series, mes) {
  const mapa = new Map()
  for (const s of series) {
    if (s.tiempo_seg != null || s.en_descarga || s.excluir_de_records) continue
    const valor = estimar1RM(Number(s.peso_kg), Number(s.repeticiones))
    if (valor == null) continue
    const fecha = fechaLocalISO(new Date(s.realizado_en))
    if (fecha < mes.previoInicio || fecha > mes.fin) continue
    const e = mapa.get(s.exercise_id) ?? { nombre: s.exercises?.nombre ?? 'Ejercicio', antes: 0, dias: new Map() }
    if (fecha < mes.inicio) e.antes = Math.max(e.antes, valor)
    else e.dias.set(fecha, Math.max(e.dias.get(fecha) ?? 0, valor))
    mapa.set(s.exercise_id, e)
  }
  const lista = []
  for (const e of mapa.values()) {
    if (e.dias.size === 0) continue
    const fechas = [...e.dias.keys()].sort()
    const ahora = Math.max(...e.dias.values())
    const base = e.antes > 0 ? e.antes : (fechas.length >= 2 ? e.dias.get(fechas[0]) : 0)
    let estado = 'nuevo' // sin con qué comparar
    let pct = 0
    if (base > 0) {
      pct = Math.round((ahora / base - 1) * 100)
      if (ahora > base * SUBE) { estado = 'mejoro'; pct = Math.max(1, pct) }
      else if (ahora < base * BAJA) estado = 'bajo'
      else estado = fechas.length >= SESIONES_PARA_ESTANCADO ? 'estancado' : 'igual'
    }
    lista.push({ nombre: e.nombre, base, ahora, pct, estado })
  }
  return lista
}

// ---------------------------------------------------------------------
// Peso y sueño
// ---------------------------------------------------------------------
const redondear1 = (n) => Math.round(n * 10) / 10

// objetivo: 'deficit' | 'volumen' | 'recomposicion' | null. `alineado` solo para el tono del mensaje.
export function resumenPeso(checkIns, mes, objetivo = null) {
  const cambio = cambioPeso(checkIns, mes)
  if (!cambio) return null
  const delta = redondear1(cambio.a - cambio.de)
  const sentido = Math.abs(delta) < PESO_ESTABLE_KG ? 'estable' : delta < 0 ? 'baja' : 'sube'
  let alineado = null
  if (objetivo === 'deficit' && sentido !== 'estable') alineado = sentido === 'baja'
  else if (objetivo === 'volumen' && sentido !== 'estable') alineado = sentido === 'sube'
  else if (objetivo === 'recomposicion') alineado = sentido === 'estable' ? true : null
  const puntos = checkIns
    .filter((c) => c.peso_corporal_kg != null && c.fecha >= mes.inicio && c.fecha <= mes.fin)
    .map((c) => ({ fecha: c.fecha, peso: Number(c.peso_corporal_kg) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  return { de: cambio.de, a: cambio.a, delta, sentido, alineado, puntos }
}

// Promedio de horas de sueño por bloque de 7 días del mes (1–7, 8–14, 15–21, 22–fin). null = sin datos.
export function suenoPorSemana(checkIns) {
  const grupos = [[], [], [], []]
  for (const c of checkIns) {
    if (c.horas_sueno == null) continue
    grupos[Math.min(3, Math.floor((Number(c.fecha.slice(8, 10)) - 1) / 7))].push(Number(c.horas_sueno))
  }
  return grupos.map((g) => (g.length ? redondear1(g.reduce((a, b) => a + b, 0) / g.length) : null))
}

// ---------------------------------------------------------------------
// Conclusión y meta (reglas fijas)
// ---------------------------------------------------------------------
const fmt = (n) => String(redondear1(n)).replace('.', ',')

function lecturaSueno(sueno) {
  if (sueno == null) return null
  return sueno >= SUENO_BUENO_H ? 'bueno' : sueno >= SUENO_BAJO_H ? 'justo' : 'bajo'
}

export function concluir({ constanciaPct, sesiones, planificados, progreso, sueno, calPct, mejoran }) {
  const s = lecturaSueno(sueno)
  const partes = []
  if (constanciaPct != null && constanciaPct < CONSTANCIA_MIN_PCT) {
    partes.push(`Hiciste ${sesiones} de unas ${planificados} sesiones planificadas: la constancia es la base del progreso${mejoran.length ? ', y aun así avanzaste en algunos ejercicios' : ''}.`)
  }
  if (progreso === 'bien') {
    if (s === 'bueno') partes.push(`Dormiste ${fmt(sueno)} h de media y tus marcas subieron: descansar bien ayuda a recuperar y a seguir mejorando.`)
    else if (s) partes.push(`Tus marcas subieron durmiendo ${fmt(sueno)} h de media; con más descanso podrías recuperar mejor y avanzar aún más.`)
    else partes.push('Tus ejercicios están mejorando: lo que estás haciendo funciona.')
  } else if (progreso === 'flojo') {
    if (s === 'bajo') partes.push(`Dormiste ${fmt(sueno)} h de media y varios ejercicios no avanzaron: el poco descanso pudo influir en tu recuperación.`)
    else if (s === 'justo') partes.push(`Dormiste ${fmt(sueno)} h de media, un poco por debajo de lo ideal; subirlo puede ayudar a destrabar los ejercicios que no avanzaron.`)
    else if (s === 'bueno') partes.push(`Descansaste bien (${fmt(sueno)} h de media) aunque algunos ejercicios no avanzaron: es normal en algunas etapas; tu entrenador puede ajustar la carga.`)
    else partes.push('Algunos ejercicios no avanzaron este mes; tu entrenador puede ajustar la carga si hace falta.')
  } else if (!partes.length && s) {
    partes.push(s === 'bueno' ? `Dormiste ${fmt(sueno)} h de media: un buen descanso es una base sólida para tu progreso.` : `Dormiste ${fmt(sueno)} h de media; dormir más ayuda a recuperarte entre sesiones.`)
  }
  if (calPct != null) {
    if (calPct >= CALORIAS_BUENO_PCT) partes.push(`Cumpliste tus calorías el ${calPct} % de los días: esa constancia en la comida también suma.`)
    else if (calPct < CALORIAS_BAJO_PCT) partes.push(`Cumpliste tus calorías el ${calPct} % de los días; ordenar la alimentación puede mejorar aún más tus resultados.`)
    else partes.push(`Cumpliste tus calorías el ${calPct} % de los días: vas bien, y un poco más de orden te acerca a tu objetivo.`)
  }
  return partes.length ? partes.join(' ') : 'Con más registros podré darte conclusiones más precisas el próximo mes.'
}

export function metaDelMes({ constanciaPct, planificados, sueno, calPct, estancados }) {
  if (constanciaPct != null && constanciaPct < CONSTANCIA_MIN_PCT && planificados) return `Intenta completar tus ${planificados} sesiones este mes.`
  const s = lecturaSueno(sueno)
  if (s === 'bajo' || s === 'justo') return 'Apunta a dormir 7 h o más al menos 5 noches por semana.'
  if (calPct != null && calPct < CALORIAS_BAJO_PCT) return 'Intenta cumplir tus calorías al menos 5 de cada 7 días.'
  if (estancados.length) return `Busca romper tu marca en ${estancados[0].nombre} con técnica limpia y buen descanso.`
  return 'Mantén el ritmo: tu constancia es lo que está funcionando.'
}

function titular({ constanciaPct, progreso }) {
  if (progreso === 'bien' && constanciaPct != null && constanciaPct >= 90) return 'Un mes redondo'
  if (progreso === 'bien') return 'Un mes de progreso'
  if (constanciaPct == null || constanciaPct >= CONSTANCIA_MIN_PCT) return 'Un mes constante'
  return 'Un mes para retomar el ritmo'
}

// ---------------------------------------------------------------------
// Resumen completo
// ---------------------------------------------------------------------
// Entradas ya cargadas: series (routine_logs con `exercises(nombre)`), completions (routine_day_completions),
// checkIns, diasRutina (días de la rutina activa; 0 = sin rutina) y objetivo (plan vigente, o null).
export function armarResumen({ mes, series = [], completions = [], checkIns = [], diasRutina = 0, objetivo = null }) {
  const delMes = checkIns.filter((c) => c.fecha >= mes.inicio && c.fecha <= mes.fin)
  const sesiones = completions.filter((c) => c.fecha >= mes.inicio && c.fecha <= mes.fin).length
  const suficiente = sesiones >= MIN_SESIONES && delMes.length >= MIN_CHECKINS
  const base = { mes, suficiente, sesiones, checkIns: delMes.length }
  if (!suficiente) return base

  const planificados = diasRutina ? Math.round((diasRutina * mes.dias) / 7) : 0
  const constanciaPct = planificados ? Math.min(100, Math.round((sesiones / planificados) * 100)) : null

  const fuerza = mejorasDelMes(series, mes)
  const mejoran = fuerza.filter((f) => f.estado === 'mejoro').sort((a, b) => b.pct - a.pct)
  const estancados = fuerza.filter((f) => f.estado === 'estancado' || f.estado === 'bajo')
  const progreso = !fuerza.some((f) => f.estado !== 'nuevo') ? null : mejoran.length >= estancados.length && mejoran.length > 0 ? 'bien' : estancados.length ? 'flojo' : null

  const b = bienestar(delMes)
  const diasSueno = delMes.filter((c) => c.horas_sueno != null).length
  const sueno = diasSueno >= MIN_DATOS_SUENO ? b.sueno : null
  const cal = calorias(delMes)
  const hayCal = cal.respondidos >= MIN_DATOS_CALORIAS // solo hay respuestas si el atleta tiene plan nutricional
  const calPct = hayCal ? Math.round((cal.cumplio / cal.respondidos) * 100) : null

  return {
    ...base, planificados, constanciaPct,
    titular: titular({ constanciaPct, progreso }),
    peso: resumenPeso(delMes, mes, objetivo),
    fuerza: { mejoran: mejoran.slice(0, 3), estancados: estancados.slice(0, 3), total: fuerza.length },
    descanso: sueno == null && b.recuperadoPct == null ? null : {
      sueno, semanas: suenoPorSemana(delMes), recuperadoPct: b.recuperadoPct, animo: b.animo,
      diasPoco: delMes.filter((c) => c.horas_sueno != null && Number(c.horas_sueno) < SUENO_BAJO_H).length,
    },
    nutricion: hayCal ? { ...cal, pct: calPct } : null,
    conclusion: concluir({ constanciaPct, sesiones, planificados, progreso, sueno, calPct, mejoran }),
    meta: metaDelMes({ constanciaPct, planificados, sueno, calPct, estancados }),
  }
}
