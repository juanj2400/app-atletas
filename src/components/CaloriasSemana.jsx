// =====================================================================
// CaloriasSemana — calorías por día, total de la semana y déficit/superávit semanal frente al
// plan, a partir de los check-ins (alimentos de más o de menos que anotó el atleta).
// Lo usan el atleta (Nutrición, con copia para verlo sin señal) y el entrenador (ficha del atleta).
// Es una ESTIMACIÓN: solo cuenta lo que el atleta anotó; los días sin check-in no entran.
// =====================================================================
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { cargarConCache } from '../lib/cacheOffline'
import { cargarCaloriasSemana } from '../lib/cargarCaloriasSemana'
import { resumenSemana } from '../lib/caloriasSemana'
import { formatearFecha, formatearFechaCorta, inicioSemanaISO, sumarDiasISO } from '../lib/fechas'
import { useHoy } from '../lib/useHoy'
import { useConexion } from '../lib/useConexion'
import { BOTON_SEC, TARJETA } from '../lib/estilos'
import NotaDatosGuardados from './NotaDatosGuardados'

const num = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })
const conSigno = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))}`

const TEXTO_ESTADO = {
  cumplio: 'Cumplió el plan',
  mas: 'De más',
  menos: 'De menos',
  mas_sin_detalle: 'De más (sin alimentos anotados)',
  menos_sin_detalle: 'De menos (sin alimentos anotados)',
  sin_dato: 'Sin check-in',
  pendiente: 'Aún sin check-in',
}
const TEXTO_TENDENCIA = { deficit: 'Déficit semanal', superavit: 'Superávit semanal', equilibrio: 'En equilibrio' }

export default function CaloriasSemana({ atletaId, conCopia = false, titulo = 'Calorías de la semana' }) {
  const { perfil } = useAuth()
  const hoy = useHoy()
  const conectado = useConexion()
  const lunesActual = inicioSemanaISO()
  const [lunes, setLunes] = useState(lunesActual)
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [guardadoEn, setGuardadoEn] = useState(null)

  useEffect(() => {
    let cancelado = false
    setCargando(true)
    const pedir = () => cargarCaloriasSemana(atletaId, lunes)
    // El atleta guarda copia para verlo sin señal; el entrenador siempre lee en vivo (no se guardan datos de atletas en su equipo).
    const leer = conCopia ? cargarConCache(perfil.id, `calorias-semana:${lunes}`, pedir) : pedir()
    Promise.resolve(leer).then((r) => {
      if (cancelado) return
      if (r.error) {
        setDatos(null)
        setError(r.error.sinCache ? 'Sin conexión. Abre esta sección una vez con internet para verla sin señal.' : 'No se pudieron cargar las calorías de la semana.')
      } else {
        setDatos(r); setError(''); setGuardadoEn(r.desdeCache ? r.guardadoEn : null)
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [atletaId, lunes, conCopia, perfil.id, conectado])

  const resumen = datos ? resumenSemana({ lunesISO: lunes, checkIns: datos.checkIns, planes: datos.planes, hoy }) : null
  const esActual = lunes === lunesActual

  return (
    <section aria-labelledby="titulo-calorias-semana" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="titulo-calorias-semana" className="text-lg font-bold">{titulo}</h3>
          <p className="text-sm text-suave">
            {formatearFechaCorta(lunes)} – {formatearFechaCorta(sumarDiasISO(lunes, 6))}{esActual ? ' · esta semana' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setLunes(sumarDiasISO(lunes, -7))} aria-label="Semana anterior" className={BOTON_SEC}>‹</button>
          <button type="button" onClick={() => setLunes(sumarDiasISO(lunes, 7))} disabled={esActual} aria-label="Semana siguiente" className={BOTON_SEC}>›</button>
        </div>
      </div>

      <NotaDatosGuardados guardadoEn={guardadoEn} />
      {cargando && !datos && <p className="text-suave">Cargando...</p>}
      {error && <p role="alert" className="text-alerta">{error}</p>}

      {resumen && (
        <>
          <div className={`${TARJETA} grid grid-cols-2 gap-3`}>
            <div>
              <p className="text-xs text-suave">Total estimado</p>
              <p className="text-2xl font-bold tabular-nums">{resumen.diasConPlan > 0 ? num(resumen.totalEstimado) : '—'} <span className="text-sm font-normal text-suave">kcal</span></p>
              <p className="text-xs text-suave">{resumen.diasConPlan > 0 ? `de ${num(resumen.totalPlan)} kcal del plan (${resumen.diasConPlan} ${resumen.diasConPlan === 1 ? 'día' : 'días'})` : 'Sin días con plan y check-in'}</p>
            </div>
            <div>
              <p className="text-xs text-suave">{resumen.tendencia ? TEXTO_TENDENCIA[resumen.tendencia] : 'Balance semanal'}</p>
              <p className={`text-2xl font-bold tabular-nums ${resumen.tendencia === 'superavit' ? 'text-alerta' : ''}`}>
                {resumen.tendencia ? conSigno(resumen.balance) : '—'} <span className="text-sm font-normal text-suave">kcal</span>
              </p>
              <p className="text-xs text-suave">frente a su plan · {resumen.diasConDato} {resumen.diasConDato === 1 ? 'día con dato' : 'días con dato'}</p>
            </div>
          </div>

          <ul className="flex flex-col gap-2">
            {resumen.dias.map((d) => (
              <li key={d.fecha} className={`${TARJETA} py-3`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold capitalize">{formatearFecha(d.fecha)}</p>
                  <p className="text-sm tabular-nums">
                    {d.estimadas !== null ? <><span className="font-bold">{num(d.estimadas)}</span> kcal</> : <span className="text-suave">—</span>}
                    {d.delta !== null && d.delta !== 0 && <span className="ml-2 text-suave">({conSigno(d.delta)})</span>}
                  </p>
                </div>
                <p className="text-sm text-suave">
                  {TEXTO_ESTADO[d.estado]}{d.planKcal !== null ? ` · plan ${num(d.planKcal)} kcal` : ''}
                </p>
                {d.alimentos.length > 0 && (
                  <p className="mt-1 text-xs text-suave">
                    {d.alimentos.map((a) => `${a.nombre} ${num(a.gramos)} g`).join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-suave">
            Estimación a partir de los check-ins: cada uno cuenta las calorías de AYER, y solo suma o resta los alimentos que el atleta anotó.
            {resumen.diasSinDetalle > 0 && ` ${resumen.diasSinDetalle} ${resumen.diasSinDetalle === 1 ? 'día' : 'días'} sin alimentos anotados no entra${resumen.diasSinDetalle === 1 ? '' : 'n'} en el balance.`}
          </p>
        </>
      )}
    </section>
  )
}
