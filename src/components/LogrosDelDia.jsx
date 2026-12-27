// Cifras del día ya realizado: series, kilos movidos, mejores marcas logradas ese día y días de la semana.
// Las marcas y los días se consultan aparte: sin señal simplemente no se muestran.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { TARJETA } from '../lib/estilos'
import { fechaLocalISO, inicioSemanaISO } from '../lib/fechas'

function Cifra({ valor, texto }) {
  return (
    <div className={`${TARJETA} flex-1 text-center`}>
      <p className="text-3xl font-bold text-enlace">{valor}</p>
      <p className="text-sm text-suave">{texto}</p>
    </div>
  )
}

export default function LogrosDelDia({ usuarioId, logs, ejercicioIds }) {
  const [marcas, setMarcas] = useState([])
  const [dias, setDias] = useState(null)
  // Textos estables para las dependencias del efecto
  const ids = ejercicioIds.join(',')
  const fechas = [...new Set(logs.map((l) => fechaLocalISO(new Date(l.realizado_en))))].join(',')

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const [prs, comp] = await Promise.all([
        supabase.from('v_athlete_prs')
          .select('exercise_id, ejercicio, peso_kg, repeticiones, fecha_pr, es_manual, con_pausa')
          .eq('user_id', usuarioId).in('exercise_id', ids.split(',')),
        supabase.from('routine_day_completions')
          .select('routine_day_id')
          .eq('user_id', usuarioId).eq('semana_inicio', inicioSemanaISO()),
      ])
      if (cancelado) return
      if (!prs.error) setMarcas(prs.data.filter((p) => !p.es_manual && fechas.split(',').includes(fechaLocalISO(new Date(p.fecha_pr)))))
      if (!comp.error) setDias(comp.data.length)
    }
    if (ids) cargar()
    return () => { cancelado = true }
  }, [usuarioId, ids, fechas])

  const kilos = Math.round(logs.reduce((t, l) => t + (Number(l.peso_kg) || 0) * (Number(l.repeticiones) || 0), 0))

  if (logs.length === 0) return null
  return (
    <>
      <div className="flex gap-3">
        <Cifra valor={logs.length} texto={logs.length === 1 ? 'serie' : 'series'} />
        {kilos > 0 && <Cifra valor={kilos.toLocaleString('es-CO')} texto="kg movidos" />}
        {dias > 0 && <Cifra valor={dias} texto={dias === 1 ? 'día esta semana' : 'días esta semana'} />}
      </div>
      {marcas.length > 0 && (
        <div className={`${TARJETA} flex flex-col gap-1 border-primario`}>
          <p className="font-bold text-enlace">Mejores marcas logradas en este día</p>
          {marcas.map((m) => (
            <p key={`${m.exercise_id}-${m.con_pausa}`} className="text-sm">
              {m.ejercicio}{m.con_pausa ? ' (con pausa)' : ''}: {Number(m.peso_kg).toLocaleString('es-CO')} kg × {m.repeticiones}
            </p>
          ))}
        </div>
      )}
    </>
  )
}
