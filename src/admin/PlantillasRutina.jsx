// =====================================================================
// PlantillasRutina — guardar la propuesta actual como plantilla, usar una guardada o eliminarla.
// Si falta la tabla (migración 64) se avisa y el asistente sigue funcionando.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'
import { paraPlantilla } from '../lib/plantillas'

export default function PlantillasRutina({ rutina, hayErrores, activa, onUsar, onQuitar }) {
  const [lista, setLista] = useState(null)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelado = false
    supabase.from('routine_templates').select('id, nombre, rutina').order('nombre').limit(100)
      .then(({ data, error: e }) => {
        if (cancelado) return
        if (e) setError('No se pudieron cargar las plantillas. Revisa que la migración 64 esté aplicada.')
        setLista(data ?? [])
      })
    return () => { cancelado = true }
  }, [version])

  async function guardar() {
    const limpio = nombre.trim()
    setMensaje('')
    if (limpio.length < 2) return setError('Ponle un nombre de al menos 2 letras.')
    setOcupado(true)
    setError('')
    const { data, error: e } = await supabase.from('routine_templates')
      .insert({ nombre: limpio, rutina: paraPlantilla(rutina) }).select('id')
    setOcupado(false)
    if (e || !data?.length) return setError(e?.code === '23505' ? 'Ya tienes una plantilla con ese nombre.' : 'No se pudo guardar la plantilla.')
    setNombre('')
    setMensaje('Plantilla guardada.')
    setVersion((v) => v + 1)
  }

  async function eliminar(p) {
    if (!window.confirm(`¿Eliminar la plantilla «${p.nombre}»? Las rutinas ya creadas no cambian.`)) return
    setMensaje('')
    setError('')
    const { data, error: e } = await supabase.from('routine_templates').delete().eq('id', p.id).select('id')
    if (e || !data?.length) return setError('No se pudo eliminar la plantilla.')
    if (activa?.id === p.id) onQuitar()
    setVersion((v) => v + 1)
  }

  return (
    <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Plantillas">
      <div>
        <h2 className="font-bold">Mis plantillas</h2>
        <p className="text-sm text-suave">Se guardan sin pesos, RM ni pulsaciones: esos son de cada atleta.</p>
      </div>
      {activa && (
        <div role="status" className="flex flex-col gap-2 rounded-xl bg-hundido p-3 text-sm">
          <p>Usando «{activa.nombre}». Las respuestas de la izquierda no la cambian.</p>
          <div><button type="button" onClick={onQuitar} className={BOTON_SEC}>Volver a la propuesta del asistente</button></div>
        </div>
      )}
      <label htmlFor="plantilla-nombre" className="text-sm text-suave">Guardar lo que ves como plantilla</label>
      <div className="flex gap-2">
        <input id="plantilla-nombre" value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre de la plantilla" className={CAMPO} />
        <button type="button" onClick={guardar} disabled={ocupado || hayErrores} className={BOTON_SEC}>{ocupado ? 'Guardando...' : 'Guardar'}</button>
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      {mensaje && <p role="status" className="text-sm text-suave">{mensaje}</p>}
      {lista === null && <p className="text-sm text-suave">Cargando plantillas...</p>}
      {lista?.length === 0 && !error && <p className="text-sm text-suave">Aún no tienes plantillas.</p>}
      <ul className="flex flex-col gap-2">
        {lista?.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <span className="text-sm">{p.nombre} · {p.rutina.dias.length} días</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => onUsar(p)} aria-pressed={activa?.id === p.id} className={BOTON_SEC}>Usar</button>
              <button type="button" onClick={() => eliminar(p)} className={BOTON_SEC} aria-label={`Eliminar ${p.nombre}`}>Eliminar</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
