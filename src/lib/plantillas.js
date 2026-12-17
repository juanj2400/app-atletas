// =====================================================================
// src/lib/plantillas.js — plantillas propias del asistente (tabla `routine_templates`, migración 64).
// Funciones puras. Una plantilla NO lleva datos del atleta: ni pesos, ni RM, ni pulsaciones.
// =====================================================================
import { cumpleRequisitos, inventarioDe } from './equipo'
import { contraindicado } from './restricciones'

export function paraPlantilla(rutina) {
  return {
    ...rutina,
    dias: rutina.dias.map((d) => ({
      ...d,
      ejercicios: d.ejercicios.map((x) => {
        const fila = { ...x }
        delete fila.peso_inicial_kg
        delete fila.rm_referencia_kg
        if (fila.notas?.startsWith('En casa tienes')) delete fila.notas // lleva los kilos de ese atleta
        return fila
      }),
      cardio: (d.cardio ?? []).map((c) => ({ ...c, fc_min: null, fc_max: null })),
    })),
  }
}

// Aplica una plantilla a OTRO atleta: quita lo que ya no existe en la biblioteca y avisa lo que debes revisar.
export function usarPlantilla(rutina, biblioteca, { listaNegra = [], zonas = [], inventario = [] } = {}) {
  const porId = new Map(biblioteca.map((e) => [e.id, e]))
  const negra = new Set(listaNegra)
  const avisos = new Set()
  const gimnasio = inventarioDe(inventario, 'gimnasio')
  const dias = rutina.dias.map((d) => ({
    ...d,
    cardio: d.cardio ?? [],
    ejercicios: d.ejercicios.filter((x) => {
      const ej = porId.get(x.exercise_id)
      if (!ej) { avisos.add(`Un ejercicio de «${d.nombre}» ya no está en la biblioteca y se quitó.`); return false }
      if (ej.restringido) avisos.add(`«${ej.nombre}» está restringido: revísalo.`)
      if (negra.has(ej.id)) avisos.add(`«${ej.nombre}» está en la lista negra de este atleta: reemplázalo.`)
      if (contraindicado(ej, zonas)) avisos.add(`«${ej.nombre}» no va con las articulaciones marcadas: revísalo.`)
      if ((x.opcion ?? 'A') === 'A' && !cumpleRequisitos(ej, gimnasio)) avisos.add(`«${ej.nombre}» pide equipo que no está en su gimnasio.`)
      return true
    }),
  }))
  return { rutina: { ...rutina, dias }, avisos: [...avisos] }
}
