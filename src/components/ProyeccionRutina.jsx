// Curvas de series, repeticiones e intensidad semana a semana (solo lectura).
// IMPORTA Recharts: cargar siempre con React.lazy.
import { useMemo, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { COLOR } from '../lib/coloresGrafico'
import { TICK, REJILLA, CAJA, CURSOR } from '../lib/estiloGrafico'
import CajaGrafico from './CajaGrafico'
import { HORIZONTES, proyectarRutina } from '../lib/proyeccion'
import { TARJETA, BOTON_SEC, BOTON } from '../lib/estilos'

// dias: [{ ejercicios }]. grupos: catálogo de músculos. musculos: exercise_muscles.
export default function ProyeccionRutina({ dias, musculos, grupos, titulo = 'Proyección semana a semana' }) {
  const [horizonte, setHorizonte] = useState(8)
  const datos = useMemo(() => proyectarRutina({ dias, semanas: horizonte, musculos, grupos }), [dias, horizonte, musculos, grupos])
  const hayIntensidad = datos.some((s) => s.intensidad != null)
  const cobertura = datos[0]?.cobertura ?? 0
  const nombre = (c) => grupos.find((g) => g.codigo === c)?.nombre ?? c
  const cambios = Object.keys(datos[0]?.musculo ?? {})
    .map((c) => ({ c, ini: datos[0].musculo[c], fin: datos.at(-1).musculo[c] }))
    .filter((m) => m.ini !== m.fin).slice(0, 6)
  const caja = (unidad) => ({ active, payload }) => active && payload?.length ? (
    <div style={CAJA}><p style={{ fontWeight: 600 }}>Semana {payload[0].payload.semana}</p>{payload.map((p) => <p key={p.dataKey}>{p.name}: {p.value}{unidad(p.dataKey)}</p>)}</div>
  ) : null
  return (
    <section className={`${TARJETA} flex flex-col gap-3`} aria-label={titulo}>
      <h2 className="font-bold">{titulo}</h2>
      <div role="group" aria-label="Semanas a proyectar" className="flex gap-2">
        {HORIZONTES.map((n) => <button key={n} type="button" aria-pressed={horizonte === n} onClick={() => setHorizonte(n)} className={horizonte === n ? BOTON : BOTON_SEC}>{n} semanas</button>)}
      </div>
      <CajaGrafico etiqueta="Series y repeticiones totales por semana" altura={170}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid {...REJILLA} />
            <XAxis dataKey="semana" tick={TICK} stroke={COLOR.rejilla} />
            <YAxis width={36} tick={TICK} stroke={COLOR.rejilla} />
            <Tooltip cursor={CURSOR} content={caja(() => '')} />
            <Bar dataKey="series" name="Series" fill="var(--color-enlace)" radius={[3, 3, 0, 0]} />
            <Line dataKey="reps" name="Repeticiones" stroke="var(--color-texto)" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </CajaGrafico>
      {hayIntensidad && (
        <>
          <CajaGrafico etiqueta="Intensidad media por semana" altura={130}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...REJILLA} />
                <XAxis dataKey="semana" tick={TICK} stroke={COLOR.rejilla} />
                <YAxis width={36} tick={TICK} stroke={COLOR.rejilla} domain={[(min) => Math.min(50, Math.floor(min / 10) * 10), (max) => Math.max(100, Math.ceil(max / 10) * 10)]} unit="%" />
                <Tooltip cursor={CURSOR} content={caja(() => ' %')} />
                <Line dataKey="intensidad" name="Intensidad" stroke="var(--color-enlace)" strokeWidth={2} dot connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </CajaGrafico>
          <p className="text-xs text-suave">Intensidad: % del 1RM de los ejercicios con porcentaje ({cobertura} % de las repeticiones de la semana 1).</p>
        </>
      )}
      {cambios.length > 0 && (
        <div>
          <p className="text-sm font-semibold">Series por músculo: semana 1 → semana {horizonte}</p>
          <ul className="grid grid-cols-2 gap-x-4 text-sm">{cambios.map((m) => <li key={m.c} className="flex justify-between gap-2"><span className="text-suave">{nombre(m.c)}</span><span>{m.ini} → {m.fin}</span></li>)}</ul>
        </div>
      )}
      <p className="text-xs text-suave">Escenario «cumple todo lo programado». En fuerza y halterofilia el plan fija la carga; en el resto es una simulación, no un resultado real. No incluye semanas de descarga manual.</p>
    </section>
  )
}
