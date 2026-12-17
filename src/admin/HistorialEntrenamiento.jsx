// =====================================================================
// HistorialEntrenamiento — el entrenador ve lo que el atleta ENTRENÓ (solo lectura).
// Agrupa las series por día y por ejercicio.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatearFecha } from '../lib/fechas'
import { agruparPorDia, textoSerie } from '../lib/rutinas'
import { unirCierres, unirNotasDia } from '../lib/cierres'
import { TARJETA } from '../lib/estilos'
import { textoRegistro } from '../lib/registroCardio'

export default function HistorialEntrenamiento({ atletaId }) {
  const [logs, setLogs] = useState([])
  const [cierres, setCierres] = useState([])
  const [notasDia, setNotasDia] = useState([])
  const [cardio, setCardio] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    Promise.all([
      supabase
        .from('routine_logs')
        .select('id, exercise_id, numero_serie, repeticiones, tiempo_seg, peso_kg, rpe, realizado_en, exercises ( nombre )')
        .eq('user_id', atletaId)
        .order('realizado_en', { ascending: false })
        .limit(300),
      // Ejercicios que el atleta finalizó sin completar las series, con su nota
      supabase
        .from('exercise_closures')
        .select('id, exercise_id, fecha, nota, series_hechas, series_objetivo, exercises ( nombre )')
        .eq('user_id', atletaId)
        .order('fecha', { ascending: false })
        .limit(100),
      // Nota que el atleta escribió al terminar el día (migración 47). Es un extra: si falla, no se muestra y ya.
      supabase
        .from('routine_day_completions')
        .select('id, fecha, nota')
        .eq('user_id', atletaId)
        .not('nota', 'is', null)
        .order('fecha', { ascending: false })
        .limit(50),
      // Cardio confirmado por el atleta (migración 65). Es un extra: si falla, no se muestra.
      supabase
        .from('cardio_logs')
        .select('id, fecha, nombre, minutos_plan, minutos_hechos')
        .eq('user_id', atletaId)
        .order('fecha', { ascending: false })
        .limit(20),
    ]).then(([resLogs, resCierres, resNotas, resCardio]) => {
      if (cancelado) return
      setCardio(resCardio.error ? [] : resCardio.data)
      if (resLogs.error || resCierres.error) setError('No se pudo cargar el historial de entrenamiento.')
      else { setLogs(resLogs.data); setCierres(resCierres.data); setNotasDia(resNotas.error ? [] : resNotas.data) }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [atletaId])

  const dias = unirNotasDia(unirCierres(agruparPorDia(logs), cierres), notasDia).slice(0, 10) // los 10 entrenamientos más recientes

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-bold">Entrenamientos recientes</h3>
      {cargando && <p className="text-suave">Cargando...</p>}
      {error && <p role="alert" className="text-alerta">{error}</p>}
      {!cargando && !error && dias.length === 0 && (
        <p className="text-suave">Este atleta aún no ha registrado series.</p>
      )}
      {cardio.length > 0 && (
        <div className={TARJETA}>
          <p className="font-semibold">Cardio registrado</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {cardio.map((c) => (
              <li key={c.id}><span className="text-suave">{formatearFecha(c.fecha)} · </span>{c.nombre}: {textoRegistro(c)}</li>
            ))}
          </ul>
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {dias.map((dia) => (
          <li key={dia.fecha} className={TARJETA}>
            <p className="font-semibold capitalize">{formatearFecha(dia.fecha)}</p>
            {dia.notasDia?.map((n, i) => (
              <div key={i} className="mt-2 rounded-xl border border-borde bg-hundido p-2 text-sm">
                <p className="text-suave">Nota del atleta al terminar el día</p>
                <p className="whitespace-pre-line">{n}</p>
              </div>
            ))}
            <ul className="mt-2 flex flex-col gap-2">
              {dia.ejercicios.map((e) => (
                <li key={e.id}>
                  <p className="text-sm font-semibold">{e.nombre}</p>
                  <p className="text-sm text-suave">{e.series.length > 0 ? e.series.map(textoSerie).join(' · ') : 'Sin series registradas'}</p>
                  {e.cierre && (
                    <div className="mt-1 rounded-xl border border-alerta bg-hundido p-2 text-sm">
                      <p className="font-semibold text-alerta">
                        Finalizó con {e.cierre.series_hechas} de {e.cierre.series_objetivo} series
                      </p>
                      <p>Motivo: {e.cierre.nota}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
