// Planeado contra hecho y aviso de sesiones perdidas del plan guardado. IMPORTA Recharts (lo carga PlanCompetencia).
import { useEffect, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import CajaGrafico from '../components/CajaGrafico'
import { COLOR } from '../lib/coloresGrafico'
import { TICK, REJILLA, CAJA, CURSOR } from '../lib/estiloGrafico'
import { BOTON_SEC, CAMPO } from '../lib/estilos'
import { fechaLocalISO } from '../lib/fechas'
import { cargarDatosMotores } from '../lib/cargarMotores'
import { rmDelPlan } from '../lib/motores/metaMotor'
import { CATEGORIAS, categoriaPlan, referenciaFila } from '../lib/planCompetencia'
import { BAJA_PCT, aplicarDecision, planeadoContraHecho, puedeRepetir, sesionesPerdidas } from '../lib/seguimientoPlan'

export default function SeguimientoPlan({ rutina, filas, bloqueado, onDecidir }) {
  const plan = rutina.plan_competencia
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [elegida, setElegida] = useState(null)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const copia = filas.filter((f) => categoriaPlan(f, plan)).map((f) => ({ ...f }))
      // Hasta mañana: cuentan también las series de hoy
      const antes = new Date(Date.now() + 86_400_000).toISOString()
      const fallo = await cargarDatosMotores(rutina.user_id, copia, antes, rutina.bloque_inicio, rutina.id, plan)
      if (cancelado) return
      if (fallo) { setError('No se pudo cargar lo entrenado.'); return }
      const maximos = new Map(copia.map((f) => [f.id, referenciaFila(f, plan).marca ?? rmDelPlan(f)]))
      setDatos({ logs: copia.flatMap((f) => f.motorDatos?.historial ?? []), maximos })
    }
    cargar()
    return () => { cancelado = true }
  }, [rutina, filas, plan])

  if (error) return <p role="alert" className="text-sm text-alerta">{error}</p>
  if (!datos) return <p role="status" className="text-sm text-suave">Cargando lo entrenado…</p>

  const hoy = fechaLocalISO()
  const semanas = planeadoContraHecho(plan, filas, datos.logs, (f) => datos.maximos.get(f.id), hoy)
  const perdidas = sesionesPerdidas(plan, filas, datos.logs, hoy)
  const categorias = CATEGORIAS.filter((c) => semanas.some((s) => s.categorias[c.clave].planReps > 0 || s.categorias[c.clave].reps > 0))
  const categoria = categorias.find((c) => c.clave === elegida) ?? categorias[0]
  const puntos = categoria ? semanas.map((s) => ({ semana: s.semana, ...s.categorias[categoria.clave] })) : []

  const decidir = (decision, pregunta) => window.confirm(pregunta) && onDecidir(aplicarDecision(plan, perdidas, decision))

  return (
    <div className="flex flex-col gap-2 border-t border-borde pt-3">
      <p className="font-bold">Planeado y hecho</p>
      {perdidas && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl border border-alerta p-3">
          <p className="text-sm">Semana {perdidas.anterior + 1}: hizo {perdidas.hechas} de {perdidas.esperadas} sesiones. ¿Qué hacemos en la semana {perdidas.actual + 1}?</p>
          {bloqueado && <p className="text-xs text-suave">Guarda tus cambios antes de decidir.</p>}
          <button type="button" disabled={bloqueado} className={BOTON_SEC} onClick={() => decidir('seguir', '¿Seguir el plan sin cambios?')}>Seguir igual</button>
          <button type="button" disabled={bloqueado || !puedeRepetir(plan, perdidas.actual)} className={BOTON_SEC}
            onClick={() => decidir('repetir', 'Esta semana repite la anterior y se quita una semana de más adelante. La fecha no cambia. ¿Continuar?')}>Repetir la semana</button>
          <button type="button" disabled={bloqueado} className={BOTON_SEC} onClick={() => decidir('bajar', `¿Bajar ${BAJA_PCT} puntos los porcentajes de esta semana?`)}>Bajar carga</button>
          {!puedeRepetir(plan, perdidas.actual) && <p className="text-xs text-suave">Ya es la fase de afinamiento: no se puede repetir.</p>}
        </div>
      )}
      {categorias.length > 1 && (
        <select aria-label="Qué comparar" value={categoria.clave} onChange={(e) => setElegida(e.target.value)} className={CAMPO}>
          {categorias.map((c) => <option key={c.clave} value={c.clave}>{c.etiqueta}</option>)}
        </select>
      )}
      {[['Repeticiones: hecho (barra) y plan (línea)', 'reps', 'planReps', ''], ['Intensidad media: hecho (línea continua) y plan (punteada)', 'pct', 'planPct', ' %']].map(([titulo, hecho, planeado, unidad]) => (
        <div key={hecho}>
          <p className="text-sm font-semibold">{titulo}</p>
          <CajaGrafico etiqueta={titulo} altura={150}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={puntos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...REJILLA} /><XAxis dataKey="semana" tick={TICK} stroke={COLOR.rejilla} />
                <YAxis width={46} tick={TICK} stroke={COLOR.rejilla} unit={unidad} domain={hecho === 'pct' ? ['auto', 'auto'] : [0, 'auto']} />
                <Tooltip cursor={CURSOR} contentStyle={CAJA} labelFormatter={(n) => `Semana ${n}`} />
                {hecho === 'reps'
                  ? <Bar dataKey={hecho} name="Hecho" fill="var(--color-enlace)" radius={[3, 3, 0, 0]} />
                  : <Line dataKey={hecho} name="Hecho" unit={unidad} stroke="var(--color-enlace)" strokeWidth={2} dot connectNulls />}
                <Line dataKey={planeado} name="Plan" unit={unidad} stroke="var(--color-texto)" strokeWidth={2} strokeDasharray="5 4" dot />
              </ComposedChart>
            </ResponsiveContainer>
          </CajaGrafico>
        </div>
      ))}
      <ul className="flex flex-col gap-1 text-sm">
        {semanas.map((s) => {
          const c = categoria && s.categorias[categoria.clave]
          return (
            <li key={s.semana} className="flex flex-wrap justify-between gap-x-3">
              <span className="text-suave">S{s.semana} · {s.fase}{s.enCurso ? ' (en curso)' : ''}</span>
              <span>{s.sesiones}/{s.esperadas} sesiones{c ? ` · ${c.reps}/${c.planReps} reps · ${c.fallos} ${c.fallos === 1 ? 'fallo' : 'fallos'}` : ''}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
