// =====================================================================
// DetalleAtleta — pantalla del entrenador para UN atleta (/admin/atletas/:id).
//
// Como la ficha tiene muchas secciones, se ordena en CINCO pestañas según la tarea:
//   - Resumen:    las NOVEDADES desde tu última visita (migración 42), el PANEL general y los check-ins.
//   - Entreno:    planificar (rutinas, cargas, volumen, descarga, ciclos).
//   - Progreso:   analizar (entrenamientos, récords, mediciones, bloques, periodos).
//   - Nutrición:  plan nutricional, comidas del día y calorías.
//   - Ficha:      lo que se cambia poco (datos personales, lesiones, equipo, lista negra).
// Lo ocasional (descarga, ciclos, bloques, periodos) nace plegado y se abre solo si llegas desde un enlace.
// Al abrir la ficha siempre se ve el panel. Cada tarjeta del panel (y cada "chip" del índice
// de las otras pestañas) lleva directo a su sección: cambia de pestaña y baja hasta ella
// (`irA`). La barra de pestañas queda fija arriba para volver al panel en cualquier momento.
// La pestaña activa vive en la URL (`?pestana=entrenamiento|progreso|nutricion|ficha`; sin parámetro = Resumen) y, en
// escritorio ancho, también la sección elegida (`&seccion=records`, el id sin el prefijo «seccion-»):
// al recargar o al volver de otra pantalla se queda donde estabas. El antiguo `?pestana=cuerpo` abre Nutrición.
// ESCRITORIO (>= 1280 px): marco de dos zonas (`DosZonas`). A la izquierda un panel fijo con los datos del atleta y la
// navegación (pestañas y, dentro de la activa, sus secciones); a la derecha se ve UNA sección a la vez (las demás
// quedan montadas pero ocultas, así no se pierde lo escrito). En celular todo sigue como antes: pestañas arriba y secciones apiladas.
// Si el editor de comidas tiene cambios sin guardar, `irA` pregunta antes de cambiar de
// pestaña (al cambiar de pestaña esa sección se cierra y el borrador se perdería).
// =====================================================================
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import DosZonas from '../components/DosZonas'
import Plegable from '../components/Plegable'
import { BOTON, BOTON_SEC, CONTENIDO_ADMIN_AMPLIO, TARJETA } from '../lib/estilos'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useHoy } from '../lib/useHoy'
import { edadEnFecha } from '../lib/cumpleanos'
import Mediciones from './Mediciones'
import PlanNutricional from './PlanNutricional'
import PlanComidas from './PlanComidas'
import RutinasAtleta from './RutinasAtleta'
import DescargaAtleta from './DescargaAtleta'
import InformeAtleta from './InformeAtleta'
import ResumenMensualAtleta from './ResumenMensualAtleta'
import CiclosAtleta from './CiclosAtleta'
import ListaNegraAtleta from './ListaNegraAtleta'
import InventarioAtleta from './InventarioAtleta'
import VolumenMuscular from './VolumenMuscular'
import HistorialEntrenamiento from './HistorialEntrenamiento'
import HistorialRutina from './HistorialRutina'
import CargasAtleta from './CargasAtleta'
import HistorialBloques from './HistorialBloques'
import FechaNacimientoAtleta from './FechaNacimientoAtleta'
import PerfilFisicoAtleta from './PerfilFisicoAtleta'
import LesionesAtleta from './LesionesAtleta'
import CaloriasSemana from '../components/CaloriasSemana'
import RecordsAtleta from '../components/RecordsAtleta'
import GestionRecordsAtleta from './GestionRecordsAtleta'
import PanelAtleta from './PanelAtleta'
import NovedadesAtleta from './NovedadesAtleta'
import { useNovedadesAtleta } from '../lib/useNovedadesAtleta'
import { formatearFecha } from '../lib/fechas'
import { textoAnimo, textoSiNo, textoCumplimientoCalorias } from '../lib/opciones'
import { textoKg } from '../lib/records'

const PESTANAS = [
  { id: 'resumen', texto: 'Resumen' },
  { id: 'entrenamiento', texto: 'Entreno' },
  { id: 'progreso', texto: 'Progreso' },
  { id: 'nutricion', texto: 'Nutrición' },
  { id: 'ficha', texto: 'Ficha' },
]

// Direcciones guardadas de la ficha anterior (tres pestañas)
const PESTANAS_ANTIGUAS = { cuerpo: 'nutricion' }

// Cuántos check-ins se ven en el resumen antes de pulsar «Ver todos»
const CHECKINS_VISIBLES = 4

// Secciones de cada pestaña (el id es el del contenedor que las envuelve más abajo)
const INDICE = {
  entrenamiento: [
    { id: 'seccion-rutinas', texto: 'Rutinas' },
    { id: 'seccion-cargas', texto: 'Cargas' },
    { id: 'seccion-volumen', texto: 'Volumen' },
    { id: 'seccion-descarga', texto: 'Descarga' },
    { id: 'seccion-ciclos', texto: 'Ciclos' },
  ],
  progreso: [
    { id: 'seccion-informe', texto: 'Informe 4 semanas' },
    { id: 'seccion-resumen-mensual', texto: 'Resumen del mes' },
    { id: 'seccion-historial', texto: 'Historial' },
    { id: 'seccion-records', texto: 'Récords' },
    { id: 'seccion-mediciones', texto: 'Mediciones' },
    { id: 'seccion-bloques', texto: 'Bloques' },
    { id: 'seccion-periodos', texto: 'Periodos' },
  ],
  nutricion: [
    { id: 'seccion-plan', texto: 'Plan nutricional' },
    { id: 'seccion-comidas', texto: 'Comidas' },
    { id: 'seccion-calorias', texto: 'Calorías' },
  ],
  ficha: [
    { id: 'seccion-datos', texto: 'Datos' },
    { id: 'seccion-lesiones', texto: 'Lesiones' },
    { id: 'seccion-equipo', texto: 'Equipo' },
    { id: 'seccion-listanegra', texto: 'Lista negra' },
  ],
}

// Escritorio ancho: { ancho, vista }. `ancho` = marco de dos zonas activo; `vista` = id de la ÚNICA sección que se ve.
// En celular (ancho = false) todo se dibuja como siempre.
const VistaFicha = createContext({ ancho: false, vista: null })
const ocultaEnAncho = ({ ancho, vista }, id) => ancho && vista != null && vista !== id

// Sección que no es plegable (ya trae su propio título): solo se oculta si en escritorio hay otra a la vista.
function SeccionVisible({ id, className = '', children }) {
  const oculta = ocultaEnAncho(useContext(VistaFicha), id)
  return <div id={id} className={`scroll-mt-20 ${oculta ? 'hidden' : ''} ${className}`}>{children}</div>
}

// Sección ocasional: nace plegada y se abre sola cuando se llega a ella desde un enlace.
// El contenido no se desmonta al plegar, así que carga sus datos igual y puede avisar en el encabezado.
// En escritorio ancho se muestra abierta, con su título, y solo la elegida en el panel (`plegable` la deja plegable también allí).
function SeccionPlegable({ id, titulo, resumen, aviso, destino, sinEncabezado = false, plegable = false, children }) {
  const vista = useContext(VistaFicha)
  if (vista.ancho && !plegable) {
    return (
      <div id={id} className={`scroll-mt-4 ${ocultaEnAncho(vista, id) ? 'hidden' : ''}`}>
        {!sinEncabezado && <h3 className="mb-3 text-lg font-bold">{titulo}</h3>}
        {aviso && <p role="status" className="mb-3 text-sm text-suave">{aviso}</p>}
        {children}
      </div>
    )
  }
  return (
    <div id={id} className="scroll-mt-20">
      <Plegable
        titulo={titulo}
        resumen={resumen}
        aviso={aviso}
        abrirSenal={destino?.seccion === id ? destino.n : 0}
        etiquetaAbrir="Ver"
        className="rounded-2xl border border-borde px-4 py-2"
      >
        {/* El título ya está en el encabezado plegable: el de adentro queda solo para lectores de pantalla */}
        {sinEncabezado ? <div className="[&_h3:first-child]:sr-only">{children}</div> : children}
      </Plegable>
    </div>
  )
}

// Fila de "chips" para saltar entre las secciones de una pestaña (se desliza a los lados).
function IndiceSecciones({ items, onIr, pestana }) {
  const chip = 'min-h-11 whitespace-nowrap rounded-full border border-borde bg-superficie px-4 text-sm font-semibold'
  return (
    <nav aria-label="Ir a una sección" className="-mx-4 flex gap-2 overflow-x-auto px-4 xl:hidden">
      <button type="button" onClick={() => onIr('resumen', 'panel-atleta')} className={`${chip} text-enlace`}>‹ Panel</button>
      {items.map((i) => (
        <button key={i.id} type="button" onClick={() => onIr(pestana, i.id)} className={chip}>{i.texto}</button>
      ))}
    </nav>
  )
}

export default function DetalleAtleta() {
  // useParams lee los parámetros de la URL definidos en App.jsx con ":id".
  const { id } = useParams()
  const location = useLocation()
  // Novedades desde la última visita: se cargan aquí (no en la pestaña) para no perderlas al cambiar de pestaña.
  const novedades = useNovedadesAtleta(id)
  const hoy = useHoy()

  const [atleta, setAtleta] = useState(null)
  const [versionRecords, setVersionRecords] = useState(0) // sube al administrar récords: vuelve a cargar «Récords personales»
  const [checkIns, setCheckIns] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [params, setParams] = useSearchParams()
  const pedida = params.get('pestana')
  const buscada = PESTANAS_ANTIGUAS[pedida] ?? pedida
  const pestana = PESTANAS.some((p) => p.id === buscada) ? buscada : 'resumen'
  // `replace`: cambiar de pestaña no llena el historial (el botón Atrás sale de la ficha, no recorre pestañas).
  const setPestana = useCallback((nueva, seccion = null) => {
    const nuevos = {}
    if (nueva !== 'resumen') {
      nuevos.pestana = nueva
      if (seccion) nuevos.seccion = seccion.replace(/^seccion-/, '')
    }
    setParams(nuevos, { replace: true })
  }, [setParams])
  // Sección a la que hay que bajar tras cambiar de pestaña (objeto nuevo en cada salto)
  const [destino, setDestino] = useState(null)
  const ancho = useMediaQuery('(min-width: 1280px)')
  const seccionUrl = params.get('seccion')
  const vistaElegida = seccionUrl ? `seccion-${seccionUrl}` : null // sección elegida en el panel (solo escritorio)
  const saltos = useRef(0) // numera los saltos: así una sección plegada se vuelve a abrir cada vez
  const nuevoDestino = useCallback((seccion) => ({ seccion, n: (saltos.current += 1) }), [])
  const [verTodosDe, setVerTodosDe] = useState(null) // id del atleta con todos sus check-ins a la vista
  const [descarga, setDescarga] = useState(null) // { atletaId, texto } de la descarga en curso
  const avisarDescarga = useCallback((texto) => setDescarga({ atletaId: id, texto }), [id])
  const [versionPlan, setVersionPlan] = useState(0) // sube cuando se cambia el plan, para refrescar el gráfico de Mediciones
  // ¿El editor de comidas tiene cambios sin guardar? Es una referencia (no un estado) porque
  // solo se consulta al cambiar de pestaña y no hace falta volver a dibujar la ficha.
  const comidasSinGuardar = useRef(false)
  const marcarComidasSinGuardar = useCallback((hay) => { comidasSinGuardar.current = hay }, [])

  // Recargar o cerrar la pestaña del navegador con comidas sin guardar: el navegador pide confirmación.
  useEffect(() => {
    const avisar = (e) => { if (comidasSinGuardar.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [])

  // El efecto depende de [id]: si el id de la URL cambia, se vuelve a ejecutar.
  useEffect(() => {
    let cancelado = false
    async function cargar() {
      setCargando(true)
      setError('')
      // Promise.all lanza las dos consultas A LA VEZ y espera a que terminen ambas.
      const [resAtleta, resCheckIns] = await Promise.all([
        supabase.from('profiles').select('id, nombre_completo, email, fecha_nacimiento, estatura_cm').eq('id', id).maybeSingle(),
        supabase
          .from('daily_check_ins')
          .select('fecha, calorias_ayer_cumplidas, cumplimiento_calorias, calorias_ajuste, alimentos_ajuste, horas_sueno, peso_corporal_kg, estado_animo, se_siente_recuperado')
          .eq('user_id', id)
          .order('fecha', { ascending: false }) // los más recientes primero
          .limit(14),                            // solo las últimas 2 semanas
      ])
      if (cancelado) return
      if (resAtleta.error || resCheckIns.error) {
        setError('No se pudieron cargar los datos del atleta.')
      } else {
        setAtleta(resAtleta.data)
        setCheckIns(resCheckIns.data)
      }
      setCargando(false)
    }
    cargar()
    return () => { cancelado = true }
  }, [id])

  // Cambia de pestaña y, si se indica una sección, baja hasta ella. Espera un instante a que
  // la pestaña nueva se dibuje (los contenedores existen desde el primer momento, aunque sus
  // datos lleguen después).
  function irA(nuevaPestana, seccion = null) {
    // Solo se pregunta si de verdad se sale de la pestaña (saltar entre secciones de la misma no la cierra).
    if (
      nuevaPestana !== pestana && comidasSinGuardar.current &&
      !window.confirm('Tienes cambios sin guardar en las comidas del día. Si cambias de pestaña se perderán. ¿Salir de todos modos?')
    ) return
    setPestana(nuevaPestana, seccion)
    setDestino(seccion ? nuevoDestino(seccion) : null)
  }

  // Al llegar desde «Copiar este borrador a otro atleta» (PlanComidas) se abre directo «Nutrición» en
  // «Comidas», donde espera el borrador copiado. `location.key` cambia en cada navegación, así que también
  // funciona si ya se estaba viendo la ficha de otro atleta.
  useEffect(() => {
    if (location.state?.abrir !== 'comidas') return
    setPestana('nutricion', 'seccion-comidas')
    setDestino(nuevoDestino('seccion-comidas'))
  }, [location.key, location.state, setPestana, nuevoDestino])

  useEffect(() => {
    if (!destino) return
    const t = setTimeout(() => {
      const reducir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      document.getElementById(destino.seccion)?.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' })
    }, 80)
    return () => clearTimeout(t)
  }, [destino])

  // Sección visible en escritorio: la elegida si es de esta pestaña; si no, la primera. (El Resumen no tiene secciones.)
  const seccionesPestana = INDICE[pestana] ?? []
  const vista = seccionesPestana.some((i) => i.id === vistaElegida) ? vistaElegida : (seccionesPestana[0]?.id ?? null)
  const edad = atleta?.fecha_nacimiento ? edadEnFecha(atleta.fecha_nacimiento, hoy) : null
  const checkInsVisibles = verTodosDe === id ? checkIns : checkIns.slice(0, CHECKINS_VISIBLES)

  return (
    <MarcoAdmin>
      <Encabezado titulo="Atleta" volverA="/admin" textoVolver="Atletas" />
      <main className={CONTENIDO_ADMIN_AMPLIO}>
        {cargando && <p className="text-suave">Cargando...</p>}
        {error && <p role="alert" className="text-alerta">{error}</p>}
        {!cargando && !error && !atleta && (
          <p className="text-suave">No encontramos a este atleta.</p>
        )}

        {atleta && (
          <VistaFicha.Provider value={{ ancho, vista }}>
          <DosZonas etiqueta="Navegación de la ficha" lateral={
            <>
              <div>
                <h2 className="text-xl font-bold">{atleta.nombre_completo || 'Sin nombre'}</h2>
                <p className="break-words text-sm text-suave">{atleta.email}{edad === null ? '' : ` · ${edad} años`}</p>
              </div>
              <Link to={`/admin/atletas/${atleta.id}/entrenar`} className={`${BOTON} flex items-center justify-center text-center text-sm`}>
                Registrar entrenamiento
              </Link>
              <nav aria-label="Secciones de la ficha" className="flex flex-col gap-1">
                {PESTANAS.map((p) => (
                  <div key={p.id}>
                    <button
                      type="button"
                      aria-current={pestana === p.id ? 'page' : undefined}
                      onClick={() => irA(p.id)}
                      className={`flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold ${pestana === p.id ? 'bg-primario text-sobre-primario' : 'text-suave hover:bg-elevada hover:text-texto'}`}
                    >
                      {p.texto}
                    </button>
                    {pestana === p.id && INDICE[p.id] && (
                      <ul className="mb-1 ml-3 mt-1 flex flex-col gap-0.5 border-l border-borde-suave pl-2">
                        {INDICE[p.id].map((i) => (
                          <li key={i.id}>
                            <button
                              type="button"
                              aria-current={vista === i.id ? 'true' : undefined}
                              onClick={() => irA(p.id, i.id)}
                              className={`flex min-h-9 w-full items-center rounded-lg px-2 text-left text-sm ${vista === i.id ? 'bg-elevada font-semibold text-enlace' : 'text-suave hover:bg-elevada hover:text-texto'}`}
                            >
                              {i.texto}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </nav>
            </>
          }>
            <div className="xl:hidden">
              <h2 className="text-2xl font-bold">{atleta.nombre_completo || 'Sin nombre'}</h2>
              <p className="text-suave">{atleta.email}{edad === null ? '' : ` · ${edad} años`}</p>
            </div>

            {/* Selector de pestaña (botones tipo "segmentos") */}
            <div role="group" aria-label="Secciones de la ficha" className="sticky top-0 z-10 flex gap-1 overflow-x-auto rounded-2xl border border-borde bg-superficie p-1 xl:hidden">
              {PESTANAS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={pestana === p.id}
                  onClick={() => irA(p.id)}
                  className={`flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-1 text-xs font-semibold sm:text-sm ${
                    pestana === p.id ? 'bg-primario text-sobre-primario' : 'text-suave'
                  }`}
                >
                  {p.texto}
                </button>
              ))}
            </div>

            {pestana === 'resumen' && (
              /* Escritorio ancho: avisos e indicadores a la izquierda, check-ins a la derecha */
              <div className="flex flex-col gap-4 2xl:grid 2xl:grid-cols-2 2xl:items-start">
                <div className="flex min-w-0 flex-col gap-4">
                <NovedadesAtleta estado={novedades} onIr={irA} />
                <PanelAtleta atletaId={atleta.id} checkIns={checkIns} onIr={irA} />
                </div>

                <section id="seccion-checkins" className="scroll-mt-20">
                  <h3 className="mb-2 text-lg font-bold">Check-ins recientes</h3>
                  {checkIns.length === 0 ? (
                    <p className="text-suave">Este atleta aún no ha enviado check-ins.</p>
                  ) : (
                    <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-1">
                      {checkInsVisibles.map((c) => (
                        <li key={c.fecha} className="rounded-2xl border border-borde bg-superficie p-4">
                          <details>
                          <summary className="min-h-11 cursor-pointer">
                            <span className="font-semibold capitalize">{formatearFecha(c.fecha)}</span>
                            <span className="block text-sm text-suave">
                              {textoAnimo(c.estado_animo)} · Sueño {c.horas_sueno === null ? '—' : `${c.horas_sueno} h`} · {c.peso_corporal_kg === null ? 'Sin peso' : `${textoKg(c.peso_corporal_kg)} kg`}
                            </span>
                          </summary>
                          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                            <dt className="text-suave">Sueño</dt>
                            <dd>{c.horas_sueno === null ? '—' : `${c.horas_sueno} h`}</dd>
                            <dt className="text-suave">Peso (check-in)</dt>
                            <dd>{c.peso_corporal_kg === null ? '—' : `${textoKg(c.peso_corporal_kg)} kg`}</dd>
                            <dt className="text-suave">Ánimo</dt>
                            <dd>{textoAnimo(c.estado_animo)}</dd>
                            <dt className="text-suave">Recuperado</dt>
                            <dd>{textoSiNo(c.se_siente_recuperado)}</dd>
                            <dt className="text-suave">Calorías de ayer</dt>
                            <dd>{textoCumplimientoCalorias(c.cumplimiento_calorias, c.calorias_ayer_cumplidas)}</dd>
                          </dl>
                          {Array.isArray(c.alimentos_ajuste) && c.alimentos_ajuste.length > 0 && (
                            <p className="mt-2 text-xs text-suave">
                              {c.cumplimiento_calorias === 'mas' ? 'Comió de más' : 'Dejó de comer'} (≈ {Number(c.calorias_ajuste).toLocaleString('es-CO', { maximumFractionDigits: 1 })} kcal):{' '}
                              {c.alimentos_ajuste.map((a) => `${a.nombre} ${Number(a.gramos).toLocaleString('es-CO', { maximumFractionDigits: 1 })} g`).join(' · ')}
                            </p>
                          )}
                          </details>
                        </li>
                      ))}
                    </ul>
                  )}
                  {checkIns.length > CHECKINS_VISIBLES && (
                    <button type="button" aria-expanded={verTodosDe === id} onClick={() => setVerTodosDe(verTodosDe === id ? null : id)} className={`${BOTON_SEC} mt-3 w-full`}>
                      {verTodosDe === id ? 'Ver menos' : `Ver los ${checkIns.length} check-ins recientes`}
                    </button>
                  )}
                </section>
              </div>
            )}

            {pestana === 'entrenamiento' && (
              <>
                <IndiceSecciones items={INDICE.entrenamiento} onIr={irA} pestana="entrenamiento" />
                {/* Sesión presencial: el entrenador anota las series por el atleta (admin/RegistrarEntrenamiento) */}
                <Link to={`/admin/atletas/${atleta.id}/entrenar`} className={`${BOTON} flex items-center justify-center xl:hidden`}>
                  Registrar entrenamiento por el atleta
                </Link>
                <SeccionVisible id="seccion-rutinas"><RutinasAtleta atletaId={atleta.id} /></SeccionVisible>
                <SeccionVisible id="seccion-cargas"><CargasAtleta atletaId={atleta.id} /></SeccionVisible>
                <SeccionPlegable id="seccion-volumen" titulo="Volumen semanal" resumen="Series por músculo de la rutina activa" destino={destino}>
                  <VolumenMuscular atletaId={atleta.id} titulo="Por músculo" />
                </SeccionPlegable>
                <SeccionPlegable
                  id="seccion-descarga" titulo="Semana de descarga" destino={destino}
                  resumen="Activar o cancelar" aviso={descarga?.atletaId === atleta.id ? descarga.texto : null}
                >
                  <DescargaAtleta key={atleta.id} atletaId={atleta.id} sinTitulo onAviso={avisarDescarga} />
                </SeccionPlegable>
                <SeccionPlegable id="seccion-ciclos" titulo="Ciclos de entrenamiento" resumen="Macrociclos y mesociclos" destino={destino}>
                  <CiclosAtleta atletaId={atleta.id} sinTitulo />
                </SeccionPlegable>
              </>
            )}

            {pestana === 'progreso' && (
              <>
                <IndiceSecciones items={INDICE.progreso} onIr={irA} pestana="progreso" />
                <SeccionPlegable id="seccion-informe" titulo="Informe de 4 semanas" resumen="Cumplimiento, fuerza, bienestar y notas" destino={destino}>
                  <InformeAtleta key={atleta.id} atletaId={atleta.id} />
                </SeccionPlegable>
                <SeccionPlegable id="seccion-resumen-mensual" titulo="Resumen mensual" resumen="Lo que ve el atleta cada mes" destino={destino}>
                  <ResumenMensualAtleta key={atleta.id} atleta={atleta} />
                </SeccionPlegable>
                <SeccionVisible id="seccion-historial"><HistorialEntrenamiento atletaId={atleta.id} /></SeccionVisible>
                <SeccionPlegable id="seccion-records" titulo="Récords personales" resumen="Marcas por ejercicio" destino={destino} sinEncabezado>
                <section className="flex flex-col gap-3">
                  <h3 className="text-lg font-bold">Récords personales</h3>
                  <RecordsAtleta key={versionRecords} userId={atleta.id} />
                  <SeccionPlegable id="seccion-gestion-records" plegable titulo="Administrar récords" resumen="Anotar un récord o quitar una serie de los récords" destino={destino}>
                    <GestionRecordsAtleta atletaId={atleta.id} onCambio={() => setVersionRecords((v) => v + 1)} />
                  </SeccionPlegable>
                </section>
                </SeccionPlegable>
                <SeccionPlegable id="seccion-mediciones" titulo="Mediciones" resumen="Peso, cintura, gráficas y registro" destino={destino} sinEncabezado>
                <div>
                  <Mediciones atletaId={atleta.id} versionPlan={versionPlan} />
                </div>
                </SeccionPlegable>
                <SeccionPlegable id="seccion-bloques" titulo="Historial de bloques" resumen="Bloques de 4 semanas" destino={destino}>
                  <HistorialBloques atletaId={atleta.id} sinTitulo />
                </SeccionPlegable>
                <SeccionPlegable id="seccion-periodos" titulo="Periodos de la rutina" resumen="Cambios en la prescripción" destino={destino}>
                  <HistorialRutina atletaId={atleta.id} sinTitulo />
                </SeccionPlegable>
              </>
            )}

            {pestana === 'nutricion' && (
              <>
                <IndiceSecciones items={INDICE.nutricion} onIr={irA} pestana="nutricion" />
                <SeccionPlegable id="seccion-plan" titulo="Plan nutricional" resumen="Calorías y macros objetivo" destino={destino} sinEncabezado>
                <div>
                  <PlanNutricional atletaId={atleta.id} fechaNacimiento={atleta.fecha_nacimiento} estaturaCm={atleta.estatura_cm} onCambio={() => setVersionPlan((v) => v + 1)} />
                </div>
                </SeccionPlegable>
                <SeccionPlegable id="seccion-comidas" titulo="Comidas del día" resumen="Menú del atleta y sus cambios" destino={destino} sinEncabezado>
                <div>
                  <PlanComidas key={atleta.id} atletaId={atleta.id} nombreAtleta={atleta.nombre_completo} versionPlan={versionPlan} onCambiosSinGuardar={marcarComidasSinGuardar} />
                </div>
                </SeccionPlegable>
                {/* Componente autónomo: solo necesita saber de qué atleta es. */}
                <SeccionPlegable id="seccion-calorias" titulo="Calorías de la semana" resumen="Lo anotado frente al plan" destino={destino} sinEncabezado>
                <div>
                  <CaloriasSemana atletaId={atleta.id} />
                </div>
                </SeccionPlegable>
              </>
            )}

            {pestana === 'ficha' && (
              <>
                <IndiceSecciones items={INDICE.ficha} onIr={irA} pestana="ficha" />
                <SeccionVisible id="seccion-datos" className={TARJETA}>
                  <h3 className="text-lg font-bold">Datos personales</h3>
                  <FechaNacimientoAtleta
                    atletaId={atleta.id}
                    valor={atleta.fecha_nacimiento}
                    onGuardado={(fecha) => setAtleta((anterior) => ({ ...anterior, fecha_nacimiento: fecha }))}
                  />
                  <PerfilFisicoAtleta
                    atletaId={atleta.id}
                    fechaNacimiento={atleta.fecha_nacimiento}
                    estaturaCm={atleta.estatura_cm}
                    onGuardado={(cm) => setAtleta((anterior) => ({ ...anterior, estatura_cm: cm }))}
                  />
                </SeccionVisible>
                <SeccionVisible id="seccion-lesiones"><LesionesAtleta atletaId={atleta.id} /></SeccionVisible>
                <SeccionVisible id="seccion-equipo"><InventarioAtleta atletaId={atleta.id} /></SeccionVisible>
                <SeccionVisible id="seccion-listanegra"><ListaNegraAtleta atletaId={atleta.id} /></SeccionVisible>
              </>
            )}
          </DosZonas>
          </VistaFicha.Provider>
        )}
      </main>
    </MarcoAdmin>
  )
}
