// =====================================================================
// motores/metaMotor.js — la meta de hoy de un ejercicio con motor V2.
// No guarda nada: REPITE el motor sobre las series ya registradas en esa fila de la rutina,
// partiendo de las marcas de user_exercise_state. Así funciona sin señal y, si se borra
// una serie, la meta se corrige sola.
// =====================================================================
import { diasEntre } from '../ciclos.js'
import { categoriaPlan, enFechasDelPlan, prescripcionFila, semanaDelPlan } from '../planCompetencia.js'
import { fechaLocalISO, inicioSemanaISO } from '../fechas.js'
import { formatearKg, mejoraDeLaSemana } from '../progresion.js'
import { redondearACarga, sesionValida, trainingMax } from './comun.js'
import { REPS_MAX_REGISTRO, progresarHipertrofia } from './hipertrofia.js'
import { progresarTriple } from './triple.js'
import { SEMANAS, cerrarCicloFuerza, configFuerza, planDeFila, prescribirFuerza } from './fuerza.js'
import { ajusteDeRol, explicarRolFuerza } from './frecuenciaFuerza.js'
import { cerrarBloqueHalterofilia, prescribirHalterofilia, progresarSesionHalterofilia } from './halterofilia.js'

export const MOTOR_DE_TIPO = { hipertrofia: 'HYPERTROPHY', triple: 'TRIPLE', fuerza: 'STRENGTH', halterofilia: 'WEIGHTLIFTING' }
export const esFilaConMotor = (fila) => Object.hasOwn(MOTOR_DE_TIPO, fila?.progresion_tipo ?? '')

// Sugerencia para el editor según el tipo de ejercicio. El entrenador decide.
export function motorSugerido(tipoEjercicio, esHalterofilia = false) {
  if (esHalterofilia || tipoEjercicio === 'halterofilia') return 'halterofilia'
  if (tipoEjercicio === 'fuerza') return 'fuerza'
  return 'hipertrofia'
}

export const regionDe = (grupoMuscular) =>
  /pierna|cu[aá]dri|isqui|femoral|gl[uú]t|pantorr|aductor|cuerpo completo/i.test(grupoMuscular ?? '') ? 'inferior' : 'superior'

const numero = (v) => (v === null || v === undefined || v === '' ? null : Number(v))

// Series de ESTA fila, anteriores a hoy y sin las de descarga -> una sesión por día local, de antigua a reciente.
function sesionesDe(fila, historial, ultimaVez, hoy) {
  const extra = [
    ...(ultimaVez?.series ?? []),
    ...(ultimaVez?.semana?.sesiones ?? []).flatMap((s) => s.series),
    ...(ultimaVez?.semana?.base?.series ?? []),
  ]
  const vistas = new Set()
  const dias = new Map()
  // Hipertrofia y triple siguen al EJERCICIO (misma variante con/sin pausa), no a la fila: si el entrenador cambia
  // o reasigna la rutina, el historial de la fila anterior sigue contando (igual que user_exercise_state y «Última vez»).
  const porEjercicio = ['hipertrofia', 'triple'].includes(fila.progresion_tipo)
  const pausa = fila.pausa_estiramiento === true
  const esDeLaFila = (s) => s.routine_exercise_id === fila.id
    || (porEjercicio && s.exercise_id === fila.exercise_id && (s.con_pausa === undefined || s.con_pausa === pausa))
  for (const s of [...(historial ?? []), ...extra]) {
    if (!esDeLaFila(s) || s.en_descarga) continue
    const clave = s.id ?? `${s.realizado_en}-${s.numero_serie}`
    if (vistas.has(clave)) continue
    vistas.add(clave)
    const fecha = fechaLocalISO(new Date(s.realizado_en))
    // motor_desde: tras un cambio de sistema solo cuentan las series desde ese día
    if (fecha >= hoy || (fila.motor_desde && fecha < fila.motor_desde)) continue
    // Fuerza y halterofilia: el ciclo empieza con el bloque de la rutina
    if (!['hipertrofia', 'triple'].includes(fila.progresion_tipo) && fila.bloque_inicio && fecha < fila.bloque_inicio) continue
    // Lo entrenado dentro de un plan de competencia no alimenta el ciclo: esas cargas las fijó el plan.
    if (categoriaPlan(fila, fila.plan_competencia) && enFechasDelPlan(fila.plan_competencia, fecha)) continue
    if (!dias.has(fecha)) dias.set(fecha, [])
    dias.get(fecha).push(s)
  }
  return [...dias.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, series]) => ({ fecha, estado: 'completada', series }))
}

const lunesDe = (fecha) => {
  const [a, m, d] = fecha.split('-').map(Number)
  return inicioSemanaISO(new Date(a, m - 1, d))
}
// Semana 0, 1, 2... contada desde el lunes de la primera sesión de la fila
const indiceSemana = (inicio, fecha) => Math.round(diasEntre(inicio, lunesDe(fecha)) / 7)
// Lunes desde el que cuenta el ciclo: el del bloque de la rutina o, sin él, el de la primera serie
const inicioDeCiclo = (fila, sesiones, hoy) => fila.bloque_inicio ?? lunesDe(sesiones[0]?.fecha ?? hoy)

// Semana 1–4 del bloque en la fecha dada (null sin bloque)
export function semanaDeBloque(bloqueInicio, hoy = fechaLocalISO()) {
  if (!bloqueInicio) return null
  return (Math.max(0, indiceSemana(bloqueInicio, hoy)) % SEMANAS.length) + 1
}

// Une las marcas guardadas (user_exercise_state) con el 1RM calculado desde las series.
// La marca calculada manda; el Training Max sale de ella.
export function baseDelMotor(estado, marca1RM) {
  if (marca1RM == null) return estado ?? null
  return { ...estado, estimado_1rm_kg: Number(marca1RM), training_max_kg: null }
}

function meta(fila, datos) {
  return { sistema: 'motor', motivo: 'motor', motor: MOTOR_DE_TIPO[fila.progresion_tipo], ...datos }
}

function metaTriple(fila, sesiones, base, incrementoKg) {
  const { reps_min: repsMin, reps_max: repsMax, series: seriesMax } = fila
  if (repsMin == null || repsMax == null) return null
  const seriesMin = Math.min(seriesMax, Number(fila.escalera?.series_min) || Math.max(1, seriesMax - 2))
  const tope = numero(fila.motorDatos?.pesoMaxKg) // casa (opción B) con tope declarado
  let estado = {}
  for (const s of sesiones) {
    estado = progresarTriple(estado, { seriesMin, seriesMax, repsMin, repsMax, incrementoKg, pesoMaxKg: tope }, { ...s, semana: lunesDe(s.fecha) })
  }
  const notas = {
    serie: 'Cumpliste: hoy sumas una serie.',
    rep: 'Cumpliste: hoy sumas una repetición por serie.',
    peso: 'Completaste el tope: sube el peso y vuelve al mínimo.',
    repetir: 'Faltaron repeticiones: repite la meta.',
    tope: 'Ya usas el máximo de casa: mantén el peso y suma una repetición.',
    retroceso: 'Dos sesiones bajo la meta: bajas un escalón.',
  }
  const pesoMeta = estado.peso ?? numero(fila.peso_inicial_kg) ?? numero(base?.peso_trabajo_kg) ?? numero(fila.peso_sugerido_kg)
  return meta(fila, {
    series: estado.series ?? seriesMin,
    reps: estado.reps ?? repsMin,
    peso_kg: tope != null && pesoMeta != null ? Math.min(pesoMeta, tope) : pesoMeta,
    nota: notas[estado.decision] ?? 'Punto de partida: completa todas las series.',
    estado: { exercise_id: fila.exercise_id },
  })
}

function metaHipertrofia(fila, sesiones, base, ultimaVez, incrementoKg) {
  const repsMin = fila.reps_min
  const repsMax = fila.reps_max
  if (repsMin == null || repsMax == null) return null
  const tope = numero(fila.motorDatos?.pesoMaxKg) // solo filas de casa (opción B) con tope declarado
  const limitar = (kg) => (tope == null || kg == null ? kg : Math.min(kg, tope))
  const prescripcion = { series: fila.series, repsMin, repsMax, incrementoKg, pesoMaxKg: tope }
  let estado = {}
  let decision = null
  for (const s of sesiones) {
    const r = progresarHipertrofia(estado, prescripcion, s)
    if (r.decision !== 'sin_cambio') { estado = r.estado; decision = r.decision }
  }
  const comun = { series: fila.series, estado: { ...estado, exercise_id: fila.exercise_id } }

  // Tope semanal: si ya mejoró esta semana, se repite lo logrado.
  const mejora = mejoraDeLaSemana(ultimaVez?.semana)
  if (mejora) {
    const peso = Math.max(...mejora.map((s) => Number(s.peso_kg)))
    const reps = Math.max(...mejora.filter((s) => Number(s.peso_kg) === peso).map((s) => Number(s.repeticiones)))
    const techo = tope != null && peso >= tope ? REPS_MAX_REGISTRO : repsMax
    return meta(fila, { ...comun, peso_kg: limitar(peso), reps: Math.min(techo, Math.max(repsMin, reps)),
      nota: 'Esta semana ya mejoraste: repite lo logrado hasta la próxima semana.' })
  }
  if (decision === null) {
    const anterior = ultimaVez?.series?.length ? Math.max(...ultimaVez.series.map((s) => Number(s.peso_kg))) : null
    const peso = anterior ?? numero(fila.peso_inicial_kg) ?? numero(base?.peso_trabajo_kg) ?? numero(fila.peso_sugerido_kg)
    return meta(fila, { ...comun, peso_kg: limitar(peso), reps: repsMin, nota: 'Punto de partida: completa todas las series.' })
  }
  const notas = {
    subir_peso: 'Llegaste al tope en todas las series: sube el peso y vuelve al mínimo de repeticiones.',
    sumar_reps: 'Mismo peso: busca una repetición más.',
    repetir: 'Quedaste bajo el mínimo: repite el peso y completa el rango.',
    bajar_peso: 'Dos sesiones bajo el mínimo: baja un 10 % para recuperar el rango.',
    reset_estancamiento: 'Tres sesiones sin avanzar: baja un 10 % y vuelve a construir.',
    sumar_reps_tope: `Ya usas el máximo de casa (${formatearKg(tope)} kg): mantén el peso y busca una repetición más.`,
    ajustar_tope: `En casa el máximo son ${formatearKg(tope)} kg: usa ese peso y completa el rango.`,
  }
  return meta(fila, { ...comun, peso_kg: estado.peso_trabajo_kg, reps: estado.reps_objetivo, nota: notas[decision] })
}

// Estado del Training Max al día de hoy: repite los ciclos YA CERRADOS sobre las series del día que manda
// (el único o el pesado). `desfase` mueve la posición en el ciclo (semana inicial, migración 62): un ciclo
// al que le faltan semanas de carga no se evalúa, así empezar a mitad de ciclo no premia ni castiga.
function estadoFuerza(aut, sesiones, base, inicio, actual, desfase, planes, incrementoKg) {
  const factores = new Map((aut.calibraciones ?? []).map((c) => [c.fecha, Number(c.factor)]))
  let estado = {
    estimado_1rm_kg: numero(base?.estimado_1rm_kg),
    training_max_kg: numero(base?.training_max_kg) ?? trainingMax(numero(base?.estimado_1rm_kg)),
  }
  const region = regionDe(aut.exercises?.grupo_muscular)
  for (let ciclo = 0; ciclo < Math.floor(actual / planes.length); ciclo++) {
    const delCiclo = planes.flatMap((plan, i) => {
      const pesoPrescritoKg = prescribirFuerza(estado, plan.semana, incrementoKg, planes).peso_kg
      const s = sesiones.find((x) => indiceSemana(inicio, x.fecha) + desfase === ciclo * planes.length + i && sesionValida(x, plan.series))
      // Un día calibrado se exige con la carga de ese día, no con la del plan.
      return s ? [{ ...s, semana: plan.semana, pesoPrescritoKg: pesoPrescritoKg && redondearACarga(pesoPrescritoKg * (factores.get(s.fecha) ?? 1), incrementoKg) }] : []
    })
    // Sin 1RM de partida no hay porcentaje que exigir: no se evalúa el ciclo.
    if (estado.training_max_kg != null) estado = cerrarCicloFuerza(estado, delCiclo, region, planes).estado
  }
  return estado
}

// fila.fuerzaFrecuencia (lo pone cargarMotores) = { rol, posicion, total, autoridad: { fila, historial, base } }.
// Sin él, el ejercicio está en un solo día y la fila manda sobre sí misma.
function metaFuerza(fila, sesiones, base, hoy, incrementoKg) {
  // Con plan propio cada día lleva su ciclo: no depende del día «autoridad» de la frecuencia.
  const frec = planDeFila(fila) ? null : fila.fuerzaFrecuencia ?? null
  const rol = frec?.rol ?? 'unico'
  const propia = !frec || frec.autoridad.fila.id === fila.id
  // Configuración (esquema y semana inicial) y series que cuentan: las del día que manda
  const aut = propia ? fila : { ...frec.autoridad.fila, bloque_inicio: fila.bloque_inicio, plan_competencia: fila.plan_competencia, progresion_tipo: 'fuerza', exercises: frec.autoridad.fila.exercises ?? fila.exercises }
  const { planes, desfase, esquema, semanaInicial } = configFuerza(aut)
  const sesionesAut = propia ? sesiones : sesionesDe(aut, frec.autoridad.historial, undefined, hoy)
  const calibraciones = fila.calibraciones ?? []
  const primera = calibraciones.find((c) => c.inicial)
  let baseAut = propia ? base : frec.autoridad.base
  // Sin 1RM base: la subida por escalones queda como referencia inicial.
  if (primera && numero(baseAut?.estimado_1rm_kg) == null && numero(baseAut?.training_max_kg) == null) {
    baseAut = { ...baseAut, estimado_1rm_kg: Number(primera.e1rm_kg) }
  }

  // El RM que escribió el entrenador manda sobre el calculado con las series.
  const rmEntrenador = numero(aut.rm_referencia_kg) ?? numero(fila.rm_referencia_kg)
  if (rmEntrenador != null) baseAut = baseDelMotor(baseAut, rmEntrenador)

  const inicio = inicioDeCiclo(aut, sesionesAut, hoy)
  const actual = Math.max(0, indiceSemana(inicio, hoy)) + desfase
  const estado = estadoFuerza({ ...aut, calibraciones }, sesionesAut, baseAut, inicio, actual, desfase, planes, incrementoKg)
  const semana = (actual % planes.length) + 1
  const p = prescribirFuerza(estado, semana, incrementoKg, planes, ajusteDeRol(rol))
  const deHoy = p.descarga ? null : calibraciones.find((c) => c.fecha === hoy)
  if (deHoy && p.peso_kg != null) p.peso_kg = redondearACarga(p.peso_kg * Number(deHoy.factor), incrementoKg)
  const comun = { estado: { ...estado, exercise_id: fila.exercise_id }, esquema, semanaInicial, rol }
  const explicacion = explicarRolFuerza(frec)
  // Sin marca todavía: si el entrenador puso un peso inicial, se parte de ahí.
  const inicial = p.peso_kg == null ? (numero(fila.peso_inicial_kg) ?? numero(aut.peso_inicial_kg)) : null
  if (inicial != null) {
    return meta(fila, { ...comun, series: p.series, reps: p.reps, peso_kg: inicial, nota: `Semana ${semana} de 4. Punto de partida: usa el peso inicial y anota tus series.${explicacion ? ` ${explicacion}` : ''}` })
  }
  const nota = p.peso_kg == null
    ? `Semana ${semana} de 4. Aún no hay marca de este ejercicio: usa un peso que domines y anótalo; desde el siguiente día se calcula solo.`
    : `Semana ${semana} de 4${p.descarga ? ' (descarga)' : ''}: ${p.pct} % de tu Training Max (${formatearKg(estado.training_max_kg)} kg).${explicacion && !p.descarga ? ` ${explicacion}` : ''}`
  return meta(fila, { ...comun, series: p.series, reps: p.reps, peso_kg: p.peso_kg, nota })
}

function metaHalterofilia(fila, sesiones, base, hoy, incrementoKg) {
  let porcentaje = numero(fila.porcentaje_rm)
  if (porcentaje == null) return null
  const plan = planDeFila(fila)
  const inicio = inicioDeCiclo(fila, sesiones, hoy)
  const entrada = (fecha) => plan?.[Math.max(0, indiceSemana(inicio, fecha)) % SEMANAS.length]
  const prescDe = (fecha) => ({ series: entrada(fecha)?.series ?? fila.series, porcentaje: entrada(fecha)?.pct ?? porcentaje })
  const hoyPlan = entrada(hoy)
  if (hoyPlan) porcentaje = hoyPlan.pct
  const seriesHoy = hoyPlan?.series ?? fila.series
  const bloqueActual = Math.floor(Math.max(0, indiceSemana(inicio, hoy)) / SEMANAS.length)
  // Calibración (fuerza y halterofilia): si no hay otra marca, el 1RM de la primera calibración es el punto de partida.
  const calibraciones = fila.calibraciones ?? []
  const primera = calibraciones.find((c) => c.inicial)
  let estado = { estimado_1rm_kg: numero(fila.rm_referencia_kg) ?? numero(base?.estimado_1rm_kg) ?? (primera ? Number(primera.e1rm_kg) : null) }
  let decision = null
  for (let bloque = 0; bloque <= bloqueActual; bloque++) {
    const delBloque = sesiones.filter((s) => Math.floor(indiceSemana(inicio, s.fecha) / SEMANAS.length) === bloque)
    for (const s of delBloque) {
      const r = progresarSesionHalterofilia(estado, prescDe(s.fecha), s)
      if (r.decision !== 'sin_cambio') { estado = r.estado; decision = r.decision }
    }
    // Las sesiones incompletas no cuentan para cerrar el bloque
    if (bloque < bloqueActual) {
      const completas = delBloque.filter((s) => sesionValida(s, prescDe(s.fecha).series)).map((s) => ({ ...s, seriesPrescritas: prescDe(s.fecha).series }))
      estado = cerrarBloqueHalterofilia(estado, completas).estado
    }
  }
  let peso = prescribirHalterofilia(estado, porcentaje, incrementoKg)
  // Un día calibrado se exige con la carga ajustada de ese día. La progresión de halterofilia se evalúa por fallos
  // técnicos (no por el peso prescrito), así que este ajuste no altera cómo se cierra el bloque.
  const deHoy = calibraciones.find((c) => c.fecha === hoy)
  if (deHoy && peso != null) peso = redondearACarga(peso * Number(deHoy.factor), incrementoKg)
  const nota = peso == null
    ? 'Aún no hay marca: usa un peso que domines y anótalo, o pide tu RM al entrenador.'
    : decision === 'bajar_carga'
      ? 'Hubo fallos técnicos: hoy la carga baja un 5 %.'
      : `Semana ${(Math.max(0, indiceSemana(inicio, hoy)) % SEMANAS.length) + 1} de 4. ${formatearKg(porcentaje)} % de tu RM (${formatearKg(redondearACarga(estado.estimado_1rm_kg, 0.5))} kg). Prioriza la técnica y anota los fallos.`
  return meta(fila, { series: seriesHoy, reps: hoyPlan?.reps ?? fila.reps_max ?? fila.reps_min, peso_kg: peso, nota, estado: { ...estado, exercise_id: fila.exercise_id } })
}

// fila.motorDatos = { historial, base, pesoMaxKg } (lo carga lib/cargarMotores.js)
// Meta durante el plan de competencia: % del plan sobre el 1RM que había al empezarlo.
function maximoPropio(fila, previa) {
  const tm = numero(previa?.estado?.training_max_kg)
  return tm != null ? tm / (trainingMax(100) / 100)
    : numero(previa?.estado?.estimado_1rm_kg) ?? numero(fila.rm_referencia_kg) ?? numero(fila.motorDatos?.base?.estimado_1rm_kg)
}

// La fila como estaba al empezar el plan. La sentadilla y el peso muerto que el plan toma desde hipertrofia se
// leen como fuerza para sacar su 1RM; la fila guardada no cambia y al terminar el plan vuelve a su progresión.
function previaDelPlan(fila, ultimaVez) {
  const comoFuerza = categoriaPlan(fila, fila.plan_competencia) === 'sentadilla'
  return calcularMetaMotor({ ...fila, plan_competencia: null, ...(comoFuerza ? { progresion_tipo: 'fuerza' } : {}) }, ultimaVez, fila.plan_competencia.inicio)
}

// 1RM propio de una fila al empezar su plan (para medir la intensidad hecha).
export function rmDelPlan(fila) {
  return maximoPropio(fila, previaDelPlan(fila))
}

function metaCompetencia(fila, ultimaVez, hoy, sem) {
  const plan = fila.plan_competencia
  const q = prescripcionFila(sem, fila, plan, fila.filasPlan ?? [fila], fila.fuerzaFrecuencia?.rol)
  const previa = previaDelPlan(fila, ultimaVez)
  const estado = { ...previa?.estado, exercise_id: fila.exercise_id }
  const compite = plan.compite !== false // sin fecha de competencia es un plan por metodología
  const cabecera = `Semana ${sem.indice + 1} de ${sem.total}${compite ? ' para competir' : ' del plan'} (${sem.fase})`
  if (q.omitido) return meta(fila, { series: 0, reps: null, peso_kg: null, enPlan: true, omitido: true, estado, nota: `${cabecera}: este ejercicio no se hace.` })
  const propio = maximoPropio(fila, previa)
  const rm = q.marca != null ? (q.marca * q.factor) / 100 : propio
  const peso = rm == null ? null : redondearACarga((rm * q.pct) / 100, Number(fila.incremento_kg) || 2.5)
  const faltan = diasEntre(hoy, plan.competencia)
  const deCompetencia = !compite ? '' : faltan === 0 ? ' Hoy es la competencia.' : faltan <= 2 ? ' A 2 días o menos: descansa o haz solo movilidad.' : ''
  // Máximo del día: en arranque, envión y sentadillas; no en tirones ni peso muerto.
  const alMaximo = q.categoria === 'olimpicos' || /sentadilla|squat/i.test(fila.exercises?.nombre ?? '')
  const delDia = plan.metodo === 'bulgaro' && alMaximo && !['Descarga', 'Competencia'].includes(sem.fase)
    ? ` Sube hasta el máximo del día para ${q.reps === 1 ? '1 repetición' : `${q.reps} repeticiones`} sin fallar; este peso es tu referencia.` : ''
  const aviso = `${delDia}${deCompetencia}`
  const base = q.marca != null
    ? `${formatearKg(q.factor)} % de tu RM de ${q.referencia === 'envion' ? 'envión' : 'arranque'} (${formatearKg(q.marca)} kg)`
    : `tu RM (${formatearKg(redondearACarga(rm ?? 0, 0.5))} kg)`
  const carga = peso == null ? 'aún no hay marca, usa un peso que domines' : `${formatearKg(q.pct)} % de ${base}`
  return meta(fila, { series: q.series, reps: q.reps, peso_kg: peso, enPlan: true, estado, nota: `${cabecera}: ${carga}.${aviso}` })
}

export function calcularMetaMotor(fila, ultimaVez, hoy = fechaLocalISO()) {
  if (!esFilaConMotor(fila)) return null
  const sem = semanaDelPlan(fila.plan_competencia, hoy)
  if (sem && categoriaPlan(fila, fila.plan_competencia)) return metaCompetencia(fila, ultimaVez, hoy, sem)
  const { historial, base } = fila.motorDatos ?? {}
  const sesiones = sesionesDe(fila, historial, ultimaVez, hoy)
  const incrementoKg = Number(fila.incremento_kg) || 2.5
  if (fila.progresion_tipo === 'hipertrofia') return metaHipertrofia(fila, sesiones, base, ultimaVez, incrementoKg)
  if (fila.progresion_tipo === 'triple') return metaTriple(fila, sesiones, base, incrementoKg)
  if (fila.progresion_tipo === 'fuerza') return metaFuerza(fila, sesiones, base, hoy, incrementoKg)
  return metaHalterofilia(fila, sesiones, base, hoy, incrementoKg)
}
