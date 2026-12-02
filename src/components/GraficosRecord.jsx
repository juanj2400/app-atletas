// =====================================================================
// GraficosRecord — las gráficas de UN ejercicio (el que se elige en el buscador de RecordsAtleta):
//   1) 1RM estimado según la fecha (línea y lista de las últimas fechas) — solo si el ejercicio
//      aplica a 1RM (con1RM); los aislados no la muestran.
//   2) Repeticiones máximas logradas con cada peso (barras).
//   3) Peso máximo por entrenamiento y 4) repeticiones con ese peso, a lo largo del tiempo
//      (props `evolucion`): responden "¿he mejorado en peso o en repeticiones?". Sirven también
//      para los aislados, que no tienen 1RM, y para el peso corporal (0 kg), donde se mide en reps.
// Recibe los datos ya preparados por props; no consulta nada.
// =====================================================================
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from 'recharts'
import { COLOR } from '../lib/coloresGrafico'
import { formatearFecha, formatearFechaCorta } from '../lib/fechas'
import {
  fechaCortaDeTimestamp, textoKg, resumirMejoraEjercicio, textoMejoraPeso, textoMejoraReps,
  resumirMejoraTiempo, textoMejoraTiempo,
} from '../lib/records'
import { textoTiempo } from '../lib/isometricos'
import LineaTemporal from './LineaTemporal'
import CajaGrafico from './CajaGrafico'
import { TICK, REJILLA, CAJA, CURSOR } from '../lib/estiloGrafico'


// Caja que aparece al tocar un punto de la línea
function TooltipProgreso({ active, payload }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div style={CAJA}>
      <p style={{ fontWeight: 600 }}>{formatearFecha(p.fecha)}</p>
      <p>1RM estimado: {textoKg(p.e1rm)} kg</p>
      <p style={{ color: COLOR.texto }}>Mejor serie: {textoKg(p.peso)} kg × {p.reps}</p>
    </div>
  )
}

// Caja que aparece al tocar una barra
function TooltipBarras({ active, payload }) {
  if (!active || !payload?.length) return null
  const b = payload[0].payload
  return (
    <div style={CAJA}>
      <p style={{ fontWeight: 600 }}>
        {b.tiempo != null ? `${textoKg(b.peso)} kg → ${textoTiempo(b.tiempo)}` : `${textoKg(b.peso)} kg → ${b.reps} ${b.reps === 1 ? 'repetición' : 'repeticiones'}`}
      </p>
      <p style={{ color: COLOR.texto }}>
        {b.rpe != null && `RPE ${b.rpe} · `}{fechaCortaDeTimestamp(b.fecha)}
      </p>
    </div>
  )
}

export default function GraficosRecord({ progreso, marcas, con1RM = true, evolucion = [], esIso = false }) {
  // Las marcas llegan del peso mayor al menor; en el gráfico se leen de menor a mayor.
  const barras = [...marcas]
    .sort((a, b) => Number(a.peso_kg) - Number(b.peso_kg))
    .map((m) => ({ peso: Number(m.peso_kg), reps: m.reps_max, tiempo: esIso ? m.tiempo_seg : null, rpe: m.rpe, fecha: m.fecha_mejor }))
  const record = progreso.length ? Math.max(...progreso.map((p) => p.e1rm)) : null
  const mejora = esIso ? resumirMejoraTiempo(evolucion) : resumirMejoraEjercicio(evolucion)
  const conPeso = evolucion.some((p) => p.peso > 0)

  return (
    <div className="flex flex-col gap-4">
      {con1RM && (
      <div>
        <p className="mb-1 text-sm font-semibold">1RM estimado según la fecha</p>
        {progreso.length < 2 ? (
          <p className="text-sm text-suave">
            Registra al menos 2 entrenamientos de este ejercicio para ver su evolución.
          </p>
        ) : (
          <>
            <CajaGrafico etiqueta="Gráfico de la evolución del 1RM estimado" altura={200}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progreso} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid {...REJILLA} />
                  <XAxis dataKey="fecha" tickFormatter={formatearFechaCorta} tick={TICK} stroke={COLOR.rejilla} />
                  {/* El eje NO empieza en 0: si no, una mejora de 5 kg se vería como una línea plana. */}
                  <YAxis
                    width={40} tick={TICK} stroke={COLOR.rejilla}
                    domain={[(min) => Math.floor(min - 2), (max) => Math.ceil(max + 2)]}
                  />
                  <Tooltip cursor={CURSOR} content={<TooltipProgreso />} />
                  <ReferenceLine y={record} stroke={COLOR.alerta} strokeDasharray="4 4" />
                  <Line dataKey="e1rm" type="monotone" stroke={COLOR.linea} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </CajaGrafico>
            <p className="text-xs text-suave">La línea punteada marca el mejor 1RM estimado.</p>
            <ul className="mt-2 flex flex-col gap-1">
              {[...progreso].reverse().slice(0, 8).map((p) => (
                <li key={p.fecha} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="capitalize">{formatearFecha(p.fecha)}</span>
                  <span>
                    <span className="font-semibold">{textoKg(p.e1rm)} kg</span>
                    <span className="text-suave"> · {textoKg(p.peso)} × {p.reps}</span>
                  </span>
                </li>
              ))}
            </ul>
            {progreso.length > 8 && <p className="text-xs text-suave">Se listan las 8 fechas más recientes.</p>}
          </>
        )}
      </div>
      )}

      <div>
        <p className="mb-1 text-sm font-semibold">¿He mejorado con el tiempo?</p>
        {!mejora ? (
          <p className="text-sm text-suave">
            Registra este ejercicio en al menos 2 entrenamientos distintos para ver si subes el peso o {esIso ? 'el tiempo' : 'las repeticiones'}.
          </p>
        ) : (
          <>
            <ul className="mb-2 flex flex-col gap-1 text-sm">
              {[textoMejoraPeso(mejora), esIso ? textoMejoraTiempo(mejora) : textoMejoraReps(mejora)].filter(Boolean).map((t) => <li key={t}>{t}</li>)}
            </ul>
            {conPeso && (
              <>
                <p className="text-xs text-suave">Peso máximo de cada entrenamiento</p>
                <LineaTemporal datos={evolucion} clave="peso" nombre="Peso máximo" unidad=" kg" margenY={2.5} extra={(p) => (esIso ? `${textoTiempo(p.tiempo)} con ese peso` : `${p.reps} ${p.reps === 1 ? 'repetición' : 'repeticiones'} con ese peso`)} />
              </>
            )}
            <p className="mt-2 text-xs text-suave">
              {esIso ? (conPeso ? 'Tiempo con ese peso máximo' : 'Tiempo de la mejor serie') : (conPeso ? 'Repeticiones con ese peso máximo' : 'Repeticiones de la mejor serie')}
            </p>
            <LineaTemporal
              datos={evolucion} clave={esIso ? 'tiempo' : 'reps'} nombre={esIso ? 'Tiempo' : 'Repeticiones'} unidad={esIso ? ' s' : ''}
              entero margenY={esIso ? 5 : 1} color={COLOR.kcal} extra={conPeso ? (p) => `con ${textoKg(p.peso)} kg` : null}
            />
            {conPeso && (
              <p className="text-xs text-suave">Si subes el peso, es normal que las repeticiones bajen un poco: lo importante es que una de las dos mejore.</p>
            )}
          </>
        )}
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold">{esIso ? 'Mejor tiempo con cada peso' : 'Repeticiones máximas con cada peso'}</p>
        {barras.length === 0 ? (
          <p className="text-sm text-suave">Aún no hay series con peso en este ejercicio.</p>
        ) : (
          <CajaGrafico etiqueta={esIso ? 'Gráfico del mejor tiempo por peso' : 'Gráfico de repeticiones máximas por peso'} altura={200}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barras} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...REJILLA} />
                <XAxis dataKey="peso" tickFormatter={(v) => `${textoKg(v)} kg`} tick={TICK} stroke={COLOR.rejilla} />
                <YAxis width={32} allowDecimals={false} tick={TICK} stroke={COLOR.rejilla} />
                <Tooltip content={<TooltipBarras />} cursor={{ fill: COLOR.rejilla, opacity: 0.4 }} />
                <Bar dataKey={esIso ? 'tiempo' : 'reps'} fill={COLOR.kcal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CajaGrafico>
        )}
      </div>
    </div>
  )
}
