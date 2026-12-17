// =====================================================================
// RegistroCardio — el atleta confirma si hizo el cardio: completo, otra cantidad o nada.
// Se guarda con `registrar()` (funciona sin señal). Para corregir se borra y se anota de nuevo.
// =====================================================================
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'
import { CLAVES, quitarPendiente, registrar } from '../lib/colaOffline'
import { exigirConexion } from '../lib/conexion'
import { fechaLocalISO } from '../lib/fechas'
import { nombreCardio } from '../lib/cardio'
import { textoRegistro, validarMinutos } from '../lib/registroCardio'

export default function RegistroCardio({ cardio, userId, registro, onCambio }) {
  const [minutos, setMinutos] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function anotar(hechos) {
    setError('')
    setGuardando(true)
    const fecha = fechaLocalISO()
    const payload = {
      id: crypto.randomUUID(), user_id: userId, routine_cardio_id: cardio.id, fecha,
      nombre: nombreCardio(cardio).slice(0, 60), minutos_plan: cardio.minutos, minutos_hechos: hechos,
      realizado_en: new Date().toISOString(),
    }
    const r = await registrar({ userId, tipo: 'cardio', fecha, payload })
    setGuardando(false)
    if (r.estado === 'rechazado' || r.estado === 'sin_almacen') return setError('No se pudo guardar el cardio. Inténtalo de nuevo.')
    onCambio(payload)
  }

  async function corregir() {
    setError('')
    if (registro.pendiente) {
      await quitarPendiente(userId, CLAVES.cardio(registro))
      return onCambio(null, cardio.id)
    }
    const sinRed = exigirConexion('corregir el cardio')
    if (sinRed) return setError(sinRed)
    const { data, error: errorBD } = await supabase.from('cardio_logs').delete().eq('id', registro.id).select('id')
    if (errorBD || !data?.length) return setError('No se pudo corregir el cardio.')
    onCambio(null, cardio.id)
  }

  function otraCantidad() {
    const r = validarMinutos(minutos)
    if (r.error) return setError(r.error)
    anotar(r.minutos)
  }

  return (
    <div className="flex flex-col gap-2 border-t border-borde pt-2">
      {registro ? (
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="text-sm font-semibold text-exito">{textoRegistro(registro)}</p>
          <button type="button" onClick={corregir} className={BOTON_SEC}>Corregir</button>
        </div>
      ) : (
        <>
          <p className="text-sm text-suave">¿Cómo te fue con este cardio?</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={guardando} onClick={() => anotar(cardio.minutos)} className={BOTON}>Lo hice completo</button>
            <button type="button" disabled={guardando} onClick={() => anotar(0)} className={BOTON_SEC}>No lo hice</button>
          </div>
          <label htmlFor={`hechos-${cardio.id}`} className="text-xs text-suave">Hice otra cantidad (minutos, más o menos)</label>
          <div className="flex gap-2">
            <input id={`hechos-${cardio.id}`} inputMode="numeric" value={minutos} onChange={(e) => { setMinutos(e.target.value); setError('') }} className={CAMPO} />
            <button type="button" disabled={guardando} onClick={otraCantidad} className={BOTON_SEC}>Guardar</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}
