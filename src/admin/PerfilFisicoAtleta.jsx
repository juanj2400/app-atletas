// =====================================================================
// PerfilFisicoAtleta — edad (calculada de la fecha de nacimiento) y estatura del atleta, en su
// ficha (solo el entrenador). La estatura se guarda con la RPC set_estatura_atleta (migración 28);
// la base de datos comprueba que quien llama sea admin y que esté entre 100 y 250 cm.
// La edad NO se escribe: sale de la fecha de nacimiento (FechaNacimientoAtleta).
// =====================================================================
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useHoy } from '../lib/useHoy'
import { aNumero } from '../lib/numeros'
import { edadEnFecha } from '../lib/cumpleanos'
import { CAMPO, BOTON, BOTON_SEC } from '../lib/estilos'

export default function PerfilFisicoAtleta({ atletaId, fechaNacimiento, estaturaCm, onGuardado }) {
  const hoy = useHoy()
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const edad = fechaNacimiento ? edadEnFecha(fechaNacimiento, hoy) : null
  const textoEstatura = (n) => String(n).replace('.', ',')

  function abrir() {
    setTexto(estaturaCm == null ? '' : textoEstatura(estaturaCm))
    setError('')
    setEditando(true)
  }

  async function guardar(cm) {
    if (cm !== null && (Number.isNaN(cm) || cm < 100 || cm > 250)) return setError('La estatura debe estar entre 100 y 250 cm.')
    if (cm !== null && Math.round(cm * 10) / 10 !== cm) return setError('La estatura admite como máximo 1 decimal.')
    setGuardando(true)
    setError('')
    const { error: err } = await supabase.rpc('set_estatura_atleta', { p_atleta: atletaId, p_estatura_cm: cm })
    setGuardando(false)
    if (err) return setError(err.code === 'P0001' ? err.message : 'No se pudo guardar la estatura. Intenta de nuevo.')
    setEditando(false)
    onGuardado(cm)
  }

  return (
    <div className="mt-1 text-sm">
      <p className="text-suave">
        Edad:{' '}
        {edad === null
          ? 'agrega la fecha de nacimiento para calcularla'
          : <span className="text-texto tabular-nums">{edad} años</span>}
      </p>

      {!editando ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-suave">
            Estatura:{' '}
            {estaturaCm == null ? 'sin anotar' : <span className="text-texto tabular-nums">{textoEstatura(estaturaCm)} cm</span>}
          </p>
          <button type="button" onClick={abrir} className="min-h-11 font-semibold text-enlace">
            {estaturaCm == null ? 'Agregar' : 'Editar'}
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); guardar(aNumero(texto)) }} className="mt-1 flex flex-col gap-2">
          <label htmlFor="estatura-atleta" className="text-xs text-suave">Estatura (cm)</label>
          <input id="estatura-atleta" inputMode="decimal" value={texto} onChange={(e) => { setTexto(e.target.value); setError('') }}
            placeholder="Ej: 175" className={CAMPO} autoFocus />
          {error && <p role="alert" className="text-alerta">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={guardando} className={BOTON}>{guardando ? 'Guardando...' : 'Guardar'}</button>
            <button type="button" onClick={() => setEditando(false)} className={BOTON_SEC}>Cancelar</button>
            {estaturaCm != null && (
              <button type="button" disabled={guardando} onClick={() => guardar(null)} className={`${BOTON_SEC} text-alerta`}>Quitar</button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}
