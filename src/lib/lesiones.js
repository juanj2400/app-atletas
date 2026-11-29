// =====================================================================
// src/lib/lesiones.js — historial de lesiones del atleta (tabla athlete_injuries, migración 28).
// Funciones puras: etiquetas, validación del formulario y orden. Las escribe solo el entrenador.
// =====================================================================
import { fechaLocalISO } from './fechas'

export const GRAVEDADES = [
  { valor: 'leve', etiqueta: 'Leve' },
  { valor: 'moderada', etiqueta: 'Moderada' },
  { valor: 'grave', etiqueta: 'Grave' },
]
export const textoGravedad = (v) => GRAVEDADES.find((g) => g.valor === v)?.etiqueta ?? 'Sin indicar'

export const formLesionVacio = (hoy = fechaLocalISO()) => ({
  zona: '', gravedad: '', descripcion: '', restricciones: '', fechaInicio: hoy, fechaFin: '',
})

export const formDeLesion = (l) => ({
  zona: l.zona, gravedad: l.gravedad ?? '', descripcion: l.descripcion ?? '', restricciones: l.restricciones ?? '',
  fechaInicio: l.fecha_inicio, fechaFin: l.fecha_fin ?? '',
})

const esFecha = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(new Date(`${t}T00:00:00`).getTime())

// Devuelve { error } o { datos } listo para insertar/actualizar (sin user_id).
export function validarLesion(form, hoy = fechaLocalISO()) {
  const zona = form.zona.trim()
  if (zona.length < 2 || zona.length > 60) return { error: 'La zona o lesión necesita de 2 a 60 letras (por ejemplo «Rodilla derecha»).' }
  if (form.gravedad && !GRAVEDADES.some((g) => g.valor === form.gravedad)) return { error: 'Elige una gravedad válida.' }
  if (!esFecha(form.fechaInicio)) return { error: 'Elige la fecha en que empezó la lesión.' }
  if (form.fechaInicio < '1900-01-01' || form.fechaInicio > hoy) return { error: 'La fecha de inicio no puede ser futura.' }
  if (form.fechaFin) {
    if (!esFecha(form.fechaFin)) return { error: 'La fecha de recuperación no es válida.' }
    if (form.fechaFin < form.fechaInicio) return { error: 'La recuperación no puede ser anterior al inicio.' }
    if (form.fechaFin > hoy) return { error: 'La fecha de recuperación no puede ser futura.' }
  }
  const descripcion = form.descripcion.trim()
  const restricciones = form.restricciones.trim()
  if (descripcion.length > 500) return { error: 'La descripción admite hasta 500 letras.' }
  if (restricciones.length > 300) return { error: 'Las restricciones admiten hasta 300 letras.' }
  return {
    datos: {
      zona, gravedad: form.gravedad || null, descripcion: descripcion || null, restricciones: restricciones || null,
      fecha_inicio: form.fechaInicio, fecha_fin: form.fechaFin || null,
    },
  }
}

// Activas primero (más recientes arriba) y luego las recuperadas (la más reciente primero).
export function ordenarLesiones(lista) {
  return [...lista].sort((a, b) => {
    const aa = a.fecha_fin === null ? 0 : 1
    const bb = b.fecha_fin === null ? 0 : 1
    return aa - bb || (a.fecha_inicio < b.fecha_inicio ? 1 : a.fecha_inicio > b.fecha_inicio ? -1 : 0)
  })
}
