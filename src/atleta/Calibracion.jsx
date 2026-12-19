// Panel de calibración antes de la primera serie de un ejercicio de fuerza o halterofilia (no de musculación).
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { redondearACarga, trainingMax } from '../lib/motores/comun'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'
import { formatearKg } from '../lib/progresion'
import { CALENTAMIENTO, PCT_CALIBRACION, REPS_CALIBRACION, REPS_ESCALON, escalon, resultadoCalibracion } from '../lib/calibracion'

export default function Calibracion({ userId, exerciseId, estado, incrementoKg, fecha, onLista }) {
  const tm = estado?.training_max_kg
  const referencia = tm ? Number(tm) / (trainingMax(100) / 100) : Number(estado?.estimado_1rm_kg) || null
  const objetivo = referencia ? redondearACarga((referencia * PCT_CALIBRACION) / 100, incrementoKg) : ''
  const [peso, setPeso] = useState(String(objetivo))
  const [completo, setCompleto] = useState(null)
  const [tecnica, setTecnica] = useState(null)
  const [paso, setPaso] = useState({ numero: 1, anterior: null })
  const [mensaje, setMensaje] = useState('')
  const kg = Number(String(peso).replace(',', '.'))

  async function guardar(e1rm, factor, inicial) {
    const fila = { user_id: userId, exercise_id: exerciseId, fecha, e1rm_kg: e1rm, factor, inicial }
    const { error } = await supabase.from('calibraciones').upsert(fila)
    onLista(fila, error ? 'No se pudo guardar la calibración: vale mientras no salgas de esta pantalla.' : '')
  }

  function responder(sobra) {
    if (!(kg > 0)) return setMensaje('Anota el peso que usaste.')
    if (referencia) {
      const r = resultadoCalibracion({ referencia, peso: kg, completo, tecnica, sobra, incrementoKg })
      return guardar(r.e1rm, r.factor, false)
    }
    const r = escalon({ peso: kg, sobra, anterior: paso.anterior, numero: paso.numero, incrementoKg })
    if (r.fin) return r.e1rm ? guardar(r.e1rm, 1, true) : setMensaje('Baja el peso y vuelve a intentarlo.')
    setPaso({ numero: paso.numero + 1, anterior: { peso: kg, sobra } })
    setPeso(String(r.peso))
    setMensaje(`Descansa 2 a 3 minutos y prueba con ${formatearKg(r.peso)} kg.`)
  }

  const siNo = (valor, cambiar, texto) => (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-sm">{texto}</span>
      {[true, false].map((v) => (
        <button key={String(v)} type="button" aria-pressed={valor === v} onClick={() => cambiar(v)} className={valor === v ? BOTON : BOTON_SEC}>{v ? 'Sí' : 'No'}</button>
      ))}
    </div>
  )
  const opciones = referencia
    ? [[0, '0'], [1, '1'], [2, '2'], [3, '3 o más']]
    : [[5, '5 o más'], [3, '3 o 4'], [2, '2 o menos'], [-1, 'Fallé o perdí técnica']]

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <p className="font-semibold">Calibración: {referencia ? `${REPS_CALIBRACION} reps` : `serie ${paso.numero} de ${REPS_ESCALON} reps`}</p>
      <p className="text-sm text-suave">
        {referencia
          ? `Calienta: ${CALENTAMIENTO.map((c) => `${formatearKg(redondearACarga((referencia * c.pct) / 100, incrementoKg))} kg × ${c.reps}`).join(' · ')}.`
          : 'Empieza con la barra o un peso muy cómodo. Usa soportes de seguridad o pide ayuda.'}
      </p>
      <label className="text-sm">Peso (kg)
        <input inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} className={CAMPO} />
      </label>
      {referencia && siNo(completo, setCompleto, `¿Completaste las ${REPS_CALIBRACION} reps?`)}
      {referencia && siNo(tecnica, setTecnica, '¿La técnica se mantuvo?')}
      {referencia && (completo === false || tecnica === false) ? (
        <button type="button" className={BOTON} onClick={() => responder(0)}>Bajar las cargas de hoy un 5 %</button>
      ) : (!referencia || (completo && tecnica)) && (
        <>
          <p className="text-sm">¿Cuántas más podías hacer bien?</p>
          <div className="grid grid-cols-2 gap-2">
            {opciones.map(([v, t]) => <button key={v} type="button" className={BOTON_SEC} onClick={() => responder(v)}>{t}</button>)}
          </div>
        </>
      )}
      {mensaje && <p role="status" className="text-sm text-alerta">{mensaje}</p>}
    </div>
  )
}
