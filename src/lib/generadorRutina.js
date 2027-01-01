// =====================================================================
// src/lib/generadorRutina.js — asistente de creación guiada: respuestas → rutina base EDITABLE.
//
// Función pura (sin pantalla ni base de datos): recibe las respuestas del entrenador y la biblioteca de
// ejercicios (con sus músculos) y devuelve el JSON que espera la RPC `crear_rutina_guiada` (migración 42),
// más avisos y un resumen. La rutina nace en BORRADOR y el entrenador la ajusta en el editor de siempre.
//
// TODOS los números de abajo (series, repeticiones, porcentajes, descansos) son criterio propio de partida,
// no normas científicas: están juntos y con nombre para poder cambiarlos sin tocar la lógica.
// No se inventa ningún dato del atleta: sin marcas de RM la carga queda vacía y se avisa.
// =====================================================================
import { kgDePorcentaje } from './porcentajeRm'
import { saltoDeImplemento } from './implementos'
import { planificarCardio } from './planCardio'
import { SIN_IMPACTO, contraindicado } from './restricciones'
import { umbralesDe } from './umbralesVolumen'
import { anotarPatron, avisosDePatrones, nuevaCuenta, penalizacionPatron } from './patrones'
import { calcularVolumen } from './volumen'
import { cumpleRequisitos, esUnilateral, inventarioDe, pesoMaximoDe } from './equipo'

export const MIN_DIAS = 2
export const MAX_DIAS = 6
export const MAX_PRIORITARIOS = 3
export const MAX_SERIES_OBJETIVO = 40 // tope por músculo del plan por músculo (el RPC admite hasta 100)
export const MAX_EJERCICIOS_POR_DIA = 9 // tope de un día en «Auto» (los extras de prioridad y volumen no lo pasan)
// Límites de la cantidad de ejercicios que el entrenador puede fijar para un día (halterofilia incluida, cardio no).
export const MIN_EJERCICIOS_DIA = 3
export const MAX_EJERCICIOS_DIA = 10


export const MUSCULOS_GRANDES = ['pecho', 'dorsales', 'cuadriceps', 'isquios']
export const MUSCULOS_PIERNA = ['cuadriceps', 'isquios', 'gluteos', 'pantorrillas']

// Ejercicios que el entrenador puede forzar en la rutina.
export const MAX_INCLUIDOS = 6

// Implementos que se pueden usar en casa (opción B). `null` = sin clasificar: no se asume.
export const IMPLEMENTOS_CASA = ['mancuernas', 'peso_corporal', 'otro']

// Ejercicios SIN implemento clasificado que sí se pueden hacer en casa (la biblioteca no los clasificó aún).
// Lista corta y conservadora, por nombre: si no coincide, no se asume que sirva para casa.
export const PATRON_CASA_SIN_CLASIFICAR = /(goblet|zancada|step-up|subida al cajon|elevacion de talones (de pie|a una pierna|sentado a una pierna)|curl femoral (de pie|con pelota|deslizante)|nordic|puente de gluteos|remo invertido|sentadilla a una pierna|pistol|hiperextension|plancha|crunch|abdominal|elevacion de piernas|flexion)/

const esDeCasa = (ej) => IMPLEMENTOS_CASA.includes(ej.implemento) || (ej.implemento == null && PATRON_CASA_SIN_CLASIFICAR.test(sinTildes(ej.nombre)))

// Opción B con peso limitado en casa: más repeticiones, bajada lenta y, en los compuestos, una breve pausa abajo
// (va en la nota: desde la migración 56 la pausa como variante con récord propio es un ejercicio aparte de la biblioteca).
export const PRESCRIPCION_PESO_LIMITADO = { repsMin: 12, repsMax: 20 }
export const notaPesoLimitado = (kg, conPausa = false) =>
  `En casa tienes hasta ${String(kg).replace('.', ',')} kg: baja en 3 segundos${conPausa ? ' y haz una breve pausa abajo' : ''}. Si llegas al tope de peso, mantenlo y suma repeticiones.`

// Con inventario de casa manda lo que hay ahí (el peso corporal siempre está disponible).
export function sirveEnCasa(ej, inventario) {
  if (!inventario) return esDeCasa(ej)
  const implementoOk = ej.implemento == null
    ? PATRON_CASA_SIN_CLASIFICAR.test(sinTildes(ej.nombre))
    : ej.implemento === 'peso_corporal' || inventario.has(ej.implemento)
  return implementoOk && cumpleRequisitos(ej, inventario)
}

// Series semanales objetivo por músculo según la prioridad (referencia de partida).
export const SERIES_SEMANALES = {
  fuerza: { base: 8, prioritario: 12 },
  hipertrofia: { base: 12, prioritario: 18 },
  equilibrado: { base: 10, prioritario: 15 },
  halterofilia: { base: 6, prioritario: 10 },
}

// Prescripción por prioridad y rol del ejercicio en el día.
export const PRESCRIPCION = {
  // Objetivo halterofilia: tirones y sentadillas de soporte en 3–6, pocos accesorios.
  halterofilia: {
    principal: { series: 4, repsMin: 3, repsMax: 6, descanso: 180 },
    secundario: { series: 3, repsMin: 4, repsMax: 6, descanso: 120 },
    aislado: { series: 2, repsMin: 8, repsMax: 12, descanso: 75 },
  },
  fuerza: {
    principal: { series: 4, repsMin: 4, repsMax: 6, descanso: 180 },
    secundario: { series: 3, repsMin: 6, repsMax: 8, descanso: 120 },
    aislado: { series: 3, repsMin: 10, repsMax: 12, descanso: 75 },
  },
  hipertrofia: {
    principal: { series: 4, repsMin: 6, repsMax: 10, descanso: 120 },
    secundario: { series: 3, repsMin: 8, repsMax: 12, descanso: 90 },
    aislado: { series: 3, repsMin: 12, repsMax: 15, descanso: 60 },
  },
  equilibrado: {
    principal: { series: 4, repsMin: 5, repsMax: 8, descanso: 150 },
    secundario: { series: 3, repsMin: 8, repsMax: 12, descanso: 90 },
    aislado: { series: 3, repsMin: 10, repsMax: 15, descanso: 60 },
  },
}

// Fuerza base: los tres básicos, por nombre de biblioteca. `pct` = % del RM con el que se calcula el peso inicial.
export const FUERZA_BASE = [
  { clave: 'sentadilla', etiqueta: 'Sentadilla', nombre: 'Sentadilla trasera (Back Squat)', musculo: 'cuadriceps', pct: 75 },
  { clave: 'banca', etiqueta: 'Press de banca', nombre: 'Press de banca plano', musculo: 'pecho', pct: 75 },
  { clave: 'peso_muerto', etiqueta: 'Peso muerto', nombre: 'Peso muerto convencional', musculo: 'isquios', pct: 75 },
]
export const PRESCRIPCION_FUERZA_BASE = { series: 5, repsMin: 3, repsMax: 5, descanso: 210 }

// Halterofilia: sesiones por tipo. `pct` = % del RM del levantamiento principal (marca `arranque` o `envion`).
export const LEVANTAMIENTOS = {
  arranque: { etiqueta: 'Arranque', marca: 'arranque', nombre: 'Arranque completo (Snatch)', series: 6, reps: 2, pct: 70, descanso: 120 },
  envion: { etiqueta: 'Envión', marca: 'envion', nombre: 'Envión (Clean & Jerk)', series: 5, reps: 2, pct: 72, descanso: 150 },
}
export const TIRONES = {
  arranque: { nombre: 'Despegue de arranque (Snatch Deadlift)', series: 4, reps: 3, pct: 90, descanso: 150 },
  envion: { nombre: 'Despegue de cargada (Clean Deadlift)', series: 4, reps: 3, pct: 90, descanso: 150 },
}

// Ejercicios de cada sesión según la metodología (lib/metodologias.js). Sin ella: levantamiento + despegue, como siempre.
const NOMBRES = {
  potencia: { arranque: 'Arranque de potencia (Power Snatch)', envion: 'Cargada de potencia (Power Clean)' },
  colgante: { arranque: 'Arranque colgante (Hang Snatch)', envion: 'Cargada colgante (Hang Clean)' },
  tiron: { arranque: 'Tirón de arranque (Snatch Pull)', envion: 'Tirón de cargada (Clean Pull)' },
  sentadilla: ['Sentadilla trasera (Back Squat)', 'Sentadilla frontal (Front Squat)'],
}
const fijo = (nombre, series, reps, pct, descanso) => ({ nombre, series, reps, pct, descanso })
export const SESIONES_METODO = {
  ruso: { levantamientos: null, extras: (t) => [fijo(NOMBRES.potencia[t], 4, 3, 70, 120), fijo(NOMBRES.tiron[t], 4, 3, 90, 150)], sentadillas: [0, 1] },
  bulgaro: { levantamientos: ['arranque', 'envion'], extras: () => [], sentadillas: [1, 0] },
  chino: { levantamientos: null, extras: (t) => [fijo(NOMBRES.tiron[t], 5, 3, 100, 150), fijo(TIRONES[t].nombre, TIRONES[t].series, TIRONES[t].reps, TIRONES[t].pct, TIRONES[t].descanso)], sentadillas: [0, 1] },
  clasico: { levantamientos: null, extras: (t) => [fijo(NOMBRES.colgante[t], 4, 3, 70, 120), fijo(NOMBRES.tiron[t], 4, 3, 95, 150)], sentadillas: [0, 1] },
}

// Versión con pausa de las sentadillas de la metodología: el entrenador la elige por separado (`halterofilia.pausa`).
const SENTADILLA_CON_PAUSA = { [NOMBRES.sentadilla[0]]: ['trasera', 'Sentadilla trasera con pausa'], [NOMBRES.sentadilla[1]]: ['frontal', 'Sentadilla frontal con pausa'] }
const conPausaElegida = (nombre, pausa) => (pausa?.[SENTADILLA_CON_PAUSA[nombre][0]] ? SENTADILLA_CON_PAUSA[nombre][1] : nombre)

// Plantillas de días de musculación. Cada espacio: músculo y rol ('principal' | 'secundario' | 'aislado').
const e = (musculo, rol) => ({ musculo, rol })
const EMPUJE = { nombre: 'Empuje', espacios: [e('pecho', 'principal'), e('hombro_frontal', 'secundario'), e('pecho', 'aislado'), e('hombro_lateral', 'aislado'), e('triceps', 'aislado')] }
const TIRON = { nombre: 'Tirón', espacios: [e('dorsales', 'principal'), e('espalda_alta', 'secundario'), e('hombro_posterior', 'aislado'), e('biceps', 'aislado'), e('biceps', 'aislado')] }
const PIERNA = { nombre: 'Pierna', espacios: [e('cuadriceps', 'principal'), e('isquios', 'secundario'), e('gluteos', 'secundario'), e('cuadriceps', 'aislado'), e('isquios', 'aislado'), e('pantorrillas', 'aislado'), e('core', 'aislado')] }
const PIERNA_B = { nombre: 'Pierna (glúteo e isquios)', espacios: [e('isquios', 'principal'), e('gluteos', 'secundario'), e('cuadriceps', 'secundario'), e('isquios', 'aislado'), e('pantorrillas', 'aislado'), e('core', 'aislado')] }
const TORSO = { nombre: 'Torso', espacios: [e('pecho', 'principal'), e('dorsales', 'principal'), e('hombro_frontal', 'secundario'), e('espalda_alta', 'secundario'), e('biceps', 'aislado'), e('triceps', 'aislado')] }
const TORSO_B = { nombre: 'Torso', espacios: [e('dorsales', 'principal'), e('pecho', 'secundario'), e('espalda_alta', 'secundario'), e('hombro_lateral', 'aislado'), e('hombro_posterior', 'aislado'), e('triceps', 'aislado'), e('biceps', 'aislado')] }
const FULL = { nombre: 'Cuerpo completo', espacios: [e('cuadriceps', 'principal'), e('pecho', 'principal'), e('dorsales', 'principal'), e('isquios', 'secundario'), e('hombro_lateral', 'aislado'), e('core', 'aislado')] }
const FULL_B = { nombre: 'Cuerpo completo', espacios: [e('isquios', 'principal'), e('hombro_frontal', 'principal'), e('espalda_alta', 'principal'), e('gluteos', 'secundario'), e('biceps', 'aislado'), e('triceps', 'aislado')] }

export const PLANTILLAS_DIAS = {
  2: [FULL, FULL_B],
  3: [FULL, FULL_B, FULL],
  4: [TORSO, PIERNA, TORSO_B, PIERNA_B],
  5: [EMPUJE, PIERNA, TIRON, TORSO_B, PIERNA_B],
  6: [EMPUJE, TIRON, PIERNA, EMPUJE, TIRON, PIERNA_B],
}

// Tipos de día que el entrenador puede elegir y ordenar a su gusto (si no elige, vale PLANTILLAS_DIAS).
export const TIPOS_DIA = [
  { valor: 'empuje', etiqueta: 'Empuje', plantilla: EMPUJE },
  { valor: 'tiron', etiqueta: 'Tirón', plantilla: TIRON },
  { valor: 'torso', etiqueta: 'Torso (pecho primero)', plantilla: TORSO },
  { valor: 'torso_b', etiqueta: 'Torso (espalda primero)', plantilla: TORSO_B },
  { valor: 'pierna', etiqueta: 'Pierna (cuádriceps)', plantilla: PIERNA },
  { valor: 'pierna_b', etiqueta: 'Pierna (glúteo e isquios)', plantilla: PIERNA_B },
  { valor: 'full', etiqueta: 'Cuerpo completo A', plantilla: FULL },
  { valor: 'full_b', etiqueta: 'Cuerpo completo B', plantilla: FULL_B },
]

// El tipo que trae por defecto cada posición.
export const tiposPorDefecto = (dias) => (PLANTILLAS_DIAS[dias] ?? []).map((p) => TIPOS_DIA.find((t) => t.plantilla === p).valor)

const MARCAS_VALIDAS_KG = { min: 1, max: 1000 }

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const marcaValida = (v) => Number.isFinite(Number(v)) && Number(v) >= MARCAS_VALIDAS_KG.min && Number(v) <= MARCAS_VALIDAS_KG.max

// Variantes "raras" que no deben ganar a la versión normal del ejercicio.
const VARIANTE_RARA = /(pausa|tempo|bandas?|bloques|deficit|smith|pines|tabla|isometric|unilateral|cadenas|excentric|1 1\/2|jefferson|hexagonal|sumo|suspension|con lastre|asistid)/

const factorEn = (ej, musculo) => Number((ej.musculos ?? []).find((m) => m.muscle === musculo)?.factor ?? 0)

// Elige un ejercicio de la biblioteca para un espacio. Determinista: mismo resultado con los mismos datos.
// `usados` evita repetir el mismo ejercicio en la semana si hay alternativa.
function elegirEjercicio({ biblioteca, musculo, rol, opcion, usados, prohibidos, permitidos = null, gimnasio = null, casa = null, patrones = null }) {
  const compuesto = rol !== 'aislado'
  const candidatos = biblioteca.filter((ej) => {
    if (ej.restringido || prohibidos.has(ej.id)) return false
    if (ej.variante_de_id) return false // la variante con pausa (migración 56) la elige el entrenador, no el asistente
    if (ej.es_isometrico) return false // el asistente no sabe prescribir tiempo (migración 46): se agregan a mano
    if (ej.tipo_ejercicio === 'halterofilia') return false
    if (compuesto && ej.tipo_ejercicio === 'aislado') return false
    if (!compuesto && ej.tipo_ejercicio !== 'aislado') return false
    if (factorEn(ej, musculo) < 1) return false // el músculo del espacio debe ser principal (factor 1) del ejercicio
    if (ej.grupo_muscular === 'Cuerpo completo') return false // thrusters, swings, burpees...: no sirven para cubrir un músculo concreto
    if (opcion === 'B' && !sirveEnCasa(ej, casa)) return false
    if (opcion === 'A' && !cumpleRequisitos(ej, gimnasio)) return false
    // Implementos disponibles (solo opción A): un ejercicio sin implemento clasificado no se asume.
    if (opcion === 'A' && permitidos && !permitidos.has(ej.implemento)) return false
    return true
  })
  if (candidatos.length === 0) return null
  const puntuar = (ej) => {
    const nombre = sinTildes(ej.nombre)
    let p = 0
    if (ej.basico_de) p += 3
    if (!compuesto || ej.tipo_ejercicio === 'compuesto' || ej.tipo_ejercicio === 'fuerza') p += 1
    // Peso limitado en casa: un ejercicio a una pierna o a un brazo aprovecha mejor la carga.
    const limitado = opcion === 'B' && pesoMaximoDe(ej, casa) != null
    if (VARIANTE_RARA.test(nombre) && !(limitado && esUnilateral(ej))) p -= 4
    if (limitado && esUnilateral(ej)) p += 3
    if (usados.has(ej.id)) p -= 6
    if (opcion === 'A' && ['barra', 'mancuernas', 'polea', 'maquina'].includes(ej.implemento)) p += 1
    return p - penalizacionPatron(patrones, ej) - nombre.length / 100
  }
  return [...candidatos].sort((a, b) => puntuar(b) - puntuar(a) || a.nombre.localeCompare(b.nombre, 'es'))[0]
}

// Si hay más espacios que el máximo del día, conserva los más importantes (principal > secundario > aislado; un
// músculo prioritario pesa un punto más y un ejercicio forzado por el entrenador nunca se quita), en su orden original.
export function recortarEspacios(espacios, maximo, prioritarios = []) {
  if (espacios.length <= maximo) return espacios
  const valor = (x) => (x.forzado ? 10 : 0) + ({ principal: 3, secundario: 2, aislado: 1 }[x.rol] ?? 1) + (prioritarios.includes(x.musculo) ? 1 : 0)
  const elegidos = new Set(
    espacios.map((x, i) => ({ i, v: valor(x) })).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, maximo).map((x) => x.i),
  )
  return espacios.filter((_, i) => elegidos.has(i))
}

// Coloca los ejercicios que el entrenador quiere SÍ o SÍ: en el primer espacio libre cuyo músculo principal coincida
// (compuesto en espacio principal/secundario, aislado en espacio de aislamiento). Si ninguno encaja, lo agrega como
// espacio extra en el primer día con cupo. Si no cabe, lo avisa. Modifica `espaciosPorDia` y `avisos`.
function ubicarIncluidos({ biblioteca, ids, espaciosPorDia, topeDe, excluidos, listaNegra, avisos }) {
  for (const id of [...new Set(ids)].slice(0, MAX_INCLUIDOS)) {
    const ej = biblioteca.find((x) => x.id === id)
    if (!ej) continue
    const motivo = excluidos.has(id) ? 'está en tu lista de excluidos'
      : listaNegra.has(id) ? 'está en la lista negra del atleta'
        : ej.restringido ? 'es un ejercicio restringido'
          : ej.es_isometrico ? 'es isométrico (el asistente no prescribe tiempo: agrégalo a mano)'
            : ej.tipo_ejercicio === 'halterofilia' ? 'es de halterofilia (usa la sección de halterofilia)'
              : null
    if (motivo) { avisos.push(`No se incluyó «${ej.nombre}»: ${motivo}.`); continue }
    const principales = (ej.musculos ?? []).filter((m) => Number(m.factor) >= 1).map((m) => m.muscle)
    if (principales.length === 0) { avisos.push(`No se incluyó «${ej.nombre}»: no tiene músculos principales asignados en la biblioteca.`); continue }
    const compuesto = ej.tipo_ejercicio !== 'aislado'
    const encaja = (esp) => !esp.forzado && principales.includes(esp.musculo) && (compuesto ? esp.rol !== 'aislado' : esp.rol === 'aislado')
    let puesto = false
    for (const espacios of espaciosPorDia) {
      const esp = espacios.find(encaja)
      if (esp) { esp.forzado = ej; puesto = true; break }
    }
    if (!puesto) {
      const dia = espaciosPorDia.find((espacios, i) => espacios.length < topeDe(i))
      if (dia) { dia.push({ musculo: principales[0], rol: compuesto ? 'secundario' : 'aislado', forzado: ej, extra: true }); puesto = true }
    }
    if (!puesto) avisos.push(`No se pudo ubicar «${ej.nombre}»: ningún día tiene espacio para su músculo.`)
  }
}

const buscarPorNombre = (biblioteca, nombre, prohibidos) =>
  biblioteca.find((ej) => !ej.restringido && !ej.es_isometrico && !prohibidos.has(ej.id) && sinTildes(ej.nombre) === sinTildes(nombre)) ?? null

function filaMusculacion(ej, presc, { series, pesoInicial = null } = {}) {
  const peso = ej.implemento === 'peso_corporal' || ej.implemento == null
  return {
    exercise_id: ej.id,
    bloque: 'musculacion',
    series: series ?? presc.series,
    reps_min: presc.repsMin,
    reps_max: presc.repsMax,
    rpe_objetivo: null,
    pide_rpe: false,
    descanso_seg: presc.descanso,
    progresion_tipo: peso && pesoInicial == null ? 'ninguna' : 'hipertrofia',
    incremento_kg: saltoDeImplemento(ej.implemento),
    peso_inicial_kg: pesoInicial,
  }
}

// Reparte N sesiones de halterofilia en los días de entrenamiento, lo más separadas posible.
const posicionesSesiones = (dias, n) => Array.from({ length: n }, (_, i) => Math.floor((i * dias) / n))

export const MAX_EJERCICIOS_HALT = 6
const cantidadHalt = (v) => {
  const n = Math.round(Number(v))
  return n >= 1 ? Math.min(MAX_EJERCICIOS_HALT, n) : null
}

// Lo principal. entrada:
//   { nombre?, objetivo?, diasSemana, prioridad: 'fuerza'|'hipertrofia'|'equilibrado',
//     musculosPrioritarios: [codigo], cardio: { dias: 0–7, objetivo, impacto, momento, minutos?, maquina? } | null,
//     edad?: años (para las pulsaciones del cardio),
//     nivel?: 'principiante'|'intermedio'|'avanzado' (activa los topes de volumen), articulaciones?: [codigo]
//     (lib/restricciones.js: esos ejercicios nunca se eligen),
//     halterofilia: { activa, sesiones, enfasis: 'arranque'|'envion'|'ambos', pausa?: { trasera, frontal }, marcas: { arranque, envion } } | null,
//     fuerzaBase: { activa, marcas: { sentadilla, banca, peso_muerto } } | null,
//     opciones: { activa, nombreA, nombreB } | null, listaNegra: [exercise_id],
//     ejerciciosPorDia?: [n|null] (por posición del día; n = cantidad exacta de ejercicios de musculación; la halterofilia va en halterofilia.ejercicios; null = Auto),
//     implementos?: [valor de implemento] (solo opción A; vacío = todos),
//     ejerciciosIncluir?: [exercise_id] (se fuerzan, máx. MAX_INCLUIDOS), ejerciciosExcluir?: [exercise_id] (nunca se eligen),
//     inventario?: [{ ubicacion: 'gimnasio'|'casa', equipo, peso_max_kg }] (athlete_equipment, migración 53) }
// biblioteca: [{ id, nombre, tipo_ejercicio, implemento, basico_de, restringido, musculos: [{ muscle, factor }] }]
// grupos: catálogo de músculos [{ codigo, nombre }] (para comprobar el volumen)
export function generarRutina(entrada, biblioteca, grupos = []) {
  const avisos = []
  const dias = Math.min(MAX_DIAS, Math.max(MIN_DIAS, Number(entrada.diasSemana) || 3))
  const prioridad = SERIES_SEMANALES[entrada.prioridad] ? entrada.prioridad : 'equilibrado'
  const presc = PRESCRIPCION[prioridad]
  const prioritarios = [...new Set(entrada.musculosPrioritarios ?? [])].slice(0, MAX_PRIORITARIOS)
  // Plan por músculo: objetivos de series semanales que fijó el entrenador (solo los que cambió). Mandan sobre la
  // prioridad: se completan con aislados y se recortan si el volumen sale por encima.
  // Cada objetivo es un número (n) o un rango { min, max } (p. ej. mantener o crecer): se completa hasta `min` y se
  // recorta lo que pase de `max`.
  const rangoDe = (v) => {
    const min = Math.round(Number(typeof v === 'object' && v !== null ? v.min : v))
    const max = Math.round(Number(typeof v === 'object' && v !== null ? v.max : v))
    return Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max >= min && max <= MAX_SERIES_OBJETIVO ? { min, max } : null
  }
  const objetivosPropios = new Map(Object.entries(entrada.objetivosSeries ?? {})
    .map(([codigo, v]) => [codigo, rangoDe(v)]).filter(([, r]) => r))
  const listaNegra = new Set(entrada.listaNegra ?? [])
  const excluidos = new Set(entrada.ejerciciosExcluir ?? [])
  const zonas = entrada.articulaciones ?? []
  const lesionados = new Set(biblioteca.filter((ej) => contraindicado(ej, zonas)).map((ej) => ej.id))
  const prohibidos = new Set([...listaNegra, ...excluidos, ...lesionados])
  const umbrales = umbralesDe(entrada.nivel)
  const principiante = entrada.nivel === 'principiante'
  // Con fuerza, híbrido o halterofilia los básicos de fuerza base van con el motor de fuerza.
  const basicosConMotorFuerza = prioridad !== 'hipertrofia'
  const parejas = new Map() // fila A -> fila B, para que un recorte de series valga en las dos
  const rangos = new WeakMap() // fila -> orden dentro del día (compuesto pesado, secundario, aislado)
  if (zonas.length) avisos.push(`Por las articulaciones marcadas se descartaron ${lesionados.size} ejercicios (filtro por nombre, no es criterio médico: revisa la rutina).`)
  // Cantidad que fijó el entrenador para cada día (null = Auto: la plantilla del día).
  const cantidades = Array.from({ length: dias }, (_, i) => {
    const n = Math.round(Number(entrada.ejerciciosPorDia?.[i]))
    return n >= 1 ? Math.min(MAX_EJERCICIOS_DIA, Math.max(MIN_EJERCICIOS_DIA, n)) : null
  })
  const topeDe = (i) => cantidades[i] ?? MAX_EJERCICIOS_POR_DIA
  const gimnasio = inventarioDe(entrada.inventario, 'gimnasio')
  const casa = inventarioDe(entrada.inventario, 'casa')
  // Opción A: el filtro marcado a mano manda; sin él, lo que haya en el inventario del gimnasio.
  const filtroManual = Array.isArray(entrada.implementos) && entrada.implementos.length > 0 ? entrada.implementos : null
  const permitidos = filtroManual ? new Set(filtroManual) : gimnasio ? new Set([...gimnasio.keys(), 'peso_corporal']) : null
  // Con un perfil de ejercicios (lista corta) no se repite dentro del día y, si no hay del tipo pedido
  // (aislado o compuesto), vale el otro. Sin perfil el resultado no cambia.
  const conPerfil = Boolean(entrada.soloPerfil)
  const sinRepetir = (base, ids) => (conPerfil ? new Set([...base, ...ids]) : base)
  const elegir = (args) => {
    const probar = (rol) => elegirEjercicio({ ...args, rol, permitidos, gimnasio, casa })
    return probar(args.rol) ?? (conPerfil ? probar(args.rol === 'aislado' ? 'secundario' : 'aislado') : null)
  }
  // Los ejercicios que se buscan por nombre (fuerza base, halterofilia) también respetan la seguridad.
  const seguroEnGimnasio = (ej) => {
    if (!ej || cumpleRequisitos(ej, gimnasio)) return true
    avisos.push(`«${ej.nombre}» pide equipo que no está en el inventario del gimnasio: no se usó.`)
    return false
  }
  const usaOpciones = Boolean(entrada.opciones?.activa)
  const halt = entrada.halterofilia?.activa ? entrada.halterofilia : null
  const base = entrada.fuerzaBase?.activa ? entrada.fuerzaBase : null
  const usados = new Set()
  if (base) {
    // Los básicos de fuerza base van por su espacio fijo: la biblioteca no los repite en otros espacios.
    for (const f of FUERZA_BASE) {
      const ej = buscarPorNombre(biblioteca, f.nombre, prohibidos) ?? (f.clave === 'banca' ? buscarPorNombre(biblioteca, 'Press de banca', prohibidos) : null)
      if (ej) usados.add(ej.id)
    }
  }
  const plantilla = PLANTILLAS_DIAS[dias].map((porDefecto, i) => TIPOS_DIA.find((t) => t.valor === entrada.tiposDia?.[i])?.plantilla ?? porDefecto)

  // Espacios de cada día (copias): primero se ubican los ejercicios que el entrenador quiere incluir.
  const espaciosPorDia = plantilla.map((tpl) => tpl.espacios.map((x) => ({ ...x })))
  const incluir = (entrada.ejerciciosIncluir ?? []).filter((id) => {
    if (!lesionados.has(id)) return true
    avisos.push(`No se incluyó «${biblioteca.find((x) => x.id === id)?.nombre}»: no va con las articulaciones marcadas.`)
    return false
  })
  ubicarIncluidos({ biblioteca, ids: incluir, espaciosPorDia, topeDe, excluidos, listaNegra, avisos })
  // Fila de la opción B. Con tope de peso en casa cambia la prescripción; nunca toca las filas de la A.
  const filaCasa = (ej, rol, series) => {
    const fila = armarFilaCasa(ej, rol, series)
    rangos.set(fila, ej.tipo_ejercicio === 'aislado' ? 3 : rol === 'principal' ? 1 : 2)
    return fila
  }
  const armarFilaCasa = (ej, rol, series) => {
    const p = rol === 'principal' ? presc.secundario : presc[rol]
    const tope = pesoMaximoDe(ej, casa)
    if (tope == null) return { ...filaMusculacion(ej, p, { series }), opcion: 'B' }
    return {
      ...filaMusculacion(ej, { ...p, ...PRESCRIPCION_PESO_LIMITADO }, { series }),
      notas: notaPesoLimitado(tope, rol !== 'aislado'), // la pausa va en la nota: ya no se marca la fila con el interruptor antiguo
      opcion: 'B',
    }
  }

  // Sesiones de halterofilia: qué levantamiento va en cada una.
  const sesionesHalt = halt ? Math.min(Number(halt.sesiones) || 1, dias, 4) : 0
  const tiposSesion = Array.from({ length: sesionesHalt }, (_, i) => {
    if (halt.enfasis === 'arranque') return 'arranque'
    if (halt.enfasis === 'envion') return 'envion'
    return sesionesHalt === 1 ? 'ambos' : i % 2 === 0 ? 'arranque' : 'envion'
  })
  const posHalt = new Map(posicionesSesiones(dias, sesionesHalt).map((p, i) => [p, tiposSesion[i]]))

  // Cardio de la semana (lib/planCardio.js). Pesado = pierna como principal o halterofilia.
  const diaPesado = plantilla.map((tpl, i) => posHalt.has(i) || tpl.espacios.some((x) => x.rol === 'principal' && MUSCULOS_PIERNA.includes(x.musculo)))
  const cardioPedido = entrada.cardio && zonas.some((z) => SIN_IMPACTO.includes(z)) ? { ...entrada.cardio, impacto: 'bajo' } : entrada.cardio
  if (cardioPedido !== entrada.cardio && entrada.cardio.impacto !== 'bajo' && entrada.cardio.dias > 0) avisos.push('El cardio quedó de bajo impacto por las articulaciones marcadas.')
  const plan = planificarCardio(cardioPedido, diaPesado, entrada.edad ?? null)
  avisos.push(...plan.avisos)
  let seriesRecortadas = 0
  const filasCardio = (s) => (s ? [{ ...s.A, opcion: 'A' }, ...(usaOpciones ? [{ ...s.B, opcion: 'B' }] : [])] : [])

  const marcasHalt = halt?.marcas ?? {}
  // Equilibrio de patrones de movimiento, llevado aparte para la opción A y la B.
  const patronesA = nuevaCuenta()
  const patronesB = nuevaCuenta()
  const porId = new Map(biblioteca.map((e) => [e.id, e]))

  const metodo = halt ? SESIONES_METODO[halt.metodo] ?? null : null
  let sesionHalt = 0
  const deHalterofilia = new WeakSet() // filas del bloque anterior: no cuentan en la cantidad de musculación
  const diasSalida = plantilla.map((tpl, idx) => {
    patronesA.dia.clear()
    patronesB.dia.clear()
    const ejercicios = []
    const tipoHalt = posHalt.get(idx)

    // --- Bloque de halterofilia (con la sentadilla de la metodología) ---
    // `halterofilia.ejercicios` = cuántos por sesión (null = los de la metodología). Se cuentan aparte de la
    // musculación (`ejerciciosPorDia`).
    let conSentadilla = false
    if (tipoHalt) {
      const sesion = sesionHalt++
      const pedidos = cantidadHalt(halt.ejercicios)
      let lista = metodo?.levantamientos ?? (tipoHalt === 'ambos' ? ['arranque', 'envion'] : [tipoHalt])
      // Si no caben los dos levantamientos, se turnan entre sesiones.
      if (pedidos !== null && pedidos < lista.length) lista = [lista[sesion % lista.length]]
      // Con metodología o cantidad fijada y énfasis en ambos, la asistencia alterna entre arranque y envión.
      const t = tipoHalt !== 'ambos' ? tipoHalt : metodo || pedidos !== null ? ['arranque', 'envion'][sesion % 2] : 'arranque'
      const asistencia = metodo ? metodo.extras(t) : [TIRONES[t]]
      const nombreSentadilla = metodo ? NOMBRES.sentadilla[metodo.sentadillas[sesion % metodo.sentadillas.length]] : null
      // En orden de importancia: así, al pedir pocos, quedan los que definen la sesión.
      const candidatos = [
        ...lista.map((clave) => ({ clave })),
        ...(nombreSentadilla ? [{ sentadilla: nombreSentadilla }] : []),
        ...asistencia,
        // Relleno para cuando se piden más de los que trae la metodología.
        ...(pedidos === null ? [] : [fijo(NOMBRES.potencia[t], 4, 3, 70, 120), fijo(NOMBRES.colgante[t], 4, 3, 70, 120), fijo(NOMBRES.tiron[t], 4, 3, 90, 150), TIRONES[t], ...(nombreSentadilla ? [] : [{ sentadilla: NOMBRES.sentadilla[sesion % 2] }])]),
      ]
      const puestos = new Set()
      let filaSentadilla = null
      let agregados = 0
      for (const c of candidatos) {
        if (pedidos !== null && agregados >= pedidos) break
        if (c.sentadilla) {
          const nombre = conPausaElegida(c.sentadilla, halt.pausa)
          const ej = buscarPorNombre(biblioteca, nombre, prohibidos)
          if (!ej) avisos.push(`«${nombre}» no está disponible (no existe o está excluido): un día quedó sin la sentadilla de la metodología.`)
          if (!ej || !seguroEnGimnasio(ej)) continue
          // Con el motor de fuerza, para que el plan por semanas la gobierne.
          filaSentadilla = { ...filaMusculacion(ej, { series: 4, repsMin: 3, repsMax: 5, descanso: 180 }), progresion_tipo: 'fuerza', opcion: 'A' }
          rangos.set(filaSentadilla, 0)
          usados.add(ej.id)
          puestos.add(ej.id)
          conSentadilla = true
          agregados++
          continue
        }
        const lev = c.clave ? LEVANTAMIENTOS[c.clave] : c
        const ej = buscarPorNombre(biblioteca, lev.nombre, prohibidos)
        if (!ej) {
          if (c.clave) avisos.push(`No se encontró «${lev.nombre}» en la biblioteca: ese espacio quedó sin ejercicio.`)
          else if (metodo && asistencia.includes(c)) avisos.push(`«${lev.nombre}» no está disponible (no existe o está excluido): la sesión quedó sin él.`)
          continue
        }
        if (puestos.has(ej.id)) continue
        if (gimnasio && !gimnasio.has('barra')) { if (c.clave) avisos.push(`«${lev.nombre}» necesita barra y no está en el inventario del gimnasio: no se agregó.`); continue }
        const marca = LEVANTAMIENTOS[c.clave ?? t].marca
        const rm = marcaValida(marcasHalt[marca]) ? Number(marcasHalt[marca]) : null
        ejercicios.push({
          exercise_id: ej.id, bloque: 'halterofilia', series: lev.series, reps_min: lev.reps, reps_max: lev.reps,
          rpe_objetivo: null, pide_rpe: false, descanso_seg: lev.descanso, progresion_tipo: 'halterofilia',
          porcentaje_rm: lev.pct, rm_referencia_kg: rm,
        })
        puestos.add(ej.id)
        agregados++
      }
      if (filaSentadilla) ejercicios.push(filaSentadilla)
      if (pedidos !== null && agregados < pedidos) avisos.push(`Halterofilia: pediste ${pedidos} ejercicios por sesión y solo se pudieron poner ${agregados}.`)
      for (const x of ejercicios) deHalterofilia.add(x)
    }

    // --- Musculación (con fuerza base primero) ---
    // Ese día la sentadilla ya está: no se repite otro principal de cuádriceps.
    const espacios = espaciosPorDia[idx].filter((x) => !(conSentadilla && x.musculo === 'cuadriceps' && x.rol === 'principal' && !x.forzado))
    const filas = []
    const espaciosAUsar = []
    for (const esp of espacios) {
      // Fuerza base: el espacio principal del músculo correspondiente se cubre con el básico (una vez por semana
      // si el día es de cuerpo completo; en los demás días, con la variante normal elegida de la biblioteca).
      const fb = base && esp.rol === 'principal' && !esp.forzado ? FUERZA_BASE.find((f) => f.musculo === esp.musculo) : null
      espaciosAUsar.push({ ...esp, fb })
    }
    // Músculos prioritarios: un espacio aislado extra si el día ya trabaja el músculo y hay lugar.
    for (const m of prioritarios) {
      const trabajaHoy = espaciosAUsar.some((x) => x.musculo === m)
      if (trabajaHoy && espaciosAUsar.length < topeDe(idx) - (cantidades[idx] == null ? ejercicios.length : 0)) {
        espaciosAUsar.push({ musculo: m, rol: 'aislado', fb: null, extra: true })
      }
    }

    // Cantidad fijada para el día: si sobran espacios se quitan los menos importantes (los que falten se completan
    // al final, después de los extras de volumen).
    const cupo = cantidades[idx]
    const espaciosDia = cupo == null ? espaciosAUsar : recortarEspacios(espaciosAUsar, cupo, prioritarios)

    for (const esp of espaciosDia) {
      const esPrioritario = prioritarios.includes(esp.musculo)
      let ej = null
      let pesoInicial = null
      let p = presc[esp.rol]
      if (esp.fb && !usados.has(`fb:${esp.fb.clave}`)) {
        ej = buscarPorNombre(biblioteca, esp.fb.nombre, prohibidos)
        if (!ej && esp.fb.clave === 'banca') ej = buscarPorNombre(biblioteca, 'Press de banca', prohibidos)
        if (!seguroEnGimnasio(ej)) ej = null
        if (ej) {
          usados.add(`fb:${esp.fb.clave}`)
          p = PRESCRIPCION_FUERZA_BASE
          const rm = base.marcas?.[esp.fb.clave]
          pesoInicial = marcaValida(rm) ? kgDePorcentaje(Number(rm), esp.fb.pct) : null
          if (pesoInicial === null) avisos.push(`Sin marca de ${esp.fb.etiqueta}: queda sin peso inicial (el atleta lo define en su primera sesión).`)
        }
      }
      if (!ej && esp.forzado) {
        ej = esp.forzado
        if (!cumpleRequisitos(ej, gimnasio)) avisos.push(`Incluiste «${ej.nombre}», pero pide equipo que no está en el inventario del gimnasio.`)
      }
      if (!ej) ej = elegir({ biblioteca, musculo: esp.musculo, rol: esp.rol, opcion: 'A', usados, prohibidos: sinRepetir(prohibidos, [...ejercicios, ...filas.map((x) => x.fila)].map((x) => x.exercise_id)), patrones: patronesA })
      if (!ej) { avisos.push(`Sin ejercicio disponible para ${esp.musculo} (${esp.rol}) en «${tpl.nombre}».`); continue }
      usados.add(ej.id)
      anotarPatron(patronesA, porId.get(ej.id))
      const extraSerie = esPrioritario && esp.rol !== 'aislado' ? 1 : 0
      // Con mucho cardio se quita una serie a los aislados de pierna que no sean prioritarios.
      const recorte = plan.cargaAlta && esp.rol === 'aislado' && !esPrioritario && !esp.forzado && MUSCULOS_PIERNA.includes(esp.musculo) && p.series > 2 ? 1 : 0
      seriesRecortadas += recorte
      const esBasico = p === PRESCRIPCION_FUERZA_BASE
      const menos = principiante && esp.rol === 'principal' && p.series > 3 ? 1 : 0
      const fila = { ...filaMusculacion(ej, p, { series: p.series + extraSerie - recorte - menos, pesoInicial }), opcion: 'A' }
      // El motor de fuerza necesita 4 series o más.
      if (esBasico && basicosConMotorFuerza) Object.assign(fila, { progresion_tipo: 'fuerza', series: Math.max(4, fila.series) })
      rangos.set(fila, esBasico ? 0 : { principal: 1, secundario: 2, aislado: 3 }[ej.tipo_ejercicio === 'aislado' ? 'aislado' : esp.rol])
      filas.push({ espacio: esp, fila })
    }
    for (const f of filas) ejercicios.push(f.fila)

    // --- Opción B (casa): mismos espacios con material de casa ---
    if (usaOpciones) {
      const usadosB = new Set()
      for (const f of filas) {
        let rol = f.espacio.rol
        let ejB = elegir({ biblioteca, musculo: f.espacio.musculo, rol, opcion: 'B', usados: usadosB, prohibidos: sinRepetir(prohibidos, usadosB), patrones: patronesB })
        if (!ejB && casa) { // con poco equipo puede no haber compuesto (o aislado): se usa el otro tipo
          rol = rol === 'aislado' ? 'secundario' : 'aislado'
          ejB = elegir({ biblioteca, musculo: f.espacio.musculo, rol, opcion: 'B', usados: usadosB, prohibidos: sinRepetir(prohibidos, usadosB), patrones: patronesB })
        }
        if (!ejB) { avisos.push(`Opción B: sin ejercicio de casa para ${f.espacio.musculo} en «${tpl.nombre}» (día ${idx + 1}).`); continue }
        usadosB.add(ejB.id)
        anotarPatron(patronesB, ejB)
        const filaB = filaCasa(ejB, rol, f.fila.series)
        parejas.set(f.fila, filaB)
        ejercicios.push(filaB)
      }
    }

    // --- Cardio ---
    const cardio = filasCardio(plan.enDias.get(idx))

    return { nombre: `Día ${idx + 1} · ${tipoHalt ? `Halterofilia + ${tpl.nombre}` : tpl.nombre}`, ejercicios, cardio }
  })

  // Días propios de cardio: van al final y no llevan pesas.
  plan.propios.forEach((s, k) => diasSalida.push({ nombre: `Día ${dias + k + 1} · Cardio`, ejercicios: [], cardio: filasCardio(s) }))
  if (seriesRecortadas > 0) avisos.push(`Mucho cardio esta semana: se quitaron ${seriesRecortadas} serie(s) a los aislados de pierna.`)

  if (halt && usaOpciones && sesionesHalt > 0) {
    avisos.push('La halterofilia solo va en la opción A (gimnasio): la opción B de esos días queda solo con musculación.')
  }
  if (halt) {
    for (const clave of new Set(tiposSesion.flatMap((t) => (t === 'ambos' ? ['arranque', 'envion'] : [t])))) {
      if (!marcaValida(marcasHalt[LEVANTAMIENTOS[clave].marca])) avisos.push(`Sin marca de ${LEVANTAMIENTOS[clave].etiqueta.toLowerCase()}: se guardó el porcentaje pero sin kilos.`)
    }
  }
  if (gimnasio) avisos.push('La opción A respeta el inventario del gimnasio del atleta.')
  if (usaOpciones) avisos.push(casa ? 'La opción B respeta el inventario de casa del atleta.' : 'El atleta no tiene inventario de casa: la opción B usa mancuernas, peso corporal y otros.')
  if (filtroManual) {
    avisos.push('Con filtro de implementos solo se eligen ejercicios clasificados con ellos (en la opción A); los que no tienen implemento clasificado no se usan.')
    if ((halt || base) && !permitidos.has('barra')) avisos.push('Halterofilia y fuerza base usan barra y no se filtran por implemento.')
  }
  if (dias >= 5 && prioridad === 'fuerza') avisos.push('Con 5 o 6 días y prioridad de fuerza, vigila la recuperación: puedes bajar el volumen en el editor.')

  // Volumen semanal obtenido (solo opción A) frente al objetivo de cada músculo.
  const musculos = biblioteca.flatMap((ej) => (ej.musculos ?? []).map((m) => ({ exercise_id: ej.id, muscle: m.muscle, factor: m.factor })))
  const gruposVolumen = grupos.length ? grupos : [...new Set(musculos.map((m) => m.muscle))].map((codigo) => ({ codigo, nombre: codigo }))
  const medirVolumen = () => calcularVolumen({
    dias: diasSalida.map((d) => ({ routine_exercises: d.ejercicios.map((x) => ({ ...x, exercises: { nombre: '' } })) })),
    musculos,
    grupos: gruposVolumen,
  })
  const objetivoDe = (codigo) => {
    if (objetivosPropios.has(codigo)) return objetivosPropios.get(codigo).min
    const pedido = prioritarios.includes(codigo) ? SERIES_SEMANALES[prioridad].prioritario : SERIES_SEMANALES[prioridad].base
    return umbrales ? Math.min(pedido, prioritarios.includes(codigo) ? umbrales.mrv : umbrales.mav) : pedido
  }

  // Músculos prioritarios por debajo de su objetivo: se agrega un ejercicio de aislamiento en los días con cupo
  // (máximo un ejercicio extra por día y por músculo) hasta llegar al objetivo o quedarse sin días.
  const conObjetivo = [...new Set([...prioritarios, ...objetivosPropios.keys()])]
  for (const m of conObjetivo) {
    const yaConM = new Set()
    let guardia = 0
    while ((medirVolumen().filas.find((f) => f.codigo === m)?.total ?? 0) < objetivoDe(m) && guardia++ < dias) {
      const i = diasSalida.findIndex((d, k) => k < dias && !yaConM.has(k) && d.ejercicios.filter((x) => (x.opcion ?? 'A') === 'A' && (cantidades[k] != null ? !deHalterofilia.has(x) : x.bloque !== 'halterofilia')).length < topeDe(k))
      if (i < 0) break
      yaConM.add(i)
      const ej = elegir({ biblioteca, musculo: m, rol: 'aislado', opcion: 'A', usados, prohibidos: sinRepetir(prohibidos, diasSalida[i].ejercicios.map((x) => x.exercise_id)) })
      if (!ej) break
      usados.add(ej.id)
      const extra = { ...filaMusculacion(ej, presc.aislado), opcion: 'A' }
      rangos.set(extra, 3)
      diasSalida[i].ejercicios.push(extra)
      if (usaOpciones) {
        const enElDia = diasSalida[i].ejercicios.filter((x) => x.opcion === 'B').map((x) => x.exercise_id)
        const ejB = elegir({ biblioteca, musculo: m, rol: 'aislado', opcion: 'B', usados: new Set(), prohibidos: new Set([...prohibidos, ...enElDia]) })
        if (ejB) {
          const filaB = filaCasa(ejB, 'aislado', presc.aislado.series)
          parejas.set(extra, filaB)
          diasSalida[i].ejercicios.push(filaB)
        }
      }
    }
  }
  // Completar los días con cantidad fijada: un ejercicio más por vez, empezando por el músculo del día que menos
  // ejercicios tiene (aislado y, si no hay, compuesto). Nunca repite un ejercicio dentro del mismo día.
  cantidades.forEach((n, i) => {
    if (n == null) return
    const dia = diasSalida[i]
    const de = (opcion) => dia.ejercicios.filter((x) => (x.opcion ?? 'A') === opcion)
    const enElDia = (opcion) => new Set([...prohibidos, ...de(opcion).map((x) => x.exercise_id)])
    const musculacion = () => de('A').filter((x) => !deHalterofilia.has(x))
    const cuantos = (m) => de('A').filter((x) => factorEn(porId.get(x.exercise_id) ?? {}, m) >= 1).length
    const musculosDia = [...new Set(plantilla[i].espacios.map((x) => x.musculo))]
    const buscar = () => {
      for (const m of [...musculosDia].sort((a, b) => cuantos(a) - cuantos(b))) {
        for (const rol of ['aislado', 'secundario']) {
          const ej = elegir({ biblioteca, musculo: m, rol, opcion: 'A', usados, prohibidos: enElDia('A') })
          if (ej) return { ej, m, rol }
        }
      }
      return null
    }
    while (musculacion().length < n) {
      const hallado = buscar()
      if (!hallado) { avisos.push(`«${dia.nombre}»: no hay ejercicios suficientes en la biblioteca para llegar a ${n}; quedaron ${musculacion().length}.`); break }
      const { ej, m, rol } = hallado
      usados.add(ej.id)
      const extra = { ...filaMusculacion(ej, presc[rol]), opcion: 'A' }
      rangos.set(extra, rol === 'aislado' ? 3 : 2)
      dia.ejercicios.push(extra)
      if (usaOpciones) {
        const ejB = elegir({ biblioteca, musculo: m, rol, opcion: 'B', usados: new Set(), prohibidos: enElDia('B') })
        if (ejB) {
          const filaB = filaCasa(ejB, rol, presc[rol].series)
          parejas.set(extra, filaB)
          dia.ejercicios.push(filaB)
        }
      }
    }
    if (musculacion().length > n) avisos.push(`«${dia.nombre}» queda con ${musculacion().length} ejercicios de musculación y pediste ${n}: los ejercicios incluidos no se quitan.`)
  })

  // Recortes: solo series de musculación fuera del motor de fuerza, nunca por debajo de 2.
  const recortable = (x) => (x.opcion ?? 'A') === 'A' && x.bloque === 'musculacion' && x.progresion_tipo !== 'fuerza' && x.series > 2
  const quitarSerie = (x) => { x.series -= 1; const b = parejas.get(x); if (b) b.series = x.series }
  const elMenosImportante = (lista) => [...lista].sort((a, b) => (rangos.get(b) ?? 3) - (rangos.get(a) ?? 3) || b.series - a.series)[0]

  // Plan por músculo: si un músculo con objetivo propio sale por encima (+1 de margen), se quitan series de lo que lo
  // trabaja como principal, empezando por lo menos importante (nunca por debajo de 2 series).
  for (const [m, { min, max }] of objetivosPropios) {
    const techoPropio = max > min ? max : max + 1 // un rango se respeta; un número exacto admite +1 por la granularidad de las series
    let guardia = 0
    while ((medirVolumen().filas.find((f) => f.codigo === m)?.total ?? 0) > techoPropio && guardia++ < 60) {
      const x = elMenosImportante(diasSalida.flatMap((d) => d.ejercicios).filter((y) => recortable(y) && factorEn(biblioteca.find((e) => e.id === y.exercise_id) ?? {}, m) >= 1))
      if (!x) break
      quitarSerie(x)
    }
  }

  // Tope de volumen (MRV) según el nivel.
  if (umbrales) {
    const trabaja = (x, m) => factorEn(biblioteca.find((e) => e.id === x.exercise_id) ?? {}, m) >= 1
    const pasados = []
    for (const g of gruposVolumen) {
      let guardia = 0
      const techo = Math.max(umbrales.mrv, objetivosPropios.get(g.codigo)?.max ?? 0) // un objetivo propio mayor al MRV lo decide el entrenador
      while ((medirVolumen().filas.find((f) => f.codigo === g.codigo)?.total ?? 0) > techo && guardia++ < 60) {
        const x = elMenosImportante(diasSalida.flatMap((d) => d.ejercicios).filter((y) => recortable(y) && trabaja(y, g.codigo)))
        if (!x) { pasados.push(g.nombre); break }
        quitarSerie(x)
      }
      if (guardia > 0 && !pasados.includes(g.nombre)) avisos.push(`${g.nombre}: se recortaron series para no pasar de ${techo} por semana.`)
    }
    if (pasados.length) avisos.push(`Siguen por encima de ${umbrales.mrv} series semanales (principalmente indirectas): ${pasados.join(', ')}.`)
  }

  // Orden de la sesión: halterofilia, compuestos pesados, secundarios y por último aislados.
  const orden = (x) => (x.bloque === 'halterofilia' ? -1 : rangos.get(x) ?? 3)
  for (const d of diasSalida) d.ejercicios.sort((a, b) => (a.opcion ?? 'A').localeCompare(b.opcion ?? 'A') || orden(a) - orden(b))

  avisos.push(...avisosDePatrones(diasSalida.flatMap((d) => d.ejercicios).filter((x) => (x.opcion ?? 'A') === 'A' && x.bloque === 'musculacion'), biblioteca))

  const volumen = medirVolumen()
  if (umbrales) {
    const cortos = volumen.filas.filter((f) => (MUSCULOS_GRANDES.includes(f.codigo) || prioritarios.includes(f.codigo)) && f.total < umbrales.mev)
    if (cortos.length) avisos.push(`Por debajo del mínimo para progresar (${umbrales.mev} series): ${cortos.map((f) => f.nombre).join(', ')}.`)
  }
  const objetivosVolumen = conObjetivo.filter((m) => objetivoDe(m) >= 1).map((m) => ({ muscle: m, ...(objetivosPropios.has(m) && objetivosPropios.get(m).max > objetivosPropios.get(m).min ? { series_semanales: objetivosPropios.get(m).min, series_max: objetivosPropios.get(m).max } : { series_semanales: objetivosPropios.has(m) ? objetivosPropios.get(m).min : objetivoDe(m) }) }))
  for (const m of conObjetivo) {
    const logrado = volumen.filas.find((f) => f.codigo === m)?.total ?? 0
    const nombre = gruposVolumen.find((g) => g.codigo === m)?.nombre ?? m
    if (logrado < objetivoDe(m) * 0.8) avisos.push(`${nombre}: salen ${logrado} series semanales y el objetivo es ${objetivoDe(m)}. Añade ejercicios en el editor, sube la cantidad por día o los días.`)
    else if (objetivosPropios.has(m) && logrado > objetivosPropios.get(m).max * 1.25 + 1) avisos.push(`${nombre}: salen ${logrado} series semanales (rango ${objetivosPropios.get(m).min}–${objetivosPropios.get(m).max}): lo trabajan además otros ejercicios; baja series en el editor si quieres ajustarlo.`)
  }

  const rutina = {
    nombre: entrada.nombre?.trim() || `Rutina base · ${dias} días`,
    objetivo: entrada.objetivo?.trim() || null,
    notas: 'Creada con el asistente. Es una base: revisa y ajusta ejercicios, series y cargas.',
    modo_hibrido: Boolean(halt && sesionesHalt > 0),
    usa_opciones: usaOpciones,
    ...(halt && sesionesHalt > 0 && SESIONES_METODO[halt.metodo] ? { metodo: halt.metodo } : {}),
    opcion_a_nombre: usaOpciones ? (entrada.opciones.nombreA?.trim() || 'Gimnasio') : null,
    opcion_b_nombre: usaOpciones ? (entrada.opciones.nombreB?.trim() || 'Casa') : null,
    objetivos_volumen: objetivosVolumen,
    dias: diasSalida,
  }
  return { rutina, avisos: [...new Set(avisos)], volumen: volumen.filas.filter((f) => f.total > 0) }
}
