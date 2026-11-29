// =====================================================================
// EleccionesComidas — qué opción de cada comida eligió el atleta en los últimos 7 días (solo lectura).
//
// El atleta elige entre las opciones de cada comida en su pestaña Nutrición; cada elección es una
// fila de `meal_choices` (migración 32). Aquí se muestra, por día, la última que eligió en cada
// comida. Es informativo: no modifica nada. Si la tabla aún no existe (falta aplicar la migración 32)
// o falla la consulta, se avisa sin romper el resto de la pantalla.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaLocalISO, formatearFechaCorta, sumarDiasISO } from '../lib/fechas'
import { eleccionesPorDia } from '../lib/eleccionesComidas'
import { TARJETA } from '../lib/estilos'

const DIAS = 7

export default function EleccionesComidas({ atletaId, version = 0 }) {
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    const desde = sumarDiasISO(fechaLocalISO(), -(DIAS - 1))
    supabase.from('meal_choices')
      .select('id, fecha, comida, opcion, elegido_en')
      .eq('user_id', atletaId)
      .gte('fecha', desde)
      .order('fecha', { ascending: false })
      .order('elegido_en', { ascending: false })
      .limit(200) // tope explícito: 7 días × 10 comidas × algunos cambios de opinión
      .then(({ data, error: errorBD }) => {
        if (cancelado) return
        if (errorBD) { setError('No se pudieron cargar las elecciones del atleta.'); setFilas([]) }
        else { setError(''); setFilas(data ?? []) }
        setCargando(false)
      })
    return () => { cancelado = true }
  }, [atletaId, version])

  const dias = eleccionesPorDia(filas)

  return (
    <section aria-labelledby={`elecciones-${atletaId}`} className={`${TARJETA} flex flex-col gap-2`}>
      <h4 id={`elecciones-${atletaId}`} className="font-semibold">Opciones que eligió el atleta (últimos {DIAS} días)</h4>
      {cargando && <p role="status" className="text-sm text-suave">Cargando elecciones...</p>}
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      {!cargando && !error && dias.length === 0 && (
        <p className="text-sm text-suave">Aún no ha elegido opciones. Solo elige cuando una comida tiene más de una opción.</p>
      )}
      {dias.length > 0 && (
        <ul className="flex flex-col gap-1">
          {dias.map((d) => (
            <li key={d.fecha} className="rounded-xl bg-hundido p-3 text-sm">
              <span className="font-semibold">{formatearFechaCorta(d.fecha)}: </span>
              <span className="text-suave">{d.items.map((i) => `${i.comida}, opción ${i.opcion}`).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
