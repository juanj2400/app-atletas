// =====================================================================
// src/lib/versionesRutina.js — historial de periodos de la rutina (funciones puras).
//
// Una "foto" es el JSON que guarda la base de datos (función `foto_rutina`, migración 22):
//   { rutina_nombre, modo_hibrido, dias: [{ id, nombre, ejercicios: [{ id, exercise_id, nombre,
//     series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, ... }], cardio: [{ id, modalidad, minutos, ... }] }] }
// Aquí solo se leen y se comparan; no se toca la pantalla ni la base de datos.
// =====================================================================
import { textoReps, textoDescanso } from './rutinas'
import { formatearKg } from './progresion'
import { formatearPorcentaje } from './porcentajeRm'
import { etiquetaModalidad, nombreCardio } from './cardio'
import { resumenIntervalos, tieneIntervalos } from './intervalos'
import { fechaLocalISO, formatearFechaCorta, formatearFechaConAnio } from './fechas'
import { opcionDe } from './opcionesRutina'
import { textoTiempo } from './isometricos'
import { textoEsquemaFuerza } from './motores/fuerza'

// Todos los ejercicios de una foto en una sola lista, con el nombre de su día.
export function ejerciciosDeFoto(foto) {
  return (foto?.dias ?? []).flatMap((dia) =>
    (dia.ejercicios ?? []).map((e) => ({ ...e, dia_id: dia.id, dia_nombre: dia.nombre })),
  )
}

function textoProgresion(e) {
  if (e.progresion_tipo === 'doble') return 'Sistema anterior (rango de repeticiones)'
  if (e.progresion_tipo === 'escalera') return 'Sistema anterior (fuerza simple)'
  if (e.progresion_tipo === 'carga') return `Peso al completar el tiempo (+${formatearKg(e.incremento_kg)} kg)`
  if (e.progresion_tipo === 'triple') return `Series → reps → peso (+${formatearKg(e.incremento_kg)} kg)`
  if (e.progresion_tipo === 'hipertrofia') return `Motor hipertrofia (+${formatearKg(e.incremento_kg)} kg)`
  if (e.progresion_tipo === 'fuerza') return 'Motor fuerza (ciclos con Training Max)'
  if (e.progresion_tipo === 'halterofilia') return 'Motor halterofilia'
  return 'Sin progresión'
}

const kgONada = (n, vacio) => (n === null || n === undefined ? vacio : `${formatearKg(Number(n))} kg`)

// Cada dato de un ejercicio que importa al comparar: [etiqueta, texto]. Si el texto cambia,
// hay un cambio que contar. Las notas se comparan pero no se copian (pueden ser largas).
function descripcion(e) {
  return [
    ['Series', String(e.series)],
    ['Repeticiones', textoReps(e)],
    // Isométricos (migración 46). Las fotos anteriores no lo traen: se leen como «no aplica» (sin falsos cambios).
    ['Tiempo por serie', e.tiempo_seg == null ? 'no aplica' : textoTiempo(e.tiempo_seg)],
    ['Descanso', e.descanso_seg === null || e.descanso_seg === undefined ? 'sin definir' : textoDescanso(e.descanso_seg)],
    ['Peso sugerido', kgONada(e.peso_sugerido_kg, 'sin peso')],
    ['Progresión', textoProgresion(e)],
    ['Peso inicial', kgONada(e.peso_inicial_kg, 'sin peso')],
    // Halterofilia (migración 29). Las fotos anteriores no traen estos datos: se leen como "sin porcentaje".
    // Migración 62. Las fotos anteriores no lo traen: se leen como estándar y semana 1 (sin falsos cambios).
    ['Esquema de fuerza', e.progresion_tipo === 'fuerza' ? textoEsquemaFuerza(e) : 'no aplica'],
    ['Porcentaje del RM', e.porcentaje_rm == null ? 'sin porcentaje' : `${formatearPorcentaje(e.porcentaje_rm)} %`],
    ['RM de referencia', kgONada(e.rm_referencia_kg, 'sin RM')],
    ['Bloque', e.bloque === 'halterofilia' ? 'halterofilia' : 'musculación'],
    // Migración 35. Las fotos anteriores no lo traen: se leen como "sin pausa".
    ['Pausa en máximo estiramiento', e.pausa_estiramiento === true ? 'con pausa' : 'sin pausa'],
    // migración 43. Las fotos anteriores no lo traen: se leen como opción A.
    ['Opción', `Opción ${opcionDe(e)}`],
    ['Día', e.dia_nombre],
  ]
}

// Los ejercicios y el cardio de la opción B se rotulan en la lista de cambios (la A no lleva sufijo,
// igual que antes de existir las opciones).
const sufijoOpcion = (fila) => (opcionDe(fila) === 'B' ? ' (opción B)' : '')

const clave = (x) => JSON.stringify(x ?? null)

// Compara dos fotos y devuelve la lista de cambios de `nueva` respecto a `anterior`:
//   { tipo: 'agregado' | 'quitado' | 'reemplazado' | 'modificado' | 'rutina', nombre, dia, lineas }
// Los ejercicios se emparejan por su `id` de ejercicio de rutina; si el entrenador cambia el
// ejercicio en el mismo renglón (mismo id, otro exercise_id), cuenta como "reemplazado".
export function compararFotos(anterior, nueva) {
  const cambios = []

  if (Boolean(anterior?.modo_hibrido) !== Boolean(nueva?.modo_hibrido)) {
    cambios.push({
      tipo: 'rutina',
      nombre: 'Modo híbrido',
      dia: null,
      lineas: [nueva?.modo_hibrido ? 'Se activó' : 'Se desactivó'],
    })
  }
  // migración 43. Las fotos anteriores no traen `usa_opciones`: se leen como «sin opciones».
  if (Boolean(anterior?.usa_opciones) !== Boolean(nueva?.usa_opciones)) {
    cambios.push({
      tipo: 'rutina',
      nombre: 'Opciones A/B',
      dia: null,
      lineas: [nueva?.usa_opciones ? 'Se activaron' : 'Se desactivaron'],
    })
  }

  const antes = new Map(ejerciciosDeFoto(anterior).map((e) => [e.id, e]))
  const ahora = ejerciciosDeFoto(nueva)
  const idsAhora = new Set(ahora.map((e) => e.id))

  for (const e of ahora) {
    const previo = antes.get(e.id)
    if (!previo) {
      cambios.push({ tipo: 'agregado', nombre: `${e.nombre}${sufijoOpcion(e)}`, dia: e.dia_nombre, lineas: [] })
      continue
    }
    const lineas = []
    const reemplazado = previo.exercise_id !== e.exercise_id
    if (reemplazado) lineas.push(`Ejercicio: ${previo.nombre} → ${e.nombre}`)

    const antesDesc = new Map(descripcion(previo))
    for (const [etiqueta, texto] of descripcion(e)) {
      if (antesDesc.get(etiqueta) !== texto) lineas.push(`${etiqueta}: ${antesDesc.get(etiqueta)} → ${texto}`)
    }
    if ((previo.notas ?? '') !== (e.notas ?? '')) lineas.push('Notas del ejercicio: cambiaron')

    if (lineas.length > 0) {
      cambios.push({ tipo: reemplazado ? 'reemplazado' : 'modificado', nombre: `${e.nombre}${sufijoOpcion(e)}`, dia: e.dia_nombre, lineas })
    }
  }

  for (const [id, e] of antes) {
    if (!idsAhora.has(id)) cambios.push({ tipo: 'quitado', nombre: `${e.nombre}${sufijoOpcion(e)}`, dia: e.dia_nombre, lineas: [] })
  }

  // Cardio de cada día (migración 36). Las fotos anteriores no traen la clave «cardio»: se leen como lista vacía.
  const cardioAntes = new Map(cardiosDeFoto(anterior).map((c) => [c.id, c]))
  const cardioAhora = cardiosDeFoto(nueva)
  const idsCardioAhora = new Set(cardioAhora.map((c) => c.id))
  for (const c of cardioAhora) {
    const previo = cardioAntes.get(c.id)
    const nombre = `Cardio: ${nombreCardio(c)}${sufijoOpcion(c)}`
    if (!previo) { cambios.push({ tipo: 'agregado', nombre, dia: c.dia_nombre, lineas: [] }); continue }
    const antesDesc = new Map(descripcionCardio(previo))
    const lineas = descripcionCardio(c).filter(([etiqueta, texto]) => antesDesc.get(etiqueta) !== texto)
      .map(([etiqueta, texto]) => `${etiqueta}: ${antesDesc.get(etiqueta)} → ${texto}`)
    if (lineas.length > 0) cambios.push({ tipo: 'modificado', nombre, dia: c.dia_nombre, lineas })
  }
  for (const [id, c] of cardioAntes) {
    if (!idsCardioAhora.has(id)) cambios.push({ tipo: 'quitado', nombre: `Cardio: ${nombreCardio(c)}${sufijoOpcion(c)}`, dia: c.dia_nombre, lineas: [] })
  }
  return cambios
}

// Todos los bloques de cardio de una foto, con el nombre de su día.
function cardiosDeFoto(foto) {
  return (foto?.dias ?? []).flatMap((dia) => (dia.cardio ?? []).map((c) => ({ ...c, dia_nombre: dia.nombre })))
}

const textoONada = (v, vacio) => (v === null || v === undefined || v === '' ? vacio : String(v).replace('.', ','))

function descripcionCardio(c) {
  return [
    ['Opción', `Opción ${opcionDe(c)}`], // migración 43 (las fotos anteriores: opción A)
    ['Máquina', etiquetaModalidad(c.modalidad)],
    ['Minutos', String(c.minutos)],
    ['Pulsaciones', c.fc_min == null || c.fc_max == null ? 'sin rango' : `${c.fc_min}–${c.fc_max}`],
    ['Inclinación', c.inclinacion_pct == null ? 'sin dato' : `${textoONada(c.inclinacion_pct, '')} %`],
    ['Intervalos', tieneIntervalos(c) ? resumenIntervalos(c) : 'sin intervalos'],
    ['Velocidad', c.velocidad_kmh == null ? 'sin dato' : `${textoONada(c.velocidad_kmh, '')} km/h`],
    ['Notas', textoONada(c.notas, 'sin notas')],
  ]
}

// El periodo inmediatamente anterior de la MISMA rutina (null si es el primero o si la
// rutina ya se eliminó: entonces no hay forma segura de emparejarlos).
export function periodoAnterior(version, versiones) {
  if (!version.routine_id) return null
  return versiones.find((v) => v.routine_id === version.routine_id && v.numero === version.numero - 1) ?? null
}

// "2 nov – 23 nov 2026" o "9 nov 2026" (fechas locales del celular).
export function textoRangoPeriodo(desde, hasta) {
  const a = fechaLocalISO(new Date(desde))
  const b = fechaLocalISO(new Date(hasta))
  return a === b ? formatearFechaConAnio(a) : `${formatearFechaCorta(a)} – ${formatearFechaConAnio(b)}`
}

// Lo que hizo el atleta en un ejercicio durante un periodo (fila de `resumen_periodo_rutina`):
// "6 series en 2 días · mejor: 105 kg × 5"
export function textoActividad(fila) {
  const series = Number(fila.series)
  const dias = Number(fila.dias)
  const peso = Number(fila.peso_max_kg)
  const mejor = peso > 0 ? `${formatearKg(peso)} kg × ${fila.reps_peso_max}` : `peso corporal × ${fila.reps_peso_max}`
  return `${series} ${series === 1 ? 'serie' : 'series'} en ${dias} ${dias === 1 ? 'día' : 'días'} · mejor: ${mejor}`
}
