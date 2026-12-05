// =====================================================================
// RotarAccesorios — propone reemplazos para los accesorios al empezar un bloque (solo entrenador).
// Nada cambia solo: cada reemplazo se elige y se confirma. La lógica está en lib/rotacion.js.
// =====================================================================
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarDatosRotacion } from '../lib/cargarRotacion'
import { SEMANAS_SIN_HACER, proponerRotacion } from '../lib/rotacion'
import { etiquetaImplemento } from '../lib/implementos'
import { etiquetaOpcion } from '../lib/opcionesRutina'
import { BOTON_SEC, TARJETA } from '../lib/estilos'

export default function RotarAccesorios({ atletaId, rutina, onCambiado, onCerrar }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [resueltas, setResueltas] = useState(() => new Set()) // filas ya cambiadas o que se mantienen
  const [cambiando, setCambiando] = useState(false)
  // Rutina sobre la que se hizo el último cambio: hasta que llegue la recargada no se permite otro
  const [anterior, setAnterior] = useState(null)

  useEffect(() => {
    let cancelado = false
    cargarDatosRotacion(atletaId)
      .then((d) => { if (!cancelado) setDatos(d) })
      .catch(() => { if (!cancelado) setError('No se pudieron preparar las propuestas. Cierra e inténtalo de nuevo.') })
    return () => { cancelado = true }
  }, [atletaId])

  const propuestas = useMemo(() => (datos ? proponerRotacion({ rutina, ...datos }) : []), [datos, rutina])
  const pendientes = propuestas.filter((p) => !resueltas.has(p.fila.id))
  const ocupado = cambiando || anterior === rutina
  const resolver = (id) => setResueltas((s) => new Set(s).add(id))

  async function cambiar(fila, nuevo) {
    if (ocupado) return
    const detalle = 'Las series y récords del ejercicio anterior se conservan. En esta fila se mantienen orden, series, repeticiones, descanso, notas y progresión; se reinician el peso inicial y el RM.'
    if (!window.confirm(`¿Reemplazar «${fila.exercises.nombre}» por «${nuevo.nombre}»?\n\n${detalle}`)) return
    setCambiando(true)
    setError('')
    const { error: errorBD } = await supabase.rpc('reemplazar_ejercicio_rutina', { p_routine_exercise_id: fila.id, p_exercise_id: nuevo.id })
    setCambiando(false)
    if (errorBD) {
      const redactado = errorBD.code === 'P0001' || errorBD.code === '42501'
      return setError(redactado ? errorBD.message : 'No se pudo reemplazar el ejercicio. Inténtalo de nuevo.')
    }
    resolver(fila.id)
    setAnterior(rutina)
    onCambiado(`«${fila.exercises.nombre}» reemplazado por «${nuevo.nombre}».`)
  }

  return (
    <div className={`${TARJETA} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Rotar accesorios</h4>
        <button type="button" onClick={onCerrar} className={BOTON_SEC}>Cerrar</button>
      </div>
      <p className="text-sm text-suave">
        Solo ejercicios aislados; los básicos se conservan. Van primero los que no ha hecho en las últimas {SEMANAS_SIN_HACER} semanas.
        Nada cambia sin tu confirmación. Las articulaciones se filtran por el nombre (no es criterio médico).
      </p>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      {!datos && !error && <p className="text-sm text-suave">Preparando propuestas...</p>}
      {datos && propuestas.length === 0 && resueltas.size === 0 && <p className="text-sm text-suave">La rutina no tiene accesorios para rotar.</p>}
      {datos && pendientes.length === 0 && resueltas.size > 0 && <p role="status" className="text-sm text-suave">Ya revisaste todos los accesorios.</p>}
      <ul className="flex flex-col gap-3">
        {pendientes.map(({ fila, dia, opcion, candidatos }) => (
          <li key={fila.id} className="flex flex-col gap-2 rounded-xl border border-borde p-3">
            <p className="text-xs text-suave">{dia}{rutina.usa_opciones && ` · ${etiquetaOpcion(rutina, opcion)}`}</p>
            <p className="font-semibold">{fila.exercises.nombre}</p>
            {candidatos.length === 0 && <p className="text-sm text-suave">No hay un reemplazo que cumpla las condiciones.</p>}
            <ul className="flex flex-col gap-2">
              {candidatos.map(({ ejercicio, hecho, enRutina }) => (
                <li key={ejercicio.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">
                    {ejercicio.nombre}
                    <span className="block text-xs text-suave">
                      {[ejercicio.implemento && etiquetaImplemento(ejercicio.implemento), hecho ? 'hecho hace poco' : `sin hacer en ${SEMANAS_SIN_HACER} semanas`, enRutina && 'ya está en otro día'].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <button type="button" disabled={ocupado} onClick={() => cambiar(fila, ejercicio)} className={`${BOTON_SEC} disabled:opacity-50`}
                    aria-label={`Cambiar ${fila.exercises.nombre} por ${ejercicio.nombre}`}>Cambiar</button>
                </li>
              ))}
            </ul>
            <div><button type="button" onClick={() => resolver(fila.id)} className={BOTON_SEC}>Mantener el actual</button></div>
          </li>
        ))}
      </ul>
    </div>
  )
}
