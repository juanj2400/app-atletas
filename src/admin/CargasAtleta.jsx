// =====================================================================
// CargasAtleta — gestión de CARGAS de UN atleta (zona del entrenador).
// Muestra, por ejercicio de su rutina activa, la progresión, el incremento de peso, el
// peso inicial, lo que hizo la última vez y la próxima meta, y permite ajustarlos.
//
// Rutina híbrida: halterofilia y musculación se gestionan POR SEPARADO (un selector muestra
// una disciplina a la vez); así no se mezclan en una sola lista. Sin modo híbrido todo es
// musculación y se ve una sola lista.
//
// Los ajustes se guardan con la función set_progresion (la misma del editor de rutinas).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { aNumero } from '../lib/numeros'
import { BLOQUES, cargasPorDisciplina } from '../lib/bloques'
import { calcularUltimaVez, inicioDeHoyISO, textoSerie, textoPrescripcion } from '../lib/rutinas'
import {
  SISTEMAS_PROGRESION, textoMeta, formatearKg,
} from '../lib/progresion'
import { formatearFechaCorta, inicioSemanaISO } from '../lib/fechas'
import { metaDelDia } from '../lib/descarga'
import { cargarDatosMotores } from '../lib/cargarMotores'
import { alertasEntrenador } from '../lib/motores/alertas'
import { semanaDeBloque } from '../lib/motores/metaMotor'
import { etiquetaImplemento, textoSaltoSugerido } from '../lib/implementos'
import { CAMPO, BOTON, BOTON_SEC, TARJETA } from '../lib/estilos'
import { SISTEMAS_PROGRESION_ISOMETRICO, esFilaIsometrica } from '../lib/isometricos'
import RotarAccesorios from './RotarAccesorios'

const NOMBRE_SISTEMA = { triple: 'Series → reps → peso', ninguna: 'Sin progresión', carga: 'Peso al completar el tiempo', hipertrofia: 'Motor hipertrofia', fuerza: 'Motor fuerza', halterofilia: 'Motor halterofilia' }
// Activa la calibración para este atleta y ejercicio (vale en todos sus días).
function InterruptorCalibracion({ atletaId, fila }) {
  const [activa, setActiva] = useState(Boolean(fila.calibrar))
  const [error, setError] = useState('')
  async function cambiar(valor) {
    const clave = { user_id: atletaId, exercise_id: fila.exercise_id }
    const tabla = supabase.from('calibracion_ejercicios')
    const res = await (valor ? tabla.upsert(clave) : tabla.delete().match(clave))
    if (res.error) return setError('No se pudo guardar. ¿Aplicaste la migración 68?')
    setError('')
    setActiva(valor)
  }
  return (
    <div className="mt-2">
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={activa} onChange={(e) => cambiar(e.target.checked)} />
        Calibrar antes de la primera serie (solo principales){error && <span className="text-alerta">{error}</span>}
      </label>
      {fila.calibracionFalla && (
        <p role="alert" className="text-xs text-alerta">
          No se pudo leer si la calibración está activa (¿falta aplicar la migración 68?). El interruptor puede no reflejar lo guardado y el atleta entrenaría sin calibrar.
        </p>
      )}
    </div>
  )
}

const claseToggle = (activo) =>
  `min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`

// ---------------------------------------------------------------------
// Un ejercicio: datos de carga + formulario para ajustarlos
// ---------------------------------------------------------------------
function FilaCarga({ atletaId, fila, rutinaId, ultimaVez, onGuardado }) {
  const [abierto, setAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [f, setF] = useState({
    tipo: fila.progresion_tipo ?? 'ninguna',
    incremento: String(Number(fila.incremento_kg) || 2.5).replace('.', ','),
    pesoInicial: fila.peso_inicial_kg == null ? '' : String(Number(fila.peso_inicial_kg)).replace('.', ','),
  })
  const cambiar = (campo, valor) => { setF((a) => ({ ...a, [campo]: valor })); setError('') }

  const tipoActual = fila.progresion_tipo ?? 'ninguna'
  const meta = metaDelDia(fila, ultimaVez, null)
  const alertas = meta?.estado ? alertasEntrenador([meta.estado]) : []
  const textoMetaActual = meta ? textoMeta(meta) : null

  async function guardar() {
    const incremento = aNumero(f.incremento)
    const pesoInicial = aNumero(f.pesoInicial)
    if (incremento === null || Number.isNaN(incremento) || incremento <= 0 || incremento > 20) {
      return setError('El incremento debe ser un número mayor que 0 y de máximo 20 kg.')
    }
    if (Number.isNaN(pesoInicial) || (pesoInicial !== null && (pesoInicial < 0 || pesoInicial > 1000))) {
      return setError('El peso inicial debe estar entre 0 y 1.000 kg.')
    }
    // Estas dos comprobaciones evitan un viaje a la base de datos; la función las repite igual.
    if (['hipertrofia', 'triple'].includes(f.tipo) && (fila.reps_min == null || fila.reps_max == null || fila.reps_max <= fila.reps_min)) {
      return setError('Para el motor de hipertrofia, define reps mínimas y máximas distintas en el editor de la rutina.')
    }

    setGuardando(true)
    const { error: errorBD } = await supabase.rpc('set_progresion', {
      p_routine_exercise_id: fila.id,
      p_tipo: f.tipo,
      p_escalera: f.tipo === 'triple' ? (fila.escalera ?? null) : null,
      p_incremento_kg: incremento,
      p_peso_inicial_kg: f.tipo === 'ninguna' ? null : pesoInicial,
    })
    setGuardando(false)
    if (errorBD) {
      // Los mensajes de la función ya vienen en español (P0001 o 42501).
      const redactado = errorBD.code === 'P0001' || errorBD.code === '42501'
      return setError(redactado ? errorBD.message : 'No se pudo guardar el ajuste. Inténtalo de nuevo.')
    }
    setAbierto(false)
    onGuardado(`Ajuste guardado: ${fila.exercises.nombre}.`)
  }

  return (
    <li className="rounded-xl border border-borde bg-hundido p-3">
      {/* Fila compacta: nombre, próxima meta y alertas. El detalle se abre al tocarla. */}
      <details>
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
        <span>
          <span className="block font-semibold">{fila.exercises.nombre}</span>
          <span className="block text-sm text-suave">{textoMetaActual ? textoMetaActual.titulo : textoPrescripcion(fila, meta, { resumen: true })}</span>
          {alertas.map((a) => <span key={a.tipo} className="block text-sm font-semibold text-alerta">Alerta: {a.texto}</span>)}
        </span>
        <span className="shrink-0 text-sm font-semibold text-enlace">Detalle</span>
      </summary>
      <p className="mt-2 text-sm text-suave">{textoPrescripcion(fila, meta, { resumen: true })} · {NOMBRE_SISTEMA[tipoActual]}</p>

      {(fila.progresion_tipo === 'fuerza' || fila.progresion_tipo === 'halterofilia') && <InterruptorCalibracion atletaId={atletaId} fila={fila} />}

      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-suave">Incremento</dt>
        <dd>
          {tipoActual === 'ninguna' ? '—' : `${formatearKg(Number(fila.incremento_kg) || 2.5)} kg`}
          {tipoActual !== 'ninguna' && fila.exercises.implemento && (
            <span className="text-xs text-suave"> ({etiquetaImplemento(fila.exercises.implemento)})</span>
          )}
        </dd>
        <dt className="text-suave">Peso inicial</dt>
        <dd>{fila.peso_inicial_kg == null ? '—' : `${formatearKg(Number(fila.peso_inicial_kg))} kg`}</dd>
        <dt className="text-suave">Última vez</dt>
        <dd>
          {ultimaVez
            ? `${formatearFechaCorta(ultimaVez.fecha)}: ${ultimaVez.series.map(textoSerie).join(' · ')}`
            : 'Sin registros'}
        </dd>
        <dt className="text-suave">Próxima meta</dt>
        <dd>{textoMetaActual ? textoMetaActual.titulo : tipoActual === 'ninguna' ? 'Sin progresión' : 'Sin datos para calcularla'}</dd>
      </dl>
      {textoMetaActual && <p className="mt-1 text-xs text-suave">{textoMetaActual.nota}</p>}

      {!abierto ? (
        <button type="button" onClick={() => setAbierto(true)} className={`${BOTON_SEC} mt-3`}>
          Ajustar progresión y pesos
        </button>
      ) : (
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-borde p-3">
          <label htmlFor={`cg-t-${fila.id}`} className="text-xs text-suave">Progresión</label>
          <select id={`cg-t-${fila.id}`} value={f.tipo} onChange={(e) => cambiar('tipo', e.target.value)} className={CAMPO}>
            {/* Un isométrico solo admite progresión por peso o ninguna (lo impone también la base de datos). */}
            {(esFilaIsometrica(fila) ? SISTEMAS_PROGRESION_ISOMETRICO : SISTEMAS_PROGRESION)
              .map((s) => <option key={s.valor} value={s.valor}>{s.texto}</option>)}
          </select>

          <label htmlFor={`cg-i-${fila.id}`} className="text-xs text-suave">Incremento de peso al llegar al tope (kg)</label>
          {textoSaltoSugerido(fila.exercises.implemento) && (
            <p className="text-xs text-suave">{textoSaltoSugerido(fila.exercises.implemento)}. Puedes escribir otro valor.</p>
          )}
          <input id={`cg-i-${fila.id}`} inputMode="decimal" value={f.incremento} disabled={f.tipo === 'ninguna'}
            onChange={(e) => cambiar('incremento', e.target.value)} className={`${CAMPO} disabled:opacity-50`} />

          <label htmlFor={`cg-p-${fila.id}`} className="text-xs text-suave">Peso inicial de este atleta (kg, opcional)</label>
          <input id={`cg-p-${fila.id}`} inputMode="decimal" value={f.pesoInicial} disabled={f.tipo === 'ninguna'}
            onChange={(e) => cambiar('pesoInicial', e.target.value)} className={`${CAMPO} disabled:opacity-50`} />

          {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setAbierto(false); setError('') }} className={BOTON_SEC}>Cancelar</button>
            <button type="button" onClick={guardar} disabled={guardando} className={BOTON}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      )}
      </details>
    </li>
  )
}

// ---------------------------------------------------------------------
// Sección principal
// ---------------------------------------------------------------------
export default function CargasAtleta({ atletaId }) {
  const [rutina, setRutina] = useState(null)
  const [ultimas, setUltimas] = useState({})
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [version, setVersion] = useState(0)
  const [disciplina, setDisciplina] = useState('halterofilia')
  const [rotando, setRotando] = useState(false)
  const [diaSel, setDiaSel] = useState(null)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const res = await supabase
        .from('routines')
        .select(`
          id, nombre, modo_hibrido, bloque_inicio, plan_competencia, usa_opciones, opcion_a_nombre, opcion_b_nombre,
          routine_days (
            id, orden, nombre,
            routine_exercises (
              id, orden, bloque, opcion, exercise_id, series, reps_min, reps_max, rpe_objetivo, descanso_seg,
              progresion_tipo, escalera, motor_desde, fuerza_esquema, fuerza_semana_inicial, incremento_kg, peso_inicial_kg, porcentaje_rm, rm_referencia_kg, peso_sugerido_kg, tiempo_seg, pausa_estiramiento,
              exercises ( nombre, implemento, grupo_muscular, tipo_ejercicio, es_isometrico, basico_de, variante_de_id )
            )
          )
        `)
        .eq('user_id', atletaId)
        .eq('estado', 'activa')
        .maybeSingle()
      if (cancelado) return
      if (res.error) { setError('No se pudieron cargar las cargas del atleta.'); setCargando(false); return }
      if (!res.data) { setRutina(null); setUltimas({}); setError(''); setCargando(false); return }

      const ids = [...new Set(res.data.routine_days.flatMap((d) => d.routine_exercises.map((e) => e.exercise_id)))]
      let logs = []
      if (ids.length > 0) {
        // Últimas series de cada ejercicio por separado (migración 21): un ejercicio sin
        // entrenar por semanas no desaparece aunque haya muchas series de los demás.
        const r = await supabase.rpc('ultimas_series_por_ejercicio', { p_user_id: atletaId, p_exercise_ids: ids })
        if (cancelado) return
        if (r.error) { setError('No se pudieron cargar las cargas del atleta.'); setCargando(false); return }
        logs = r.data
      }
      const errorMotores = await cargarDatosMotores(atletaId, res.data.routine_days.flatMap((d) => d.routine_exercises), inicioDeHoyISO(), res.data.bloque_inicio, res.data.id, res.data.plan_competencia)
      if (cancelado) return
      if (errorMotores) { setError('No se pudieron cargar las cargas del atleta.'); setCargando(false); return }
      setRutina(res.data)
      setUltimas(calcularUltimaVez(logs, inicioSemanaISO()))
      // Si no es híbrida solo hay una lista (musculación)
      if (!res.data.modo_hibrido) setDisciplina('musculacion')
      setError('')
      setCargando(false)
    }
    cargar()
    return () => { cancelado = true }
  }, [atletaId, version])

  if (cargando) return <p className="text-suave">Cargando cargas...</p>
  if (error) return <p role="alert" className="text-alerta">{error}</p>

  const titulo = <h3 className="text-lg font-bold">Cargas y progresión</h3>
  if (!rutina) {
    return (
      <section className="flex flex-col gap-3">
        {titulo}
        <p className={`${TARJETA} text-suave`}>Este atleta no tiene una rutina activa: no hay cargas que gestionar.</p>
      </section>
    )
  }

  // Bloque nuevo: fuerza y halterofilia vuelven a la semana 1 con las marcas logradas hasta ahora
  async function empezarBloque() {
    if (!window.confirm('¿Empezar un bloque nuevo esta semana? Fuerza y halterofilia vuelven a la semana 1 y recalculan su marca con lo logrado antes.')) return
    const r = await supabase.from('routines').update({ bloque_inicio: inicioSemanaISO() }).eq('id', rutina.id).select('id')
    if (r.error || r.data.length === 0) return setMensaje('No se pudo empezar el bloque. Inténtalo de nuevo.')
    setMensaje('Bloque nuevo desde esta semana.')
    setRotando(true) // propone cambiar accesorios; nada se cambia sin confirmar
    setVersion((v) => v + 1)
  }

  const porDisciplina = cargasPorDisciplina(rutina)
  const total = (d) => porDisciplina[d].reduce((n, g) => n + g.filas.length, 0)
  const hibrido = Boolean(rutina.modo_hibrido)
  const mostrar = hibrido ? disciplina : 'musculacion'
  const grupos = porDisciplina[mostrar]

  return (
    <section className="flex flex-col gap-3">
      {titulo}
      <p className="text-sm text-suave">
        Rutina activa: {rutina.nombre}.{' '}
        {hibrido
          ? 'Es una rutina híbrida: revisa y ajusta cada disciplina por separado.'
          : 'No es híbrida: todos los ejercicios son de musculación.'}
      </p>

      {hibrido && (
        <div className="flex gap-2" role="group" aria-label="Disciplina">
          {BLOQUES.map((b) => (
            <button key={b.valor} type="button" aria-pressed={disciplina === b.valor}
              onClick={() => { setDisciplina(b.valor); setMensaje('') }} className={claseToggle(disciplina === b.valor)}>
              {b.titulo} ({total(b.valor)})
            </button>
          ))}
        </div>
      )}

      <div className={`${TARJETA} flex flex-col gap-2`}>
        <p className="text-sm">
          {rutina.bloque_inicio
            ? `Bloque de 4 semanas: vas en la semana ${semanaDeBloque(rutina.bloque_inicio)} (empezó el ${formatearFechaCorta(rutina.bloque_inicio)}). La semana 4 es de descarga en fuerza.`
            : 'Esta rutina aún no tiene bloque de 4 semanas.'}
        </p>
        <button type="button" onClick={empezarBloque} disabled={rutina.bloque_inicio === inicioSemanaISO()} className={BOTON_SEC}>
          Empezar bloque nuevo esta semana
        </button>
        <button type="button" onClick={() => setRotando((v) => !v)} aria-expanded={rotando} className={BOTON_SEC}>
          Rotar accesorios
        </button>
      </div>

      {rotando && (
        <RotarAccesorios
          key={rutina.id}
          atletaId={atletaId}
          rutina={rutina}
          onCambiado={(texto) => { setMensaje(texto); setVersion((v) => v + 1) }}
          onCerrar={() => setRotando(false)}
        />
      )}

      {mensaje && <p role="status" className="rounded-xl border border-borde bg-superficie p-3 text-enlace">{mensaje}</p>}

      {grupos.length === 0 && (
        <p className={`${TARJETA} text-suave`}>
          {hibrido ? `La rutina no tiene ejercicios de ${mostrar === 'halterofilia' ? 'halterofilia' : 'musculación'}.` : 'La rutina no tiene ejercicios.'}
        </p>
      )}

      {grupos.length > 1 && (
        <div role="group" aria-label="Día de la rutina" className="flex gap-2 overflow-x-auto">
          {grupos.map((g) => {
            const activo = g.diaId === (grupos.find((x) => x.diaId === diaSel) ?? grupos[0]).diaId
            return (
              <button key={g.diaId} type="button" aria-pressed={activo} onClick={() => setDiaSel(g.diaId)}
                className={`min-h-11 shrink-0 rounded-xl border px-3 text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`}>
                {g.dia}
              </button>
            )
          })}
        </div>
      )}

      {grupos.filter((g) => g === (grupos.find((x) => x.diaId === diaSel) ?? grupos[0])).map((g) => (
        <div key={g.diaId} className="flex flex-col gap-2">
          <h4 className={`border-l-4 pl-3 font-semibold ${mostrar === 'halterofilia' ? 'border-primario' : 'border-enlace'}`}>{g.dia}</h4>
          <ul className="flex flex-col gap-3">
            {g.filas.map((fila) => (
              <FilaCarga
                atletaId={atletaId}
                key={fila.id}
                fila={fila}
                rutinaId={rutina.id}
                ultimaVez={ultimas[fila.exercise_id]}
                onGuardado={(texto) => { setMensaje(texto); setVersion((v) => v + 1) }}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
