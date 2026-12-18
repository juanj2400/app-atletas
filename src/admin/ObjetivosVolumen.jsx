// =====================================================================
// ObjetivosVolumen — grupos musculares PRIORITARIOS y volumen objetivo de UNA rutina (solo entrenador).
//
//   1) El entrenador marca los grupos prioritarios y escribe sus series semanales objetivo.
//   2) Mientras arma la rutina, cada grupo muestra el volumen acumulado frente a su objetivo
//      (cuánto falta, si está completo o si se excede). Se recalcula solo cada vez que la rutina
//      se recarga (al guardar un ejercicio, agregar o quitar algo) y al escribir un objetivo.
//   3) «Guardar objetivos» reemplaza todos los objetivos de la rutina de una vez (RPC
//      `set_routine_muscle_targets`, migración 33). Nada se guarda hasta pulsarlo.
//
// El volumen se calcula con `calcularVolumen` (lib/volumen.js): directas ×1 + indirectas ×0,5, y
// supone que cada día se entrena una vez por semana. Es una guía: el criterio del entrenador manda.
// =====================================================================
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import Plegable from '../components/Plegable'
import { calcularVolumen } from '../lib/volumen'
import {
  MAX_SERIES_OBJETIVO, MIN_SERIES_OBJETIVO, aPayloadObjetivos, compararObjetivos, leerSeriesObjetivo,
  resumenObjetivos, sonIguales, textoDiferencia, textoSeries,
} from '../lib/objetivosVolumen'
import { CAMPO, BOTON, TARJETA } from '../lib/estilos'

const claseToggle = (activo) =>
  `min-h-11 rounded-xl border px-2 text-sm font-semibold ${activo ? 'border-primario bg-primario text-white' : 'border-borde'}`
const COLOR_BARRA = { falta: 'bg-primario', ok: 'bg-exito', excede: 'bg-alerta' }
const COLOR_TEXTO = { falta: 'text-suave', ok: 'text-exito', excede: 'text-alerta' }

const aBorrador = (lista) => Object.fromEntries(lista.map((o) => [o.muscle, String(o.series_semanales)]))

export default function ObjetivosVolumen({ rutina }) {
  const [grupos, setGrupos] = useState(null) // catálogo de músculos (null = cargando)
  const [guardados, setGuardados] = useState([]) // [{ muscle, series_semanales }] tal como están en la base
  const [borrador, setBorrador] = useState({}) // { [codigo]: 'texto del campo' } = grupos marcados
  const [musculos, setMusculos] = useState({ clave: null, datos: [] }) // exercise_muscles de los ejercicios de la rutina
  const [errorCarga, setErrorCarga] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)

  // Catálogo y objetivos guardados de ESTA rutina.
  useEffect(() => {
    let cancelado = false
    Promise.all([
      supabase.from('muscle_groups').select('codigo, nombre, orden').order('orden'),
      supabase.from('routine_muscle_targets').select('muscle, series_semanales').eq('routine_id', rutina.id),
    ]).then(([g, o]) => {
      if (cancelado) return
      if (g.error || o.error) { setErrorCarga('No se pudieron cargar los objetivos de volumen.'); return }
      setGrupos(g.data)
      setGuardados(o.data)
      setBorrador(aBorrador(o.data))
      setErrorCarga('')
    })
    return () => { cancelado = true }
  }, [rutina.id])

  // Músculos de los ejercicios que hay ahora en la rutina; se vuelven a pedir solo si cambia ese conjunto.
  const idsClave = useMemo(
    () => [...new Set(rutina.routine_days.flatMap((d) => d.routine_exercises.map((e) => e.exercise_id)))].sort().join(','),
    [rutina.routine_days],
  )
  useEffect(() => {
    let cancelado = false
    if (idsClave === '') { setMusculos({ clave: '', datos: [] }); return undefined }
    supabase.from('exercise_muscles').select('exercise_id, muscle, factor').in('exercise_id', idsClave.split(','))
      .then(({ data, error }) => {
        if (cancelado) return
        if (error) setErrorCarga('No se pudo calcular el volumen.')
        else setMusculos({ clave: idsClave, datos: data })
      })
    return () => { cancelado = true }
  }, [idsClave])
  const musculosListos = musculos.clave === idsClave

  const volumen = useMemo(
    () => (grupos ? calcularVolumen({ dias: rutina.routine_days, musculos: musculos.datos, grupos }) : null),
    [grupos, rutina.routine_days, musculos.datos],
  )

  // Se compara contra lo que está escrito (si el número es válido), así se ve el efecto mientras se teclea.
  const comparacion = useMemo(() => {
    if (!volumen) return []
    const objetivos = Object.entries(borrador)
      .map(([codigo, texto]) => ({ codigo, series: leerSeriesObjetivo(texto).valor }))
      .filter((o) => o.series !== null)
    return compararObjetivos({ filas: volumen.filas, objetivos })
  }, [volumen, borrador])

  if (errorCarga && !grupos) {
    return <section className={TARJETA}><p role="alert" className="text-alerta">{errorCarga}</p></section>
  }
  if (!grupos) return <section className={TARJETA}><p className="text-suave">Cargando objetivos de volumen...</p></section>

  const sinGuardar = !sonIguales(borrador, guardados)
  const seleccionados = grupos.filter((g) => g.codigo in borrador)

  function alternar(codigo) {
    setBorrador((b) => {
      const copia = { ...b }
      if (codigo in copia) delete copia[codigo]
      else copia[codigo] = ''
      return copia
    })
    setMensaje(null)
  }

  function escribir(codigo, texto) {
    setBorrador((b) => ({ ...b, [codigo]: texto }))
    setMensaje(null)
  }

  async function guardar() {
    if (!sinGuardar || guardando) return
    const { objetivos, error } = aPayloadObjetivos(borrador)
    if (error) return setMensaje({ tipo: 'error', texto: `Revisa las series de cada grupo marcado. ${error}` })
    setGuardando(true)
    setMensaje(null)
    const res = await supabase.rpc('set_routine_muscle_targets', { p_routine_id: rutina.id, p_objetivos: objetivos })
    setGuardando(false)
    if (res.error) {
      // Los mensajes de la RPC (P0001 / 42501) ya vienen en español; cualquier otro error es de red o del servidor.
      const propio = ['P0001', '42501'].includes(res.error.code)
      return setMensaje({ tipo: 'error', texto: propio ? res.error.message : 'No se pudieron guardar los objetivos. Inténtalo de nuevo.' })
    }
    setGuardados(objetivos)
    setMensaje({ tipo: 'ok', texto: objetivos.length === 0 ? 'Objetivos quitados.' : 'Objetivos guardados.' })
  }

  return (
    <section className={TARJETA}>
      <Plegable
        titulo="Grupos prioritarios y volumen objetivo"
        resumen={resumenObjetivos(comparacion)}
        aviso={sinGuardar ? 'Cambios sin guardar' : null}
        abiertoInicial={guardados.length === 0}
        etiquetaAbrir="Abrir"
      >
        <p className="text-sm text-suave">
          Marca los grupos que quieres priorizar y escribe cuántas series por semana debe sumar cada uno. Al agregar o
          ajustar ejercicios verás cuánto falta o cuánto te pasas. Cuenta las series directas completas y las indirectas
          a la mitad, y supone que cada día se entrena una vez por semana.
        </p>

        <div role="group" aria-label="Grupos musculares prioritarios" className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-2">
          {grupos.map((g) => (
            <button key={g.codigo} type="button" aria-pressed={g.codigo in borrador} onClick={() => alternar(g.codigo)} className={claseToggle(g.codigo in borrador)}>
              {g.nombre}
            </button>
          ))}
        </div>

        {seleccionados.length === 0 && (
          <p className="text-sm text-suave">Aún no hay grupos prioritarios. Marca uno para fijar su objetivo.</p>
        )}

        <ul className="flex flex-col gap-4">
          {seleccionados.map((g) => {
            const c = comparacion.find((x) => x.codigo === g.codigo)
            const texto = borrador[g.codigo]
            const errorCampo = texto.trim() !== '' ? leerSeriesObjetivo(texto).error : ''
            return (
              <li key={g.codigo}>
                <div className="flex items-end gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{g.nombre}</p>
                    {c ? (
                      <p className={`text-sm ${COLOR_TEXTO[c.estado]}`}>
                        {textoSeries(c.total)} de {c.objetivo} series · {textoDiferencia(c)}
                      </p>
                    ) : (
                      <p className="text-sm text-suave">Escribe el objetivo de series por semana.</p>
                    )}
                  </div>
                  <div className="w-28 shrink-0">
                    <label htmlFor={`objetivo-${g.codigo}`} className="text-xs text-suave">Series por semana</label>
                    <input
                      id={`objetivo-${g.codigo}`}
                      type="text"
                      inputMode="numeric"
                      value={texto}
                      onChange={(e) => escribir(g.codigo, e.target.value)}
                      placeholder={`${MIN_SERIES_OBJETIVO}–${MAX_SERIES_OBJETIVO}`}
                      aria-invalid={errorCampo !== ''}
                      className={CAMPO}
                    />
                  </div>
                </div>
                {c && (
                  <>
                    <div className="mt-2 h-2 rounded-full bg-borde" role="img" aria-label={`${g.nombre}: ${textoSeries(c.total)} de ${c.objetivo} series por semana`}>
                      <div className={`h-2 rounded-full ${COLOR_BARRA[c.estado]}`} style={{ width: `${c.avance * 100}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-suave">{textoSeries(c.directas)} directas + {textoSeries(c.indirectas)} indirectas</p>
                  </>
                )}
                {errorCampo && <p role="alert" className="mt-1 text-xs text-alerta">{errorCampo}</p>}
              </li>
            )
          })}
        </ul>

        {musculosListos && volumen && volumen.sinMusculos.length > 0 && (
          <p className="text-sm text-alerta">
            {volumen.sinMusculos.length === 1 ? 'Un ejercicio no tiene' : `${volumen.sinMusculos.length} ejercicios no tienen`}{' '}
            músculos asignados y no cuentan: {volumen.sinMusculos.join(', ')}.
          </p>
        )}
        {errorCarga && <p role="alert" className="text-sm text-alerta">{errorCarga}</p>}
        {mensaje && (
          <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`text-sm ${mensaje.tipo === 'error' ? 'text-alerta' : 'text-enlace'}`}>
            {mensaje.texto}
          </p>
        )}

        <button type="button" onClick={guardar} disabled={!sinGuardar || guardando} className={BOTON}>
          {guardando ? 'Guardando...' : sinGuardar ? 'Guardar objetivos' : 'Objetivos guardados'}
        </button>
      </Plegable>
    </section>
  )
}
