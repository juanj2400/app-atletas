// =====================================================================
// AccionesBase — Editar, Duplicar, Renombrar y Eliminar de una rutina base (`routine_templates`) o
// una dieta base (`meal_templates`). `copiar` = columnas que se duplican. `onCambio` recarga la lista.
// =====================================================================
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { BOTON_SEC, CAMPO } from '../lib/estilos'
import { nombreCopia } from '../lib/copiasBase'

export default function AccionesBase({ tabla, base, existentes, copiar, editarEn, avisoEliminar, onCambio }) {
  const [nombre, setNombre] = useState(null) // null = no se está renombrando
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function ejecutar(operacion, fallo) {
    setOcupado(true)
    setError('')
    const { data, error: e } = await operacion
    setOcupado(false)
    if (e || !data?.length) { setError(e?.code === '23505' ? 'Ya tienes una base con ese nombre.' : fallo); return false }
    onCambio()
    return true
  }

  function duplicar() {
    const fila = Object.fromEntries(copiar.map((c) => [c, base[c]]))
    ejecutar(supabase.from(tabla).insert({ ...fila, nombre: nombreCopia(base.nombre, existentes) }).select('id'), 'No se pudo duplicar.')
  }

  async function renombrar(evento) {
    evento.preventDefault()
    const limpio = nombre.trim()
    if (limpio.length < 2) return setError('Ponle un nombre de al menos 2 letras.')
    if (await ejecutar(supabase.from(tabla).update({ nombre: limpio }).eq('id', base.id).select('id'), 'No se pudo cambiar el nombre.')) setNombre(null)
  }

  function eliminar() {
    if (!window.confirm(`¿Eliminar «${base.nombre}»? ${avisoEliminar}`)) return
    ejecutar(supabase.from(tabla).delete().eq('id', base.id).select('id'), 'No se pudo eliminar.')
  }

  return (
    <div className="flex flex-col gap-2">
      {nombre !== null && (
        <form onSubmit={renombrar} className="flex flex-wrap gap-2">
          <input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} aria-label="Nuevo nombre" className={CAMPO} />
          <button type="submit" disabled={ocupado} className={BOTON_SEC}>Guardar nombre</button>
          <button type="button" onClick={() => setNombre(null)} className={BOTON_SEC}>Cancelar</button>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        <Link to={editarEn} className="flex min-h-11 items-center rounded-xl border border-borde px-4 text-sm font-semibold">Editar</Link>
        <button type="button" onClick={duplicar} disabled={ocupado} className={BOTON_SEC}>Duplicar</button>
        <button type="button" onClick={() => { setError(''); setNombre(base.nombre) }} className={BOTON_SEC}>Renombrar</button>
        <button type="button" onClick={eliminar} disabled={ocupado} className={`${BOTON_SEC} text-alerta`}>Eliminar</button>
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}
