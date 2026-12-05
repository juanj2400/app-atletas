// =====================================================================
// PesosCheckIn — el entrenador corrige el peso que el atleta anotó en un check-in.
// Solo cambia el peso (o lo deja vacío); el resto del check-in no se toca. La base de datos
// marca sola la corrección y guarda el valor original (migración 58).
// =====================================================================
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatearFecha } from '../lib/fechas'
import { validarPesoCorregido } from '../lib/correccionPeso'
import Plegable from '../components/Plegable'
import { BOTON, BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'

const kg = (v) => (v == null ? 'sin peso' : `${Number(v).toLocaleString('es-CO', { maximumFractionDigits: 1 })} kg`)

function Fila({ c, onGuardado }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar(peso) {
    if (guardando) return
    if (!window.confirm(`Check-in del ${formatearFecha(c.fecha)}: cambiar ${kg(c.peso_corporal_kg)} por ${kg(peso)}. Quedará marcado como corregido por el entrenador.`)) return
    setGuardando(true)
    setError('')
    // .select: si RLS bloquea no hay error, solo 0 filas
    const r = await supabase.from('daily_check_ins').update({ peso_corporal_kg: peso }).eq('id', c.id).select('id')
    setGuardando(false)
    if (r.error || !r.data?.length) return setError('No se pudo corregir el peso. Inténtalo de nuevo.')
    setEditando(false)
    onGuardado()
  }

  function enviar(evento) {
    evento.preventDefault()
    const v = validarPesoCorregido(texto, c.peso_corporal_kg)
    if (v.error) return setError(v.error)
    guardar(v.peso)
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-borde p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold capitalize">{formatearFecha(c.fecha)}</p>
          <p className="text-sm text-suave">
            {kg(c.peso_corporal_kg)}
            {c.peso_corregido_en && ` · corregido por el entrenador (antes: ${kg(c.peso_original_kg)})`}
          </p>
        </div>
        {!editando && (
          <button type="button" className={BOTON_SEC} aria-label={`Corregir el peso del ${formatearFecha(c.fecha)}`}
            onClick={() => { setTexto(String(c.peso_corporal_kg ?? '')); setError(''); setEditando(true) }}>Corregir</button>
        )}
      </div>
      {editando && (
        <form onSubmit={enviar} className="flex flex-col gap-2">
          <label htmlFor={`pc-${c.id}`} className="text-sm text-suave">Peso correcto (kg)</label>
          <input id={`pc-${c.id}`} inputMode="decimal" value={texto} onChange={(e) => { setTexto(e.target.value); setError('') }} className={CAMPO} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={guardando} className={BOTON}>{guardando ? 'Guardando...' : 'Guardar'}</button>
            {c.peso_corporal_kg != null && <button type="button" disabled={guardando} onClick={() => guardar(null)} className={BOTON_SEC}>Dejar sin peso</button>}
            <button type="button" disabled={guardando} onClick={() => { setEditando(false); setError('') }} className={BOTON_SEC}>Cancelar</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </li>
  )
}

export default function PesosCheckIn({ checkIns, onGuardado }) {
  if (checkIns.length === 0) return null
  return (
    <Plegable className={TARJETA} titulo="Pesos de los check-ins" resumen={`${checkIns.length} recientes`} etiquetaAbrir="Ver">
      <ul className="flex flex-col gap-2">
        {checkIns.map((c) => <Fila key={c.id} c={c} onGuardado={onGuardado} />)}
      </ul>
    </Plegable>
  )
}
