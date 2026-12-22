// =====================================================================
// src/lib/borradorMenuCopiado.js — bandeja temporal para COPIAR el borrador del menú (comidas del
// día) de un atleta a otro.
//
// Cómo funciona: el entrenador copia el borrador que ve en pantalla; aquí se deja en sessionStorage
// (dura lo que dure la pestaña del navegador) con la clave del atleta DESTINO. Cuando abre la ficha de
// ese atleta, PlanComidas lo toma como borrador SIN GUARDAR. No se escribe nada en la base de datos
// hasta que el entrenador pulse «Guardar comidas» allí (así el menú vigente del destino no cambia solo).
// Todo va dentro de try/catch: si el navegador bloquea el almacenamiento, simplemente no hay copia.
// =====================================================================
import { MAX_COMIDAS, conClavesNuevas } from './comidas'

const PREFIJO = 'myprogress:menu-copiado:'

// Deja el borrador listo para el atleta destino. Devuelve true si se pudo guardar.
// `plantillaId` (dieta base, migración 75) y `ajustar` (recalcular los gramos con el plan del destino al abrirlo) son opcionales.
export function guardarBorradorCopiado(destinoId, { origenNombre, borrador, plantillaId = null, ajustar = false }) {
  try {
    sessionStorage.setItem(
      PREFIJO + destinoId,
      JSON.stringify({ origenNombre: origenNombre || 'otro atleta', copiadoEn: Date.now(), borrador, plantillaId, ajustar })
    )
    return true
  } catch {
    return false
  }
}

// { origenNombre, borrador } (con claves locales nuevas) o null si no hay copia o está dañada.
export function leerBorradorCopiado(destinoId) {
  try {
    const crudo = sessionStorage.getItem(PREFIJO + destinoId)
    if (!crudo) return null
    const dato = JSON.parse(crudo)
    const valido =
      Array.isArray(dato?.borrador) &&
      dato.borrador.length > 0 &&
      dato.borrador.length <= MAX_COMIDAS &&
      dato.borrador.every((c) => c && typeof c.nombre === 'string' && Array.isArray(c.alimentos))
    if (!valido) return null
    return {
      origenNombre: String(dato.origenNombre || 'otro atleta'), borrador: conClavesNuevas(dato.borrador),
      plantillaId: typeof dato.plantillaId === 'string' ? dato.plantillaId : null, ajustar: dato.ajustar === true,
    }
  } catch {
    return null
  }
}

export function borrarBorradorCopiado(destinoId) {
  try {
    sessionStorage.removeItem(PREFIJO + destinoId)
  } catch {
    // sin almacenamiento: no hay nada que borrar
  }
}
