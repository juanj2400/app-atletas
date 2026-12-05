// =====================================================================
// GraficoEvolucion — peso (línea) y calorías (barras) a lo largo del tiempo.
//
// ¿Por qué Recharts? Dibuja gráficos con COMPONENTES de React (<Line>, <Bar>),
// así que se programa igual que el resto de la app: declaras qué quieres ver y
// la librería lo dibuja. Alternativas: Chart.js (más imperativo, pide manipular
// un <canvas>) o D3 (muy potente pero de bajo nivel y curva de aprendizaje alta).
//
// Es un componente REUTILIZABLE: recibe las mediciones por props y no sabe si
// lo ve el admin o el atleta. Qué datos le llegan lo decide Supabase (RLS).
// =====================================================================
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { formatearFecha, formatearFechaCorta } from '../lib/fechas'
import { COLOR } from '../lib/coloresGrafico'
import { kcalObjetivoEnFecha } from '../lib/nutricion'
import { TICK, REJILLA, CAJA_RECHARTS, CURSOR } from '../lib/estiloGrafico'
import CajaGrafico from './CajaGrafico'
import { LeyendaAutor, PuntoAtleta, PuntoPeso, tieneCorregidos } from './PuntoPeso'
import { autorDePeso, filasDePeso } from '../lib/pesoCombinado'


export default function GraficoEvolucion({ mediciones, planes = [] }) {
  // 1) Preparar los datos: una fila por fecha, de antigua a reciente (izquierda = pasado).
  //    `mediciones` es la salida de combinarPesos; no se modifica.
  const datos = filasDePeso(mediciones)
    // Objetivo de calorías que regía ese día (null si no había plan)
    .map((d) => ({ ...d, objetivo: kcalObjetivoEnFecha(planes, d.fecha) }))

  const hayPeso = datos.some((d) => d.peso !== null)
  const hayKcal = datos.some((d) => d.kcal !== null)
  const hayObjetivo = datos.some((d) => d.objetivo !== null)
  const usaKcal = hayKcal || hayObjetivo // el eje de calorías también sirve para la línea de objetivo

  // Con menos de 2 puntos no hay "evolución" que mostrar.
  if (datos.length < 2) {
    return (
      <div className="rounded-2xl border border-borde bg-superficie p-4">
        <h4 className="text-base font-bold">Evolución</h4>
        <p className="mt-1 text-sm text-suave">
          Se necesitan al menos 2 mediciones para dibujar la evolución.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-borde bg-superficie p-4">
      <h4 className="text-base font-bold">Evolución</h4>
      <p className="mb-3 text-sm text-suave">Peso (línea) y calorías (barras) por fecha.{hayObjetivo && ' La línea punteada es el objetivo de calorías.'}</p>

      {/* ResponsiveContainer ocupa el ANCHO del padre y se adapta al celular.
          Necesita una altura fija. */}
      <CajaGrafico etiqueta="Gráfico de evolución del peso y las calorías" altura={260}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={datos} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid {...REJILLA} />
            <XAxis dataKey="fecha" tickFormatter={formatearFechaCorta} tick={TICK} stroke={COLOR.rejilla} />

            {/* DOS ejes verticales porque kg y kcal tienen escalas muy distintas
                (80 frente a 2.600). Cada serie se asocia a su eje con yAxisId. */}
            {hayPeso && (
              <YAxis
                yAxisId="peso" width={38} tick={TICK} stroke={COLOR.rejilla}
                // El eje del peso NO empieza en 0 (si no, la línea se vería plana).
                domain={[(min) => Math.floor(min - 1), (max) => Math.ceil(max + 1)]}
              />
            )}
            {usaKcal && (
              <YAxis
                yAxisId="kcal" orientation="right" width={46} tick={TICK} stroke={COLOR.rejilla}
                tickFormatter={(v) => v.toLocaleString('es-CO')}
              />
            )}

            <Tooltip
              contentStyle={CAJA_RECHARTS}
              cursor={CURSOR}
              labelStyle={{ color: COLOR.titulo }}
              labelFormatter={formatearFecha}
              formatter={(v, nombre, item) => {
                const d = item.payload
                if (item.dataKey === 'peso') return [v, `Peso (kg) · ${autorDePeso(d.origen, d.corregido)}`]
                if (item.dataKey === 'pesoAtleta') return [v, `Peso (kg) · ${autorDePeso('checkin', d.atletaCorregido)}`]
                return [v, nombre]
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />

            {hayKcal && (
              <Bar yAxisId="kcal" dataKey="kcal" name="Calorías" fill={COLOR.kcal} fillOpacity={0.6} radius={[4, 4, 0, 0]} />
            )}
            {hayPeso && (
              // connectNulls: si un día solo se midieron calorías (peso = null),
              // la línea del peso une los puntos vecinos en vez de cortarse.
              <Line
                yAxisId="peso" dataKey="peso" name="Peso (kg)" type="monotone"
                stroke={COLOR.peso} strokeWidth={2} dot={<PuntoPeso />} connectNulls
              />
            )}
            {hayPeso && (
              <Line yAxisId="peso" dataKey="pesoAtleta" name="Peso (kg) · Atleta" stroke={COLOR.peso} strokeWidth={0} dot={<PuntoAtleta />} legendType="none" />
            )}
            {hayObjetivo && (
              // stepAfter: el objetivo cambia de golpe en la fecha en que el entrenador define un plan nuevo.
              <Line
                yAxisId="kcal" dataKey="objetivo" name="Objetivo (kcal)" type="stepAfter"
                stroke={COLOR.alerta} strokeWidth={2} strokeDasharray="5 4" dot={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </CajaGrafico>
      {hayPeso && <LeyendaAutor hayCorregidos={tieneCorregidos(datos)} />}
    </div>
  )
}
