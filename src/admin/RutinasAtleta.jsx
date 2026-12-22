// =====================================================================
// RutinasAtleta — lista de rutinas de UN atleta para entrar a modificarlas (las nuevas se asignan desde «Rutinas base»).
// Se muestra dentro del detalle del atleta (zona del entrenador).
// =====================================================================
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { textoEstadoRutina } from '../lib/opciones'
import { BOTON_SEC, TARJETA } from '../lib/estilos'

const COLOR_ESTADO = { activa: 'text-enlace', borrador: 'text-alerta', archivada: 'text-suave' }

export default function RutinasAtleta({ atletaId }) {
  const [rutinas, setRutinas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    supabase
      .from('routines')
      // routine_days(id) trae los días de cada rutina; solo los contamos.
      .select('id, nombre, estado, modo_hibrido, routine_days(id)')
      .eq('user_id', atletaId)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelado) return
        if (error) setError('No se pudieron cargar las rutinas.')
        else setRutinas(data)
        setCargando(false)
      })
    return () => { cancelado = true }
  }, [atletaId])

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-bold">Rutinas</h3>

      <p className="text-sm text-suave">Las rutinas nuevas se asignan desde «Rutinas base» (se ajustan a cada atleta); aquí las revisas y modificas.</p>
      <Link to="/admin/bases" className={`${BOTON_SEC} flex items-center justify-center`}>Ir a Rutinas base</Link>

      {error && <p role="alert" className="text-alerta">{error}</p>}
      {cargando && <p className="text-suave">Cargando rutinas...</p>}
      {!cargando && rutinas.length === 0 && (
        <p className="text-suave">Este atleta aún no tiene rutinas. Asígnale una desde «Rutinas base».</p>
      )}

      <ul className="flex flex-col gap-3">
        {rutinas.map((r) => (
          <li key={r.id}>
            <Link to={`/admin/rutinas/${r.id}`} className={`${TARJETA} flex items-center justify-between`}>
              <div>
                <p className="font-semibold">{r.nombre}</p>
                <p className="text-sm text-suave">
                  <span className={COLOR_ESTADO[r.estado]}>{textoEstadoRutina(r.estado)}</span>
                  {' · '}{r.routine_days.length} {r.routine_days.length === 1 ? 'día' : 'días'}
                  {r.modo_hibrido && ' · Híbrida (halterofilia + musculación)'}
                </p>
              </div>
              <span className="text-xl text-enlace" aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
