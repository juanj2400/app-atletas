// Plan de competencia de una rutina: fecha, porcentajes editables por semana y gráficas que cambian al instante.
// IMPORTA Recharts: cargar siempre con React.lazy (ver EditorRutina).
import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import CurvasCompetencia from './CurvasCompetencia'
import SeguimientoPlan from './SeguimientoPlan'
import MetodoPlan from './MetodoPlan'
import { CONDICIONES_POR_DEFECTO, generarPlanMetodo } from '../lib/metodologias'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'
import { fechaLocalISO, formatearFechaCorta, inicioSemanaISO } from '../lib/fechas'
import { prepararDias } from '../lib/proyeccion'
import { opcionDe } from '../lib/opcionesRutina'
import { CATEGORIAS, PAPELES, REFERENCIAS, ajusteFila, auxiliarFuera, categoriaPlan, fechaDeSemana, papelPorDefecto, prescripcionFila, proyectarPlan, seriesAccesorio, validarPlanCompetencia } from '../lib/planCompetencia'

export default function PlanCompetencia({ rutina, aplicar }) {
  const [plan, setPlan] = useState(rutina.plan_competencia ?? null)
  const guardado = rutina.plan_competencia
  const [fecha, setFecha] = useState(guardado && guardado.compite !== false ? guardado.competencia : '')
  const [metodo, setMetodo] = useState(guardado?.metodo ?? 'estandar')
  const [condiciones, setCondiciones] = useState({ ...CONDICIONES_POR_DEFECTO, ...guardado?.condiciones })
  const [semanas, setSemanas] = useState(guardado?.semanas?.length ?? 8)
  const [avisos, setAvisos] = useState([])
  const [W, setW] = useState(0)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const todas = useMemo(() => prepararDias(rutina.routine_days, 'routine_exercises')
    .flatMap((d, i) => d.routine_exercises.map((f) => ({ ...f, diaOrden: rutina.routine_days[i].orden }))), [rutina])
  const filas = useMemo(() => todas.filter((f) => opcionDe(f) === 'A'), [todas])
  const categorias = CATEGORIAS.filter((c) => filas.some((f) => categoriaPlan(f, plan) === c.clave))
  const haltero = [...new Map(filas.filter((f) => f.progresion_tipo === 'halterofilia').map((f) => [f.exercise_id, f])).values()]
  const gobernables = filas.some((f) => f.progresion_tipo === 'halterofilia' || categoriaPlan(f) === 'sentadilla')
  const datos = useMemo(() => (plan ? proyectarPlan(plan, filas) : []), [plan, filas])
  const errores = plan ? validarPlanCompetencia(plan) : []
  const sucio = JSON.stringify(plan) !== JSON.stringify(rutina.plan_competencia ?? null)
  const semana = plan?.semanas[W] ?? plan?.semanas[0]

  function generar() {
    if (plan && !window.confirm('Se reemplazan los porcentajes que ves. ¿Continuar?')) return
    const r = generarPlanMetodo({ metodo, inicio: inicioSemanaISO(), competencia: fecha, semanas, condiciones })
    if (r.error) { setError(r.error); return }
    setError('')
    setAvisos(r.avisos)
    setW(0)
    // Marcas de partida: el RM escrito en las filas del snatch y del clean & jerk. Se conservan las ya puestas.
    const marcaDe = (patron) => Number(haltero.find((f) => papelPorDefecto(f) === 'competitivo' && patron.test((f.exercises?.nombre ?? '').toLowerCase()))?.rm_referencia_kg) || null
    setPlan({ ...r.plan, creado: fechaLocalISO(), ejercicios: plan?.ejercicios ?? {}, marcas: plan?.marcas ?? { arranque: marcaDe(/arranque|snatch/), envion: marcaDe(/envi[oó]n|jerk/) } })
  }
  const cambiarEjercicio = (f, cambio) => setPlan((x) => ({ ...x, ejercicios: { ...x.ejercicios, [f.exercise_id]: { ...x.ejercicios?.[f.exercise_id], ...cambio } } }))
  const cambiarMarca = (clave, v) => setPlan((x) => ({ ...x, marcas: { ...x.marcas, [clave]: v > 0 ? v : null } }))
  const cambiarSemana = (cambio) => setPlan((x) => ({ ...x, semanas: x.semanas.map((s, i) => (i === W ? { ...s, ...cambio } : s)) }))
  const cambiar = (clave, campo, v) => cambiarSemana({ [clave]: { ...semana[clave], [campo]: v } })

  async function guardar(valor) {
    setGuardando(true)
    const consulta = supabase.from('routines').update({ plan_competencia: valor }).eq('id', rutina.id).select('id')
      .then((r) => (r.error || r.data.length ? r : { error: { message: 'No se guardó: recarga la pantalla.' } }))
    const ok = await aplicar(consulta, valor ? 'Plan de competencia guardado.' : 'Plan de competencia quitado.')
    if (ok && !valor) { setPlan(null); setFecha('') }
    setGuardando(false)
  }

  if (!gobernables) return <p className="text-sm text-suave">Esta rutina no tiene halterofilia ni sentadilla o peso muerto con progresión.</p>

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-suave">Desde esta semana y mientras dure el plan, estos porcentajes mandan sobre el bloque de 4 semanas y las descargas. Los accesorios bajan sus series.</p>
      <MetodoPlan id="comp" metodo={metodo} onMetodo={setMetodo} condiciones={condiciones} onCondiciones={setCondiciones} />
      <div>
        <label htmlFor="comp-fecha" className="text-xs text-suave">Fecha de la competencia (vacía si no compite)</label>
        <input id="comp-fecha" type="date" value={fecha} min={inicioSemanaISO()} onChange={(e) => setFecha(e.target.value)} className={CAMPO} />
      </div>
      {!fecha && (
        <div>
          <label htmlFor="comp-semanas" className="text-xs text-suave">Duración</label>
          <select id="comp-semanas" value={semanas} onChange={(e) => setSemanas(Number(e.target.value))} className={CAMPO}>
            {Array.from({ length: 14 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n} semanas</option>)}
          </select>
        </div>
      )}
      <button type="button" onClick={generar} className={BOTON_SEC}>{plan ? 'Volver a generar' : 'Generar propuesta'}</button>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      {avisos.map((a) => <p key={a} role="status" className="text-sm text-alerta">{a}</p>)}
      <p className="text-xs text-suave">Cambiar la metodología o las condiciones no altera el plan hasta pulsar «{plan ? 'Volver a generar' : 'Generar propuesta'}».</p>

      {rutina.plan_competencia && rutina.user_id && (
        <SeguimientoPlan rutina={rutina} filas={todas} bloqueado={sucio || guardando} onDecidir={guardar} />
      )}

      {plan && (
        <>
          <CurvasCompetencia datos={datos} categorias={categorias} />
          {haltero.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-borde pt-2">
              <p className="text-sm font-semibold">Marcas y papel de cada ejercicio</p>
              <div className="grid grid-cols-2 gap-2">
                {[['arranque', 'RM de arranque (kg)'], ['envion', 'RM de envión (kg)']].map(([clave, etiqueta]) => (
                  <div key={clave}>
                    <label htmlFor={`comp-${clave}`} className="text-xs text-suave">{etiqueta}</label>
                    <input id={`comp-${clave}`} type="number" inputMode="decimal" step="0.5" value={plan.marcas?.[clave] ?? ''} onChange={(e) => cambiarMarca(clave, Number(e.target.value))} className={CAMPO} />
                  </div>
                ))}
              </div>
              <p className="text-xs text-suave">Sin marca, cada ejercicio usa su propio RM.</p>
              {haltero.map((f) => {
                const a = ajusteFila(f, plan)
                return (
                  <div key={f.exercise_id} className="flex flex-col gap-1 border-t border-borde pt-2">
                    <span className="text-sm">{f.exercises?.nombre}</span>
                    <div className="grid grid-cols-2 gap-2">
                      <select aria-label={`Papel de ${f.exercises?.nombre}`} value={a.papel} onChange={(e) => cambiarEjercicio(f, { papel: e.target.value })} className={CAMPO}>
                        {PAPELES.map((x) => <option key={x.clave} value={x.clave}>{x.etiqueta}</option>)}
                      </select>
                      {a.papel !== 'auxiliar' && (
                        <select aria-label={`Máximo de referencia de ${f.exercises?.nombre}`} value={a.referencia} onChange={(e) => cambiarEjercicio(f, { referencia: e.target.value })} className={CAMPO}>
                          {REFERENCIAS.map((x) => <option key={x.clave} value={x.clave}>{x.etiqueta}</option>)}
                        </select>
                      )}
                    </div>
                    {a.papel !== 'auxiliar' && a.referencia !== 'propia' && (
                      <label className="flex items-center justify-between gap-2 text-xs text-suave">% de ese RM que vale su máximo
                        <input inputMode="numeric" value={a.factor || ''} onChange={(e) => cambiarEjercicio(f, { factor: Math.trunc(Number(e.target.value)) || 0 })} style={{ width: '4.5rem' }} className={`${CAMPO} text-center`} />
                      </label>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          <label htmlFor="comp-semana" className="text-xs text-suave">Semana a editar</label>
          <select id="comp-semana" value={W} onChange={(e) => setW(Number(e.target.value))} className={CAMPO}>
            {plan.semanas.map((s, i) => <option key={i} value={i}>S{i + 1} · {formatearFechaCorta(fechaDeSemana(plan, i))} · {s.fase}</option>)}
          </select>
          {categorias.map((c) => (
            <div key={c.clave} className="flex flex-wrap items-center justify-end gap-2 border-t border-borde pt-2">
              <span className="w-full text-sm font-semibold">{c.etiqueta}</span>
              <button type="button" aria-label={`Bajar porcentaje de ${c.etiqueta}`} className={BOTON_SEC} onClick={() => cambiar(c.clave, 'pct', semana[c.clave].pct - 1)}>−</button>
              <span className="min-w-12 text-center text-sm font-semibold">{semana[c.clave].pct} %</span>
              <button type="button" aria-label={`Subir porcentaje de ${c.etiqueta}`} className={BOTON_SEC} onClick={() => cambiar(c.clave, 'pct', semana[c.clave].pct + 1)}>+</button>
              <input aria-label={`Series de ${c.etiqueta}`} inputMode="numeric" value={semana[c.clave].series || ''} onChange={(e) => cambiar(c.clave, 'series', Math.trunc(Number(e.target.value)) || 0)} style={{ width: '3.5rem' }} className={`${CAMPO} text-center`} />
              <span className="text-suave">×</span>
              <input aria-label={`Repeticiones de ${c.etiqueta}`} inputMode="numeric" value={semana[c.clave].reps || ''} onChange={(e) => cambiar(c.clave, 'reps', Math.trunc(Number(e.target.value)) || 0)} style={{ width: '3.5rem' }} className={`${CAMPO} text-center`} />
            </div>
          ))}
          {semana.olimpicos.total != null && categorias.some((c) => c.clave === 'olimpicos') && (
            <div className="flex items-center justify-between gap-2 border-t border-borde pt-2">
              <label htmlFor="comp-total" className="text-sm">Tope semanal de repeticiones (arranque y envión)</label>
              <input id="comp-total" inputMode="numeric" value={semana.olimpicos.total || ''} onChange={(e) => cambiar('olimpicos', 'total', Math.trunc(Number(e.target.value)) || 0)} style={{ width: '4.5rem' }} className={`${CAMPO} text-center`} />
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-borde pt-2">
            <label htmlFor="comp-acc" className="text-sm">Accesorios (% de sus series)</label>
            <input id="comp-acc" inputMode="numeric" value={semana.accesorios_pct || ''} onChange={(e) => cambiarSemana({ accesorios_pct: Math.trunc(Number(e.target.value)) || 0 })} style={{ width: '4.5rem' }} className={`${CAMPO} text-center`} />
          </div>
          {errores.length === 0 && (
            <div className="border-t border-borde pt-2">
              <p className="text-sm font-semibold">Así queda la semana {W + 1}</p>
              <ul className="flex flex-col gap-1 text-sm">
                {filas.map((f) => {
                  const q = prescripcionFila(semana, f, plan, filas, f.frecuencia?.rol)
                  if (!q && f.progresion_tipo !== 'halterofilia') return null
                  const kg = q && q.marca != null ? Math.round(((q.marca * q.factor * q.pct) / 10000) * 2) / 2 : null
                  const texto = !q
                    ? (auxiliarFuera(f, semana, plan) ? 'no se hace' : `${seriesAccesorio(f.series, semana.accesorios_pct)} series, su propia carga`)
                    : q.omitido ? 'no se hace' : `${q.series} × ${q.reps} al ${q.pct} %${kg != null ? ` (≈ ${kg} kg)` : ''}`
                  return <li key={f.id} className="flex justify-between gap-3"><span className="min-w-0 text-suave">{f.exercises?.nombre}</span><span className="shrink-0">{texto}</span></li>
                })}
              </ul>
            </div>
          )}
          {errores.length > 0 && <p role="alert" className="text-sm text-alerta">{errores[0]}</p>}
          <button type="button" className={BOTON} disabled={!sucio || guardando || errores.length > 0} onClick={() => guardar(plan)}>{guardando ? 'Guardando…' : 'Guardar plan'}</button>
          {rutina.plan_competencia && <button type="button" className={`${BOTON_SEC} text-alerta`} disabled={guardando} onClick={() => window.confirm('¿Quitar el plan? Vuelve a mandar el bloque de 4 semanas.') && guardar(null)}>Quitar plan</button>}
        </>
      )}
    </div>
  )
}
