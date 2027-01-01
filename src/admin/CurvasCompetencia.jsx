// Gráficas de intensidad y repeticiones de un plan de competencia (datos de `proyectarPlan`).
// IMPORTA Recharts: cargar siempre con React.lazy.
import { ResponsiveContainer, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import CajaGrafico from '../components/CajaGrafico'
import { COLOR } from '../lib/coloresGrafico'
import { TICK, REJILLA, CAJA, CURSOR } from '../lib/estiloGrafico'

const GRAFICAS = [
  { sufijo: 'pct', titulo: 'Intensidad por semana (% del 1RM)', unidad: ' %', dominio: [(min) => Math.floor(min / 10) * 10, (max) => Math.ceil(max / 10) * 10] },
  { sufijo: 'reps', titulo: 'Repeticiones por semana', unidad: '', dominio: [0, 'auto'] },
]

export default function CurvasCompetencia({ datos, categorias }) {
  return (
    <>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{categorias.map((c) => <span key={c.clave}><span style={{ background: c.color }} className="mr-1 inline-block h-2 w-2 rounded-sm" />{c.etiqueta}</span>)}</div>
      {GRAFICAS.map((g) => (
        <div key={g.sufijo} className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{g.titulo}</p>
          <CajaGrafico etiqueta={g.titulo} altura={160}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={datos} margin={{ top: 14, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...REJILLA} /><XAxis dataKey="semana" tick={TICK} stroke={COLOR.rejilla} />
                <YAxis width={46} tick={TICK} stroke={COLOR.rejilla} unit={g.unidad} domain={g.dominio} />
                <Tooltip cursor={CURSOR} contentStyle={CAJA} labelFormatter={(n) => `Semana ${n} · ${datos[n - 1]?.fase ?? ''}`} />
                {categorias.map((c) => <Line key={c.clave} dataKey={`${c.clave}_${g.sufijo}`} name={c.etiqueta} unit={g.unidad} stroke={c.color} strokeWidth={2} dot connectNulls />)}
              </ComposedChart>
            </ResponsiveContainer>
          </CajaGrafico>
        </div>
      ))}
    </>
  )
}
