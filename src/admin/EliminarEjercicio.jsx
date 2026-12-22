// =====================================================================
// EliminarEjercicio — panel para eliminar un ejercicio de la biblioteca (solo entrenador).
// Primero revisa si el ejercicio se usa (rutinas, series de atletas, cierres). Si NO se usa, pide confirmación y lo
// borra de verdad. Si se usa, lo «elimina» con borrado lógico (`exercises.eliminado`, migración 77): desaparece de la
// biblioteca y de los selectores, pero la fila se conserva para que las rutinas ya armadas y el historial sigan
// mostrando su nombre. Se puede restaurar desde «Ver eliminados».
// Sus músculos, las sugerencias de carga y las listas negras que lo mencionen se borran solos (on delete cascade).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarUsoEjercicio } from '../lib/cargarUsoEjercicio'
import { resumirUso, mensajeErrorBorrado } from '../lib/usoEjercicio'
import { BOTON_SEC } from '../lib/estilos'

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

  async function eliminarConUso() {
    setEliminando(true)
    setErrorBorrado('')
    const { data, error } = await supabase.from('exercises').update({ eliminado: true }).eq('id', ejercicio.id).select('id')
    setEliminando(false)
    if (error) return setErrorBorrado('No se pudo eliminar. Revisa que la migración 77 esté aplicada.')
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
          <p role="alert" className="text-sm text-alerta">«{ejercicio.nombre}» ya tiene uso:</p>
          <ul className="list-disc pl-5 text-sm">
            {lineas.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <p className="text-sm text-suave">
            Al eliminarlo desaparece de la biblioteca y ya no se ofrece al asignar. Las rutinas ya armadas lo conservan hasta que
            lo reemplaces y el historial de los atletas queda intacto. Puedes restaurarlo con «Ver eliminados».
          </p>
          {errorBorrado && <p role="alert" className="text-sm text-alerta">{errorBorrado}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={eliminarConUso} disabled={eliminando} className={`${BOTON_SEC} text-alerta`}>
              {eliminando ? 'Eliminando...' : 'Eliminar de la biblioteca'}
            </button>
            <button type="button" onClick={onCancelar} disabled={eliminando} className={BOTON_SEC}>Cancelar</button>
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
