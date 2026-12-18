// =====================================================================
// RecordsAtleta — récords personales de UN atleta, con gráficas.
// Lo usan las DOS zonas (el atleta ve los suyos; el entrenador, los de cada atleta).
//
// Qué se ve:
//   1) Ranking visual: 1RM estimado de los ejercicios con mayor marca (barras). Solo entran
//      los que estiman 1RM (no los aislados ni los marcados sin 1RM). Cada variante («con pausa
//      en máximo estiramiento») es un récord aparte: nunca se mezcla con la normal.
//   2) Un buscador de ejercicio (cuadro de búsqueda + lista con la marca de cada uno). Las
//      gráficas NO se dibujan hasta elegir uno; al elegirlo se ve su tarjeta (mejor serie y 1RM;
//      en los aislados, el mayor peso sin 1RM) con:
//        - gráfica de la evolución del 1RM estimado por fecha (no en los aislados),
//        - ¿he mejorado?: peso máximo y repeticiones por entrenamiento (todos los ejercicios),
//        - gráfica de repeticiones máximas con cada peso,
//        - "última vez" y la lista de marcas por peso.
//
// De dónde salen los datos (la base de datos resume, la app muestra):
//   - v_athlete_prs            1 fila por ejercicio (mejor serie; 1RM estimado solo si aplica_1rm).
//   - v_best_reps_by_weight    1 fila por ejercicio y PESO (mejores repeticiones).
//   - routine_logs             solo al elegir un ejercicio: hasta 500 series recientes del ejercicio ELEGIDO.
//   - Migración 61: las vistas ya incluyen las marcas que anota el entrenador (`es_manual`, «Anotado por tu entrenador») y
//     excluyen las series que él quitó de los récords (`routine_logs.excluir_de_records`). Aquí los detalles hacen lo mismo.
//   - Isométricos (migración 46): la marca es el TIEMPO (mayor peso y, con él, mayor tiempo). Se calcula aquí
//     desde routine_logs.tiempo_seg porque las vistas los resumen como «× 1 repetición».
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { calcularUltimaVez, textoSerie } from '../lib/rutinas'
import {
  calcularProgreso1RM, calcularEvolucionPesoReps, esRecordReciente, fechaCortaDeTimestamp, filtrarEjercicios, textoKg,
  mejorMarcaTiempo, mejoresTiemposPorPeso, calcularEvolucionTiempo, textoMarcaTiempo,
} from '../lib/records'
import { textoTiempo } from '../lib/isometricos'
import { comoSerieDeMarcaManual } from '../lib/recordsManuales'
import { formatearFechaCorta } from '../lib/fechas'
import { claveVariante, nombreConVariante } from '../lib/variantes'
import { BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'
import GraficosRecordLazy from './GraficosRecordLazy'

// ---------------------------------------------------------------------
// Ranking de 1RM (barras hechas con CSS: no necesitan cargar Recharts)
// ---------------------------------------------------------------------
function RankingRecords({ records }) {
  const top = records.filter((r) => r.aplica_1rm && r.e1rm_kg !== null).sort((a, b) => Number(b.e1rm_kg) - Number(a.e1rm_kg)).slice(0, 8)
  if (top.length === 0) return null // sin ejercicios con 1RM (por ejemplo, solo aislados): no hay ranking
  const maximo = Math.max(...top.map((r) => Number(r.e1rm_kg)), 1)
  return (
    <section className={`${TARJETA} flex flex-col gap-3`}>
      <div>
        <h3 className="font-semibold">1RM estimado por ejercicio</h3>
        <p className="text-sm text-suave">
          {records.filter((r) => r.aplica_1rm).length > top.length ? `Los ${top.length} más altos. ` : ''}Es una referencia (fórmula de Epley): pierde
          fiabilidad con más de unas 10 repeticiones.
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {top.map((r) => (
          <li key={r.clave}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm">{r.ejercicio}</span>
              <span className="text-sm font-bold">{textoKg(r.e1rm_kg)} kg</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-borde" role="img" aria-label={`${r.ejercicio}: ${textoKg(r.e1rm_kg)} kg`}>
              <div className="h-2 rounded-full bg-primario" style={{ width: `${(Number(r.e1rm_kg) / maximo) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------------
// Detalle de un ejercicio (se carga SOLO cuando se despliega)
// ---------------------------------------------------------------------
function DetalleEjercicio({ userId, exerciseId, conPausa, aplica1RM, esIso }) {
  const [marcas, setMarcas] = useState([])
  const [progreso, setProgreso] = useState([])
  const [evolucion, setEvolucion] = useState([]) // peso máximo y reps (o tiempo, en isométricos) por entrenamiento
  const [ultimaVez, setUltimaVez] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    Promise.all([
      supabase.from('v_best_reps_by_weight')
        .select('peso_kg, reps_max, rpe, fecha_mejor, series_totales, es_manual')
        .eq('user_id', userId).eq('exercise_id', exerciseId).eq('con_pausa', conPausa) // solo esta variante
        .order('peso_kg', { ascending: false }),
      supabase.from('routine_logs')
        .select('exercise_id, numero_serie, repeticiones, tiempo_seg, peso_kg, rpe, realizado_en')
        .eq('user_id', userId).eq('exercise_id', exerciseId).eq('con_pausa', conPausa) // solo esta variante
        .eq('excluir_de_records', false) // las series que el entrenador quitó de los récords no cuentan
        .order('realizado_en', { ascending: false })
        .limit(500), // tope de seguridad: Supabase entrega máximo 1.000 filas
      // Marcas anotadas por el entrenador (no hay para isométricos ni para la variante con pausa).
      esIso || conPausa
        ? Promise.resolve({ data: [], error: null })
        : supabase.from('athlete_manual_records')
          .select('id, exercise_id, peso_kg, repeticiones, fecha')
          .eq('user_id', userId).eq('exercise_id', exerciseId).order('fecha', { ascending: false }).limit(100),
    ]).then(([m, l, man]) => {
      if (cancelado) return
      if (m.error || l.error || man.error) setError('No se pudieron cargar los datos del ejercicio.')
      else {
        // Para las gráficas, las marcas manuales cuentan como un punto más; «Última vez» solo usa series reales.
        const conManuales = [...l.data, ...man.data.map(comoSerieDeMarcaManual)]
        setMarcas(esIso ? mejoresTiemposPorPeso(l.data) : m.data)
        setProgreso(aplica1RM ? calcularProgreso1RM(conManuales) : []) // los aislados no tienen 1RM
        setEvolucion(esIso ? calcularEvolucionTiempo(l.data) : calcularEvolucionPesoReps(conManuales))
        setUltimaVez(calcularUltimaVez(l.data)[exerciseId] ?? null)
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [userId, exerciseId, conPausa, aplica1RM, esIso])

  if (cargando) return <p className="mt-3 text-sm text-suave">Cargando...</p>
  if (error) return <p role="alert" className="mt-3 text-sm text-alerta">{error}</p>

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-xl border border-borde bg-hundido p-3">
      <GraficosRecordLazy progreso={progreso} marcas={marcas} con1RM={aplica1RM} evolucion={evolucion} esIso={esIso} />

      {ultimaVez && (
        <p className="text-sm">
          <span className="text-suave">Última vez ({formatearFechaCorta(ultimaVez.fecha)}): </span>
          {ultimaVez.series.map(textoSerie).join(' · ')}
        </p>
      )}

      {marcas.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">{esIso ? 'Mejor tiempo con cada peso' : 'Mejores repeticiones con cada peso'}</p>
          <ul className="flex flex-col gap-2">
            {marcas.map((m, i) => (
              <li key={m.peso_kg} className="flex items-start justify-between gap-3 rounded-lg border border-borde bg-superficie px-3 py-2">
                <div>
                  <p className="font-semibold">
                    {esIso
                      ? `${m.peso_kg > 0 ? `${textoKg(m.peso_kg)} kg` : 'Peso corporal'} → ${textoTiempo(m.tiempo_seg)}`
                      : `${textoKg(m.peso_kg)} kg → ${m.reps_max} ${m.reps_max === 1 ? 'repetición' : 'repeticiones'}`}
                  </p>
                  <p className="text-xs text-suave">
                    {fechaCortaDeTimestamp(m.fecha_mejor)} · {m.series_totales} {m.series_totales === 1 ? 'serie' : 'series'} con este peso
                    {m.es_manual && ' · anotado por tu entrenador'}
                  </p>
                </div>
                {i === 0 && <span className="whitespace-nowrap text-xs text-enlace">Mayor peso</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Buscador de ejercicio: cuadro de búsqueda + lista de coincidencias (cada fila muestra su marca)
// ---------------------------------------------------------------------
function textoMarca(r) {
  if (r.esIso && r.marcaTiempo) return textoMarcaTiempo(r.marcaTiempo.tiempo, r.marcaTiempo.peso)
  return r.aplica_1rm ? `1RM ${textoKg(r.e1rm_kg)} kg` : `${textoKg(r.peso_kg)} kg × ${r.repeticiones}`
}

function BuscadorEjercicio({ records, onElegir }) {
  const [texto, setTexto] = useState('')
  const coincidencias = filtrarEjercicios(records, texto)
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="buscar-ejercicio" className="text-sm font-semibold">Elige un ejercicio</label>
      <input
        id="buscar-ejercicio"
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Buscar por nombre"
        autoComplete="off"
        className={CAMPO}
      />
      {coincidencias.length === 0 ? (
        <p role="status" className="text-sm text-suave">Ningún ejercicio coincide con tu búsqueda.</p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
          {coincidencias.map((r) => (
            <li key={r.clave}>
              <button
                type="button"
                onClick={() => onElegir(r.clave)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-borde bg-hundido px-3 py-2 text-left"
              >
                <span>
                  <span className="block font-semibold">{r.ejercicio}</span>
                  <span className="block text-xs text-suave">{r.grupo_muscular || 'Sin grupo'}</span>
                </span>
                <span className="whitespace-nowrap text-sm text-suave">{textoMarca(r)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Récords: ranking + buscador; las gráficas solo se piden del ejercicio elegido
// ---------------------------------------------------------------------
// dosColumnas: el ranking a la izquierda y el detalle a la derecha desde 1280 px (para anchos grandes, como Mis datos del atleta);
// sin esa prop (ficha del entrenador, donde el contenido es más angosto) se reparte así solo desde 1536 px.
export default function RecordsAtleta({ userId, dosColumnas = false }) {
  const [records, setRecords] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [elegido, setElegido] = useState(null) // id del ejercicio elegido (null = ninguno)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      try {
        const prs = await supabase
          .from('v_athlete_prs')
          .select('exercise_id, ejercicio, grupo_muscular, peso_kg, repeticiones, rpe, e1rm_kg, fecha_pr, aplica_1rm, con_pausa, es_manual')
          .eq('user_id', userId)
          .order('ejercicio')
        if (prs.error) throw prs.error
        // Isométricos: su marca es el tiempo, no «× 1 repetición». Solo se consultan si hay alguno.
        const marcas = new Map()
        const ids = [...new Set(prs.data.map((x) => x.exercise_id))]
        if (ids.length > 0) {
          const ex = await supabase.from('exercises').select('id').in('id', ids).eq('es_isometrico', true)
          if (ex.error) throw ex.error
          const isoIds = ex.data.map((e) => e.id)
          if (isoIds.length > 0) {
            const lg = await supabase.from('routine_logs')
              .select('exercise_id, peso_kg, tiempo_seg, realizado_en')
              .eq('user_id', userId).in('exercise_id', isoIds).not('tiempo_seg', 'is', null).eq('excluir_de_records', false)
              .order('realizado_en', { ascending: false }).limit(1000)
            if (lg.error) throw lg.error
            for (const id of isoIds) marcas.set(id, mejorMarcaTiempo(lg.data.filter((l) => l.exercise_id === id)))
          }
        }
        if (cancelado) return
        // Cada variante (normal / con pausa) es un récord aparte: se identifica por ejercicio + variante
        // y el nombre mostrado ya lleva la variante, así el buscador y el ranking no las confunden.
        const lista = prs.data.map((x) => ({
          ...x,
          clave: claveVariante(x.exercise_id, x.con_pausa),
          ejercicio: nombreConVariante(x.ejercicio, x.con_pausa),
          esIso: marcas.has(x.exercise_id),
          marcaTiempo: marcas.get(x.exercise_id) ?? null,
        }))
        setRecords(lista)
        setElegido(lista.length === 1 ? lista[0].clave : null) // con un solo récord no hay qué buscar
      } catch {
        if (!cancelado) setError('No se pudieron cargar los récords.')
      }
      if (!cancelado) setCargando(false)
    }
    cargar()
    return () => { cancelado = true }
  }, [userId])

  if (cargando) return <p className="text-suave">Cargando récords...</p>
  if (error) return <p role="alert" className="text-alerta">{error}</p>
  if (records.length === 0) {
    return <p className={`${TARJETA} text-suave`}>Aún no hay series registradas, así que todavía no hay récords.</p>
  }

  const r = records.find((x) => x.clave === elegido) ?? null

  const hayRanking = records.some((x) => x.aplica_1rm && x.e1rm_kg !== null)
  const reparto = !hayRanking ? '' : dosColumnas
    ? 'xl:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:items-start'
    : '2xl:grid 2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] 2xl:items-start'

  return (
    <div className={`flex flex-col gap-4 ${reparto}`}>
      <RankingRecords records={records} />

      {!r && (
        <section className={TARJETA}>
          <BuscadorEjercicio records={records} onElegir={setElegido} />
        </section>
      )}

      {r && (
        <section className={TARJETA}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold">{r.ejercicio}</p>
              <p className="text-sm text-suave">{r.grupo_muscular || 'Sin grupo'}</p>
            </div>
            {esRecordReciente(r.fecha_pr) && (
              <span className="rounded-full border border-borde px-2 py-1 text-xs text-enlace">Nuevo</span>
            )}
          </div>

          {r.esIso && r.marcaTiempo ? (
            // Isométrico: la marca es el tiempo (con el mayor peso usado)
            <>
              <p className="mt-2 text-2xl font-bold">
                {textoMarcaTiempo(r.marcaTiempo.tiempo, r.marcaTiempo.peso)} <span className="text-sm font-normal text-suave">mejor marca</span>
              </p>
              <p className="text-sm text-suave">
                Isométrico, sin 1RM estimado · {fechaCortaDeTimestamp(r.marcaTiempo.fecha)}
              </p>
            </>
          ) : r.aplica_1rm ? (
            <>
              <p className="mt-2 text-2xl font-bold">
                {textoKg(r.e1rm_kg)} kg <span className="text-sm font-normal text-suave">1RM estimado</span>
              </p>
              <p className="text-sm text-suave">
                Mejor serie: {textoSerie(r)} · {fechaCortaDeTimestamp(r.fecha_pr)}
              </p>
            </>
          ) : (
            // Aislado o accesorio sin 1RM: solo se destaca el mayor peso movido
            <>
              <p className="mt-2 text-2xl font-bold">
                {textoKg(r.peso_kg)} kg × {r.repeticiones} <span className="text-sm font-normal text-suave">mayor peso</span>
              </p>
              <p className="text-sm text-suave">
                Sin 1RM estimado (aislado o accesorio) · {fechaCortaDeTimestamp(r.fecha_pr)}
              </p>
            </>
          )}

          {r.es_manual && !r.esIso && (
            <p className="mt-1 text-xs text-enlace">Esta marca la anotó tu entrenador.</p>
          )}

          {records.length > 1 && (
            <button type="button" onClick={() => setElegido(null)} className={`${BOTON_SEC} mt-3`}>
              Cambiar de ejercicio
            </button>
          )}
          {/* key: al cambiar de ejercicio el detalle se vuelve a crear y pide sus propios datos */}
          <DetalleEjercicio key={r.clave} userId={userId} exerciseId={r.exercise_id} conPausa={r.con_pausa} aplica1RM={r.aplica_1rm} esIso={r.esIso} />
        </section>
      )}
    </div>
  )
}
