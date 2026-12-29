// =====================================================================
// Ejercicios — biblioteca de ejercicios y sus MÚSCULOS (solo entrenador).
// Aquí defines qué músculos trabaja cada ejercicio y con qué factor
// (principal = cuenta 1 serie; secundario = cuenta media serie).
// De esto sale el cálculo de volumen por músculo de las rutinas.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import { textoTipo } from '../lib/tiposEjercicio'
import { etiquetaImplemento } from '../lib/implementos'
import FormEjercicio from './FormEjercicio'
import EliminarEjercicio from './EliminarEjercicio'
import FiltroCategoria from '../components/FiltroCategoria'
import { enCategoria } from '../lib/filtrosEjercicio'
import { coincideNombre, trabajaMusculo } from '../lib/buscarEjercicios'
import FiltroMusculo from '../components/FiltroMusculo'
import { traerTodo } from '../lib/cargarAlertas'
import { CAMPO, BOTON, BOTON_SEC, TARJETA, CONTENIDO_ADMIN } from '../lib/estilos'
import { ARTICULACIONES, propuestaPorNombre } from '../lib/restricciones'

// Opciones del selector de cada músculo
const OPCIONES = [
  { valor: '', etiqueta: '—' },
  { valor: '1', etiqueta: 'Principal (1)' },
  { valor: '0.5', etiqueta: 'Secundario (0,5)' },
]

function textoFactor(factor) {
  return Number(factor) >= 1 ? 'principal' : `×${String(Number(factor)).replace('.', ',')}`
}

// Editor de los músculos de UN ejercicio
function EditorMusculos({ ejercicio, asignados, grupos, onGuardado, onCancelar }) {
  // valores: { pecho: '1', triceps: '0.5', ... } (lo que no está = sin asignar)
  const [valores, setValores] = useState(() => {
    const inicial = {}
    for (const a of asignados) inicial[a.muscle] = Number(a.factor) >= 1 ? '1' : '0.5'
    return inicial
  })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar() {
    const lista = Object.entries(valores)
      .filter(([, factor]) => factor !== '')
      .map(([muscle, factor]) => ({ muscle, factor: Number(factor) }))
    if (lista.length === 0) return setError('Asigna al menos un músculo.')

    setGuardando(true)
    // La función de la base de datos reemplaza todos los músculos de una vez (todo o nada).
    const { error: errorBD } = await supabase.rpc('set_exercise_muscles', {
      p_exercise_id: ejercicio.id,
      p_muscles: lista,
    })
    setGuardando(false)
    if (errorBD) setError('No se pudieron guardar los músculos.')
    else onGuardado()
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <p className="text-sm text-suave">Elige qué músculos trabaja y con qué peso cuenta cada serie.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {grupos.map((g) => (
          <div key={g.codigo}>
            <label htmlFor={`m-${ejercicio.id}-${g.codigo}`} className="text-xs text-suave">{g.nombre}</label>
            <select
              id={`m-${ejercicio.id}-${g.codigo}`}
              value={valores[g.codigo] ?? ''}
              onChange={(e) => { setValores((a) => ({ ...a, [g.codigo]: e.target.value })); setError('') }}
              className={CAMPO}
            >
              {OPCIONES.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
            </select>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={guardar} disabled={guardando} className={BOTON}>
          {guardando ? 'Guardando...' : 'Guardar músculos'}
        </button>
        <button type="button" onClick={onCancelar} className={BOTON_SEC}>Cancelar</button>
      </div>
    </div>
  )
}

const etiquetaArticulacion = (valor) => ARTICULACIONES.find((a) => a.valor === valor)?.etiqueta ?? valor

// Editor de las articulaciones que carga UN ejercicio: Sin carga / Media (se avisa) / Alta (el asistente lo descarta).
function EditorArticulaciones({ ejercicio, asignadas, onGuardado, onCancelar }) {
  const [valores, setValores] = useState(() => Object.fromEntries(asignadas.map((a) => [a.articulacion, a.carga])))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar() {
    setGuardando(true)
    const lista = Object.entries(valores).filter(([, carga]) => carga).map(([articulacion, carga]) => ({ articulacion, carga }))
    const { error: errorBD } = await supabase.rpc('set_exercise_joints', { p_exercise_id: ejercicio.id, p_articulaciones: lista })
    setGuardando(false)
    if (errorBD) setError('No se pudieron guardar las articulaciones. Revisa que la migración 78 esté aplicada.')
    else onGuardado()
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <p className="text-sm text-suave">
        Marca cuánto carga «{ejercicio.nombre}» cada articulación. Alta: el asistente lo descarta si esa articulación está marcada para el atleta.
        Media: se permite pero se avisa. Al guardar queda como revisado y deja de usarse el filtro por nombre.
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ARTICULACIONES.map((a) => (
          <div key={a.valor}>
            <label htmlFor={`art-${ejercicio.id}-${a.valor}`} className="text-xs text-suave">{a.etiqueta}</label>
            <select id={`art-${ejercicio.id}-${a.valor}`} value={valores[a.valor] ?? ''} className={CAMPO}
              onChange={(e) => { setValores((v) => ({ ...v, [a.valor]: e.target.value })); setError('') }}>
              <option value="">Sin carga</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={guardar} disabled={guardando} className={BOTON}>{guardando ? 'Guardando...' : 'Guardar articulaciones'}</button>
        <button type="button" onClick={() => { setValores(Object.fromEntries(propuestaPorNombre(ejercicio).map((a) => [a.articulacion, a.carga]))); setError('') }} className={BOTON_SEC}>Proponer desde el nombre</button>
        <button type="button" onClick={onCancelar} className={BOTON_SEC}>Cancelar</button>
      </div>
    </div>
  )
}

export default function Ejercicios() {
  const [ejercicios, setEjercicios] = useState([])
  const [musculos, setMusculos] = useState([])
  const [grupos, setGrupos] = useState([])
  const [articulaciones, setArticulaciones] = useState([]) // exercise_joints (migración 78)
  const [editandoArt, setEditandoArt] = useState(null) // id del ejercicio cuyas ARTICULACIONES se editan
  const [soloSinRevisar, setSoloSinRevisar] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('')
  const [musculo, setMusculo] = useState('')
  const [soloSin, setSoloSin] = useState(false)
  const [verEliminados, setVerEliminados] = useState(false)
  const [editando, setEditando] = useState(null) // id del ejercicio cuyos MÚSCULOS se editan
  const [claveNuevo, setClaveNuevo] = useState(0) // al cambiar, el formulario de «Nuevo» se vacía
  const [formEj, setFormEj] = useState(null)     // null | 'nuevo' | id del ejercicio cuyos DATOS se editan
  const [eliminando, setEliminando] = useState(null) // id del ejercicio cuyo panel «Eliminar» está abierto

  useEffect(() => {
    let cancelado = false
    Promise.all([
      supabase.from('exercises').select('id, nombre, grupo_muscular, tipo_ejercicio, calcula_1rm, es_isometrico, implemento, basico_de, descripcion, pista_sensacion, video_url, restringido, eliminado, articulaciones_revisadas').order('nombre'),
      // Puede pasar de 1.000 filas (tope de Supabase por consulta): se trae por páginas.
      traerTodo(() => supabase.from('exercise_muscles').select('exercise_id, muscle, factor').order('exercise_id').order('muscle'))
        .then((data) => ({ data }), (error) => ({ error })),
      supabase.from('exercise_joints').select('exercise_id, articulacion, carga'),
      supabase.from('muscle_groups').select('codigo, nombre, orden').order('orden'),
    ]).then(([ej, mus, art, gru]) => {
      if (cancelado) return
      if (ej.error || mus.error || art.error || gru.error) setError('No se pudo cargar la biblioteca.')
      else {
        setEjercicios(ej.data)
        setMusculos(mus.data)
        setArticulaciones(art.data)
        setGrupos(gru.data)
        setError('')
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [version])

  async function restaurar(e) {
    const { data, error: errorBD } = await supabase.from('exercises').update({ eliminado: false }).eq('id', e.id).select('id')
    if (errorBD || !data?.length) return setError('No se pudo restaurar el ejercicio.')
    setError('')
    setVersion((v) => v + 1)
  }

  const nombreMusculo = Object.fromEntries(grupos.map((g) => [g.codigo, g.nombre]))
  const articulacionesDe = (id) => articulaciones.filter((a) => a.exercise_id === id)
  const sinRevisar = ejercicios.filter((e) => !e.eliminado && !e.articulaciones_revisadas).length
  const asignadosDe = (id) => musculos.filter((m) => m.exercise_id === id)
  const sinAsignar = ejercicios.filter((e) => asignadosDe(e.id).length === 0).length
  // Grupos escritos hasta ahora (para sugerirlos al crear un ejercicio)
  const gruposExistentes = [...new Set(ejercicios.map((e) => e.grupo_muscular).filter(Boolean))].sort()

  const visibles = ejercicios.filter((e) =>
    enCategoria(e, categoria) && trabajaMusculo(asignadosDe(e.id), musculo) &&
    coincideNombre(e.nombre, busqueda) && (!soloSin || asignadosDe(e.id).length === 0) && (verEliminados || !e.eliminado) && (!soloSinRevisar || !e.articulaciones_revisadas)
  )

  return (
    <MarcoAdmin>
      <Encabezado titulo="Biblioteca de ejercicios" volverA="/admin" textoVolver="Atletas" />
      <main className={`${CONTENIDO_ADMIN} flex flex-col gap-3`}>
        <p className="text-sm text-suave">
          Crea ejercicios y define los músculos de cada uno para calcular el volumen semanal de las rutinas.
          {sinAsignar > 0 && <span className="text-alerta"> {sinAsignar} sin músculos asignados.</span>}
        </p>

        {/* Escritorio: «Nuevo ejercicio» siempre a la izquierda (fijo al hacer scroll) y la lista a la derecha. */}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-6 xl:grid-cols-[19rem_minmax(0,1fr)_16rem] xl:grid-rows-none">
          <aside aria-label="Nuevo ejercicio" className="lg:sticky lg:top-4 lg:row-span-2 xl:row-span-1">
            {formEj !== 'nuevo' && (
              <button type="button" onClick={() => setFormEj('nuevo')} className={`${BOTON} w-full lg:hidden`}>Nuevo ejercicio</button>
            )}
            <div className={formEj === 'nuevo' ? '' : 'hidden lg:block'}>
              <FormEjercicio
                key={claveNuevo}
                ejercicio={null} gruposExistentes={gruposExistentes}
                onCancelar={() => { setFormEj(null); setClaveNuevo((k) => k + 1) }}
                onGuardado={(id) => { setFormEj(null); setClaveNuevo((k) => k + 1); setEditando(id); setBusqueda(''); setCategoria(''); setMusculo(''); setSoloSin(false); setVersion((v) => v + 1) }}
              />
            </div>
          </aside>

          <div role="search" aria-label="Filtros de ejercicios" className="flex min-w-0 flex-col gap-3 lg:col-start-2 xl:sticky xl:top-4 xl:col-start-3 xl:row-start-1 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 xl:flex-col xl:items-stretch">
              <input
                value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar ejercicio..." aria-label="Buscar ejercicio" className={`${CAMPO} md:min-w-48 md:flex-1 xl:flex-none`}
              />
              <label className="flex min-h-11 items-center gap-2 text-sm text-suave">
                <input type="checkbox" checked={soloSin} onChange={(e) => setSoloSin(e.target.checked)} />
                Solo sin músculos asignados
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm text-suave">
                <input type="checkbox" checked={verEliminados} onChange={(e) => setVerEliminados(e.target.checked)} />
                Ver eliminados
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm text-suave">
                <input type="checkbox" checked={soloSinRevisar} onChange={(e) => setSoloSinRevisar(e.target.checked)} />
                Solo con articulaciones sin revisar ({sinRevisar})
              </label>
            </div>

            <FiltroMusculo grupos={grupos} valor={musculo} onCambiar={setMusculo} />

            <FiltroCategoria ejercicios={ejercicios.filter((e) => verEliminados || !e.eliminado)} valor={categoria} onCambiar={setCategoria} />
          </div>

          <section className="flex min-w-0 flex-col gap-3 lg:col-start-2 xl:row-start-1" aria-label="Lista de ejercicios">
            {cargando && <p className="text-suave">Cargando...</p>}
            {error && <p role="alert" className="text-alerta">{error}</p>}
            {!cargando && !error && visibles.length === 0 && <p className="text-suave">No hay ejercicios que mostrar.</p>}

            <ul className="divide-y divide-borde-suave overflow-hidden rounded-2xl border border-borde bg-superficie">
              {visibles.map((e) => {
                const asignados = asignadosDe(e.id)
                return (
                  <li key={e.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold">{e.nombre}</p>
                      <p className="text-xs text-suave">{e.grupo_muscular || 'Sin grupo'} · {textoTipo(e.tipo_ejercicio, e.calcula_1rm, e.es_isometrico)}{e.implemento ? ` · ${etiquetaImplemento(e.implemento)}` : ''}</p>
                      {e.basico_de && <p className="text-xs text-enlace">Básico de {e.basico_de}</p>}
                      {e.restringido && <p className="text-xs text-alerta">Restringido (lista negra global)</p>}
                      {e.eliminado && <p className="text-xs text-alerta">Eliminado: no se ofrece al asignar; las rutinas ya armadas y el historial lo conservan.</p>}
                      <p className={`text-xs ${e.articulaciones_revisadas ? 'text-suave' : 'text-alerta'}`}>
                        {e.articulaciones_revisadas
                          ? `Articulaciones: ${articulacionesDe(e.id).map((a) => `${etiquetaArticulacion(a.articulacion)} (${a.carga})`).join(', ') || 'sin carga relevante'}`
                          : 'Articulaciones sin revisar (el asistente usa el nombre)'}
                      </p>
                      {asignados.length === 0 ? (
                        <p className="mt-1 text-xs text-alerta">Sin músculos asignados</p>
                      ) : (
                        <ul className="mt-1.5 flex flex-wrap gap-1.5">
                          {asignados.map((a) => (
                            <li key={a.muscle} className="rounded-full bg-hundido px-2.5 py-0.5 text-xs">
                              {nombreMusculo[a.muscle] ?? a.muscle} · {textoFactor(a.factor)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="flex gap-2">
                      {editando !== e.id && (
                        <button type="button" onClick={() => setEditando(e.id)} className={`${BOTON_SEC} md:min-h-9`}>Músculos</button>
                      )}
                      {editandoArt !== e.id && (
                        <button type="button" onClick={() => setEditandoArt(e.id)} className={`${BOTON_SEC} md:min-h-9`}>Articulaciones</button>
                      )}
                      {formEj !== e.id && (
                        <button type="button" onClick={() => setFormEj(e.id)} className={`${BOTON_SEC} md:min-h-9`}>Datos</button>
                      )}
                      {eliminando !== e.id && !e.eliminado && (
                        <button type="button" onClick={() => setEliminando(e.id)} className={`${BOTON_SEC} text-alerta md:min-h-9`}>Eliminar</button>
                      )}
                      {e.eliminado && (
                        <button type="button" onClick={() => restaurar(e)} className={`${BOTON_SEC} md:min-h-9`}>Restaurar</button>
                      )}
                    </div>
                    {editando === e.id && (
                      <div className="basis-full">
                        <EditorMusculos
                          ejercicio={e} asignados={asignados} grupos={grupos}
                          onCancelar={() => setEditando(null)}
                          onGuardado={() => { setEditando(null); setVersion((v) => v + 1) }}
                        />
                      </div>
                    )}
                    {editandoArt === e.id && (
                      <div className="basis-full">
                        <EditorArticulaciones
                          ejercicio={e} asignadas={articulacionesDe(e.id)}
                          onCancelar={() => setEditandoArt(null)}
                          onGuardado={() => { setEditandoArt(null); setVersion((v) => v + 1) }}
                        />
                      </div>
                    )}
                    {eliminando === e.id && (
                      <div className="basis-full">
                        <EliminarEjercicio
                          ejercicio={e}
                          onCancelar={() => setEliminando(null)}
                          onAbrirDatos={() => { setEliminando(null); setFormEj(e.id) }}
                          onEliminado={() => { setEliminando(null); setEditando((x) => (x === e.id ? null : x)); setVersion((v) => v + 1) }}
                        />
                      </div>
                    )}
                    {formEj === e.id && (
                      <div className="basis-full">
                        <FormEjercicio
                          ejercicio={e} gruposExistentes={gruposExistentes}
                          onCancelar={() => setFormEj(null)}
                          onGuardado={() => { setFormEj(null); setVersion((v) => v + 1) }}
                        />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      </main>
    </MarcoAdmin>
  )
}
