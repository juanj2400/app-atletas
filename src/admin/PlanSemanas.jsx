// Plan manual por semanas (fuerza y halterofilia) con curvas «guardado» frente a «modificado».
// IMPORTA Recharts: cargar siempre con React.lazy (ver EditorRutina).
import { useMemo, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { supabase } from '../lib/supabase'
import CajaGrafico from '../components/CajaGrafico'
import { COLOR } from '../lib/coloresGrafico'
import { TICK, REJILLA, CAJA, CURSOR } from '../lib/estiloGrafico'
import { BOTON, BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'
import { planDeFila, SEMANAS_PLAN } from '../lib/motores/fuerza'
import { prepararDias, proyectarFila, proyectarRutina } from '../lib/proyeccion'
import { opcionDe } from '../lib/opcionesRutina'

const FASES = ['Acumulación', 'Intensificación', 'Descarga', 'Pico']
const META_VACIA = { fases: [null, null, null, null], objetivo: { reps: [null, null, null, null], intensidad: [null, null, null, null] } }
const EDITABLES = ['fuerza', 'halterofilia']
const ZONAS = [{ n: '<70', max: 30 }, { n: '70–80', max: 24 }, { n: '80–90', max: 20 }, { n: '90+', max: 10 }]
const zona = (p) => (p < 70 ? 0 : p < 80 ? 1 : p < 90 ? 2 : 3)
const COLOR_ZONA = ['#B5D4F4', '#85B7EB', '#378ADD', '#185FA5']
// Reparto de un conjunto de filas en la semana w: repeticiones por zona, intensidad media e INOL (reps / (100 − %)).
function resumen(filas, w) {
  const z = [0, 0, 0, 0]
  let nl = 0, suma = 0, conPct = 0, inol = 0
  for (const f of filas) {
    const p = proyectarFila(f, w), rep = p.series * p.reps
    nl += rep
    if (p.pct != null && rep > 0) { z[zona(p.pct)] += rep; suma += p.pct * rep; conPct += rep; inol += rep / (100 - Math.min(p.pct, 99)) }
  }
  return { nl, z, conPct, inol: Math.round(inol * 10) / 10, media: conPct ? Math.round(suma / conPct) : null }
}
const limitar = (v, a, b) => Math.max(a, Math.min(b, v))
// El plan se guarda en posiciones del ciclo; en fuerza el motor le aplica la semana inicial. `posicion` traduce la
// semana que se ve en pantalla (0–3) a la posición guardada, para no aplicar el desfase dos veces.
const posicion = (f, w) => {
  const inicial = Number(f.fuerza_semana_inicial)
  return (w + (f.progresion_tipo === 'fuerza' && inicial >= 1 && inicial <= 4 ? inicial - 1 : 0)) % SEMANAS_PLAN
}
const planInicial = (f) => {
  const guardado = planDeFila(f)
  if (guardado) return guardado
  const plan = Array.from({ length: SEMANAS_PLAN })
  for (let w = 0; w < SEMANAS_PLAN; w++) {
    const p = proyectarFila(f, w)
    plan[posicion(f, w)] = { pct: p.pct ?? 70, series: p.series || 3, reps: p.reps || 1, descarga: Boolean(p.descarga) }
  }
  return plan
}

// Con `onLocal` (generador, la rutina aún no existe) no se llama a la base: el plan queda en la propuesta y viaja
// dentro de crear_rutina_guiada. Con `aplicar` (editor) se guarda con set_plan_semanas.
export default function PlanSemanas({ rutina, aplicar, onLocal = null }) {
  // Con el papel de cada día (pesado/ligero) para que curvas y valores iniciales salgan como los ve el atleta.
  const dias = useMemo(() => prepararDias(rutina.routine_days, 'routine_exercises'), [rutina])
  const filas = dias.flatMap((d) => d.routine_exercises).filter((f) => EDITABLES.includes(f.progresion_tipo))
  const [edits, setEdits] = useState({}) // idFila -> plan editado (solo las filas tocadas)
  const [W, setW] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const guardada = filas.map((f) => f.escalera?.meta).find(Boolean) ?? META_VACIA
  const [meta, setMeta] = useState(guardada)
  const [metaSucia, setMetaSucia] = useState(false)
  const cambiarMeta = (fn) => { setMeta((m) => fn(m)); setMetaSucia(true) }
  const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v))
  const planDe = (f) => edits[f.id] ?? planInicial(f)
  const sucias = Object.keys(edits)
  const hayCambios = sucias.length > 0 || metaSucia

  const versiones = (conEdicion) => dias.map((d) => ({
    ejercicios: d.routine_exercises.map((f) => (conEdicion && edits[f.id] ? { ...f, escalera: { plan: edits[f.id] } } : f)),
  }))
  const antes = useMemo(() => proyectarRutina({ dias: versiones(false), semanas: SEMANAS_PLAN, musculos: [], grupos: [] }), [rutina])
  const despues = useMemo(() => proyectarRutina({ dias: versiones(true), semanas: SEMANAS_PLAN, musculos: [], grupos: [] }), [rutina, edits])
  const datos = despues.map((s, i) => ({ semana: s.semana, reps: s.reps, repsAntes: antes[i].reps, intensidad: s.intensidad, intensidadAntes: antes[i].intensidad, objReps: meta.objetivo.reps[i], objInt: meta.objetivo.intensidad[i] }))

  function cambiar(f, w, campo, valor) {
    const plan = planDe(f).map((p, i) => (i === posicion(f, w) ? { ...p, [campo]: valor } : p))
    setEdits((e) => ({ ...e, [f.id]: plan }))
  }
  function marcarDescarga(valor) {
    setEdits((e) => Object.fromEntries(filas.map((f) => [f.id, planDe(f).map((p, i) => (i === posicion(f, W) ? { ...p, descarga: valor } : p))])
      .concat(Object.entries(e).filter(([id]) => !filas.some((f) => f.id === id)))))
  }

  // Avisos de la semana elegida (guías, no bloquean)
  const avisos = []
  filas.forEach((f) => {
    const plan = planDe(f)
    const ant = W > 0 ? plan[posicion(f, W - 1)] : null, act = plan[posicion(f, W)]
    const nombre = f.exercises?.nombre ?? 'Ejercicio'
    if (W > 0 && !act.descarga && !ant.descarga && Math.abs(act.pct - ant.pct) > 10) avisos.push(`${nombre}: ${act.pct > ant.pct ? 'sube' : 'baja'} ${Math.abs(act.pct - ant.pct)} puntos frente a la semana anterior`)
    const z = zona(act.pct), nl = act.series * act.reps
    if (nl > ZONAS[z].max) avisos.push(`${nombre}: ${nl} repeticiones superan las ${ZONAS[z].max} sugeridas en la zona ${ZONAS[z].n} %`)
  })
  const marcada = filas.length > 0 && filas.every((f) => planDe(f)[posicion(f, W)].descarga)
  if (marcada) {
    const otras = despues.filter((_, i) => !filas.every((f) => planDe(f)[posicion(f, i)].descarga))
    const media = otras.length ? otras.reduce((a, s) => a + s.reps, 0) / otras.length : 0
    if (media && despues[W].reps > media * 0.6) avisos.push('La descarga no baja las repeticiones al 60 % o menos del promedio de las otras semanas')
  }

  async function guardar() {
    setGuardando(true)
    if (onLocal) {
      // Meta sin plan se perdería al crear: en la propuesta, un cambio de fases u objetivo fija el plan actual de cada ejercicio.
      const planes = Object.fromEntries(filas.filter((f) => edits[f.id] || metaSucia).map((f) => [f.id, planDe(f)]))
      onLocal({ planes, meta: metaSucia ? meta : null })
      setEdits({}); setMetaSucia(false); setGuardando(false)
      return
    }
    const aGuardar = filas.filter((f) => edits[f.id] || metaSucia)
    const res = await Promise.all(aGuardar.map((f) => supabase.rpc('set_plan_semanas', { p_routine_exercise_id: f.id, p_plan: edits[f.id] ?? null, p_meta: metaSucia ? meta : null })))
    const fallo = res.find((r) => r.error)
    const ok = await aplicar(Promise.resolve(fallo ?? { error: null }), 'Plan por semanas guardado.')
    if (ok) { setEdits({}); setMetaSucia(false) }
    setGuardando(false)
  }

  const tip = ({ active, payload }) => active && payload?.length ? (
    <div style={CAJA}><p style={{ fontWeight: 600 }}>Semana {payload[0].payload.semana}</p>{payload.map((p) => <p key={p.dataKey}>{p.name}: {p.value ?? '—'}</p>)}</div>
  ) : null
  const k = despues[W]
  const todasEditadas = dias.flatMap((d) => d.routine_exercises).filter((f) => opcionDe(f) === 'A').map((f) => (edits[f.id] ? { ...f, escalera: { plan: edits[f.id] } } : f))
  const semana = resumen(todasEditadas, W)
  const semanaAntes = resumen(dias.flatMap((d) => d.routine_exercises).filter((f) => opcionDe(f) === 'A'), W)

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Semana del plan" className="grid grid-cols-4 gap-2">
        {despues.map((s, i) => (
          <button key={i} type="button" aria-pressed={W === i} onClick={() => setW(i)} className={W === i ? BOTON : BOTON_SEC}>
            <span className="block">S{s.semana}</span>
            <span className="block truncate text-xs font-normal opacity-80">{meta.fases[i] ?? (filas.length > 0 && filas.every((f) => planDe(f)[posicion(f, i)].descarga) ? 'Descarga' : '—')}</span>
          </button>
        ))}
      </div>

      <CajaGrafico etiqueta="Repeticiones totales por semana: guardado y modificado" altura={150}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid {...REJILLA} /><XAxis dataKey="semana" tick={TICK} stroke={COLOR.rejilla} /><YAxis width={36} tick={TICK} stroke={COLOR.rejilla} />
            <Tooltip cursor={CURSOR} content={tip} />
            <Bar dataKey="reps" name="Modificado" fill="var(--color-enlace)" radius={[3, 3, 0, 0]} />
            <Line dataKey="repsAntes" name="Guardado" stroke="var(--color-texto)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} />
            <Line dataKey="objReps" name="Objetivo" stroke="#f47230" strokeDasharray="2 3" strokeWidth={2} dot connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </CajaGrafico>
      <CajaGrafico etiqueta="Intensidad media por semana: guardado y modificado" altura={130}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid {...REJILLA} /><XAxis dataKey="semana" tick={TICK} stroke={COLOR.rejilla} /><YAxis width={46} tick={TICK} stroke={COLOR.rejilla} domain={[(min) => Math.min(50, Math.floor(min / 10) * 10), (max) => Math.max(100, Math.ceil(max / 10) * 10)]} unit="%" />
            <Tooltip cursor={CURSOR} content={tip} />
            <Line dataKey="intensidadAntes" name="Guardado" stroke="var(--color-texto)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} connectNulls />
 <Line dataKey="objInt" name="Objetivo" stroke="#f47230" strokeDasharray="2 3" strokeWidth={2} dot connectNulls />
            <Line dataKey="intensidad" name="Modificado" stroke="var(--color-enlace)" strokeWidth={2} dot connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </CajaGrafico>

      <div className="grid grid-cols-3 gap-2 text-sm">
        <div className={TARJETA}><p className="text-suave">Repeticiones S{W + 1}</p><p className="text-xl font-bold">{k.reps}</p><p className="text-suave">Guardado: {antes[W].reps}</p>{meta.objetivo.reps[W] != null && <p className={Math.abs(k.reps - meta.objetivo.reps[W]) <= meta.objetivo.reps[W] * 0.1 ? 'text-exito' : 'text-alerta'}>Objetivo {meta.objetivo.reps[W]} ({k.reps - meta.objetivo.reps[W] > 0 ? '+' : ''}{k.reps - meta.objetivo.reps[W]})</p>}</div>
        <div className={TARJETA}><p className="text-suave">Intensidad media</p><p className="text-xl font-bold">{k.intensidad ?? '—'}{k.intensidad != null && ' %'}</p><p className="text-suave">Guardado: {antes[W].intensidad ?? '—'}</p>{meta.objetivo.intensidad[W] != null && k.intensidad != null && <p className={Math.abs(k.intensidad - meta.objetivo.intensidad[W]) <= 3 ? 'text-exito' : 'text-alerta'}>Objetivo {meta.objetivo.intensidad[W]} % ({k.intensidad - meta.objetivo.intensidad[W] > 0 ? '+' : ''}{k.intensidad - meta.objetivo.intensidad[W]})</p>}</div>
        <div className={TARJETA}><p className="text-suave">INOL</p><p className="text-xl font-bold">{semana.inol}</p><p className="text-suave">Guardado: {semanaAntes.inol}</p></div>
      </div>

      {avisos.length > 0 ? (
        <ul className="flex flex-col gap-1">{avisos.slice(0, 4).map((a) => <li key={a} role="status" className="rounded-xl bg-alerta/10 px-3 py-2 text-sm text-alerta">{a}</li>)}</ul>
      ) : <p className="text-sm text-suave">Sin avisos en la semana {W + 1}.</p>}

      <div className={`${TARJETA} grid grid-cols-3 gap-2`}>
        <div>
          <label htmlFor="plan-fase" className="text-xs text-suave">Fase de la S{W + 1}</label>
          <select id="plan-fase" className={CAMPO} value={meta.fases[W] ?? ''} onChange={(e) => {
            const v = e.target.value || null
            cambiarMeta((m) => ({ ...m, fases: m.fases.map((x, i) => (i === W ? v : x)) }))
            if ((v === 'Descarga') !== marcada) marcarDescarga(v === 'Descarga')
          }}>
            <option value="">Sin fase</option>
            {FASES.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="plan-obj-reps" className="text-xs text-suave">Objetivo reps</label>
          <input id="plan-obj-reps" inputMode="numeric" className={CAMPO} value={meta.objetivo.reps[W] ?? ''} onChange={(e) => cambiarMeta((m) => ({ ...m, objetivo: { ...m.objetivo, reps: m.objetivo.reps.map((x, i) => (i === W ? num(e.target.value) : x)) } }))} />
        </div>
        <div>
          <label htmlFor="plan-obj-int" className="text-xs text-suave">Objetivo %</label>
          <input id="plan-obj-int" inputMode="numeric" className={CAMPO} value={meta.objetivo.intensidad[W] ?? ''} onChange={(e) => cambiarMeta((m) => ({ ...m, objetivo: { ...m.objetivo, intensidad: m.objetivo.intensidad.map((x, i) => (i === W ? num(e.target.value) : x)) } }))} />
        </div>
      </div>

      {dias.map((d, di) => {
        const edit = d.routine_exercises.filter((f) => EDITABLES.includes(f.progresion_tipo))
        if (!edit.length) return null
        return (
          <div key={d.id} className={`${TARJETA} flex flex-col gap-2`}>
            {(() => {
              const dia = resumen(d.routine_exercises.filter((f) => opcionDe(f) === 'A').map((f) => (edits[f.id] ? { ...f, escalera: { plan: edits[f.id] } } : f)), W)
              return (
                <>
                  <p className="flex items-baseline justify-between gap-2 font-semibold">
                    <span>{d.nombre || `Día ${di + 1}`}</span>
                    <span className="text-sm font-normal text-suave">{dia.nl} reps{dia.media != null ? ` · ${dia.media} %` : ''}</span>
                  </p>
                  {dia.conPct > 0 && (
                    <div role="img" aria-label={`Repeticiones por zona de intensidad: ${ZONAS.map((zz, i) => `${zz.n} % ${dia.z[i]}`).join(', ')}`}>
                      <div className="flex h-2 gap-0.5">{dia.z.map((v, i) => v > 0 && <span key={i} style={{ flex: v, background: COLOR_ZONA[i], borderRadius: 2 }} />)}</div>
                      <div className="mt-1 flex gap-3 text-xs text-suave">{ZONAS.map((zz, i) => <span key={zz.n}><span style={{ background: COLOR_ZONA[i] }} className="mr-1 inline-block h-2 w-2 rounded-sm" />{zz.n}</span>)}</div>
                    </div>
                  )}
                </>
              )
            })()}
            {edit.map((f) => {
              const p = planDe(f)[posicion(f, W)]
              const paso = (campo, v, a, b) => cambiar(f, W, campo, limitar(v, a, b))
              return (
                <div key={f.id} className="flex flex-wrap items-center justify-end gap-2 border-t border-borde pt-2">
                  <span className="w-full text-sm">{f.exercises?.nombre}{edits[f.id] && <span className="text-enlace"> · editado</span>}</span>
                  <button type="button" aria-label="Bajar porcentaje" className={BOTON_SEC} onClick={() => paso('pct', p.pct - 1, 1, 150)}>−</button>
                  <span className="min-w-12 text-center text-sm font-semibold">{p.pct} %</span>
                  <button type="button" aria-label="Subir porcentaje" className={BOTON_SEC} onClick={() => paso('pct', p.pct + 1, 1, 150)}>+</button>
                  <input aria-label="Series" inputMode="numeric" value={p.series} onChange={(e) => paso('series', Number(e.target.value) || 1, 1, 10)} style={{ width: '3.5rem' }} className={`${CAMPO} text-center`} />
                  <span className="text-suave">×</span>
                  <input aria-label="Repeticiones" inputMode="numeric" value={p.reps} onChange={(e) => paso('reps', Number(e.target.value) || 1, 1, 30)} style={{ width: '3.5rem' }} className={`${CAMPO} text-center`} />
                </div>
              )
            })}
          </div>
        )
      })}

      <p className="text-xs text-suave">Porcentajes sobre el 1RM. Cada día de fuerza con plan propio lleva su propio ciclo. Los ejercicios con otros sistemas de progresión no se editan aquí pero cuentan en las curvas.</p>
      <div className="flex gap-2">
        <button type="button" className={BOTON} disabled={!hayCambios || guardando} onClick={guardar}>{guardando ? 'Guardando…' : `${onLocal ? 'Aplicar a la propuesta' : 'Guardar plan'}${hayCambios ? ` (${sucias.length + (metaSucia ? 1 : 0)})` : ''}`}</button>
        <button type="button" className={BOTON_SEC} disabled={!hayCambios || guardando} onClick={() => { setEdits({}); setMeta(guardada); setMetaSucia(false) }}>Deshacer cambios</button>
      </div>
    </div>
  )
}
