// =====================================================================
// GestionRecordsAtleta — el ENTRENADOR administra los récords de un atleta (migración 61).
//
// Los récords no se guardan: salen de las series. Por eso hay dos herramientas, ninguna destruye historial:
//   1. «Anotar un récord»: crea una marca manual (`athlete_manual_records`: ejercicio, peso, repeticiones, fecha, nota).
//      El atleta la ve como «anotado por tu entrenador». No es una serie: no cuenta para volumen, progresión ni motores.
//      Se puede borrar (es un dato del entrenador, no historial del atleta).
//   2. «Quitar series de los récords»: oculta una serie (`routine_logs.excluir_de_records`, RPC
//      `excluir_series_de_records`), p. ej. un peso mal digitado. La serie sigue en su historial y su volumen; solo deja
//      de contar para récords. Se puede restaurar.
// `onCambio()` avisa al padre para que vuelva a cargar los récords que se ven arriba.
// =====================================================================
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaLocalISO, formatearFechaCorta } from '../lib/fechas'
import { validarMarcaManual, NOTA_MANUAL_MAX } from '../lib/recordsManuales'
import { fechaCortaDeTimestamp, textoKg } from '../lib/records'
import { textoSerie } from '../lib/rutinas'
import { BOTON, BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'
import SelectorEjercicio from './SelectorEjercicio'

const SIN_LISTA_NEGRA = new Set() // aquí no se avisa de lista negra: solo se anota o se oculta una marca

// ---------------------------------------------------------------------
// 1) Anotar un récord y ver / borrar los anotados
// ---------------------------------------------------------------------
function MarcasManuales({ atletaId, onCambio }) {
  const [marcas, setMarcas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [eligiendo, setEligiendo] = useState(false)
  const [ejercicio, setEjercicio] = useState(null)
  const [pesoTexto, setPesoTexto] = useState('')
  const [repsTexto, setRepsTexto] = useState('')
  const [fecha, setFecha] = useState(fechaLocalISO())
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState('')
  const [aviso, setAviso] = useState('')
  const [borrando, setBorrando] = useState(null) // id de la marca con la confirmación abierta

  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.from('athlete_manual_records')
      .select('id, peso_kg, repeticiones, fecha, nota, exercises ( nombre )')
      .eq('user_id', atletaId).order('fecha', { ascending: false }).limit(100)
    if (e) setError('No se pudieron cargar los récords anotados.')
    else { setMarcas(data); setError('') }
    setCargando(false)
  }, [atletaId])

  useEffect(() => {
    let cancelado = false
    supabase.from('athlete_manual_records')
      .select('id, peso_kg, repeticiones, fecha, nota, exercises ( nombre )')
      .eq('user_id', atletaId).order('fecha', { ascending: false }).limit(100)
      .then(({ data, error: e }) => {
        if (cancelado) return
        if (e) setError('No se pudieron cargar los récords anotados.')
        else setMarcas(data)
        setCargando(false)
      })
    return () => { cancelado = true }
  }, [atletaId])

  async function guardar() {
    setErrorForm(''); setAviso('')
    if (!ejercicio) { setErrorForm('Elige el ejercicio.'); return }
    const v = validarMarcaManual({ pesoTexto, repsTexto, fecha, nota, hoy: fechaLocalISO() })
    if (v.error) { setErrorForm(v.error); return }
    setGuardando(true)
    const { data, error: e } = await supabase.from('athlete_manual_records')
      .insert({ user_id: atletaId, exercise_id: ejercicio.id, peso_kg: v.peso, repeticiones: v.reps, fecha: v.fecha, nota: v.nota })
      .select('id')
    setGuardando(false)
    if (e || !data || data.length === 0) { setErrorForm('No se pudo guardar el récord. Revisa los datos e inténtalo de nuevo.'); return }
    setAviso(`Récord anotado: ${ejercicio.nombre}, ${textoKg(v.peso)} kg × ${v.reps}.`)
    setEjercicio(null); setPesoTexto(''); setRepsTexto(''); setNota(''); setFecha(fechaLocalISO())
    await cargar(); onCambio()
  }

  async function borrar(id) {
    setErrorForm(''); setAviso('')
    const { data, error: e } = await supabase.from('athlete_manual_records').delete().eq('id', id).select('id')
    setBorrando(null)
    if (e || !data || data.length === 0) { setErrorForm('No se pudo borrar el récord.'); return }
    setAviso('Récord borrado.')
    await cargar(); onCambio()
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h4 className="font-semibold">Anotar un récord</h4>
        <p className="text-sm text-suave">
          Para una marca que el atleta logró fuera de la app. Él la ve como «anotada por tu entrenador». No cuenta como serie:
          no cambia su volumen, su progresión ni sus motores. Los isométricos no se pueden anotar aquí (se miden por tiempo).
        </p>
      </div>

      {eligiendo ? (
        <SelectorEjercicio listaNegra={SIN_LISTA_NEGRA} avisarRestringidos={false} esIsometrico={false}
          titulo="Elegir ejercicio" textoBoton="Elegir"
          onElegir={(e) => { setEjercicio(e); setEligiendo(false) }} onCerrar={() => setEligiendo(false)} />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setEligiendo(true)} className={BOTON_SEC}>
              {ejercicio ? 'Cambiar ejercicio' : 'Elegir ejercicio'}
            </button>
            {ejercicio && <span className="font-semibold">{ejercicio.nombre}</span>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="rm-peso" className="text-sm text-suave">Peso (kg)</label>
              <input id="rm-peso" inputMode="decimal" value={pesoTexto} onChange={(e) => setPesoTexto(e.target.value)} className={CAMPO} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="rm-reps" className="text-sm text-suave">Repeticiones</label>
              <input id="rm-reps" inputMode="numeric" value={repsTexto} onChange={(e) => setRepsTexto(e.target.value)} className={CAMPO} />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rm-fecha" className="text-sm text-suave">Fecha en que lo logró</label>
            <input id="rm-fecha" type="date" max={fechaLocalISO()} value={fecha} onChange={(e) => setFecha(e.target.value)} className={CAMPO} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rm-nota" className="text-sm text-suave">Nota (opcional)</label>
            <input id="rm-nota" maxLength={NOTA_MANUAL_MAX} value={nota} onChange={(e) => setNota(e.target.value)}
              placeholder="Ej: marca en competencia" className={CAMPO} />
          </div>
          {errorForm && <p role="alert" className="text-sm text-alerta">{errorForm}</p>}
          {aviso && <p role="status" className="text-sm text-exito">{aviso}</p>}
          <div>
            <button type="button" onClick={guardar} disabled={guardando} className={BOTON}>
              {guardando ? 'Guardando...' : 'Anotar récord'}
            </button>
          </div>
        </div>
      )}

      <div>
        <p className="text-sm font-semibold">Récords que has anotado</p>
        {cargando && <p className="text-sm text-suave">Cargando...</p>}
        {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
        {!cargando && !error && marcas.length === 0 && <p className="text-sm text-suave">Aún no has anotado ninguno.</p>}
        <ul className="mt-1 flex flex-col gap-2">
          {marcas.map((m) => (
            <li key={m.id} className="rounded-xl border border-borde bg-superficie p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{m.exercises?.nombre ?? 'Ejercicio'}</p>
                  <p className="text-sm text-suave">
                    {textoKg(m.peso_kg)} kg × {m.repeticiones} · {formatearFechaCorta(m.fecha)}
                  </p>
                  {m.nota && <p className="text-sm text-suave">{m.nota}</p>}
                </div>
                {borrando !== m.id && (
                  <button type="button" onClick={() => setBorrando(m.id)} className={`${BOTON_SEC} shrink-0 text-alerta`}
                    aria-label={`Borrar el récord de ${m.exercises?.nombre ?? 'ejercicio'}`}>Borrar</button>
                )}
              </div>
              {borrando === m.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className="text-sm">¿Borrar este récord? El atleta dejará de verlo.</p>
                  <button type="button" onClick={() => borrar(m.id)} className={`${BOTON_SEC} text-alerta`}>Sí, borrar</button>
                  <button type="button" onClick={() => setBorrando(null)} className={BOTON_SEC}>Cancelar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// 2) Quitar series de los récords (y restaurarlas)
// ---------------------------------------------------------------------
const MAX_SERIES = 30 // las más pesadas: ahí están los errores de digitación

function QuitarSeries({ atletaId, onCambio }) {
  const [eligiendo, setEligiendo] = useState(false)
  const [ejercicio, setEjercicio] = useState(null)
  const [series, setSeries] = useState({ cargando: false, filas: [], error: '' })
  const [version, setVersion] = useState(0) // sube al cambiar algo para volver a pedir la lista
  const [trabajando, setTrabajando] = useState(null) // id de la serie en proceso
  const [error, setError] = useState('')

  useEffect(() => {
    if (!ejercicio) return undefined
    let cancelado = false
    supabase.from('routine_logs')
      .select('id, repeticiones, tiempo_seg, peso_kg, realizado_en, excluir_de_records')
      .eq('user_id', atletaId).eq('exercise_id', ejercicio.id)
      .order('peso_kg', { ascending: false }).order('tiempo_seg', { ascending: false, nullsFirst: false })
      .order('repeticiones', { ascending: false }).limit(MAX_SERIES)
      .then(({ data, error: e }) => {
        if (cancelado) return
        setSeries(e ? { cargando: false, filas: [], error: 'No se pudieron cargar las series de este ejercicio.' } : { cargando: false, filas: data, error: '' })
      })
    return () => { cancelado = true }
  }, [atletaId, ejercicio, version])

  function elegir(e) {
    setEjercicio(e); setEligiendo(false); setError('')
    setSeries({ cargando: true, filas: [], error: '' })
  }

  async function cambiar(serie, excluir) {
    setError(''); setTrabajando(serie.id)
    const { data, error: e } = await supabase.rpc('excluir_series_de_records', { p_ids: [serie.id], p_excluir: excluir })
    setTrabajando(null)
    if (e) { setError(e.message && e.message.includes('administrador') ? e.message : 'No se pudo cambiar la serie. Inténtalo de nuevo.'); return }
    if (!data) { setError('La serie ya estaba así.'); }
    setVersion((v) => v + 1); onCambio()
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h4 className="font-semibold">Quitar series de los récords</h4>
        <p className="text-sm text-suave">
          Para una serie mal digitada que inflan sus récords. La serie NO se borra: sigue en su historial y su volumen, solo
          deja de contar para récords (y para la marca de partida de los motores). Puedes restaurarla cuando quieras.
        </p>
      </div>

      {eligiendo ? (
        <SelectorEjercicio listaNegra={SIN_LISTA_NEGRA} avisarRestringidos={false}
          titulo="Elegir ejercicio" textoBoton="Ver series" onElegir={elegir} onCerrar={() => setEligiendo(false)} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setEligiendo(true)} className={BOTON_SEC}>
            {ejercicio ? 'Cambiar ejercicio' : 'Elegir ejercicio'}
          </button>
          {ejercicio && <span className="font-semibold">{ejercicio.nombre}</span>}
        </div>
      )}

      {ejercicio && !eligiendo && (
        <div>
          {series.cargando && <p className="text-sm text-suave">Cargando series...</p>}
          {series.error && <p role="alert" className="text-sm text-alerta">{series.error}</p>}
          {!series.cargando && !series.error && series.filas.length === 0 && (
            <p className="text-sm text-suave">El atleta no tiene series de este ejercicio.</p>
          )}
          {series.filas.length > 0 && (
            <>
              <p className="mb-1 text-xs text-suave">Las {MAX_SERIES} series más pesadas de este ejercicio.</p>
              <ul className="flex flex-col gap-2">
                {series.filas.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-borde bg-superficie p-3">
                    <div className="min-w-0">
                      <p className={`font-semibold ${s.excluir_de_records ? 'text-suave line-through' : ''}`}>{textoSerie(s)}</p>
                      <p className="text-xs text-suave">
                        {fechaCortaDeTimestamp(s.realizado_en)}
                        {s.excluir_de_records && ' · fuera de los récords'}
                      </p>
                    </div>
                    <button type="button" disabled={trabajando === s.id} onClick={() => cambiar(s, !s.excluir_de_records)}
                      className={`${BOTON_SEC} shrink-0 ${s.excluir_de_records ? '' : 'text-alerta'}`}>
                      {s.excluir_de_records ? 'Restaurar' : 'Quitar de récords'}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}

export default function GestionRecordsAtleta({ atletaId, onCambio }) {
  return (
    <div className={`${TARJETA} flex flex-col gap-5`}>
      <MarcasManuales atletaId={atletaId} onCambio={onCambio} />
      <hr className="border-borde" />
      <QuitarSeries atletaId={atletaId} onCambio={onCambio} />
    </div>
  )
}
