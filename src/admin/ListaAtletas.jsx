// =====================================================================
// Lista de atletas (admin). Novedad: cada atleta es ahora un ENLACE a su
// pantalla de detalle. El id del atleta viaja en la URL: /admin/atletas/<id>
// Junto al nombre va un punto con las NOVEDADES del atleta desde la última vez que lo abriste (migración 42).
// =====================================================================
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import DosZonas from '../components/DosZonas'
import { CAMPO, CONTENIDO_ADMIN_AMPLIO } from '../lib/estilos'
import { useMediaQuery } from '../lib/useMediaQuery'
import { filtrarAtletasPorNombre } from '../lib/filtrarAtletas'
import CumpleanosAtletas from './CumpleanosAtletas'
import { useHoy } from '../lib/useHoy'
import { hayNovedades, nivelNovedad, textoNovedadesLista } from '../lib/novedades'
import PuntoNovedad from '../components/PuntoNovedad'
import { cargarAlertasProgresion } from '../lib/cargarAlertas'
import { textoAlertasLista } from '../lib/alertasLista'

export default function ListaAtletas() {
  const hoy = useHoy() // fecha local; se actualiza sola a medianoche (para los cumpleaños)
  const [atletas, setAtletas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const ancho = useMediaQuery('(min-width: 1280px)') // con panel lateral, los filtros viven allí
  const [busqueda, setBusqueda] = useState('') // texto del buscador por nombre
  const [novedades, setNovedades] = useState(new Map()) // id del atleta -> fila de novedades_atletas()
  const [soloNovedades, setSoloNovedades] = useState(false)
  const [alertas, setAlertas] = useState(new Map()) // id del atleta -> alertas de progresión
  const [errorAlertas, setErrorAlertas] = useState(false)
  const [soloAlertas, setSoloAlertas] = useState(false)
  const [completaronHoy, setCompletaronHoy] = useState(null) // Set de ids; null = aún sin dato

  // Quién completó su día hoy. Si falla, queda «—».
  useEffect(() => {
    supabase.from('routine_day_completions').select('user_id').eq('fecha', hoy).then(({ data, error }) => {
      if (!error) setCompletaronHoy(new Set(data.map((c) => c.user_id)))
    })
  }, [hoy])

  useEffect(() => {
    supabase
      .from('profiles')
      .select('id, nombre_completo, email, fecha_nacimiento, activo')
      .eq('rol', 'client')
      .order('nombre_completo')
      .then(({ data, error }) => {
        if (error) setError('No se pudo cargar la lista de atletas.')
        else setAtletas(data)
        setCargando(false)
      })

    // Novedades de todos los atletas en UNA llamada. Si falla (p. ej. falta aplicar la migración 42), la lista
    // funciona igual, simplemente sin puntos.
    supabase.rpc('novedades_atletas').then(({ data, error }) => {
      if (!error && Array.isArray(data)) setNovedades(new Map(data.map((n) => [n.user_id, n])))
    })
    // Alertas de progresión: van aparte para que la lista aparezca sin esperarlas.
    cargarAlertasProgresion().then(setAlertas).catch(() => setErrorAlertas(true))
  }, [])

  const activos = atletas.filter((a) => a.activo !== false)
  const cifras = [
    ['Activos', activos.length],
    ['Completaron hoy', completaronHoy ? activos.filter((a) => completaronHoy.has(a.id)).length : '—'],
    ['Con alertas', errorAlertas ? '—' : activos.filter((a) => alertas.has(a.id)).length],
  ]
  // El buscador solo filtra el listado (los cumpleaños siguen mostrando a todos los activos).
  const conNovedades = atletas.filter((a) => hayNovedades(novedades.get(a.id))).length
  const visibles = filtrarAtletasPorNombre(atletas, busqueda)
    .filter((a) => !soloNovedades || hayNovedades(novedades.get(a.id)))
    .filter((a) => !soloAlertas || alertas.has(a.id))
  const conAlertas = atletas.filter((a) => alertas.has(a.id)).length
  const filtrando = soloNovedades || soloAlertas

  // Los cumpleaños solo cuentan atletas con acceso activo.
  const cumple = !cargando && !error && activos.length > 0 && <CumpleanosAtletas atletas={activos} hoy={hoy} />
  // Escritorio ancho: la búsqueda y los filtros viven en el panel lateral; en celular van sobre la lista.
  const filtros = !cargando && !error && atletas.length > 0 && (
      <div className={ancho ? '' : 'mb-3'}>
        <label htmlFor="buscar-atleta" className="text-sm text-suave">Buscar atleta por nombre</label>
        <input
          id="buscar-atleta"
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Ej: Juan"
          autoComplete="off"
          className={CAMPO}
        />
        {conNovedades > 0 && (
          <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={soloNovedades} onChange={(e) => setSoloNovedades(e.target.checked)} />
            Solo con novedades ({conNovedades})
          </label>
        )}
        {conAlertas > 0 && (
          <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={soloAlertas} onChange={(e) => setSoloAlertas(e.target.checked)} />
            Solo con alertas de progresión ({conAlertas})
          </label>
        )}
        {errorAlertas && <p role="alert" className="mt-1 text-xs text-alerta">No se pudieron calcular las alertas de progresión.</p>}
        <p role="status" className="mt-1 text-xs text-suave">
          {busqueda.trim() === '' && !filtrando
            ? `${atletas.length} ${atletas.length === 1 ? 'atleta' : 'atletas'}`
            : `${visibles.length} de ${atletas.length}`}
        </p>
      </div>
  )

  return (
    <MarcoAdmin>
      <Encabezado titulo="Atletas" />
      <main className={CONTENIDO_ADMIN_AMPLIO}>
        <DosZonas etiqueta="Filtros de atletas" lateral={<>{filtros}{cumple}</>}>
          {/* En escritorio estos accesos están en la barra lateral. */}
          <div className="mb-4 flex flex-col gap-2 md:hidden">
            <Link to="/admin/bases" className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie px-4 text-sm font-semibold">
              Rutinas base
            </Link>
            <Link to="/admin/dietas" className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie px-4 text-sm font-semibold">
              Dietas base
            </Link>
            <Link to="/admin/notas" className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie px-4 text-sm font-semibold">
              Notas a atletas
            </Link>
            <Link to="/admin/usuarios" className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie px-4 text-sm font-semibold">
              Usuarios: crear y editar atletas
            </Link>
            <Link to="/admin/ejercicios" className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie px-4 text-sm font-semibold">
              Biblioteca de ejercicios y músculos
            </Link>
            <Link to="/admin/alimentos" className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie px-4 text-sm font-semibold">
              Catálogo de alimentos (crudo y cocido)
            </Link>
          </div>
          {!ancho && cumple}
          {cargando && <p className="text-suave">Cargando atletas...</p>}
          {error && <p role="alert" className="text-alerta">{error}</p>}
          {!cargando && !error && atletas.length === 0 && (
            <p className="text-suave">Aún no hay atletas registrados.</p>
          )}
          {!cargando && !error && atletas.length > 0 && (
            <dl className="mb-3 grid grid-cols-3 gap-2">
              {cifras.map(([texto, valor]) => (
                <div key={texto} className="flex flex-col-reverse rounded-2xl border border-borde bg-superficie p-3 text-center">
                  <dt className="text-xs text-suave">{texto}</dt>
                  <dd className="text-3xl font-bold text-enlace">{valor}</dd>
                </div>
              ))}
            </dl>
          )}
          {!ancho && filtros}
          {!cargando && !error && atletas.length > 0 && visibles.length === 0 && (
            <p className="mb-3 text-suave">
              {filtrando && busqueda.trim() === '' ? 'Ningún atleta cumple los filtros marcados.' : `Ningún atleta coincide con la búsqueda${filtrando ? ' y los filtros' : ''}.`}
            </p>
          )}
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {visibles.map((a) => (
              <li key={a.id} className="flex items-stretch gap-2">
                {/* Las comillas invertidas (`...`) permiten insertar variables con ${...}.
                    Resultado: /admin/atletas/3f2a-... */}
                <Link
                  to={`/admin/atletas/${a.id}`}
                  className="flex min-w-0 flex-1 items-center justify-between rounded-2xl border border-borde bg-superficie p-3 transition-colors hover:bg-elevada"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="min-w-0">{a.nombre_completo || 'Sin nombre'}</span>
                      <PuntoNovedad nivel={nivelNovedad(novedades.get(a.id))} />
                    </p>
                    {hayNovedades(novedades.get(a.id)) && (
                      <p className={`text-sm ${nivelNovedad(novedades.get(a.id)) === 'atencion' ? 'text-alerta' : 'text-enlace'}`}>
                        {textoNovedadesLista(novedades.get(a.id))}
                      </p>
                    )}
                    {alertas.has(a.id) && <p className="text-sm text-alerta">{textoAlertasLista(alertas.get(a.id))}</p>}
                    {completaronHoy?.has(a.id) && <p className="text-sm font-semibold text-exito">Completó su día hoy ✓</p>}
                    <p className="truncate text-sm text-suave">{a.email}</p>
                    {a.activo === false && <p className="text-sm text-alerta">Acceso desactivado</p>}
                  </div>
                  <span className="text-xl text-enlace" aria-hidden="true">›</span>
                </Link>
                {a.activo !== false && (
                  <Link to={`/admin/atletas/${a.id}/entrenar`} aria-label={`Registrar entrenamiento de ${a.nombre_completo || a.email}`}
                    className="flex items-center rounded-2xl bg-primario px-3 text-sm font-semibold text-sobre-primario">
                    Registrar
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </DosZonas>
      </main>
    </MarcoAdmin>
  )
}
