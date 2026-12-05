// =====================================================================
// HistorialBloques — bloques de 4 semanas del atleta, con sesiones hechas y omitidas
// (migración 55). Solo lectura.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { TARJETA } from '../lib/estilos'
import { formatearFechaCorta } from '../lib/fechas'
import { useHoy } from '../lib/useHoy'
import { historialDeBloques, textoSemana } from '../lib/historialBloques'

const MAX_PERIODOS = 12
const MAX_BLOQUES = 6

export default function HistorialBloques({ atletaId, sinTitulo = false }) {
  const hoy = useHoy()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const p = await supabase.from('routine_blocks')
        .select('id, desde, abierto_el, hasta, routines!inner ( nombre, user_id, routine_days ( id, orden, nombre, routine_exercises ( id ), routine_cardio ( id ) ) )')
        .eq('routines.user_id', atletaId)
        .order('desde', { ascending: false }).limit(MAX_PERIODOS)
      if (cancelado) return
      if (p.error) return setError('No se pudo cargar el historial de bloques.')
      let realizados = []
      if (p.data.length > 0) {
        const desde = p.data[p.data.length - 1].desde
        const r = await supabase.from('routine_day_completions').select('routine_day_id, semana_inicio')
          .eq('user_id', atletaId).gte('semana_inicio', desde).order('semana_inicio', { ascending: false }).limit(1000)
        if (cancelado) return
        if (r.error) return setError('No se pudo cargar el historial de bloques.')
        realizados = r.data
      }
      setDatos({ periodos: p.data, realizados })
      setError('')
    }
    cargar()
    return () => { cancelado = true }
  }, [atletaId])

  const bloques = datos ? historialDeBloques(datos.periodos, datos.realizados, hoy).slice(0, MAX_BLOQUES) : []

  return (
    <section className="flex flex-col gap-3">
      {!sinTitulo && <h3 className="text-lg font-bold">Historial de bloques</h3>}
      {error && <p role="alert" className="text-alerta">{error}</p>}
      {!error && datos === null && <p className="text-suave">Cargando...</p>}
      {datos && bloques.length === 0 && <p className={`${TARJETA} text-suave`}>Todavía no hay bloques registrados.</p>}
      {bloques.map((b) => (
        <details key={b.clave} open={b.vigente} className={TARJETA}>
          <summary className="min-h-11 cursor-pointer">
            <span className="font-semibold">Bloque del {formatearFechaCorta(b.desde)}{b.vigente ? ' (actual)' : ''}</span>
            <span className="block text-sm text-suave">
              {b.rutina} · {b.hechas} sesiones hechas
              {b.omitidas > 0 && <span className="text-alerta"> · {b.omitidas} omitidas</span>}
            </span>
          </summary>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {b.semanas.map((s) => <li key={s.inicio}>{textoSemana(s)}</li>)}
          </ul>
        </details>
      ))}
    </section>
  )
}
