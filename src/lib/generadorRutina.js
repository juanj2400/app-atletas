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
import { calcularVolumen } from './volumen'

export const MIN_DIAS = 2
export const MAX_DIAS = 6
export const MAX_PRIORITARIOS = 3
export const MAX_EJERCICIOS_POR_DIA = 9

// Implementos que se pueden usar en casa (opción B). `null` = sin clasificar: no se asume.
export const IMPLEMENTOS_CASA = ['mancuernas', 'peso_corporal', 'otro']

// Ejercicios SIN implemento clasificado que sí se pueden hacer en casa (la biblioteca no los clasificó aún).
// Lista corta y conservadora, por nombre: si no coincide, no se asume que sirva para casa.
export const PATRON_CASA_SIN_CLASIFICAR = /(goblet|zancada|step-up|subida al cajon|elevacion de talones (de pie|a una pierna|sentado a una pierna)|curl femoral (de pie|con pelota|deslizante)|nordic|puente de gluteos|remo invertido|sentadilla a una pierna|pistol|hiperextension|plancha|crunch|abdominal|elevacion de piernas|flexion)/

const esDeCasa = (ej) => IMPLEMENTOS_CASA.includes(ej.implemento) || (ej.implemento == null && PATRON_CASA_SIN_CLASIFICAR.test(sinTildes(ej.nombre)))

// Series semanales objetivo por músculo según la prioridad (referencia de partida).
export const SERIES_SEMANALES = {
  fuerza: { base: 8, prioritario: 12 },
  hipertrofia: { base: 12, prioritario: 18 },
  equilibrado: { base: 10, prioritario: 15 },
}

// Prescripción por prioridad y rol del ejercicio en el día.
export const PRESCRIPCION = {
  fuerza: {
    principal: { series: 4, repsMin: 4, repsMax: 6, rpe: 8, descanso: 180 },
    secundario: { series: 3, repsMin: 6, repsMax: 8, rpe: 8, descanso: 120 },
    aislado: { series: 3, repsMin: 10, repsMax: 12, rpe: 8, descanso: 75 },
  },
  hipertrofia: {
    principal: { series: 4, repsMin: 6, repsMax: 10, rpe: 8, descanso: 120 },
    secundario: { series: 3, repsMin: 8, repsMax: 12, rpe: 8, descanso: 90 },
    aislado: { series: 3, repsMin: 12, repsMax: 15, rpe: 9, descanso: 60 },
  },
  equilibrado: {
    principal: { series: 4, repsMin: 5, repsMax: 8, rpe: 8, descanso: 150 },
    secundario: { series: 3, repsMin: 8, repsMax: 12, rpe: 8, descanso: 90 },
    aislado: { series: 3, repsMin: 10, repsMax: 15, rpe: 9, descanso: 60 },
  },
}

// Fuerza base: los tres básicos, por nombre de biblioteca. `pct` = % del RM con el que se calcula el peso inicial.
export const FUERZA_BASE = [
  { clave: 'sentadilla', etiqueta: 'Sentadilla', nombre: 'Sentadilla trasera (Back Squat)', musculo: 'cuadriceps', pct: 75 },
  { clave: 'banca', etiqueta: 'Press de banca', nombre: 'Press de banca plano', musculo: 'pecho', pct: 75 },
  { clave: 'peso_muerto', etiqueta: 'Peso muerto', nombre: 'Peso muerto convencional', musculo: 'isquios', pct: 75 },
]
export const PRESCRIPCION_FUERZA_BASE = { series: 5, repsMin: 3, repsMax: 5, rpe: 8, descanso: 210 }

// Halterofilia: sesiones por tipo. `pct` = % del RM del levantamiento principal (marca `arranque` o `envion`).
export const LEVANTAMIENTOS = {
  arranque: { etiqueta: 'Arranque', marca: 'arranque', nombre: 'Arranque completo (Snatch)', series: 6, reps: 2, pct: 70, descanso: 120 },
  envion: { etiqueta: 'Envión', marca: 'envion', nombre: 'Envión (Clean & Jerk)', series: 5, reps: 2, pct: 72, descanso: 150 },
}
export const TIRONES = {
  arranque: { nombre: 'Despegue de arranque (Snatch Deadlift)', series: 4, reps: 3, pct: 90, descanso: 150 },
  envion: { nombre: 'Despegue de cargada (Clean Deadlift)', series: 4, reps: 3, pct: 90, descanso: 150 },
}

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

const MARCAS_VALIDAS_KG = { min: 1, max: 1000 }

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const marcaValida = (v) => Number.isFinite(Number(v)) && Number(v) >= MARCAS_VALIDAS_KG.min && Number(v) <= MARCAS_VALIDAS_KG.max

// Variantes "raras" que no deben ganar a la versión normal del ejercicio.
const VARIANTE_RARA = /(pausa|tempo|bandas?|bloques|deficit|smith|pines|tabla|isometric|unilateral|cadenas|excentric|1 1\/2|jefferson|hexagonal|sumo|suspension|con lastre|asistid)/

const factorEn = (ej, musculo) => Number((ej.musculos ?? []).find((m) => m.muscle === musculo)?.factor ?? 0)

// Elige un ejercicio de la biblioteca para un espacio. Determinista: mismo resultado con los mismos datos.
// `usados` evita repetir el mismo ejercicio en la semana si hay alternativa.
function elegirEjercicio({ biblioteca, musculo, rol, opcion, usados, prohibidos }) {
  const compuesto = rol !== 'aislado'
  const candidatos = biblioteca.filter((ej) => {
    if (ej.restringido || prohibidos.has(ej.id)) return false
    if (ej.es_isometrico) return false // el asistente no sabe prescribir tiempo (migración 46): se agregan a mano
    if (ej.tipo_ejercicio === 'halterofilia') return false
    if (compuesto && ej.tipo_ejercicio === 'aislado') return false
    if (!compuesto && ej.tipo_ejercicio !== 'aislado') return false
    if (factorEn(ej, musculo) < 1) return false // el músculo del espacio debe ser principal (factor 1) del ejercicio
    if (ej.grupo_muscular === 'Cuerpo completo') return false // thrusters, swings, burpees...: no sirven para cubrir un músculo concreto
    if (opcion === 'B' && !esDeCasa(ej)) return false
    return true
  })
  if (candidatos.length === 0) return null
  const puntuar = (ej) => {
    const nombre = sinTildes(ej.nombre)
    let p = 0
    if (ej.basico_de) p += 3
    if (!compuesto || ej.tipo_ejercicio === 'compuesto' || ej.tipo_ejercicio === 'fuerza') p += 1
    if (VARIANTE_RARA.test(nombre)) p -= 4
    if (usados.has(ej.id)) p -= 6
    if (opcion === 'A' && ['barra', 'mancuernas', 'polea', 'maquina'].includes(ej.implemento)) p += 1
    return p - nombre.length / 100
  }
  return [...candidatos].sort((a, b) => puntuar(b) - puntuar(a) || a.nombre.localeCompare(b.nombre, 'es'))[0]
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
    rpe_objetivo: presc.rpe,
    pide_rpe: true,
    descanso_seg: presc.descanso,
    progresion_tipo: peso && pesoInicial == null ? 'ninguna' : 'doble',
    incremento_kg: saltoDeImplemento(ej.implemento),
    peso_inicial_kg: pesoInicial,
  }
}

// Reparte N sesiones de halterofilia en los días de entrenamiento, lo más separadas posible.
const posicionesSesiones = (dias, n) => Array.from({ length: n }, (_, i) => Math.floor((i * dias) / n))

// Lo principal. entrada:
//   { nombre?, objetivo?, diasSemana, prioridad: 'fuerza'|'hipertrofia'|'equilibrado',
//     musculosPrioritarios: [codigo], cardio: { dias, modalidad, minutos } | null,
//     halterofilia: { activa, sesiones, enfasis: 'arranque'|'envion'|'ambos', marcas: { arranque, envion } } | null,
//     fuerzaBase: { activa, marcas: { sentadilla, banca, peso_muerto } } | null,
//     opciones: { activa, nombreA, nombreB } | null, listaNegra: [exercise_id] }
// biblioteca: [{ id, nombre, tipo_ejercicio, implemento, basico_de, restringido, musculos: [{ muscle, factor }] }]
// grupos: catálogo de músculos [{ codigo, nombre }] (para comprobar el volumen)
export function generarRutina(entrada, biblioteca, grupos = []) {
  const avisos = []
  const dias = Math.min(MAX_DIAS, Math.max(MIN_DIAS, Number(entrada.diasSemana) || 3))
  const prioridad = SERIES_SEMANALES[entrada.prioridad] ? entrada.prioridad : 'equilibrado'
  const presc = PRESCRIPCION[prioridad]
  const prioritarios = [...new Set(entrada.musculosPrioritarios ?? [])].slice(0, MAX_PRIORITARIOS)
  const prohibidos = new Set(entrada.listaNegra ?? [])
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
  const plantilla = PLANTILLAS_DIAS[dias]

  // Sesiones de halterofilia: qué levantamiento va en cada una.
  const sesionesHalt = halt ? Math.min(Number(halt.sesiones) || 1, dias, 4) : 0
  const tiposSesion = Array.from({ length: sesionesHalt }, (_, i) => {
    if (halt.enfasis === 'arranque') return 'arranque'
    if (halt.enfasis === 'envion') return 'envion'
    return sesionesHalt === 1 ? 'ambos' : i % 2 === 0 ? 'arranque' : 'envion'
  })
  const posHalt = new Map(posicionesSesiones(dias, sesionesHalt).map((p, i) => [p, tiposSesion[i]]))

  // Días de cardio: los últimos días no consecutivos con el de pierna cuando se pueda.
  const diasCardio = new Set()
  const nCardio = Math.min(Number(entrada.cardio?.dias) || 0, dias)
  if (nCardio > 0) {
    const sinPierna = plantilla.map((p, i) => ({ p, i })).filter((x) => !/Pierna|completo/.test(x.p.nombre)).map((x) => x.i)
    const orden = [...sinPierna.reverse(), ...plantilla.map((_, i) => i).filter((i) => !sinPierna.includes(i)).reverse()]
    orden.slice(0, nCardio).forEach((i) => diasCardio.add(i))
  }

  const marcasHalt = halt?.marcas ?? {}
  const diasSalida = plantilla.map((tpl, idx) => {
    const ejercicios = []
    const tipoHalt = posHalt.get(idx)

    // --- Bloque de halterofilia ---
    if (tipoHalt) {
      const lista = tipoHalt === 'ambos' ? ['arranque', 'envion'] : [tipoHalt]
      for (const clave of lista) {
        const lev = LEVANTAMIENTOS[clave]
        const ej = buscarPorNombre(biblioteca, lev.nombre, prohibidos)
        if (!ej) { avisos.push(`No se encontró «${lev.nombre}» en la biblioteca: ese espacio quedó sin ejercicio.`); continue }
        const rm = marcaValida(marcasHalt[lev.marca]) ? Number(marcasHalt[lev.marca]) : null
        ejercicios.push({
          exercise_id: ej.id, bloque: 'halterofilia', series: lev.series, reps_min: lev.reps, reps_max: lev.reps,
          rpe_objetivo: null, pide_rpe: false, descanso_seg: lev.descanso, progresion_tipo: 'ninguna',
          porcentaje_rm: lev.pct, rm_referencia_kg: rm,
        })
      }
      const claveTiron = tipoHalt === 'ambos' ? 'arranque' : tipoHalt
      const tir = TIRONES[claveTiron]
      const ejT = buscarPorNombre(biblioteca, tir.nombre, prohibidos)
      const rmT = marcaValida(marcasHalt[LEVANTAMIENTOS[claveTiron].marca]) ? Number(marcasHalt[LEVANTAMIENTOS[claveTiron].marca]) : null
      if (ejT) {
        ejercicios.push({
          exercise_id: ejT.id, bloque: 'halterofilia', series: tir.series, reps_min: tir.reps, reps_max: tir.reps,
          rpe_objetivo: null, pide_rpe: false, descanso_seg: tir.descanso, progresion_tipo: 'ninguna',
          porcentaje_rm: tir.pct, rm_referencia_kg: rmT,
        })
      }
    }

    // --- Musculación (con fuerza base primero) ---
    const espacios = [...tpl.espacios]
    const filas = []
    const espaciosAUsar = []
    for (const esp of espacios) {
      // Fuerza base: el espacio principal del músculo correspondiente se cubre con el básico (una vez por semana
      // si el día es de cuerpo completo; en los demás días, con la variante normal elegida de la biblioteca).
      const fb = base && esp.rol === 'principal' ? FUERZA_BASE.find((f) => f.musculo === esp.musculo) : null
      espaciosAUsar.push({ ...esp, fb })
    }
    // Músculos prioritarios: un espacio aislado extra si el día ya trabaja el músculo y hay lugar.
    for (const m of prioritarios) {
      const trabajaHoy = espaciosAUsar.some((x) => x.musculo === m)
      if (trabajaHoy && espaciosAUsar.length < MAX_EJERCICIOS_POR_DIA - ejercicios.length) {
        espaciosAUsar.push({ musculo: m, rol: 'aislado', fb: null, extra: true })
      }
    }

    for (const esp of espaciosAUsar) {
      const esPrioritario = prioritarios.includes(esp.musculo)
      let ej = null
      let pesoInicial = null
      let p = presc[esp.rol]
      if (esp.fb && !usados.has(`fb:${esp.fb.clave}`)) {
        ej = buscarPorNombre(biblioteca, esp.fb.nombre, prohibidos)
        if (!ej && esp.fb.clave === 'banca') ej = buscarPorNombre(biblioteca, 'Press de banca', prohibidos)
        if (ej) {
          usados.add(`fb:${esp.fb.clave}`)
          p = PRESCRIPCION_FUERZA_BASE
          const rm = base.marcas?.[esp.fb.clave]
          pesoInicial = marcaValida(rm) ? kgDePorcentaje(Number(rm), esp.fb.pct) : null
          if (pesoInicial === null) avisos.push(`Sin marca de ${esp.fb.etiqueta}: queda sin peso inicial (el atleta lo define en su primera sesión).`)
        }
      }
      if (!ej) ej = elegirEjercicio({ biblioteca, musculo: esp.musculo, rol: esp.rol, opcion: 'A', usados, prohibidos })
      if (!ej) { avisos.push(`Sin ejercicio disponible para ${esp.musculo} (${esp.rol}) en «${tpl.nombre}».`); continue }
      usados.add(ej.id)
      const extraSerie = esPrioritario && esp.rol !== 'aislado' ? 1 : 0
      filas.push({
        espacio: esp,
        fila: { ...filaMusculacion(ej, p, { series: p.series + extraSerie, pesoInicial }), opcion: 'A' },
      })
    }
    for (const f of filas) ejercicios.push(f.fila)

    // --- Opción B (casa): mismos espacios con material de casa ---
    if (usaOpciones) {
      const usadosB = new Set()
      for (const f of filas) {
        const ejB = elegirEjercicio({ biblioteca, musculo: f.espacio.musculo, rol: f.espacio.rol, opcion: 'B', usados: usadosB, prohibidos })
        if (!ejB) { avisos.push(`Opción B: sin ejercicio de casa para ${f.espacio.musculo} en «${tpl.nombre}» (día ${idx + 1}).`); continue }
        usadosB.add(ejB.id)
        const pB = f.espacio.rol === 'principal' ? presc.secundario : presc[f.espacio.rol]
        ejercicios.push({ ...filaMusculacion(ejB, pB, { series: f.fila.series }), opcion: 'B' })
      }
    }

    // --- Cardio ---
    const cardio = []
    if (diasCardio.has(idx)) {
      const modalidad = entrada.cardio?.modalidad || 'caminadora'
      const minutos = Number(entrada.cardio?.minutos) || 20
      cardio.push({ modalidad, minutos, opcion: 'A' })
      if (usaOpciones) cardio.push({ modalidad: 'otro', nombre: 'Caminata o trote', minutos, opcion: 'B' })
    }

    return { nombre: `Día ${idx + 1} · ${tipoHalt ? `Halterofilia + ${tpl.nombre}` : tpl.nombre}`, ejercicios, cardio }
  })

  if (halt && usaOpciones && sesionesHalt > 0) {
    avisos.push('La halterofilia solo va en la opción A (gimnasio): la opción B de esos días queda solo con musculación.')
  }
  if (halt) {
    for (const clave of new Set(tiposSesion.flatMap((t) => (t === 'ambos' ? ['arranque', 'envion'] : [t])))) {
      if (!marcaValida(marcasHalt[LEVANTAMIENTOS[clave].marca])) avisos.push(`Sin marca de ${LEVANTAMIENTOS[clave].etiqueta.toLowerCase()}: se guardó el porcentaje pero sin kilos.`)
    }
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
  const objetivoDe = (codigo) => (prioritarios.includes(codigo) ? SERIES_SEMANALES[prioridad].prioritario : SERIES_SEMANALES[prioridad].base)

  // Músculos prioritarios por debajo de su objetivo: se agrega un ejercicio de aislamiento en los días con cupo
  // (máximo un ejercicio extra por día y por músculo) hasta llegar al objetivo o quedarse sin días.
  for (const m of prioritarios) {
    const yaConM = new Set()
    let guardia = 0
    while ((medirVolumen().filas.find((f) => f.codigo === m)?.total ?? 0) < objetivoDe(m) && guardia++ < dias) {
      const i = diasSalida.findIndex((d, k) => !yaConM.has(k) && d.ejercicios.filter((x) => (x.opcion ?? 'A') === 'A' && x.bloque !== 'halterofilia').length < MAX_EJERCICIOS_POR_DIA)
      if (i < 0) break
      yaConM.add(i)
      const ej = elegirEjercicio({ biblioteca, musculo: m, rol: 'aislado', opcion: 'A', usados, prohibidos })
      if (!ej) break
      usados.add(ej.id)
      diasSalida[i].ejercicios.push({ ...filaMusculacion(ej, presc.aislado), opcion: 'A' })
      if (usaOpciones) {
        const ejB = elegirEjercicio({ biblioteca, musculo: m, rol: 'aislado', opcion: 'B', usados: new Set(), prohibidos })
        if (ejB) diasSalida[i].ejercicios.push({ ...filaMusculacion(ejB, presc.aislado), opcion: 'B' })
      }
    }
  }
  const volumen = medirVolumen()
  const objetivosVolumen = prioritarios.map((m) => ({ muscle: m, series_semanales: objetivoDe(m) }))
  for (const m of prioritarios) {
    const logrado = volumen.filas.find((f) => f.codigo === m)?.total ?? 0
    if (logrado < objetivoDe(m) * 0.8) avisos.push(`${m}: salen ${logrado} series semanales y el objetivo es ${objetivoDe(m)}. Añade ejercicios en el editor o sube los días.`)
  }

  const rutina = {
    nombre: entrada.nombre?.trim() || `Rutina base · ${dias} días`,
    objetivo: entrada.objetivo?.trim() || null,
    notas: 'Creada con el asistente. Es una base: revisa y ajusta ejercicios, series y cargas.',
    modo_hibrido: Boolean(halt && sesionesHalt > 0),
    usa_opciones: usaOpciones,
    opcion_a_nombre: usaOpciones ? (entrada.opciones.nombreA?.trim() || 'Gimnasio') : null,
    opcion_b_nombre: usaOpciones ? (entrada.opciones.nombreB?.trim() || 'Casa') : null,
    objetivos_volumen: objetivosVolumen,
    dias: diasSalida,
  }
  return { rutina, avisos, volumen: volumen.filas.filter((f) => f.total > 0) }
}
