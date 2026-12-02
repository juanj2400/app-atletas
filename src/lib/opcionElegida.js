// =====================================================================
// src/lib/opcionElegida.js — recuerda en ESTE dispositivo qué opción (A/B) eligió el atleta para
// entrenar un día HOY, para que no se pierda al recargar la pantalla. Es solo una comodidad:
// si el navegador no deja guardar (modo privado, datos bloqueados) todo sigue funcionando y la
// pantalla vuelve a la opción por defecto. La elección real queda registrada al terminar el día
// (routine_day_completions.opcion) y, antes, en las series que se anotan.
// La clave lleva la fecha local, así cada día empieza sin elección guardada.
// =====================================================================
import { opcionValida } from './opcionesRutina'

const clave = (diaId, fechaISO) => `opcion-dia:${diaId}:${fechaISO}`

export function leerOpcionElegida(diaId, fechaISO) {
  try {
    return opcionValida(window.localStorage.getItem(clave(diaId, fechaISO)))
  } catch {
    return null
  }
}

export function guardarOpcionElegida(diaId, fechaISO, opcion) {
  try {
    window.localStorage.setItem(clave(diaId, fechaISO), opcion)
  } catch {
    // Sin almacenamiento disponible: solo se pierde la comodidad de recordar la elección.
  }
}
