// =====================================================================
// motores/fuerza.js — Training Max y ciclos de 3 semanas de carga + 1 de descarga.
// Los porcentajes, series y repeticiones de los esquemas son criterio propio de partida
// (la especificación no los fija): cámbialos aquí.
// =====================================================================
import { mejor1RM, redondearACarga, sesionValida, seriesValidas, trainingMax } from './comun.js'

// Esquemas de ciclo (migración 62: routine_exercises.fuerza_esquema; null = 'estandar'). Todos son de 4 semanas:
// 3 de carga y 1 de descarga. El % es del Training Max. Los esquemas son CRITERIO PROPIO de partida: cámbialos aquí.
// El tope de series de cada esquema (SERIES_MAX_ESQUEMA) debe coincidir con `set_config_fuerza` en SQL.
export const ESQUEMAS_FUERZA = {
  estandar: {
    nombre: 'Estándar',
    descripcion: '4 series, de 5 a 3 repeticiones',
    semanas: [
      { semana: 1, pct: 75, series: 4, reps: 5, descarga: false },
      { semana: 2, pct: 80, series: 4, reps: 4, descarga: false },
      { semana: 3, pct: 85, series: 4, reps: 3, descarga: false },
      { semana: 4, pct: 60, series: 3, reps: 5, descarga: true },
    ],
  },
  cinco_x_cinco: {
    nombre: '5 × 5',
    descripcion: '5 series de 5, subiendo el porcentaje',
    semanas: [
      { semana: 1, pct: 70, series: 5, reps: 5, descarga: false },
      { semana: 2, pct: 75, series: 5, reps: 5, descarga: false },
      { semana: 3, pct: 80, series: 5, reps: 5, descarga: false },
      { semana: 4, pct: 60, series: 3, reps: 5, descarga: true },
    ],
  },
  pesado: {
    nombre: 'Pesado',
    descripcion: 'Series cortas con más porcentaje',
    semanas: [
      { semana: 1, pct: 80, series: 5, reps: 3, descarga: false },
      { semana: 2, pct: 85, series: 5, reps: 2, descarga: false },
      { semana: 3, pct: 90, series: 5, reps: 1, descarga: false },
      { semana: 4, pct: 60, series: 3, reps: 3, descarga: true },
    ],
  },
}
// «Plan propio»: lo escribe el entrenador por ejercicio y día (escalera = { plan: [4 semanas] }). Nunca se elige en el
// selector de esquemas; los datos reales vienen de planDeFila.
ESQUEMAS_FUERZA.personalizado = { nombre: 'Plan propio', descripcion: 'Porcentajes, series y repeticiones escritos por el entrenador', semanas: ESQUEMAS_FUERZA.estandar.semanas }

export const SEMANAS_PLAN = 4 // los ciclos de la app son de 4 semanas
// Plan manual de una fila (fuerza u halterofilia): 4 semanas { pct (% del 1RM), series, reps, descarga } o null.
export function planDeFila(fila) {
  const plan = fila?.escalera?.plan
  if (!['fuerza', 'halterofilia'].includes(fila?.progresion_tipo) || !Array.isArray(plan) || plan.length !== SEMANAS_PLAN) return null
  const ok = plan.every((p) => Number(p?.pct) > 0 && Number(p?.series) >= 1 && Number(p?.reps) >= 1)
  return ok ? plan.map((p) => ({ pct: Number(p.pct), series: Number(p.series), reps: Number(p.reps), descarga: Boolean(p.descarga) })) : null
}

export const ESQUEMA_POR_DEFECTO = 'estandar'
export const SEMANA_INICIAL_POR_DEFECTO = 1
export const ORDEN_ESQUEMAS = ['estandar', 'cinco_x_cinco', 'pesado']

// Compatibilidad: el esquema estándar es el ciclo de siempre.
export const SEMANAS = ESQUEMAS_FUERZA.estandar.semanas

// Plan del esquema indicado (null o desconocido -> estándar).
export const semanasDeEsquema = (esquema) => (ESQUEMAS_FUERZA[esquema] ?? ESQUEMAS_FUERZA[ESQUEMA_POR_DEFECTO]).semanas

// Series del esquema (el tope que debe tener la fila): 4 en estándar, 5 en los otros.
export const seriesMaxEsquema = (esquema) => Math.max(...semanasDeEsquema(esquema).map((p) => p.series))

// Configuración de una fila: esquema, desfase de semanas y planes. La semana inicial es 1–4 (null = 1).
export function configFuerza(fila) {
  const propio = planDeFila(fila)
  if (propio && fila.progresion_tipo === 'fuerza') {
    const tm = trainingMax(100) / 100 // el plan se escribe en % del 1RM; el motor trabaja en % del Training Max
    const planes = propio.map((p, i) => ({ semana: i + 1, pct: Math.round((p.pct / tm) * 10) / 10, series: p.series, reps: p.reps, descarga: p.descarga }))
    const inicial = Number(fila?.fuerza_semana_inicial)
    const semanaInicial = Number.isInteger(inicial) && inicial >= 1 && inicial <= 4 ? inicial : SEMANA_INICIAL_POR_DEFECTO
    return { esquema: 'personalizado', semanaInicial, desfase: semanaInicial - 1, planes }
  }
  const esquema = Object.hasOwn(ESQUEMAS_FUERZA, fila?.fuerza_esquema ?? '') ? fila.fuerza_esquema : ESQUEMA_POR_DEFECTO
  const inicial = Number(fila?.fuerza_semana_inicial)
  const semanaInicial = Number.isInteger(inicial) && inicial >= 1 && inicial <= 4 ? inicial : SEMANA_INICIAL_POR_DEFECTO
  return { esquema, semanaInicial, desfase: semanaInicial - 1, planes: semanasDeEsquema(esquema) }
}

// «Estándar · 75–85 % del TM» (para listas y resúmenes)
export function textoEsquemaFuerza(fila) {
  const { esquema, semanaInicial, planes } = configFuerza(fila)
  const cargas = planes.filter((p) => !p.descarga).map((p) => p.pct)
  const rango = `${Math.min(...cargas)}–${Math.max(...cargas)} % del TM`
  return `${ESQUEMAS_FUERZA[esquema].nombre} · ${rango}${semanaInicial > 1 ? ` · empieza en la semana ${semanaInicial}` : ''}`
}

export const SUBIDA_TM_KG = { superior: 2.5, inferior: 5 }
export const CICLOS_ESTANCADOS = 2

// `planes`: semanas del esquema (por defecto el estándar). `ajuste` { pct, series }: lo que se resta en un día
// «medio» o «ligero» cuando el ejercicio se entrena varios días (frecuenciaFuerza.js); la descarga no se ajusta.
export function prescribirFuerza(estado, semana, incrementoKg, planes = SEMANAS, ajuste = null) {
  const base = planes.find((s) => s.semana === semana)
  if (!base) throw new Error('La semana del ciclo debe estar entre 1 y 4.')
  const plan = ajuste && !base.descarga
    ? { ...base, pct: base.pct + (ajuste.pct ?? 0), series: Math.max(2, base.series + (ajuste.series ?? 0)) }
    : base
  const tm = estado.training_max_kg ?? trainingMax(estado.estimado_1rm_kg)
  return { ...plan, peso_kg: tm == null ? null : redondearACarga((Number(tm) * plan.pct) / 100, incrementoKg) }
}

// sesiones: [{ semana, estado, series, pesoPrescritoKg }] del ejercicio principal en el ciclo.
// region: 'superior' | 'inferior'. La descarga no se evalúa.
export function cerrarCicloFuerza(estado, sesiones, region, planes = SEMANAS) {
  if (!(region in SUBIDA_TM_KG)) throw new Error('La región debe ser superior o inferior.')
  const carga = planes.filter((s) => !s.descarga).map((plan) => ({
    plan, sesion: (sesiones ?? []).find((x) => x.semana === plan.semana && sesionValida(x, plan.series)),
  }))
  // Falta una semana de carga (omitida o incompleta): no se avanza ni se penaliza.
  if (carga.some((c) => !c.sesion)) return { estado, decision: 'sin_cambio' }

  const cumple = carga.every(({ plan, sesion }) =>
    seriesValidas(sesion).filter((s) =>
      Number(s.repeticiones) >= plan.reps && Number(s.peso_kg) >= Number(sesion.pesoPrescritoKg ?? 0)
    ).length >= plan.series)

  const reciente = mejor1RM(carga.flatMap((c) => seriesValidas(c.sesion)))
  const tm = Number(estado.training_max_kg ?? trainingMax(estado.estimado_1rm_kg ?? reciente))
  const base = {
    ...estado,
    sesiones_aplicadas: (estado.sesiones_aplicadas ?? 0) + carga.length,
    estimado_1rm_kg: reciente ?? estado.estimado_1rm_kg,
  }

  if (cumple) {
    return { estado: { ...base, training_max_kg: tm + SUBIDA_TM_KG[region], ciclos_estancados: 0 }, decision: 'subir_tm' }
  }
  const estancados = (estado.ciclos_estancados ?? 0) + 1
  if (estancados >= CICLOS_ESTANCADOS && reciente != null) {
    return { estado: { ...base, training_max_kg: trainingMax(reciente), ciclos_estancados: 0 }, decision: 'recalcular_tm' }
  }
  return { estado: { ...base, training_max_kg: tm, ciclos_estancados: estancados }, decision: 'mantener_tm' }
}
