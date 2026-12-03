// =====================================================================
// EliminarEjercicio — panel para eliminar un ejercicio de la biblioteca (solo entrenador).
// Primero revisa si el ejercicio se usa (rutinas, series de atletas, cierres). Si se usa, NO deja eliminarlo
// (se perdería historial) y propone marcarlo como restringido. Si no se usa, pide confirmación y lo borra.
// Sus músculos, las sugerencias de carga y las listas negras que lo mencionen se borran solos (on delete cascade).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarUsoEjercicio } from '../lib/cargarUsoEjercicio'
import { resumirUso, mensajeErrorBorrado } from '../lib/usoEjercicio'
import { BOTON, BOTON_SEC } from '../lib/estilos'

export default function EliminarEjercicio({ ejercicio, onEliminado, onCancelar, onAbrirDatos }) {
  const [uso, setUso] = useState(null) // null = revisando
  const [errorUso, setErrorUso] = useState('')
  const [eliminando, setEliminando] = useState(false)
  const [errorBorrado, setErrorBorrado] = useState('')

  useEffect(() => {
    let cancelado = false
    cargarUsoEjercicio(ejercicio.id)
      .then((u) => { if (!cancelado) setUso(u) })
      .catch(() => { if (!cancelado) setErrorUso('No se pudo revisar si el ejercicio se usa. No se eliminó nada.') })
    return () => { cancelado = true }
  }, [ejercicio.id])

  async function eliminar() {
    setEliminando(true)
    setErrorBorrado('')
    // .select('id') permite detectar un bloqueo silencioso de RLS (0 filas borradas sin error).
    const { data, error } = await supabase.from('exercises').delete().eq('id', ejercicio.id).select('id')
    setEliminando(false)
    if (error) return setErrorBorrado(mensajeErrorBorrado(error))
    if (!data || data.length === 0) return setErrorBorrado('No se eliminó: no tienes permiso o el ejercicio ya no existe.')
    onEliminado()
  }

  const { tieneUso, lineas } = resumirUso(uso)

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      {errorUso && (
        <>
          <p role="alert" className="text-sm text-alerta">{errorUso}</p>
          <div><button type="button" onClick={onCancelar} className={BOTON_SEC}>Cerrar</button></div>
        </>
      )}

      {!errorUso && uso === null && <p role="status" className="text-sm text-suave">Revisando si «{ejercicio.nombre}» se usa...</p>}

      {!errorUso && uso !== null && tieneUso && (
        <>
          <p role="alert" className="text-sm text-alerta">No se puede eliminar «{ejercicio.nombre}» porque ya tiene uso:</p>
          <ul className="list-disc pl-5 text-sm">
            {lineas.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <p className="text-sm text-suave">
            Eliminarlo borraría ese historial. Si solo quieres dejar de usarlo,
            {ejercicio.restringido ? ' ya está marcado como restringido.' : ' márcalo como restringido en «Datos»: no se asignará y el historial se conserva.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {!ejercicio.restringido && <button type="button" onClick={onAbrirDatos} className={BOTON}>Abrir «Datos»</button>}
            <button type="button" onClick={onCancelar} className={BOTON_SEC}>Cerrar</button>
          </div>
        </>
      )}

      {!errorUso && uso !== null && !tieneUso && (
        <>
          <p className="text-sm">
            «{ejercicio.nombre}» no está en ninguna rutina ni tiene series ni cierres. ¿Eliminarlo de la biblioteca?
          </p>
          <p className="text-xs text-suave">Se borrarán también sus músculos asignados y su aparición en listas negras. No se puede deshacer.</p>
          {errorBorrado && <p role="alert" className="text-sm text-alerta">{errorBorrado}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={eliminar} disabled={eliminando} className={`${BOTON_SEC} text-alerta`}>
              {eliminando ? 'Eliminando...' : 'Eliminar definitivamente'}
            </button>
            <button type="button" onClick={onCancelar} disabled={eliminando} className={BOTON_SEC}>Cancelar</button>
          </div>
        </>
      )}
    </div>
  )
}
