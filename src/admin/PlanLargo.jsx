// =====================================================================
// PlanLargo — «Duración y curvas»: el entrenador elige objetivo, inicio y duración (semanas, mesociclos o fecha
// final), `generarPlanLargo` (lib/planLargo.js) arma el plan semana a semana y aquí se edita a gusto.
// No guarda nada: avisa al asistente con `onCambio(plan | null)` y se aplica al pulsar «Crear rutina»
// (RPC aplicar_plan_largo, migración 74: mesociclos del atleta + descargas programadas).
// =====================================================================
import { useState } from 'react'
import { BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'
import { fechaLocalISO, formatearFechaCorta, inicioSemanaISO } from '../lib/fechas'
import { OBJETIVOS_PLAN, SEMANAS_MESO, SEMANAS_MESO_POR_DEFECTO, generarPlanLargo, inicioDeSemana, validarPlanLargo } from '../lib/planLargo'

const TIPOS = [
  { valor: 'semanas', etiqueta: 'Semanas' },
  { valor: 'mesociclos', etiqueta: 'Mesociclos' },
  { valor: 'fecha', etiqueta: 'Fecha final' },
]
const claseToggle = (activo) => `min-h-11 rounded-xl border px-3 text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`

export default function PlanLargo({ objetivoInicial, plan, onCambio }) {
  const [objetivo, setObjetivo] = useState(objetivoInicial)
  const [inicio, setInicio] = useState(inicioSemanaISO())
  const [tipo, setTipo] = useState('mesociclos')
  const [valor, setValor] = useState('3')
  const [porMeso, setPorMeso] = useState(SEMANAS_MESO_POR_DEFECTO)
  const [error, setError] = useState('')

  function generar() {
    const r = generarPlanLargo({ objetivo, inicio, duracion: { tipo, valor }, semanasPorMeso: porMeso })
    if (r.error) { setError(r.error); return }
    setError('')
    onCambio(r.plan)
  }
  const cambiarSemana = (i, campo, v) => onCambio({ ...plan, semanas: plan.semanas.map((s, k) => (k === i ? { ...s, [campo]: v } : s)) })
  const cambiarMeso = (i, nombre) => onCambio({ ...plan, mesociclos: plan.mesociclos.map((m, k) => (k === i ? { ...m, nombre } : m)) })
  const errores = plan ? validarPlanLargo(plan) : []
  const mesoDe = (n) => plan.mesociclos.findIndex((m) => n >= m.desde && n <= m.hasta)
  const hayIntensidad = plan?.semanas.some((s) => s.intensidad_pct !== null && s.intensidad_pct !== '')

  return (
    <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Duración y curvas">
      <div>
        <h2 className="font-bold">Duración y curvas (opcional)</h2>
        <p className="text-sm text-suave">Arma el plan semana a semana: mesociclos, sobrecarga y descargas. Al crear la rutina se crean los mesociclos del atleta y se programan sus descargas; las cargas siguen saliendo de los motores de progresión.</p>
      </div>
      <p className="text-sm text-suave">Objetivo del plan</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Objetivo del plan">
        {OBJETIVOS_PLAN.map((o) => <button key={o.valor} type="button" aria-pressed={objetivo === o.valor} onClick={() => setObjetivo(o.valor)} className={claseToggle(objetivo === o.valor)}>{o.etiqueta}</button>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="plan-inicio" className="text-xs text-suave">Empieza (se toma el lunes de esa semana)</label>
          <input id="plan-inicio" type="date" value={inicio} min={fechaLocalISO()} onChange={(e) => setInicio(e.target.value)} className={CAMPO} />
        </div>
        <div>
          <label htmlFor="plan-meso" className="text-xs text-suave">Semanas por mesociclo</label>
          <select id="plan-meso" value={porMeso} onChange={(e) => setPorMeso(Number(e.target.value))} className={CAMPO}>
            {SEMANAS_MESO.map((n) => <option key={n} value={n}>{n} semanas</option>)}
          </select>
        </div>
      </div>
      <p className="text-sm text-suave">Duración</p>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tipo de duración">
        {TIPOS.map((t) => <button key={t.valor} type="button" aria-pressed={tipo === t.valor} onClick={() => { setTipo(t.valor); setValor(t.valor === 'fecha' ? '' : '8') }} className={claseToggle(tipo === t.valor)}>{t.etiqueta}</button>)}
      </div>
      <div>
        <label htmlFor="plan-valor" className="text-xs text-suave">{tipo === 'fecha' ? 'Fecha final (competencia u objetivo): el plan termina en pico y competencia' : tipo === 'mesociclos' ? 'Cantidad de mesociclos' : 'Cantidad de semanas (máx. 52)'}</label>
        {tipo === 'fecha'
          ? <input id="plan-valor" type="date" value={valor} min={fechaLocalISO()} onChange={(e) => setValor(e.target.value)} className={CAMPO} />
          : <input id="plan-valor" inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value)} className={CAMPO} />}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={generar} className={BOTON_SEC}>{plan ? 'Volver a generar el plan' : 'Generar plan'}</button>
        {plan && <button type="button" onClick={() => { onCambio(null); setError('') }} className={BOTON_SEC}>Quitar el plan</button>}
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}

      {plan && (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm">
            {plan.semanas.length} semanas · {formatearFechaCorta(plan.inicio)} a {formatearFechaCorta(plan.fin)} · {plan.mesociclos.length} mesociclo{plan.mesociclos.length > 1 ? 's' : ''} · {plan.semanas.filter((s) => s.descarga).length} descarga(s) programada(s)
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {plan.mesociclos.map((m, i) => (
              <li key={i} className="flex items-center gap-2">
                <label htmlFor={`pl-m${i}`} className="w-28 shrink-0 text-xs text-suave">Semanas {m.desde}–{m.hasta}</label>
                <input id={`pl-m${i}`} value={m.nombre} maxLength={80} onChange={(e) => cambiarMeso(i, e.target.value)} className={CAMPO} />
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-suave">
                  <th className="p-1">Sem.</th><th className="p-1">Fase</th><th className="p-1">Volumen %</th>
                  <th className="p-1">{hayIntensidad ? 'Intensidad % (ref.)' : 'Intensidad %'}</th><th className="p-1">Descarga</th><th className="p-1">Nota</th>
                </tr>
              </thead>
              <tbody>
                {plan.semanas.map((s, i) => (
                  <tr key={i} className={`border-t border-borde ${mesoDe(i + 1) % 2 ? 'bg-hundido' : ''}`}>
                    <td className="p-1 whitespace-nowrap"><span className="font-semibold">{i + 1}</span> <span className="text-xs text-suave">{formatearFechaCorta(inicioDeSemana(plan, i + 1))}</span></td>
                    <td className="p-1"><input aria-label={`Fase de la semana ${i + 1}`} value={s.fase} maxLength={40} onChange={(e) => cambiarSemana(i, 'fase', e.target.value)} className={CAMPO} /></td>
                    <td className="p-1"><input aria-label={`Volumen de la semana ${i + 1}`} inputMode="decimal" value={s.volumen_pct} onChange={(e) => cambiarSemana(i, 'volumen_pct', e.target.value)} className={CAMPO} /></td>
                    <td className="p-1"><input aria-label={`Intensidad de la semana ${i + 1}`} inputMode="decimal" value={s.intensidad_pct ?? ''} placeholder="—" onChange={(e) => cambiarSemana(i, 'intensidad_pct', e.target.value)} className={CAMPO} /></td>
                    <td className="p-1 text-center"><input type="checkbox" aria-label={`Descarga en la semana ${i + 1}`} checked={s.descarga} onChange={(e) => cambiarSemana(i, 'descarga', e.target.checked)} className="size-5" /></td>
                    <td className="p-1"><input aria-label={`Nota de la semana ${i + 1}`} value={s.nota ?? ''} maxLength={200} onChange={(e) => cambiarSemana(i, 'nota', e.target.value)} className={CAMPO} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-suave">Volumen = % de las series semanales de la rutina. Intensidad = % de referencia del TM/RM (solo fuerza y halterofilia). Los números son una guía de partida (criterio propio): cámbialos. Marcar «Descarga» programa esa semana con las reglas de descarga de siempre (menos series y carga).</p>
          {errores.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-alerta">{errores.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </div>
      )}
    </section>
  )
}
