// Barras de micronutrientes del menú que se está armando (día completo).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { TARJETA, claseToggle } from '../lib/estilos'
import { gramosDe, esDeCatalogo } from '../lib/dieta'
import { CAMPOS_MICROS, claveAlimento, totalesMicros } from '../lib/micros'

const numero = (n) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })

export default function BarraMicros({ comidas, atletaId }) {
  const [sexo, setSexo] = useState('mujer')
  const [catalogo, setCatalogo] = useState([])
  const [error, setError] = useState('')
  const filas = comidas.flatMap((c) => c.alimentos)
  const nombres = JSON.stringify([...new Set(filas.filter(esDeCatalogo).map((f) => f.alimento))].sort())

  useEffect(() => {
    if (!atletaId) return
    let cancelado = false
    supabase.from('profiles').select('sexo').eq('id', atletaId).maybeSingle()
      .then(({ data }) => { if (!cancelado && data?.sexo) setSexo(data.sexo === 'masculino' ? 'hombre' : 'mujer') })
    return () => { cancelado = true }
  }, [atletaId])

  useEffect(() => {
    let cancelado = false
    const lista = JSON.parse(nombres)
    if (lista.length === 0) return
    supabase.from('foods').select(`id, nombre, estado, ${CAMPOS_MICROS}`).in('nombre', lista)
      .then(({ data, error: errorBD }) => {
        if (cancelado) return
        setError(errorBD ? 'No se pudieron cargar los micronutrientes. Revisa que la migración 80 esté aplicada.' : '')
        setCatalogo(data ?? [])
      })
    return () => { cancelado = true }
  }, [nombres])

  if (filas.length === 0) return null
  const porId = new Map(catalogo.map((a) => [a.id, a]))
  const porNombre = new Map(catalogo.map((a) => [claveAlimento(a.nombre, a.estado), a]))
  const totales = totalesMicros(filas.map((f) => ({
    gramos: esDeCatalogo(f) ? gramosDe(f) : 0,
    micros: esDeCatalogo(f) ? porId.get(f.foodId) ?? porNombre.get(claveAlimento(f.alimento, f.estado)) : undefined,
  })))

  return (
    <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Micronutrientes del día">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Micronutrientes del día</h3>
        <div className="flex gap-2" role="group" aria-label="Meta para">
          {[['mujer', 'Mujer'], ['hombre', 'Hombre']].map(([v, t]) => (
            <button key={v} type="button" aria-pressed={sexo === v} onClick={() => setSexo(v)} className={claseToggle(sexo === v)}>{t}</button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {totales.map((m) => {
          const meta = m[sexo]
          const pct = Math.round((m.total / meta) * 100)
          const excede = m.tope && m.total > meta
          const cumple = !m.tope && m.total >= meta
          return (
            <li key={m.campo}>
              <div className="flex justify-between gap-2 text-sm">
                <span className="font-semibold">{m.nombre}{m.tope ? ' (máximo)' : ''}</span>
                <span className={excede ? 'text-alerta' : cumple ? 'text-exito' : 'text-suave'}>
                  {m.conDato === 0 ? 'sin datos' : `${numero(m.total)} / ${numero(meta)} ${m.unidad} · ${excede ? 'excede' : cumple ? 'cumple' : `${pct} %`}`}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-hundido" role="progressbar" aria-label={m.nombre} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pct, 100)}>
                <div className={`h-full rounded-full ${excede ? 'bg-alerta' : cumple ? 'bg-exito' : 'bg-primario'}`} style={{ width: `${Math.min(pct, 100)}%` }} />
              </div>
              {m.conDato < m.alimentos && <p className="text-xs text-suave">Con datos: {m.conDato} de {m.alimentos} alimentos; el total puede ser mayor.</p>}
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-suave">Referencia para adultos de 19 a 50 años. Es una guía, no una valoración médica.</p>
    </section>
  )
}
