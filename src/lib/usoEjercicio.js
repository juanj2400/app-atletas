// =====================================================================
// src/lib/usoEjercicio.js — ¿se puede eliminar un ejercicio de la biblioteca? (lógica pura)
//
// La base de datos ya impide borrar un ejercicio que esté en una rutina (`routine_exercises`), tenga series
// registradas (`routine_logs`) o cierres de ejercicio (`exercise_closures`): las tres claves foráneas son
// `on delete restrict`. Esto solo traduce los conteos a texto en español para avisar ANTES de intentarlo.
// =====================================================================

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

// uso: { rutinas, series, cierres } (conteos). Devuelve si tiene uso y una línea de texto por cada tipo de uso.
export function resumirUso(uso) {
  const { rutinas = 0, series = 0, cierres = 0 } = uso ?? {}
  const lineas = []
  if (rutinas > 0) lineas.push(`Está en ${plural(rutinas, 'ejercicio de rutina', 'ejercicios de rutinas')}.`)
  if (series > 0) lineas.push(`Los atletas registraron ${plural(series, 'serie', 'series')} con él.`)
  if (cierres > 0) lineas.push(`Tiene ${plural(cierres, 'cierre de ejercicio', 'cierres de ejercicio')} con nota.`)
  return { tieneUso: lineas.length > 0, lineas }
}

// Mensaje para el entrenador cuando el borrado falla. 23503 = la base lo bloqueó por ser un ejercicio en uso
// (pasa si alguien lo usó justo después de la revisión). No se muestran detalles técnicos.
export function mensajeErrorBorrado(error) {
  if (error?.code === '23503') return 'Ya tiene rutinas, series o cierres asociados, así que no se puede eliminar.'
  return 'No se pudo eliminar el ejercicio. Inténtalo de nuevo.'
}
