// =====================================================================
// src/lib/preferenciasAsistente.js — respuestas del asistente que se recuerdan por atleta
// (tabla athlete_assistant_prefs, migración 57). Funciones puras.
//
// Convierte entre el formulario del asistente y la fila de la base. Los valores permitidos
// salen de las mismas constantes que pintan los botones; los CHECK de la 57 deben coincidir.
// =====================================================================
import { MODALIDADES, LIMITES_CARDIO } from './cardio.js'
import { IMPACTOS_CARDIO, MAX_DIAS_CARDIO, MOMENTOS_CARDIO, OBJETIVOS_CARDIO } from './planCardio.js'
import { ARTICULACIONES, zonasDeLesiones } from './restricciones.js'
import { NIVELES } from './umbralesVolumen.js'
import { aNumero } from './numeros.js'

export const COLUMNAS_PREFERENCIAS = 'nivel, articulaciones, cardio_dias, cardio_modalidad, cardio_minutos, cardio_objetivo, cardio_impacto, cardio_momento'

const permitido = (lista, valor, porDefecto) => (lista.some((x) => x.valor === valor) ? valor : porDefecto)
const diasValidos = (n) => (Number.isInteger(n) && n >= 0 && n <= MAX_DIAS_CARDIO ? n : 0)

// Texto del campo «Minutos» -> entero dentro de los límites, o null (según el objetivo).
function minutosAGuardar(texto) {
  const n = aNumero(texto)
  if (n === null || Number.isNaN(n) || n < 1) return null
  return Math.min(LIMITES_CARDIO.minutosMax, Math.trunc(n))
}

// Fila guardada -> campos del formulario. Sin fila devuelve {} (quedan los valores por defecto).
// Las articulaciones precargadas son las guardadas MÁS las de lesiones activas.
export function formularioDePreferencias(fila, lesiones) {
  if (!fila) return {}
  const marcadas = new Set([...(fila.articulaciones ?? []), ...zonasDeLesiones(lesiones)])
  return {
    nivel: permitido(NIVELES, fila.nivel, 'intermedio'),
    articulaciones: ARTICULACIONES.map((a) => a.valor).filter((v) => marcadas.has(v)),
    cardioDias: diasValidos(fila.cardio_dias),
    cardioModalidad: permitido(MODALIDADES, fila.cardio_modalidad, 'caminadora'),
    cardioMinutos: fila.cardio_minutos == null ? '' : String(fila.cardio_minutos),
    cardioObjetivo: permitido(OBJETIVOS_CARDIO, fila.cardio_objetivo, 'salud'),
    cardioImpacto: permitido(IMPACTOS_CARDIO, fila.cardio_impacto, 'bajo'),
    cardioMomento: permitido(MOMENTOS_CARDIO, fila.cardio_momento, 'despues'),
  }
}

// Formulario -> fila para guardar. `articulaciones` es la lista que se ve marcada en pantalla.
export function preferenciasDeFormulario(userId, f, articulaciones) {
  return {
    user_id: userId,
    nivel: permitido(NIVELES, f.nivel, 'intermedio'),
    articulaciones: ARTICULACIONES.map((a) => a.valor).filter((v) => articulaciones.includes(v)),
    cardio_dias: diasValidos(f.cardioDias),
    cardio_modalidad: permitido(MODALIDADES, f.cardioModalidad, 'caminadora'),
    cardio_minutos: minutosAGuardar(f.cardioMinutos),
    cardio_objetivo: permitido(OBJETIVOS_CARDIO, f.cardioObjetivo, 'salud'),
    cardio_impacto: permitido(IMPACTOS_CARDIO, f.cardioImpacto, 'bajo'),
    cardio_momento: permitido(MOMENTOS_CARDIO, f.cardioMomento, 'despues'),
  }
}
