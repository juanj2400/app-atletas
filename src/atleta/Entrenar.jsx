// =====================================================================
// Entrenar — el atleta ve su rutina ACTIVA y elige qué día entrenar hoy.
// Si el entrenador aún no le asignó una (o está en borrador), no aparece nada:
// lo decide la base de datos (RLS), no esta pantalla.
//
// MODO ENTRENADOR: con la prop `atleta` ({ id, nombre_completo }) el entrenador ve la rutina ACTIVA de ese atleta
// y elige el día que va a registrar POR él (entrenamiento presencial). Los enlaces van a `/admin/atletas/<id>/entrenar`.
//
// Novedad: si llega aquí justo después de guardar el check-in, muestra un aviso.
// El aviso viaja en "location.state" (un dato que se pasa al navegar).
// =====================================================================
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { TARJETA } from '../lib/estilos'
import { formatearFecha, inicioDeFechaISO, inicioSemanaISO } from '../lib/fechas'
import { textoBloques } from '../lib/bloques'
import { conteoOpcion, etiquetaOpcion, filasDeOpcion, opcionesDelDia, textoConteo, textoOpcionHecha } from '../lib/opcionesRutina'
import { useHoy } from '../lib/useHoy'
import { cargarDescargaVigente } from '../lib/cargarDescarga'
import { cargarConCache } from '../lib/cacheOffline'
import { leerCola } from '../lib/colaOffline'
import { descargaVigenteHoy, unirDiasPendientes } from '../lib/vistaOffline'
import { useConexion } from '../lib/useConexion'
import { useCola } from '../lib/useCola'
import AvisoDescarga from '../components/AvisoDescarga'
import NotaDatosGuardados from '../components/NotaDatosGuardados'
import AvisoNotaEntrenador from '../components/AvisoNotaEntrenador'
import CicloActual from './CicloActual'

export default function Entrenar({ atleta = null }) {
  const { perfil } = useAuth()
  const usuarioId = atleta?.id ?? perfil.id
  const base = atleta ? `/admin/atletas/${atleta.id}/entrenar` : '/atleta/entrenar'
  const nombreAtleta = atleta?.nombre_completo || 'el atleta'
  const { state } = useLocation()
  const [rutina, setRutina] = useState(null)
  // Días de la rutina que ya terminó ESTA semana (lunes a domingo, fecha local)
  const [realizados, setRealizados] = useState([])
  // Series anotadas esta semana (para marcar los días «a medias»)
  const [series, setSeries] = useState([])
  // Semana de descarga en curso (null si no hay); el entrenador la activa desde la ficha
  const [descarga, setDescarga] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [guardadoEn, setGuardadoEn] = useState(null) // si se ve una copia guardada (sin conexión)

  // useHoy hace que la pantalla se redibuje al cambiar el día; así, al llegar el lunes
  // los días vuelven a quedar disponibles aunque la app haya quedado abierta.
  const hoy = useHoy()
  const semana = inicioSemanaISO()
  // Al volver el internet o terminar de subir registros pendientes, la pantalla se recarga sola.
  const conectado = useConexion()
  const { subidos } = useCola(usuarioId)

  useEffect(() => {
    let cancelado = false
    // Con internet se lee de Supabase y se guarda copia; sin él se usa la última copia (cargarConCache).
    cargarConCache(usuarioId, 'entrenar', async () => {
      const [res, comp, des, log] = await Promise.all([
        supabase
          .from('routines')
          .select('id, nombre, objetivo, notas, modo_hibrido, usa_opciones, opcion_a_nombre, opcion_b_nombre, routine_days ( id, orden, nombre, notas, routine_exercises ( id, bloque, opcion, exercises ( nombre, grupo_muscular, tipo_ejercicio ) ), routine_cardio ( id, opcion ) )')
          .eq('user_id', usuarioId)
          .eq('estado', 'activa')
          .maybeSingle(),
        supabase
          .from('routine_day_completions')
          .select('routine_day_id, fecha, opcion')
          .eq('user_id', usuarioId)
          .eq('semana_inicio', semana),
        cargarDescargaVigente(usuarioId, hoy),
        supabase
          .from('routine_logs')
          .select('id, routine_exercise_id')
          .eq('user_id', usuarioId)
          .gte('realizado_en', inicioDeFechaISO(semana)),
      ])
      const errorBD = res.error ?? comp.error ?? des.errorBD
      if (errorBD) return { error: errorBD }
      return { rutina: res.data, realizados: comp.data, descarga: des.descarga, series: log.data ?? [], semanaCache: semana }
    }).then(async (r) => {
      const cola = await leerCola(usuarioId) // días terminados sin señal que aún no suben
      if (cancelado) return
      if (r.error) {
        setError(r.error.sinCache
          ? 'Sin conexión. Abre esta pantalla una vez con internet para poder usarla sin señal.'
          : 'No se pudo cargar la rutina.')
      } else {
        setRutina(r.rutina)
        // Los días realizados de una copia vieja solo valen si es la misma semana
        setRealizados(unirDiasPendientes(r.semanaCache === semana ? r.realizados : [], cola, semana))
        setDescarga(descargaVigenteHoy(r.descarga, hoy))
        // Se suman las series que siguen sin subir (sin repetir las que ya están en la base).
        const porId = new Map((r.semanaCache === semana ? r.series ?? [] : []).map((s) => [s.id, s]))
        cola.filter((i) => i.tipo === 'serie' && i.payload.realizado_en >= inicioDeFechaISO(semana))
          .forEach((i) => porId.set(i.payload.id, i.payload))
        setSeries([...porId.values()])
        setGuardadoEn(r.desdeCache ? r.guardadoEn : null)
        setError('')
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [usuarioId, semana, hoy, conectado, subidos])

  const aviso = state?.rutinaCompletada ? (
    <p role="status" className="rounded-xl border border-exito/40 bg-exito/10 p-3 font-semibold text-exito">
      ¡Rutina del día completada! ✓ Terminaste «{state.rutinaCompletada}».
    </p>
  ) : state?.checkInGuardado ? (
    <p role="status" className="rounded-xl border border-borde bg-superficie p-3 text-enlace">
      Check-in guardado. ¡Buen entrenamiento!
    </p>
  ) : null

  if (cargando) return <p className="text-suave">{atleta ? 'Cargando la rutina...' : 'Cargando tu rutina...'}</p>
  if (error) return <p role="alert" className="text-alerta">{error}</p>
  if (!rutina) {
    return (
      <div className="flex flex-col gap-4">
        {aviso}
        {!atleta && <CicloActual />}
      <AvisoDescarga descarga={descarga} hoy={hoy} />
      <NotaDatosGuardados guardadoEn={guardadoEn} />
      {!atleta && <AvisoNotaEntrenador usuarioId={usuarioId} hoy={hoy} />}
        <div className={TARJETA}>
          <h2 className="text-xl font-bold">Entrenar</h2>
          <p className="mt-1 text-suave">
            {atleta ? `${nombreAtleta} no tiene una rutina activa. Actívala desde su ficha (pestaña Entreno).` : 'Tu entrenador aún no te ha asignado una rutina.'}
          </p>
        </div>
      </div>
    )
  }

  const dias = [...rutina.routine_days].sort((a, b) => a.orden - b.orden)
  const hechos = dias.filter((d) => realizados.some((r) => r.routine_day_id === d.id)).length

  return (
    <div className="flex flex-col gap-4">
      {aviso}
      {!atleta && <CicloActual />}
      <AvisoDescarga descarga={descarga} hoy={hoy} />
      <NotaDatosGuardados guardadoEn={guardadoEn} />
      {!atleta && <AvisoNotaEntrenador usuarioId={usuarioId} hoy={hoy} />}
      <div className={`${TARJETA} flex flex-col gap-3`}>
        <div>
          <h2 className="text-xl font-bold md:text-2xl">{rutina.nombre}</h2>
          {rutina.objetivo && <p className="text-sm text-suave">Objetivo: {rutina.objetivo}</p>}
          {rutina.notas && <p className="mt-1 text-sm">{rutina.notas}</p>}
        </div>
        {/* Progreso de la semana: mismos números de antes, ahora con barra. */}
        <div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-suave">Esta semana</span>
            <span className="font-semibold">{hechos} de {dias.length} días realizados</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-hundido" role="progressbar" aria-label="Días realizados esta semana" aria-valuemin={0} aria-valuemax={dias.length} aria-valuenow={hechos}>
            <div className="h-full rounded-full bg-primario" style={{ width: `${dias.length ? (hechos / dias.length) * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      <p className="text-sm text-suave">{atleta ? `Elige el día que ${nombreAtleta} va a entrenar hoy.` : 'Elige el día que vas a entrenar hoy.'}</p>
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {dias.map((d) => {
          const hecho = realizados.find((r) => r.routine_day_id === d.id)
          // Opciones A/B (migración 43): si el día tiene las dos se muestran por separado; si no, todo es una sola lista.
          const opcionesDia = opcionesDelDia(d, rutina)
          const filasMostradas = filasDeOpcion(d.routine_exercises, opcionesDia[0])
          const cardioMostrado = filasDeOpcion(d.routine_cardio, opcionesDia[0])
          // Día ya realizado esta semana: marcado; se puede abrir SOLO para ver su resumen
          // (EntrenarDia no deja registrar nada hasta el lunes).
          if (hecho) {
            const opcionHecha = textoOpcionHecha(rutina, hecho.opcion)
            return (
              <li key={d.id}>
                <Link to={`${base}/${d.id}`} className={`${TARJETA} flex h-full items-center justify-between gap-2 border-exito/40 transition-colors hover:bg-elevada`}>
                  <div>
                    <p className="font-semibold">{d.nombre}</p>
                    <p className="text-sm text-suave">
                      Realizado el {formatearFecha(hecho.fecha)}{opcionHecha ? ` (${opcionHecha})` : ''}. Toca para ver lo que {atleta ? 'hizo' : 'hiciste'}.
                    </p>
                  </div>
                  <span className="whitespace-nowrap text-sm font-bold text-exito">Realizado ✓</span>
                </Link>
              </li>
            )
          }
          const idsDia = new Set(d.routine_exercises.map((f) => f.id))
          const anotadas = series.filter((s) => idsDia.has(s.routine_exercise_id)).length
          return (
          <li key={d.id}>
            <Link to={`${base}/${d.id}`} className={`${TARJETA} flex h-full items-center justify-between gap-2 transition-colors hover:bg-elevada ${anotadas > 0 ? 'border-primario' : ''}`}>
              <div>
                <p className="font-semibold">{d.nombre}</p>
                {opcionesDia.length > 1 ? (
                  // Día con opciones A y B: el atleta ve las dos y elige al abrirlo.
                  opcionesDia.map((o) => (
                    <p key={o} className="text-sm text-suave">{etiquetaOpcion(rutina, o)}: {textoConteo(conteoOpcion(d, o))}</p>
                  ))
                ) : (
                  <p className="text-sm text-suave">
                    {(filasMostradas.length > 0 || cardioMostrado.length === 0) && `${filasMostradas.length} ${filasMostradas.length === 1 ? 'ejercicio' : 'ejercicios'}`}
                    {rutina.modo_hibrido && filasMostradas.length > 0 && ` · ${textoBloques(filasMostradas)}`}
                    {cardioMostrado.length > 0 && `${filasMostradas.length > 0 ? ' · ' : ''}${cardioMostrado.length} ${cardioMostrado.length === 1 ? 'bloque de cardio' : 'bloques de cardio'}`}
                  </p>
                )}
                {d.notas && <p className="text-sm text-suave">{d.notas}</p>}
                {anotadas > 0 && <p className="text-sm font-semibold text-enlace">A medias: {anotadas} {anotadas === 1 ? 'serie guardada' : 'series guardadas'}</p>}
              </div>
              {anotadas > 0
                ? <span className="whitespace-nowrap font-bold text-enlace">Seguir ›</span>
                : <span className="text-xl text-enlace" aria-hidden="true">›</span>}
            </Link>
          </li>
          )
        })}
      </ul>
    </div>
  )
}
