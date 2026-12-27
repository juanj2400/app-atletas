// =====================================================================
// ConfigurarEjercicioNuevo — paso previo a agregar un ejercicio a un día: lo primero que se pregunta es el
// SISTEMA DE PROGRESIÓN (motor). Con esa respuesta la app rellena sola lo que falta (series, repeticiones,
// descanso, tiempo...) y solo pide lo que el sistema necesita de verdad:
//   hipertrofia / sin progresión: series y rango de repeticiones
//   fuerza:                       esquema del ciclo y semana inicial (las series y reps las pone el esquema)
//   halterofilia:                 % del RM (obligatorio), repeticiones fijas y series; RM opcional
//   isométrico:                   series y tiempo por serie
// No guarda nada: entrega la configuración a `onConfirmar(config)` y el editor crea la fila.
// Los valores de partida son criterio propio (lib/motores/valoresPorMotor.js) y se editan después en la tarjeta.
// =====================================================================
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { aNumero } from '../lib/numeros'
import { CAMPO, BOTON, BOTON_SEC, TARJETA } from '../lib/estilos'
import { GRUPOS_RANGOS_REPS, claveRango, claveRangoDe, etiquetaRango, rangoDeClave } from '../lib/rangosReps'
import { REPS_FIJAS_RAPIDAS, leerPorcentajeRm } from '../lib/porcentajeRm'
import { TIEMPOS_RAPIDOS, textoTiempo, validarTiempo } from '../lib/isometricos'
import { textoDescanso } from '../lib/rutinas'
import { motorSugerido } from '../lib/motores/metaMotor'
import { VALORES_POR_MOTOR, motoresDisponibles } from '../lib/motores/valoresPorMotor'
import { ESQUEMA_POR_DEFECTO, SEMANA_INICIAL_POR_DEFECTO, configFuerza, seriesMaxEsquema } from '../lib/motores/fuerza'
import { frecuenciaFuerzaPorFila } from '../lib/motores/frecuenciaFuerza'
import SelectorMotor from './SelectorMotor'
import ConfigFuerza from './ConfigFuerza'

const claseToggle = (activo) =>
  `min-h-11 rounded-xl border text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`

const formularioDe = (motor) => ({ ...VALORES_POR_MOTOR[motor], porcentaje: '', rm: '', tiempo: String(TIEMPOS_RAPIDOS[1]), fuerzaEsquema: ESQUEMA_POR_DEFECTO, fuerzaSemana: String(SEMANA_INICIAL_POR_DEFECTO) })

// ejercicio: { id, nombre }; bloque: 'musculacion' | 'halterofilia'; hibrido: ¿rutina híbrida?
// hermanas: filas de fuerza de la rutina con el mismo ejercicio y opción (para repetir su esquema y calcular el papel de este día)
// orden / diaOrden: dónde quedaría la fila (para saber si es el día pesado, medio o ligero)
export default function ConfigurarEjercicioNuevo({ ejercicio, bloque, hibrido, opcion, hermanasFuerza, orden, diaOrden, enviando, error, onConfirmar, onCancelar }) {
  const [detalle, setDetalle] = useState(null) // datos completos del ejercicio (tipo, isométrico, implemento)
  const [errorCarga, setErrorCarga] = useState('')
  const [motor, setMotor] = useState(null)
  const [f, setF] = useState(() => formularioDe('hipertrofia'))
  const [errorForm, setErrorForm] = useState('')

  // Hace falta saber si es isométrico y de qué tipo: el buscador y los «básicos» no traen todos esos datos.
  useEffect(() => {
    let cancelado = false
    supabase.from('exercises').select('id, nombre, grupo_muscular, tipo_ejercicio, es_isometrico, implemento').eq('id', ejercicio.id).maybeSingle()
      .then(({ data, error: err }) => {
        if (cancelado) return
        if (err || !data) { setErrorCarga('No se pudieron leer los datos del ejercicio.'); return }
        setDetalle(data)
      })
    return () => { cancelado = true }
  }, [ejercicio.id])

  const esIso = detalle?.es_isometrico === true
  const esHalter = Boolean(detalle) && !esIso && ((hibrido && bloque === 'halterofilia') || detalle.tipo_ejercicio === 'halterofilia')
  const opciones = useMemo(() => motoresDisponibles({ esIsometrico: esIso, esHalterofilia: esHalter }), [esIso, esHalter])
  const sugerido = detalle ? (esIso ? 'carga' : motorSugerido(detalle.tipo_ejercicio, esHalter)) : null

  // Al conocer el ejercicio se parte del motor sugerido (si está disponible)
  useEffect(() => {
    if (!detalle || motor) return
    const inicial = opciones.find((o) => o.valor === sugerido && o.disponible) ?? opciones.find((o) => o.disponible)
    if (inicial) elegirMotor(inicial.valor, hermanasFuerza)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detalle])

  function elegirMotor(nuevo, hermanas = hermanasFuerza) {
    const base = formularioDe(nuevo)
    // Si el ejercicio ya está en otros días con fuerza, se repite su esquema y su semana inicial
    if (nuevo === 'fuerza' && hermanas?.length) {
      const c = configFuerza(hermanas[0])
      base.fuerzaEsquema = c.esquema
      base.fuerzaSemana = String(c.semanaInicial)
    }
    setMotor(nuevo)
    setF((anterior) => ({ ...base, porcentaje: anterior.porcentaje, rm: anterior.rm }))
    setErrorForm('')
  }

  const cambiar = (campo, valor) => { setF((a) => ({ ...a, [campo]: valor })); setErrorForm('') }

  // Papel de este día si es fuerza y el ejercicio ya está en otros días
  const frecuencia = useMemo(() => {
    if (motor !== 'fuerza') return null
    const nueva = { id: '__nueva__', exercise_id: ejercicio.id, opcion, orden, diaOrden }
    return frecuenciaFuerzaPorFila([...(hermanasFuerza ?? []), nueva]).get('__nueva__') ?? null
  }, [motor, hermanasFuerza, ejercicio.id, opcion, orden, diaOrden])

  function confirmar(evento) {
    evento.preventDefault()
    if (!motor || enviando) return
    const config = { motor, descanso: aNumero(f.descanso), implemento: detalle.implemento }
    if (motor === 'fuerza') {
      config.fuerzaEsquema = f.fuerzaEsquema
      config.fuerzaSemana = Number(f.fuerzaSemana)
      config.series = seriesMaxEsquema(f.fuerzaEsquema)
    } else if (motor === 'carga' || esIso) {
      const series = aNumero(f.series)
      const t = validarTiempo(aNumero(f.tiempo))
      if (series === null || !Number.isInteger(series) || series < 1 || series > 20) return setErrorForm('Las series deben ser un número entero entre 1 y 20.')
      if (t.error) return setErrorForm(t.error)
      Object.assign(config, { series, tiempo: t.tiempo })
    } else if (motor === 'halterofilia') {
      const series = aNumero(f.series)
      const reps = aNumero(f.repsMin)
      if (series === null || !Number.isInteger(series) || series < 1 || series > 20) return setErrorForm('Las series deben ser un número entero entre 1 y 20.')
      if (reps === null || !Number.isInteger(reps) || reps < 1 || reps > 100) return setErrorForm('Las repeticiones deben ser un entero entre 1 y 100.')
      const trabajo = leerPorcentajeRm(f.porcentaje, f.rm)
      if (trabajo.error) return setErrorForm(trabajo.error)
      if (trabajo.porcentaje === null) return setErrorForm('El motor de halterofilia necesita el % del RM.')
      Object.assign(config, { series, repsMin: reps, repsMax: reps, porcentaje: trabajo.porcentaje, rm: trabajo.rm })
    } else {
      // hipertrofia y sin progresión: series y rango de repeticiones
      const series = aNumero(f.series)
      const min = aNumero(f.repsMin)
      const max = aNumero(f.repsMax)
      if (series === null || !Number.isInteger(series) || series < 1 || series > 20) return setErrorForm('Las series deben ser un número entero entre 1 y 20.')
      if (motor === 'hipertrofia' && !(min >= 1 && max > min)) return setErrorForm('Elige un rango de repeticiones (el máximo mayor que el mínimo).')
      Object.assign(config, { series, repsMin: min, repsMax: max })
    }
    onConfirmar(config)
  }

  const mini = 'text-xs text-suave'
  if (errorCarga) {
    return (
      <div className={`${TARJETA} flex flex-col gap-2`}>
        <p role="alert" className="text-sm text-alerta">{errorCarga}</p>
        <button type="button" onClick={onCancelar} className={BOTON_SEC}>Volver</button>
      </div>
    )
  }
  if (!detalle || !motor) return <p role="status" className="text-sm text-suave">Preparando «{ejercicio.nombre}»...</p>

  const rangoClave = claveRangoDe(aNumero(f.repsMin), aNumero(f.repsMax))
  return (
    <form onSubmit={confirmar} className={`${TARJETA} flex flex-col gap-3`}>
      <h4 className="font-semibold">Agregar «{ejercicio.nombre}»</h4>

      <SelectorMotor opciones={opciones} valor={motor} onCambio={(m) => elegirMotor(m)} sugerido={sugerido} />

      {/* Solo lo que ese sistema necesita */}
      {motor === 'fuerza' && (
        <ConfigFuerza
          esquema={f.fuerzaEsquema} semana={f.fuerzaSemana} frecuencia={frecuencia}
          onEsquema={(v) => cambiar('fuerzaEsquema', v)} onSemana={(v) => cambiar('fuerzaSemana', v)}
        />
      )}

      {(motor === 'hipertrofia' || motor === 'ninguna') && (
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={mini} htmlFor="nuevo-series">Series</label>
            <input id="nuevo-series" inputMode="numeric" value={f.series} onChange={(e) => cambiar('series', e.target.value)} className={CAMPO} />
          </div>
          <div className="col-span-2">
            <label className={mini} htmlFor="nuevo-rango">Rango de repeticiones</label>
            <select
              id="nuevo-rango" value={rangoClave}
              onChange={(e) => { const r = rangoDeClave(e.target.value); if (r) setF((a) => ({ ...a, repsMin: String(r.min), repsMax: String(r.max) })) }}
              className={CAMPO}
            >
              <option value="">Personalizado</option>
              {GRUPOS_RANGOS_REPS.map((g) => (
                <optgroup key={g.grupo} label={g.grupo}>
                  {g.rangos.map((r) => <option key={claveRango(r.min, r.max)} value={claveRango(r.min, r.max)}>{etiquetaRango(r)}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      )}

      {motor === 'halterofilia' && (
        <div className="flex flex-col gap-2 rounded-xl border border-primario p-3">
          <div role="group" aria-label="Repeticiones fijas por serie">
            <p className={mini}>Repeticiones por serie (fijas)</p>
            <div className="mt-1 grid grid-cols-6 gap-2">
              {REPS_FIJAS_RAPIDAS.map((n) => (
                <button key={n} type="button" aria-pressed={aNumero(f.repsMin) === n} onClick={() => cambiar('repsMin', String(n))} className={claseToggle(aNumero(f.repsMin) === n)}>{n}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mini} htmlFor="nuevo-series-h">Series / rondas</label>
              <input id="nuevo-series-h" inputMode="numeric" value={f.series} onChange={(e) => cambiar('series', e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label className={mini} htmlFor="nuevo-pct">% del RM (obligatorio)</label>
              <input id="nuevo-pct" inputMode="decimal" placeholder="Ej: 75" value={f.porcentaje} onChange={(e) => cambiar('porcentaje', e.target.value)} className={CAMPO} />
            </div>
          </div>
          <div>
            <label className={mini} htmlFor="nuevo-rm">RM de este atleta en el ejercicio (kg, opcional)</label>
            <input id="nuevo-rm" inputMode="decimal" value={f.rm} onChange={(e) => cambiar('rm', e.target.value)} className={CAMPO} />
          </div>
        </div>
      )}

      {(motor === 'carga' || esIso) && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={mini} htmlFor="nuevo-series-i">Series</label>
            <input id="nuevo-series-i" inputMode="numeric" value={f.series} onChange={(e) => cambiar('series', e.target.value)} className={CAMPO} />
          </div>
          <div>
            <label className={mini} htmlFor="nuevo-tiempo">Tiempo por serie (s)</label>
            <input id="nuevo-tiempo" inputMode="numeric" value={f.tiempo} onChange={(e) => cambiar('tiempo', e.target.value)} className={CAMPO} />
          </div>
          <div role="group" aria-label="Tiempos rápidos" className="col-span-2 grid grid-cols-4 gap-2">
            {TIEMPOS_RAPIDOS.map((seg) => (
              <button key={seg} type="button" aria-pressed={aNumero(f.tiempo) === seg} onClick={() => cambiar('tiempo', String(seg))} className={claseToggle(aNumero(f.tiempo) === seg)}>{textoTiempo(seg)}</button>
            ))}
          </div>
        </div>
      )}

      <p className="text-xs text-suave">
        La app completa el resto con valores de partida (descanso {f.descanso ? textoDescanso(Number(f.descanso)) : 'sin definir'}, salto de carga según el implemento) que cambias después en la tarjeta del ejercicio.
      </p>
      {(errorForm || error) && <p role="alert" className="text-sm text-alerta">{errorForm || error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={enviando} className={`${BOTON} flex-1`}>{enviando ? 'Agregando...' : 'Agregar ejercicio'}</button>
        <button type="button" onClick={onCancelar} disabled={enviando} className={BOTON_SEC}>Cambiar ejercicio</button>
      </div>
    </form>
  )
}
