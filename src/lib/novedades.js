// =====================================================================
// src/lib/novedades.js — novedades de un atleta para el ENTRENADOR (migración 42). Funciones PURAS.
//
// «Novedad» = actividad del atleta posterior a la última vez que ESTE administrador abrió su resumen
// (`athlete_seen.visto_en`). La lista de atletas recibe conteos de la RPC `novedades_atletas()`;
// la ficha consulta el detalle con la misma ventana de tiempo (`ventanaDesde`).
// =====================================================================
import { diasDesdeTimestamp, textoHace } from './panelAtleta'
import { fechaLocalISO } from './fechas'

// Mismos valores que la migración 42 (la base de datos calcula con ellos; aquí se usan para el detalle).
export const DIAS_PRIMERA_VEZ = 7    // si nunca lo viste: los últimos 7 días
export const DIAS_MAX_VENTANA = 14   // nunca más de 14 días atrás
// Criterio propio (no es una norma médica): un check-in con menos de 5 h de sueño, ánimo «mal» o sin sentirse
// recuperado se marca como «para revisar». Igual que `alerta_checkin` en la migración 42.
export const HORAS_SUENO_BAJO = 5

const MS_DIA = 24 * 60 * 60 * 1000

// Instante (ISO) desde el cual se cuentan las novedades.
export function ventanaDesde(vistoEn, ahora = new Date()) {
  const ahoraMs = ahora.getTime()
  const base = vistoEn ? new Date(vistoEn).getTime() : ahoraMs - DIAS_PRIMERA_VEZ * MS_DIA
  return new Date(Math.max(base, ahoraMs - DIAS_MAX_VENTANA * MS_DIA)).toISOString()
}

// «Desde tu última visita (hace 2 días)» / «Últimos 7 días (primera vez que lo revisas)»
export function textoVentana(vistoEn, ahora = new Date()) {
  if (!vistoEn) return `Últimos ${DIAS_PRIMERA_VEZ} días (primera vez que lo revisas)`
  const dias = diasDesdeTimestamp(vistoEn, fechaLocalISO(ahora))
  return `Desde tu última visita (${dias <= 0 ? 'hoy' : textoHace(dias).toLowerCase()})`
}

const total = (n) => (Number(n.checkins) || 0) + (Number(n.series) || 0) + (Number(n.dias) || 0)
  + (Number(n.cierres) || 0) + (Number(n.reemplazos) || 0)

// ¿Hay algo nuevo? `n` = una fila de `novedades_atletas()`.
export const hayNovedades = (n) => Boolean(n) && total(n) > 0

// 'atencion' (ámbar): un check-in para revisar o un ejercicio cerrado con nota. 'nuevo' (azul): hay actividad. null: nada.
export function nivelNovedad(n) {
  if (!hayNovedades(n)) return null
  return n.alerta_checkin || Number(n.cierres) > 0 ? 'atencion' : 'nuevo'
}

const plural = (cantidad, uno, varios) => `${cantidad} ${cantidad === 1 ? uno : varios}`

// Línea corta para la lista: «2 check-ins · 12 series · 1 día de rutina». Vacía si no hay novedades.
export function textoNovedadesLista(n) {
  if (!hayNovedades(n)) return ''
  const partes = []
  if (n.checkins > 0) partes.push(`${plural(n.checkins, 'check-in', 'check-ins')}${n.alerta_checkin ? ' para revisar' : ''}`)
  if (n.series > 0) partes.push(plural(n.series, 'serie', 'series'))
  if (n.dias > 0) partes.push(plural(n.dias, 'día de rutina', 'días de rutina'))
  if (n.cierres > 0) partes.push(plural(n.cierres, 'ejercicio con nota', 'ejercicios con nota'))
  if (n.reemplazos > 0) partes.push('cambió alimentos')
  return partes.join(' · ')
}

// ¿Este check-in merece que lo mires? Devuelve la lista de motivos (vacía si está bien).
export function motivosCheckin(c) {
  const motivos = []
  if (c.horas_sueno !== null && c.horas_sueno !== undefined && Number(c.horas_sueno) < HORAS_SUENO_BAJO) {
    motivos.push(`durmió ${String(Number(c.horas_sueno)).replace('.', ',')} h`)
  }
  if (c.estado_animo === 'mal') motivos.push('ánimo «mal»')
  if (c.se_siente_recuperado === false) motivos.push('no se siente recuperado')
  return motivos
}

const recorte = (texto, max = 90) => {
  const t = String(texto ?? '').trim().replace(/\s+/g, ' ')
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

// Líneas del resumen de la ficha. `d` = { checkins: [filas], series: { total, sesiones }, dias, cierres: { total, filas },
// reemplazos: { total, filas }, records }. Cada línea dice a qué sección ir: { id, texto, nivel, pestana, seccion }.
// Devuelve [] si no hay nada nuevo.
export function lineasNovedades(d) {
  const lineas = []

  if (d.checkins.length > 0) {
    const motivos = [...new Set(d.checkins.flatMap(motivosCheckin))]
    lineas.push({
      id: 'checkins',
      texto: `${plural(d.checkins.length, 'check-in nuevo', 'check-ins nuevos')}${motivos.length > 0 ? ` · para revisar: ${motivos.join(', ')}` : ''}`,
      nivel: motivos.length > 0 ? 'atencion' : 'nuevo',
      pestana: 'resumen', seccion: 'seccion-checkins',
    })
  }

  if (d.series.total > 0 || d.dias > 0) {
    const partes = []
    if (d.series.total > 0) {
      const sesiones = d.series.sesiones > 0 ? ` en ${plural(d.series.sesiones, 'sesión', 'sesiones')}` : ''
      partes.push(`${plural(d.series.total, 'serie', 'series')}${sesiones}`)
    }
    if (d.dias > 0) partes.push(`${plural(d.dias, 'día de rutina terminado', 'días de rutina terminados')}`)
    lineas.push({ id: 'entreno', texto: `Entrenó: ${partes.join(' · ')}`, nivel: 'nuevo', pestana: 'progreso', seccion: 'seccion-historial' })
  }

  for (const c of d.cierres.filas) {
    const nombre = c.exercises?.nombre ?? 'Un ejercicio'
    lineas.push({
      id: `cierre-${c.cerrado_en}`,
      texto: `«${nombre}» cerrado con ${c.series_hechas} de ${c.series_objetivo} series: ${recorte(c.nota)}`,
      nivel: 'atencion', pestana: 'progreso', seccion: 'seccion-historial',
    })
  }
  if (d.cierres.total > d.cierres.filas.length) {
    lineas.push({ id: 'cierres-mas', texto: `y ${d.cierres.total - d.cierres.filas.length} cierres más con nota`, nivel: 'atencion', pestana: 'progreso', seccion: 'seccion-historial' })
  }

  if (d.records > 0) {
    lineas.push({ id: 'records', texto: plural(d.records, 'récord nuevo', 'récords nuevos'), nivel: 'nuevo', pestana: 'progreso', seccion: 'seccion-records' })
  }

  if (d.reemplazos.total > 0) {
    // Desde la migración 60 un cambio puede ser agregar o quitar (las filas anteriores no traen `accion`: son reemplazos).
    const cambios = d.reemplazos.filas.slice(0, 2).map((r) => {
      if (r.accion === 'agregar') return `agregó ${r.alimento} (${r.comida})`
      if (r.accion === 'quitar') return `quitó ${r.alimento_original ?? 'un alimento que había agregado'} (${r.comida})`
      return r.food_id == null ? `volvió a «${r.alimento_original}»` : `${r.alimento_original} → ${r.alimento} (${r.comida})`
    })
    const resto = d.reemplazos.total - cambios.length
    lineas.push({
      id: 'reemplazos',
      texto: `Cambió alimentos: ${cambios.join('; ')}${resto > 0 ? ` y ${resto} más` : ''}`,
      nivel: 'nuevo', pestana: 'nutricion', seccion: 'seccion-comidas',
    })
  }
  return lineas
}
