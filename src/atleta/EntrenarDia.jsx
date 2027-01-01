// =====================================================================
// EntrenarDia — el atleta entrena un día: ve lo que le toca y anota CADA SERIE.
//
// MODO ENTRENADOR: con la prop `atleta` ({ id, nombre_completo }) el ENTRENADOR registra el día POR el atleta
// (entrenamiento presencial): mismas series, cierres y «Terminar rutina», pero escritos con el id del atleta
// y con los enlaces del lado admin (`/admin/atletas/<id>/entrenar`). Sin la prop es la pantalla del atleta
// de siempre. Las políticas de la base ya dejan escribir al admin sobre las series, cierres y días de cualquier
// atleta; el enlace entre pantallas lo hace `admin/RegistrarEntrenamiento.jsx`.
//
// Secuencia:
//   1) Se carga el día con sus ejercicios (lo prescrito por el entrenador).
//   2) Se cargan las series de ESTA SEMANA de este día (si quedó a medias otro día, se continúa donde iba).
//   3) Se cargan las del último entrenamiento previo, como referencia.
//   4) Cada vez que toca "Guardar serie" se guarda AL INSTANTE en la base de datos.
//      Así, si se cierra la app a mitad de entrenamiento, no se pierde nada.
// =====================================================================
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { aNumero } from '../lib/numeros'
import { fechaLocalISO, formatearFecha, formatearFechaCorta, inicioDeFechaISO, inicioSemanaISO, inicioSemanaSiguienteISO } from '../lib/fechas'
import { calcularUltimaVez, inicioDeHoyISO, textoPrescripcion, textoRango, textoSerie } from '../lib/rutinas'
import { kgPorcentajeDe } from '../lib/porcentajeRm'
import { textoMeta } from '../lib/progresion'
import { esFilaIsometrica, validarTiempo } from '../lib/isometricos'
import { metaDelDia, prescripcionDescarga, textoMetaDescarga } from '../lib/descarga'
import { semanaDelPlan } from '../lib/planCompetencia'
import Calibracion from './Calibracion'
import { cargarDatosMotores } from '../lib/cargarMotores'
import { cargarDescargaVigente } from '../lib/cargarDescarga'
import { cargarConCache } from '../lib/cacheOffline'
import { CLAVES, leerCola, quitarPendiente, registrar } from '../lib/colaOffline'
import { exigirConexion } from '../lib/conexion'
import { ajustarCopiaDia, unirPendientesDia } from '../lib/vistaOffline'
import { useConexion } from '../lib/useConexion'
import { useCola } from '../lib/useCola'
import AvisoDescarga from '../components/AvisoDescarga'
import DosZonas from '../components/DosZonas'
import { useMediaQuery } from '../lib/useMediaQuery'
import NotaDatosGuardados from '../components/NotaDatosGuardados'
import BotonVideoEjercicio from '../components/BotonVideoEjercicio'
import { agruparPorBloque, textoBloques } from '../lib/bloques'
import {
  conteoOpcion, etiquetaOpcion, filasDeOpcion, opcionConSeries, opcionDe, opcionesDelDia, opcionVigente,
  textoConteo, textoOpcionHecha, usaOpciones,
} from '../lib/opcionesRutina'
import { guardarOpcionElegida, leerOpcionElegida } from '../lib/opcionElegida'
import SelectorOpcion from '../components/SelectorOpcion'
import { estadoEjercicio, resumenDiaRealizado, resumenRutinaDia, seriesObjetivoDe, validarNotaCierre, validarNotaDia, NOTA_MAX } from '../lib/cierres'
import { musculosPorEjercicio } from '../lib/queDeboSentir'
import { CAMPO, BOTON, BOTON_SEC, TARJETA, ETIQUETA_HALTEROFILIA, ETIQUETA_MUSCULACION } from '../lib/estilos'
import ResumenDiaRealizado from '../components/ResumenDiaRealizado'
import LogrosDelDia from '../components/LogrosDelDia'
import SeccionCardioAtleta from '../components/SeccionCardioAtleta'
import CronometroDescanso from '../components/CronometroDescanso'
import { descansoVigente, nuevoDescanso } from '../lib/descansoSeries'
import { prepararSonido } from '../lib/pitido'
import { useDatosCardio } from '../lib/cargarDatosCardio'

const COLUMNAS_LOG = 'id, routine_exercise_id, exercise_id, sesion_id, numero_serie, repeticiones, peso_kg, rpe, tiempo_seg, fallos, realizado_en'

// ---------------------------------------------------------------------
// Un ejercicio con su lista de series y el formulario de la siguiente
// ---------------------------------------------------------------------
function EjercicioEntrenamiento({ fila, bloque, seriesHoy, ultimaVez, cierre, descarga, userId, sesionId, onCambio, onDescanso, esActual }) {
  // Solo el ejercicio en curso sale desplegado; tocar otro lo abre (manual manda sobre esActual).
  const [manual, setManual] = useState(null)
  const desplegado = manual ?? esActual
  // Meta de hoy: la de la semana de descarga si hay una en curso; si no, la progresión
  // automática (null si el ejercicio no la tiene). Sale de las series del entrenamiento
  // anterior NORMAL (la base ignora las de descarga), que no cambian mientras entrenas hoy.
  const [calibrada, setCalibrada] = useState(null) // { fila, aviso }
  const hoy = fechaLocalISO()
  const calibraciones = [...(fila.calibraciones ?? []).filter((c) => c.fecha !== calibrada?.fila.fecha), ...(calibrada ? [calibrada.fila] : [])]
  const meta = metaDelDia({ ...fila, calibraciones }, ultimaVez, descarga)
  const textoDeMeta = meta ? (descarga ? textoMetaDescarga(meta) : textoMeta(meta)) : null
  const seriesObjetivo = meta?.series ?? fila.series

  // Peso sugerido para la próxima serie: la última de hoy, si no la meta, si no la del
  // entrenamiento anterior, si no el peso sugerido por el entrenador.
  // Halterofilia con % del RM y RM de referencia: los kilos del porcentaje mandan sobre "la última vez".
  // Isométrico (migración 46): sin ningún peso previo ni prescrito se parte de 0 (peso corporal).
  const esIso = esFilaIsometrica(fila)
  const pesoInicial = seriesHoy.at(-1)?.peso_kg ?? meta?.peso_kg ?? kgPorcentajeDe(fila) ?? ultimaVez?.series[0]?.peso_kg ?? fila.peso_sugerido_kg ?? (esIso || ['Movilidad', 'Estiramiento'].includes(fila.exercises?.grupo_muscular) ? 0 : '')
  const [peso, setPeso] = useState(String(pesoInicial))
  // Al calibrar, el peso propuesto pasa a ser el de la meta ajustada de hoy.
  const pesoCalibrado = calibrada && meta?.peso_kg != null ? String(meta.peso_kg) : null
  useEffect(() => { if (pesoCalibrado) setPeso(pesoCalibrado) }, [pesoCalibrado])
  const [reps, setReps] = useState(String(meta?.reps ?? fila.reps_max ?? fila.reps_min ?? ''))
  // Isométrico: se anota el TIEMPO en segundos, no repeticiones.
  const [tiempo, setTiempo] = useState(String(meta?.tiempo_seg ?? fila.tiempo_seg ?? ''))
  const [guardando, setGuardando] = useState(false)
  // Motor de halterofilia: repeticiones falladas en la serie (vacío = ninguna)
  const pideFallos = fila.progresion_tipo === 'halterofilia'
  const [fallos, setFallos] = useState('')
  const [error, setError] = useState('')
  // Panel para finalizar el ejercicio sin completar las series (pide una nota con el motivo)
  const [abierto, setAbierto] = useState(false)
  const [nota, setNota] = useState('')

  const siguiente = seriesHoy.reduce((max, s) => Math.max(max, s.numero_serie ?? 0), 0) + 1
  // Tope: no se pueden anotar más series de las que tocan hoy. Al completarlas, el formulario
  // desaparece (si borra una serie, vuelve a aparecer). La base de datos también lo comprueba.
  const completado = seriesHoy.length >= seriesObjetivo
  // Finalizado a mano con nota (solo cuenta si no completó todas: si completó, manda "completado").
  const cerrado = !completado && Boolean(cierre)

  async function guardarSerie(evento) {
    evento.preventDefault()
    if (completado) return setError('Ya registraste todas las series de este ejercicio.')
    const pesoKg = aNumero(peso)
    let repeticiones
    let tiempoSeg = null

    if (esIso) {
      // Isométrico: tiempo sostenido en segundos. Se guarda con repeticiones = 1 (así lo exige la base de datos).
      const t = validarTiempo(aNumero(tiempo))
      if (t.error) return setError(t.error)
      if (pesoKg === null || Number.isNaN(pesoKg)) return setError('Anota el peso con un número (0 si es peso corporal).')
      repeticiones = 1
      tiempoSeg = t.tiempo
    } else {
      repeticiones = aNumero(reps)
      if (repeticiones === null || pesoKg === null || [repeticiones, pesoKg].some(Number.isNaN)) {
        return setError('Completa peso y repeticiones con números.')
      }
      if (!Number.isInteger(repeticiones) || repeticiones < 1 || repeticiones > 100) {
        return setError('Las repeticiones deben ser un número entero entre 1 y 100.')
      }
    }
    const nFallos = pideFallos ? (aNumero(fallos) ?? 0) : null
    if (pideFallos && (!Number.isInteger(nFallos) || nFallos < 0 || nFallos > 100)) {
      return setError('Los fallos deben ser un número entero entre 0 y 100.')
    }
    if (pesoKg < 0 || pesoKg > 1000) return setError('El peso debe estar entre 0 y 1000 kg (0 si es peso corporal).')

    setError('')
    setGuardando(true)
    prepararSonido() // dentro del toque: si no, el teléfono no deja sonar al terminar el descanso
    // El id y la hora los pone el celular AHORA: si no hay señal, la serie espera en el teléfono y
    // al subir conserva su hora real (de eso depende "día realizado" y la semana lunes–domingo).
    const ahora = new Date()
    const r = await registrar({
      userId,
      tipo: 'serie',
      fecha: fechaLocalISO(ahora),
      payload: {
        id: crypto.randomUUID(),
        user_id: userId,
        exercise_id: fila.exercise_id,
        routine_exercise_id: fila.id, // enlaza la serie con lo prescrito
        con_pausa: fila.pausa_estiramiento === true, // variante en el momento de anotar (Récords las separa)
        sesion_id: sesionId,          // agrupa las series de este entrenamiento
        numero_serie: siguiente,
        repeticiones,
        peso_kg: pesoKg,
        rpe: null, // la app ya no pide RPE (las series antiguas lo conservan)
        ...(pideFallos ? { fallos: nFallos } : {}),
        // Solo en isométricos (migración 46). En los demás se omite: la base rechaza tiempo en ejercicios normales.
        ...(esIso ? { tiempo_seg: tiempoSeg } : {}),
        realizado_en: ahora.toISOString(),
      },
    })
    setGuardando(false)
    if (r.estado === 'rechazado' && r.error?.code === 'P0001') {
      // La base de datos dice que ya están todas las series (pantalla desactualizada o doble
      // toque). Su mensaje ya viene redactado en español; recargamos para mostrar lo real.
      setError(r.error.message)
      onCambio()
    } else if (r.estado === 'rechazado') {
      // Los valores quedan escritos en el formulario para reintentar sin volver a teclear.
      setError('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')
    } else if (r.estado === 'sin_almacen') {
      setError('Sin conexión y este navegador no puede guardar en el teléfono. Conéctate e inténtalo de nuevo.')
    } else {
      // 'subido' o 'en_cola' (sin señal: queda guardada en el teléfono y se sube sola)
      setFallos('')
      onDescanso(nuevoDescanso({ filaId: fila.id, segundos: fila.descanso_seg, serieGuardada: siguiente, objetivo: seriesObjetivo, ahora: Date.now() }))
      onCambio()
    }
  }

  async function borrarSerie(serie) {
    if (!window.confirm(`¿Eliminar la serie ${serie.numero_serie}?`)) return
    // Una serie que aún no subió solo existe en el teléfono: basta quitarla de la cola (sin internet).
    if (serie.pendiente) {
      await quitarPendiente(userId, CLAVES.serie(serie))
      return onCambio()
    }
    const sinRed = exigirConexion('borrar una serie ya guardada')
    if (sinRed) return setError(sinRed)
    const { data, error: errorBD } = await supabase.from('routine_logs').delete().eq('id', serie.id).select('id')
    if (errorBD || !data || data.length === 0) setError('No se pudo eliminar la serie.')
    else onCambio()
  }

  // Finalizar el ejercicio sin completar las series: la nota con el motivo es obligatoria.
  async function finalizarSinCompletar(evento) {
    evento.preventDefault()
    const v = validarNotaCierre(nota)
    if (!v.ok) return setError(v.mensaje)
    setError('')
    setGuardando(true)
    const fecha = fechaLocalISO() // día local del atleta
    const r = await registrar({
      userId,
      tipo: 'cierre',
      fecha,
      payload: {
        user_id: userId,
        exercise_id: fila.exercise_id,
        routine_exercise_id: fila.id,
        fecha,
        nota: v.nota,
        series_hechas: seriesHoy.length, // foto del momento del cierre
        series_objetivo: seriesObjetivo,
      },
    })
    setGuardando(false)
    if (r.estado === 'rechazado' || r.estado === 'sin_almacen') {
      setError('No se pudo finalizar el ejercicio. Revisa tu conexión e inténtalo de nuevo.')
    } else {
      // 'subido' (incluye "ya estaba finalizado") o 'en_cola' (sin señal)
      setAbierto(false)
      setNota('')
      onDescanso(null)
      onCambio()
    }
  }

  // Reabrir: quita el cierre para poder seguir anotando series.
  async function reabrir() {
    setError('')
    // Un cierre que aún no subió solo existe en el teléfono: se quita de la cola.
    if (cierre.pendiente) {
      await quitarPendiente(userId, CLAVES.cierre(cierre))
      return onCambio()
    }
    const sinRed = exigirConexion('reabrir un ejercicio ya finalizado')
    if (sinRed) return setError(sinRed)
    const { data, error: errorBD } = await supabase.from('exercise_closures').delete().eq('id', cierre.id).select('id')
    if (errorBD || !data || data.length === 0) setError('No se pudo reabrir el ejercicio.')
    else onCambio()
  }

  const ej = fila.exercises
  // Plan de competencia: hoy este ejercicio no se hace (cuenta como completo).
  if (meta?.omitido && seriesHoy.length === 0) {
    return (
      <li id={`ejercicio-${fila.id}`} className={`${TARJETA} scroll-mt-4 flex flex-col gap-1`}>
        <h3 className="text-lg font-bold leading-tight text-suave">{ej.nombre}</h3>
        <p className="font-semibold">{textoDeMeta.titulo}</p>
        <p className="text-sm text-suave">{textoDeMeta.nota}</p>
      </li>
    )
  }
  return (
    <li id={`ejercicio-${fila.id}`} className={`${TARJETA} scroll-mt-4 flex flex-col gap-3`}>
      {!desplegado && (
        <button type="button" aria-expanded={false} onClick={() => setManual(true)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="block text-lg font-bold leading-tight">{ej.nombre}</span>
            <span className="block text-sm text-suave">{bloque === 'halterofilia' ? 'Halterofilia · ' : ''}{textoDeMeta?.titulo ?? textoPrescripcion((descarga || meta?.enPlan) && meta ? prescripcionDescarga(fila, meta) : fila, meta)}</span>
            {textoRango(fila) && <span className="block text-sm text-enlace">{textoRango(fila)}</span>}
          </span>
          <span className={`whitespace-nowrap font-bold ${completado ? 'text-exito' : cerrado ? 'text-alerta' : 'text-suave'}`}>
            {seriesHoy.length} de {seriesObjetivo}{completado ? ' ✓' : cerrado ? ' · finalizado' : ''}
          </span>
        </button>
      )}
      {/* Se oculta sin desmontar para no perder lo que ya se escribió */}
      <div className={desplegado ? 'flex flex-col gap-3' : 'hidden'}>
      {fila.calibrar && (fila.progresion_tipo === 'fuerza' || fila.progresion_tipo === 'halterofilia') && !descarga && meta && seriesHoy.length === 0 && !cierre && !calibraciones.some((c) => c.fecha === hoy) && (
        <Calibracion userId={userId} exerciseId={fila.exercise_id} estado={meta.estado} incrementoKg={Number(fila.incremento_kg) || 2.5} fecha={hoy}
          onLista={(nueva, aviso) => setCalibrada({ fila: nueva, aviso })} />
      )}
      {calibrada && <p role="status" className="text-sm text-enlace">{calibrada.aviso || 'Calibrado: las cargas de hoy ya están ajustadas.'}</p>}
      <div>
        {/* Rutina híbrida: etiqueta del bloque en cada ejercicio para no confundirlos al registrar */}
        {bloque && (
          <p className={`mb-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${
            bloque === 'halterofilia' ? ETIQUETA_HALTEROFILIA : ETIQUETA_MUSCULACION
          }`}>
            {bloque === 'halterofilia' ? 'Halterofilia' : 'Musculación'}
          </p>
        )}
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 pt-2 text-xl font-bold leading-tight">{ej.nombre}</h3>
          <BotonVideoEjercicio url={ej.video_url} nombre={ej.nombre} />
          <span className={`whitespace-nowrap pt-2.5 text-base font-bold ${completado ? 'text-exito' : cerrado ? 'text-alerta' : 'text-suave'}`}>
            {seriesHoy.length} de {seriesObjetivo}{completado ? ' ✓' : cerrado ? ' · finalizado' : ''}
          </span>
        </div>
        <p className="text-base text-suave">{textoPrescripcion((descarga || meta?.enPlan) && meta ? prescripcionDescarga(fila, meta) : fila, meta)}</p>
        {textoRango(fila) && <p className="text-sm font-semibold text-enlace">{textoRango(fila)}</p>}
        {fila.pausa_estiramiento && <p className="text-sm font-semibold text-enlace">Con pausa en el máximo estiramiento</p>}
        {textoDeMeta && (
          <div className="mt-2 rounded-xl border border-primario bg-hundido p-3">
            <p className="text-sm text-suave">{descarga ? 'Meta de hoy · Descarga' : 'Meta de hoy'}</p>
            <p className="text-2xl font-bold leading-tight text-enlace">{textoDeMeta.titulo}</p>
            <p className="mt-1 text-sm text-suave">{textoDeMeta.nota}</p>
          </div>
        )}
        {fila.notas && <p className="mt-1 text-base">{fila.notas}</p>}
        {ultimaVez && (
          <p className="mt-1 text-base text-suave">
            Última vez ({formatearFechaCorta(ultimaVez.fecha)}): {ultimaVez.series.map(textoSerie).join(' · ')}
          </p>
        )}
        {/* «Qué debo sentir»: músculos implicados (exercise_muscles) y la pista de intención del entrenador */}
        {(ej.musculos?.principales?.length > 0 || ej.pista_sensacion) && (
          <div className="mt-2 flex flex-col gap-1 rounded-xl border border-borde bg-hundido p-3">
            <p className="text-sm font-semibold text-enlace">Qué debo sentir</p>
            {ej.musculos?.principales?.length > 0 && (
              <p className="text-base"><span className="text-suave">Trabaja: </span>{ej.musculos.principales.join(', ')}</p>
            )}
            {ej.musculos?.secundarios?.length > 0 && (
              <p className="text-sm text-suave">Ayudan: {ej.musculos.secundarios.join(', ')}</p>
            )}
            {ej.pista_sensacion && <p className="text-base font-semibold">{ej.pista_sensacion}</p>}
          </div>
        )}
      </div>

      {seriesHoy.length > 0 && (
        <ol className="flex flex-col gap-2">
          {seriesHoy.map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded-xl border border-borde bg-hundido px-3 py-2">
              <span>
                Serie {s.numero_serie}: <span className="text-lg font-bold">{textoSerie(s)}</span>
                {s.pendiente && <span className="ml-2 text-xs text-suave">sin subir</span>}
              </span>
              <button type="button" onClick={() => borrarSerie(s)} className="min-h-11 px-2 text-sm text-alerta">
                Borrar
              </button>
            </li>
          ))}
        </ol>
      )}

      {completado ? (
        <>
          <p role="status" className="rounded-xl border border-borde bg-hundido px-3 py-2 text-sm font-semibold text-enlace">
            Completaste las {seriesObjetivo} {seriesObjetivo === 1 ? 'serie' : 'series'} de este ejercicio ✓
          </p>
          {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
        </>
      ) : cerrado ? (
        <div className="flex flex-col gap-2 rounded-xl border border-alerta bg-hundido p-3">
          <p role="status" className="text-sm font-semibold text-alerta">
            Ejercicio finalizado con {seriesHoy.length} de {seriesObjetivo} series
          </p>
          <p className="text-sm"><span className="text-suave">Tu nota:</span> {cierre.nota}</p>
          {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
          <button type="button" onClick={reabrir} className={BOTON_SEC}>
            Reabrir ejercicio
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={guardarSerie} className="flex flex-col gap-2">
            <p className="text-lg font-bold">Serie {siguiente} de {seriesObjetivo}</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor={`p-${fila.id}`} className="text-sm text-suave">Peso (kg)</label>
                <input id={`p-${fila.id}`} inputMode="decimal" value={peso} onChange={(e) => { setPeso(e.target.value); setError('') }} className={`${CAMPO} min-h-16 text-center text-3xl font-bold`} />
              </div>
              {esIso ? (
                <div>
                  <label htmlFor={`t-${fila.id}`} className="text-sm text-suave">Tiempo (s)</label>
                  <input id={`t-${fila.id}`} inputMode="numeric" value={tiempo} onChange={(e) => { setTiempo(e.target.value); setError('') }} className={`${CAMPO} min-h-16 text-center text-3xl font-bold`} />
                </div>
              ) : (
                <div>
                  <label htmlFor={`r-${fila.id}`} className="text-sm text-suave">Reps</label>
                  <input id={`r-${fila.id}`} inputMode="numeric" value={reps} onChange={(e) => { setReps(e.target.value); setError('') }} className={`${CAMPO} min-h-16 text-center text-3xl font-bold`} />
                </div>
              )}
            </div>
            {pideFallos && (
              <div>
                <label htmlFor={`f-${fila.id}`} className="text-sm text-suave">Repeticiones falladas (vacío = ninguna)</label>
                <input id={`f-${fila.id}`} inputMode="numeric" value={fallos} onChange={(e) => { setFallos(e.target.value); setError('') }} className={`${CAMPO} min-h-16 text-center text-3xl font-bold`} />
              </div>
            )}
            {!abierto && error && <p role="alert" className="text-sm text-alerta">{error}</p>}
            <button type="submit" disabled={guardando} className={BOTON}>
              {guardando ? 'Guardando...' : `Guardar serie ${siguiente}`}
            </button>
          </form>

          {!abierto ? (
            <button type="button" onClick={() => { setError(''); setAbierto(true) }} className="min-h-11 text-sm font-semibold text-enlace">
              Finalizar sin completar las series
            </button>
          ) : (
            <form onSubmit={finalizarSinCompletar} className="flex flex-col gap-2 rounded-xl border border-borde bg-hundido p-3">
              <label htmlFor={`n-${fila.id}`} className="text-sm font-semibold">
                ¿Por qué dejas este ejercicio con {seriesHoy.length} de {seriesObjetivo} series?
              </label>
              <textarea
                id={`n-${fila.id}`}
                rows={3}
                maxLength={NOTA_MAX}
                value={nota}
                onChange={(e) => { setNota(e.target.value); setError('') }}
                placeholder="Ej.: me dolió el hombro, no había máquina..."
                className={`${CAMPO} py-2`}
              />
              {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setAbierto(false); setError('') }} className={BOTON_SEC}>
                  Cancelar
                </button>
                <button type="submit" disabled={guardando} className={BOTON}>
                  {guardando ? 'Guardando...' : 'Finalizar ejercicio'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
        <button type="button" aria-expanded onClick={() => setManual(false)} className="min-h-11 text-sm font-semibold text-enlace">Plegar ejercicio</button>
      </div>
    </li>
  )
}

// Se dibuja cuando ya no queda ningún ejercicio pendiente: guarda el día UNA vez, sin tocar ningún botón.
function GuardadoAutomatico({ guardar, guardando, error }) {
  const hecho = useRef(false)
  useEffect(() => {
    if (hecho.current) return
    hecho.current = true
    guardar()
  })
  if (error) {
    return (
      <>
        <p role="alert" className="text-sm text-alerta">{error}</p>
        <button type="button" onClick={guardar} disabled={guardando} className={BOTON}>
          {guardando ? 'Guardando...' : 'Reintentar guardar el día'}
        </button>
      </>
    )
  }
  return <p role="status" className="text-center text-sm text-suave">Guardando el día como realizado...</p>
}

// Estado de guardado a la vista: qué está en la base y qué sigue solo en este dispositivo.
function EstadoGuardado({ series, pendientes, errores }) {
  if (!series && !pendientes && !errores) return null
  const texto = errores
    ? 'Hay registros que no se pudieron subir. Revisa el aviso de sincronización.'
    : pendientes
      ? `${pendientes} ${pendientes === 1 ? 'registro' : 'registros'} sin subir: solo ${pendientes === 1 ? 'está' : 'están'} en este dispositivo`
      : `✓ Todo guardado · ${series} ${series === 1 ? 'serie' : 'series'} esta semana`
  return <p role="status" className={`text-sm ${errores || pendientes ? 'text-alerta' : 'text-suave'}`}>{texto}</p>
}

// ---------------------------------------------------------------------
// Pantalla del día
// ---------------------------------------------------------------------
export default function EntrenarDia({ atleta = null }) {
  const { diaId } = useParams()
  const { perfil } = useAuth()
  // A quién pertenece lo que se anota y a dónde se vuelve (el atleta, o el entrenador registrando por él)
  const usuarioId = atleta?.id ?? perfil.id
  const base = atleta ? `/admin/atletas/${atleta.id}/entrenar` : '/atleta/entrenar'
  const nombreAtleta = atleta?.nombre_completo || 'el atleta'
  const textoVolver = atleta ? `Rutina de ${nombreAtleta}` : 'Mi rutina'
  const navigate = useNavigate()
  const ancho = useMediaQuery('(min-width: 1280px)') // con panel lateral: el cierre del día vive en el panel
  const [dia, setDia] = useState(null)
  // Si ya terminó este día esta semana: { fecha }. Entonces no puede volver a registrarlo.
  const [realizado, setRealizado] = useState(null)
  // Series y cierres de la semana, solo para el resumen de lectura de un día ya realizado
  const [datosSemana, setDatosSemana] = useState({ logs: [], cierres: [] })
  const [terminando, setTerminando] = useState(false)
  const [errorTerminar, setErrorTerminar] = useState('')
  // Nota opcional que se escribe antes de pulsar «Terminar rutina» (se guarda en routine_day_completions.nota)
  const [notaDia, setNotaDia] = useState('')
  const [logsHoy, setLogsHoy] = useState([])
  const [cierresHoy, setCierresHoy] = useState([])
  const [ultimaVez, setUltimaVez] = useState({})
  // Semana de descarga en curso (null si no hay)
  const [descarga, setDescarga] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  // Descanso entre series en curso. Se guarda en el teléfono para no perderlo al salir de la pantalla.
  const claveDescanso = `descanso:${usuarioId}:${diaId}`
  const [descanso, setDescanso] = useState(() => {
    try {
      const d = JSON.parse(localStorage.getItem(claveDescanso))
      return descansoVigente(d, Date.now()) ? d : null
    } catch { return null }
  })
  function ponerDescanso(d) {
    setDescanso(d)
    try {
      if (d) localStorage.setItem(claveDescanso, JSON.stringify(d))
      else localStorage.removeItem(claveDescanso)
    } catch { /* sin almacenamiento: solo dura mientras se ve la pantalla */ }
  }
  // Identificador de este entrenamiento. Si ya hay series de hoy, se reutiliza el
  // suyo; si no, se usa este nuevo. (La función dentro de useState se ejecuta solo una vez.)
  const [sesionNueva] = useState(() => crypto.randomUUID())
  // Opción (A/B) que el atleta eligió en esta pantalla, por día. Si no ha elegido, se lee la que dejó
  // guardada en este dispositivo hoy (opcionElegida.js); si tampoco hay, manda la primera disponible.
  const [elegidas, setElegidas] = useState({})

  // Al volver el internet o terminar de subir registros pendientes, la pantalla se recarga sola.
  const conectado = useConexion()
  // Peso, edad y sexo propios para las calorías estimadas del cardio (con copia para usar sin señal).
  const { datos: datosCardio, cargando: cargandoDatosCardio } = useDatosCardio(usuarioId, { cache: true })
  const { subidos, pendientes, errores } = useCola(usuarioId)
  const [guardadoEn, setGuardadoEn] = useState(null) // si se ve una copia guardada (sin conexión)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      // Con internet se lee de Supabase y se guarda una copia de este día; sin él se usa esa copia
      // (cargarConCache). La meta de la progresión se calcula acá con esas series guardadas.
      const r = await cargarConCache(usuarioId, `dia:${diaId}`, async () => {
        const res = await supabase
          .from('routine_days')
          .select(`
            id, routine_id, nombre, notas,
            routines ( modo_hibrido, usa_opciones, opcion_a_nombre, opcion_b_nombre, bloque_inicio, plan_competencia ),
            routine_exercises (
              id, orden, bloque, opcion, exercise_id, series, reps_min, reps_max, descanso_seg, peso_sugerido_kg, notas,
              progresion_tipo, escalera, motor_desde, fuerza_esquema, fuerza_semana_inicial, incremento_kg, peso_inicial_kg, porcentaje_rm, rm_referencia_kg, pausa_estiramiento,
              tiempo_seg,
              exercises ( nombre, grupo_muscular, pista_sensacion, video_url, tipo_ejercicio, es_isometrico )
            ),
            routine_cardio ( id, orden, opcion, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas )
          `)
          .eq('id', diaId)
          .maybeSingle()
        if (res.error) return { error: res.error }
        if (!res.data) return { d: null }

        const d = res.data
        d.routine_exercises.sort((a, b) => a.orden - b.orden)
        d.routine_cardio.sort((a, b) => a.orden - b.orden)
        const idsFilas = d.routine_exercises.map((x) => x.id)
        const idsEjercicios = d.routine_exercises.map((x) => x.exercise_id)
        // Lo anotado esta semana en este día. «Última vez» y la meta salen de lo ANTERIOR a su primera serie.
        const hoy = await supabase.from('routine_logs').select(COLUMNAS_LOG)
          .eq('user_id', usuarioId).in('routine_exercise_id', idsFilas)
          .gte('realizado_en', inicioDeFechaISO(inicioSemanaISO())).order('numero_serie')
        if (hoy.error) return { error: hoy.error }
        const inicio = hoy.data.reduce((min, l) => (Date.parse(l.realizado_en) < Date.parse(min) ? l.realizado_en : min), inicioDeHoyISO())

        const [previos, cierres, completado, des, musculos, grupos] = await Promise.all([
          // Últimas series de CADA ejercicio por separado (migración 21): así la meta de la
          // progresión no se pierde aunque pasen semanas sin entrenar un ejercicio.
          supabase.rpc('ultimas_series_por_ejercicio', {
            p_user_id: usuarioId, p_exercise_ids: idsEjercicios, p_antes: inicio,
          }),
          // Ejercicios que el atleta finalizó esta semana sin completar las series (con su nota)
          supabase.from('exercise_closures').select('id, routine_exercise_id, fecha, nota, series_hechas, series_objetivo')
            .eq('user_id', usuarioId).gte('fecha', inicioSemanaISO()).in('routine_exercise_id', idsFilas),
          // ¿Ya terminó este día en la semana actual (lunes a domingo, fecha local)?
          supabase.from('routine_day_completions').select('fecha, opcion, nota')
            .eq('user_id', usuarioId).eq('routine_day_id', diaId).eq('semana_inicio', inicioSemanaISO()).maybeSingle(),
          // ¿Hay una semana de descarga en curso hoy (fecha local)?
          cargarDescargaVigente(usuarioId, fechaLocalISO()),
          // «Qué debo sentir»: músculos de cada ejercicio del día y sus nombres (lectura libre para autenticados)
          supabase.from('exercise_muscles').select('exercise_id, muscle, factor').in('exercise_id', idsEjercicios),
          supabase.from('muscle_groups').select('codigo, nombre'),
        ])
        const errorBD = previos.error ?? cierres.error ?? completado.error ?? des.errorBD
        if (errorBD) return { error: errorBD }

        const errorMotores = await cargarDatosMotores(usuarioId, d.routine_exercises, inicio, d.routines?.bloque_inicio, d.routine_id, d.routines?.plan_competencia)
        if (errorMotores) return { error: errorMotores }

        // Los músculos son un extra: si fallan, el día se entrena igual (solo sin esa parte de la tarjeta).
        const mapaMusculos = musculosPorEjercicio(musculos.error || grupos.error ? [] : musculos.data, grupos.data)
        for (const fila of d.routine_exercises) {
          if (fila.exercises) fila.exercises.musculos = mapaMusculos.get(fila.exercise_id) ?? null
        }

        // Día ya realizado: se traen las series y cierres de la SEMANA (el atleta pudo entrenarlo
        // en varios días antes de pulsar "Terminar rutina") para mostrar un resumen de lectura.
        // Es una consulta aparte y solo ocurre en este caso; la base solo le devuelve lo suyo (RLS).
        let semana = { logs: [], cierres: [] }
        if (completado.data) {
          const desde = inicioDeFechaISO(inicioSemanaISO())
          const hasta = inicioDeFechaISO(inicioSemanaSiguienteISO())
          const [logsSemana, cierresSemana] = await Promise.all([
            supabase.from('routine_logs').select(COLUMNAS_LOG)
              .eq('user_id', usuarioId).in('routine_exercise_id', idsFilas)
              .gte('realizado_en', desde).lt('realizado_en', hasta).order('realizado_en').limit(500),
            supabase.from('exercise_closures').select('id, routine_exercise_id, fecha, nota, series_hechas, series_objetivo')
              .eq('user_id', usuarioId).in('routine_exercise_id', idsFilas)
              .gte('fecha', inicioSemanaISO()).lt('fecha', inicioSemanaSiguienteISO()),
          ])
          const errorSemana = logsSemana.error ?? cierresSemana.error
          if (errorSemana) return { error: errorSemana }
          semana = { logs: logsSemana.data, cierres: cierresSemana.data }
        }

        return {
          d, previos: previos.data, logsHoy: hoy.data, cierresHoy: cierres.data,
          completado: completado.data, descarga: des.descarga, datosSemana: semana,
          fechaCache: fechaLocalISO(), semanaCache: inicioSemanaISO(),
        }
      })
      if (cancelado) return
      if (r.error) {
        setError(r.error.sinCache
          ? 'Sin conexión. Abre este día una vez con internet para poder entrenarlo sin señal.'
          : 'No se pudo cargar el entrenamiento.')
        setCargando(false)
        return
      }
      if (!r.d) { setDia(null); setError(''); setCargando(false); return }

      const hoyISO = fechaLocalISO()
      const semanaISO = inicioSemanaISO()
      const d = r.d
      const idsFilas = d.routine_exercises.map((x) => x.id)
      // 1) la copia se ajusta a hoy (si es de otro día, lo de ayer pasa a ser "última vez"); 2) se le
      // suma lo hecho sin señal que aún no sube (series, ejercicios finalizados, día terminado).
      const base = ajustarCopiaDia(r, hoyISO, semanaISO)
      const cola = await leerCola(usuarioId)
      if (cancelado) return
      const u = unirPendientesDia(base, cola, { idsFilas, diaId, hoy: hoyISO, semana: semanaISO })

      // Resumen del día realizado: lo guardado de la semana + lo de hoy (puede ser un cierre pendiente)
      const ids = new Set()
      const logsSemana = [...r.datosSemana.logs, ...u.logsHoy].filter((l) => !ids.has(l.id) && ids.add(l.id))
      const vistos = new Set()
      const cierresSemana = [...r.datosSemana.cierres, ...u.cierresHoy]
        .filter((c) => !vistos.has(c.routine_exercise_id) && vistos.add(c.routine_exercise_id))

      setDia(d)
      setDatosSemana({ logs: logsSemana, cierres: cierresSemana })
      setLogsHoy(u.logsHoy)
      setCierresHoy(u.cierresHoy)
      setRealizado(u.completado)
      // Con plan de competencia vigente no se muestra la descarga: la del plan es la única.
      setDescarga(semanaDelPlan(d.routines?.plan_competencia, hoyISO) ? null : base.descarga)
      setUltimaVez(calcularUltimaVez(u.previos, semanaISO))
      setGuardadoEn(r.desdeCache ? r.guardadoEn : null)
      setError('')
      setCargando(false)
    }
    cargar()
    return () => { cancelado = true }
  }, [diaId, usuarioId, version, conectado, subidos])

  if (cargando) return <p className="text-suave">Cargando entrenamiento...</p>
  if (error) return <p role="alert" className="text-alerta">{error}</p>
  if (!dia) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-suave">No encontramos este día de entrenamiento.</p>
        <Link to={base} className="text-enlace">‹ Volver a {atleta ? `la rutina de ${nombreAtleta}` : 'mi rutina'}</Link>
      </div>
    )
  }

  // Opciones A/B (migración 43): el día se muestra con los ejercicios y el cardio de UNA sola opción.
  //   - Un día ya terminado se ve con la opción con la que se terminó (sin dato = A).
  //   - Si ya hay series de hoy en una opción, esa manda: A y B no se mezclan en un mismo entrenamiento.
  //   - Sin opciones en la rutina, o con una sola con contenido, no hay nada que elegir (todo es A).
  const rutinaOpciones = dia.routines
  const opciones = opcionesDelDia(dia, rutinaOpciones)
  const opcionConSeriesHoy = opcionConSeries(dia.routine_exercises, logsHoy)
  const opcionActiva = realizado
    ? opcionDe({ opcion: realizado.opcion })
    : opcionVigente({ opciones, elegida: elegidas[diaId] ?? leerOpcionElegida(diaId, fechaLocalISO()), conSeries: opcionConSeriesHoy })
  const filasDia = filasDeOpcion(dia.routine_exercises, opcionActiva)
  const cardioDia = filasDeOpcion(dia.routine_cardio, opcionActiva)
  const hayOpciones = usaOpciones(rutinaOpciones) && opciones.length > 1

  function elegirOpcion(opcion) {
    setElegidas((e) => ({ ...e, [diaId]: opcion }))
    guardarOpcionElegida(diaId, fechaLocalISO(), opcion)
  }

  // Día ya realizado esta semana: aviso + resumen corto de solo lectura (no se puede registrar,
  // borrar ni reabrir nada; el trigger bloquear_dia_realizado también lo impide en la base).
  if (realizado) {
    const resumenHecho = resumenDiaRealizado(filasDia, datosSemana.logs, datosSemana.cierres, Boolean(dia.routines?.modo_hibrido))
    const opcionHecha = textoOpcionHecha(rutinaOpciones, realizado.opcion)
    return (
      <div className="flex flex-col gap-4">
        <Link to={base} className="text-sm text-enlace">‹ {textoVolver}</Link>
        <div role="status" className={`${TARJETA} border-exito/50`}>
          <h2 className="text-xl font-bold">{dia.nombre}</h2>
          <p className="mt-1 font-semibold text-exito">Día realizado ✓</p>
          {opcionHecha && <p className="mt-1 text-sm">{atleta ? 'Se trabajó' : 'Lo trabajaste'} con la {opcionHecha}.</p>}
          <p className="mt-1 text-sm text-suave">
            {atleta ? 'Lo completó' : 'Lo completaste'} el {formatearFecha(realizado.fecha)}. {atleta ? 'Podrá volver a entrenarlo' : 'Podrás volver a entrenarlo'} desde el {formatearFecha(inicioSemanaSiguienteISO())}.
          </p>
        </div>
        <EstadoGuardado series={datosSemana.logs.length} pendientes={pendientes} errores={errores} />
        <LogrosDelDia usuarioId={usuarioId} logs={datosSemana.logs} ejercicioIds={[...new Set(filasDia.map((f) => f.exercise_id))]} />
        <ResumenDiaRealizado resumen={resumenHecho} nota={realizado.nota} />
        <SeccionCardioAtleta cardio={cardioDia} datos={datosCardio} cargando={cargandoDatosCardio} userId={usuarioId} diaId={diaId} />
        <Link to={base} className={`${BOTON_SEC} flex items-center justify-center`}>
          Volver a {atleta ? 'la rutina' : 'mi rutina'}
        </Link>
      </div>
    )
  }

  const sesionId = logsHoy.find((l) => l.sesion_id)?.sesion_id ?? sesionNueva

  // Estado de cada ejercicio (completo / finalizado con nota / pendiente) y de la rutina del día
  const estados = filasDia.map((fila) => {
    const hechas = logsHoy.filter((l) => l.routine_exercise_id === fila.id).length
    const objetivo = seriesObjetivoDe(fila, ultimaVez[fila.exercise_id], descarga)
    return estadoEjercicio(hechas, objetivo, cierresHoy.find((c) => c.routine_exercise_id === fila.id))
  })
  const resumen = resumenRutinaDia(estados, cardioDia.length)
  // El primero sin completar ni finalizar, en el orden en que se muestran (por bloques).
  const actualId = agruparPorBloque(filasDia, Boolean(dia.routines?.modo_hibrido))
    .flatMap((g) => g.filas)
    .find((fila) => {
      const hechas = logsHoy.filter((l) => l.routine_exercise_id === fila.id).length
      return hechas < seriesObjetivoDe(fila, ultimaVez[fila.exercise_id], descarga)
        && !cierresHoy.some((c) => c.routine_exercise_id === fila.id)
    })?.id
  // Rutina híbrida: los ejercicios se muestran en dos bloques (halterofilia y musculación)
  const hibrido = Boolean(dia.routines?.modo_hibrido)
  const grupos = agruparPorBloque(filasDia, hibrido)

  // Cierra el día: queda registrado como realizado en esta semana y se bloquea repetirlo.
  async function terminarRutina() {
    const validacion = validarNotaDia(notaDia)
    if (!validacion.ok) return setErrorTerminar(validacion.mensaje)
    setTerminando(true)
    setErrorTerminar('')
    // Sin señal el día queda terminado en el teléfono y se sube solo. La cola respeta el orden: las
    // series anotadas antes suben ANTES que este cierre (si no, el trigger de la base las rechazaría).
    // Fecha del entrenamiento: la de lo último anotado (puede ser de otro día de esta semana).
    const fecha = (!resumen.soloCardio && [
      ...logsHoy.map((l) => fechaLocalISO(new Date(l.realizado_en))),
      ...cierresHoy.map((c) => c.fecha).filter(Boolean),
    ].sort().at(-1)) || fechaLocalISO()
    const r = await registrar({
      userId: usuarioId,
      tipo: 'dia',
      fecha,
      payload: {
        user_id: usuarioId,
        routine_day_id: dia.id,
        fecha,
        semana_inicio: inicioSemanaISO(),
        ejercicios_completos: resumen.completos,
        ejercicios_finalizados: resumen.cerrados,
        // Día solo de cardio (migración 54): no tiene ejercicios que contar
        ...(resumen.soloCardio ? { bloques_cardio: cardioDia.length } : {}),
        // Solo si el atleta escribió una nota (opcional): queda null en las demás
        ...(validacion.nota ? { nota: validacion.nota } : {}),
        // Solo si la rutina usa opciones: se guarda con cuál terminó el día (en las demás queda null, como siempre).
        ...(usaOpciones(rutinaOpciones) ? { opcion: opcionActiva } : {}),
      },
    })
    // 'subido' incluye "ya estaba registrado" (23505): se trata como éxito
    if (r.estado === 'rechazado' || r.estado === 'sin_almacen') {
      setTerminando(false)
      return setErrorTerminar('No se pudo cerrar la rutina. Revisa tu conexión e inténtalo de nuevo.')
    }
    // Día solo de cardio (con botón): vuelve a la lista. Los demás se quedan y muestran «Día realizado ✓».
    if (resumen.soloCardio) return navigate(base, { state: { rutinaCompletada: dia.nombre } })
    setTerminando(false)
    setVersion((v) => v + 1)
  }

  const campoNota = (
    <div className="flex flex-col gap-1">
      <label htmlFor="nota-dia" className="text-sm text-suave">Nota del entrenamiento (opcional){resumen.soloCardio ? '' : ': escríbela antes de la última serie'}</label>
      <textarea
        id="nota-dia"
        rows={3}
        maxLength={NOTA_MAX}
        value={notaDia}
        onChange={(e) => { setNotaDia(e.target.value); setErrorTerminar('') }}
        placeholder="Ej.: cómo te sentiste, molestias, energía, algo para tu entrenador..."
        className={`${CAMPO} py-2`}
      />
      <p className="text-right text-xs text-suave">{notaDia.length} / {NOTA_MAX}</p>
    </div>
  )

  const cierreDelDia = resumen.soloCardio ? (
    <>
      {campoNota}
      {errorTerminar && <p role="alert" className="text-sm text-alerta">{errorTerminar}</p>}
      <button type="button" onClick={terminarRutina} disabled={terminando} className={BOTON}>
        {terminando ? 'Guardando...' : 'Terminar rutina'}
      </button>
    </>
  ) : resumen.terminada ? (
    <GuardadoAutomatico guardar={terminarRutina} guardando={terminando} error={errorTerminar} />
  ) : (
    <>
      {resumen.total > 0 && (
        <>
          {campoNota}
          <p className="text-center text-sm text-suave">
            {atleta ? 'Le' : 'Te'} {resumen.pendientes === 1 ? 'falta 1 ejercicio' : `faltan ${resumen.pendientes} ejercicios`} por completar o finalizar. Al terminar, el día se guarda solo y ya no se puede modificar.
          </p>
        </>
      )}
      <Link to={base} className={`${BOTON_SEC} flex items-center justify-center`}>
        Volver a {atleta ? 'la rutina' : 'mi rutina'}
      </Link>
    </>
  )

  // Panel lateral (solo escritorio ancho): avance del día, salto a cada ejercicio y cierre del día.
  const detalle = grupos.flatMap((g) => g.filas).map((fila) => {
    const hechas = logsHoy.filter((l) => l.routine_exercise_id === fila.id).length
    const objetivo = seriesObjetivoDe(fila, ultimaVez[fila.exercise_id], descarga)
    return { id: fila.id, nombre: fila.exercises.nombre, hechas, objetivo, estado: estadoEjercicio(hechas, objetivo, cierresHoy.find((c) => c.routine_exercise_id === fila.id)) }
  })
  const avanzados = resumen.completos + resumen.cerrados
  function irAEjercicio(id) {
    const reducir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById(`ejercicio-${id}`)?.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' })
  }
  const panel = (
    <>
      <div className={TARJETA}>
        <p className="text-xs font-semibold uppercase tracking-widest text-suave">{atleta ? 'Su día' : 'Tu día'}</p>
        <p className="mt-1 text-lg font-bold">{resumen.soloCardio ? 'Día de cardio' : `${avanzados} de ${resumen.total} ejercicios`}</p>
        {resumen.total > 0 && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-borde" role="progressbar" aria-label="Ejercicios del día" aria-valuemin={0} aria-valuemax={resumen.total} aria-valuenow={avanzados}>
            <div className="h-full rounded-full bg-exito transition-[width] motion-reduce:transition-none" style={{ width: `${(avanzados / resumen.total) * 100}%` }} />
          </div>
        )}
        <ul className="mt-3 flex flex-col gap-1">
          {detalle.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => irAEjercicio(d.id)} className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-sm hover:bg-elevada">
                <span className="truncate">{d.nombre}</span>
                <span className={`whitespace-nowrap font-semibold ${d.estado === 'completo' ? 'text-exito' : d.estado === 'cerrado' ? 'text-alerta' : 'text-suave'}`}>
                  {d.estado === 'cerrado' ? 'Finalizado' : `${d.hechas}/${d.objetivo}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {ancho && cierreDelDia}
    </>
  )

  return (
    <DosZonas lado="derecha" etiqueta="Resumen del día" lateral={panel}>
      <div>
        <Link to={base} className="text-sm text-enlace">‹ {textoVolver}</Link>
        <h2 className="text-xl font-bold">{dia.nombre}</h2>
        {dia.notas && <p className="text-sm text-suave">{dia.notas}</p>}
        {resumen.total > 0 && (
          <div className="my-2">
            <p className="text-sm font-semibold">{resumen.total - resumen.pendientes} de {resumen.total} {resumen.total === 1 ? 'ejercicio' : 'ejercicios'}</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-hundido" role="progressbar" aria-label="Ejercicios terminados" aria-valuemin={0} aria-valuemax={resumen.total} aria-valuenow={resumen.total - resumen.pendientes}>
              <div className="h-full rounded-full bg-primario" style={{ width: `${((resumen.total - resumen.pendientes) / resumen.total) * 100}%` }} />
            </div>
          </div>
        )}
        <EstadoGuardado series={logsHoy.length} pendientes={pendientes} errores={errores} />
      </div>

      {/* Opciones A/B: solo aparece si el día tiene contenido en las dos. La opción con series de hoy bloquea la otra. */}
      {hayOpciones && (
        <section className="flex flex-col gap-2" aria-label="Opción de entrenamiento">
          <SelectorOpcion
            rutina={rutinaOpciones}
            opciones={opciones}
            valor={opcionActiva}
            onCambio={elegirOpcion}
            detalles={Object.fromEntries(opciones.map((o) => [o, textoConteo(conteoOpcion(dia, o))]))}
            bloqueada={opcionConSeriesHoy}
          />
          <p className="text-sm text-suave">
            {opcionConSeriesHoy
              ? `Ya anotaste series esta semana en la ${etiquetaOpcion(rutinaOpciones, opcionConSeriesHoy)}. Para cambiar de opción, borra primero esas series.`
              : 'Elige dónde entrenas hoy. Las dos opciones cuentan igual para tu semana.'}
          </p>
        </section>
      )}

      {resumen.terminada && !resumen.soloCardio && (
        <div role="status" className="rounded-2xl border border-exito/40 bg-exito/10 p-4 text-exito">
          <p className="text-lg font-bold">¡Rutina del día completada! ✓</p>
          <p className="text-sm">
            {resumen.completos} {resumen.completos === 1 ? 'ejercicio completo' : 'ejercicios completos'}
            {resumen.cerrados > 0 && ` · ${resumen.cerrados} ${resumen.cerrados === 1 ? 'finalizado' : 'finalizados'} con nota`}
          </p>
        </div>
      )}

      <AvisoDescarga descarga={descarga} hoy={fechaLocalISO()} />
      <NotaDatosGuardados guardadoEn={guardadoEn} />

      {hibrido && (
        <p className={`${TARJETA} text-sm`}>
          <span className="font-semibold">Sesión híbrida:</span> {textoBloques(filasDia)}. Primero halterofilia y después musculación.
        </p>
      )}

      {grupos.map((grupo) => (
        <section key={grupo.valor ?? 'unico'} className="flex flex-col gap-3" aria-label={grupo.titulo ?? undefined}>
          {grupo.titulo && (
            <h3 className={`border-l-4 pl-3 text-lg font-bold ${grupo.valor === 'halterofilia' ? 'border-halterofilia' : 'border-musculacion'}`}>
              Bloque de {grupo.titulo.toLowerCase()}
              <span className="ml-2 text-sm font-normal text-suave">
                {grupo.filas.length} {grupo.filas.length === 1 ? 'ejercicio' : 'ejercicios'}
              </span>
            </h3>
          )}
          <ul className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            {grupo.filas.map((fila) => (
              <EjercicioEntrenamiento
                key={fila.id}
                fila={fila}
                esActual={fila.id === actualId}
                bloque={hibrido ? grupo.valor : null}
                seriesHoy={logsHoy.filter((l) => l.routine_exercise_id === fila.id)}
                ultimaVez={ultimaVez[fila.exercise_id]}
                cierre={cierresHoy.find((c) => c.routine_exercise_id === fila.id)}
                descarga={descarga}
                userId={usuarioId}
                sesionId={sesionId}
                onCambio={() => setVersion((v) => v + 1)}
                onDescanso={ponerDescanso}
              />
            ))}
          </ul>
        </section>
      ))}

      {/* El cardio va aparte de los ejercicios de fuerza: solo se ve lo asignado y sus calorías estimadas. */}
      <SeccionCardioAtleta cardio={cardioDia} datos={datosCardio} cargando={cargandoDatosCardio} userId={usuarioId} diaId={diaId} />

      {!ancho && cierreDelDia}
      {descanso && filasDia.some((f) => f.id === descanso.filaId) && (
        <>
          <div aria-hidden="true" className="h-52" /> {/* para que la barra no tape el final de la página */}
          <CronometroDescanso descanso={descanso} onCambio={ponerDescanso} />
        </>
      )}
    </DosZonas>
  )
}
