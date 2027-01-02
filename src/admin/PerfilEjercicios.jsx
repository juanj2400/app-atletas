// =====================================================================
// PerfilEjercicios — antes de generar una rutina base se elige (o arma) un perfil: la lista de ejercicios
// que el generador puede usar y, si quieres, el rango de repeticiones de cada uno (migración 85).
// `valor` = { id, nombre, ejercicios } o null (toda la biblioteca). Sin la migración se puede usar, no guardar.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'
import { coincideNombre } from '../lib/buscarEjercicios'
import { paraEditar, paraGuardar, rangoIncorrecto } from '../lib/perfilEjercicios'
import SelectorEjercicio from './SelectorEjercicio'

const SIN_LISTA_NEGRA = new Set()
const NUEVO = { id: null, nombre: '', ejercicios: [] }

export default function PerfilEjercicios({ valor, onCambiar, nombres }) {
  const [perfiles, setPerfiles] = useState([])
  const [agregando, setAgregando] = useState(false)
  const [verLista, setVerLista] = useState(false) // plegada: una lista larga no empuja el resto del asistente
  const [filtro, setFiltro] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelado = false
    supabase.from('exercise_profiles').select('id, nombre, ejercicios').order('nombre').limit(100).then(({ data, error: e }) => {
      if (cancelado) return
      if (e) setError('No se pudieron cargar los perfiles. ¿Aplicaste la migración 85? Puedes armar la lista, pero no guardarla.')
      else setPerfiles(data)
    })
    return () => { cancelado = true }
  }, [version])

  const limpiar = () => { setMensaje(''); setError('') }

  function elegir(id) {
    limpiar()
    setAgregando(false)
    setVerLista(false)
    setFiltro('')
    if (id === '') return onCambiar(null)
    if (id === 'nuevo') return onCambiar(NUEVO)
    const p = perfiles.find((x) => x.id === id)
    if (p) onCambiar({ id: p.id, nombre: p.nombre, ejercicios: paraEditar(p.ejercicios) })
  }

  const ponerEjercicios = (ejercicios) => { limpiar(); onCambiar({ ...valor, ejercicios }) }
  const ponerReps = (id, campo, texto) => ponerEjercicios(valor.ejercicios.map((x) => (x.exercise_id === id ? { ...x, [campo]: texto } : x)))

  function agregar(ejercicio) {
    if (valor.ejercicios.some((x) => x.exercise_id === ejercicio.id) || valor.ejercicios.length >= 200) return
    ponerEjercicios([...valor.ejercicios, { exercise_id: ejercicio.id, reps_min: '', reps_max: '' }])
  }

  async function guardar() {
    limpiar()
    const nombre = valor.nombre.trim()
    if (nombre.length < 2) return setError('Ponle un nombre de al menos 2 letras.')
    if (valor.ejercicios.some(rangoIncorrecto)) return setError('Revisa las repeticiones: los dos campos, de 1 a 100, y el máximo mayor que el mínimo.')
    setGuardando(true)
    const campos = { nombre, ejercicios: paraGuardar(valor.ejercicios) }
    const r = valor.id
      ? await supabase.from('exercise_profiles').update(campos).eq('id', valor.id).select('id')
      : await supabase.from('exercise_profiles').insert(campos).select('id')
    setGuardando(false)
    if (r.error || !r.data?.length) return setError(r.error?.code === '23505' ? 'Ya tienes un perfil con ese nombre.' : 'No se pudo guardar el perfil.')
    onCambiar({ ...valor, id: r.data[0].id, nombre })
    setMensaje('Perfil guardado.')
    setVersion((v) => v + 1)
  }

  async function eliminar() {
    if (!window.confirm(`¿Eliminar el perfil «${valor.nombre}»? Las rutinas ya creadas no cambian.`)) return
    const { data, error: e } = await supabase.from('exercise_profiles').delete().eq('id', valor.id).select('id')
    if (e || !data?.length) return setError('No se pudo eliminar el perfil.')
    onCambiar(null)
    setVersion((v) => v + 1)
  }

  const conError = valor?.ejercicios.filter(rangoIncorrecto).length ?? 0

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borde p-3">
      <div>
        <label htmlFor="perfil-ej" className="text-sm font-semibold">Perfil de ejercicios</label>
        <select id="perfil-ej" value={valor ? valor.id ?? 'nuevo' : ''} onChange={(e) => elegir(e.target.value)} className={CAMPO}>
          <option value="">Toda la biblioteca</option>
          {perfiles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          <option value="nuevo">+ Perfil nuevo</option>
        </select>
      </div>

      {valor && (
        <>
          <div>
            <label htmlFor="perfil-nombre" className="text-sm text-suave">Nombre del perfil</label>
            <input id="perfil-nombre" value={valor.nombre} maxLength={80} onChange={(e) => { limpiar(); onCambiar({ ...valor, nombre: e.target.value }) }} className={CAMPO} />
          </div>
          <p className="text-sm text-suave">
            La rutina solo usará estos {valor.ejercicios.length} ejercicios. Las repeticiones son opcionales (no cambian las progresiones de fuerza ni halterofilia).
          </p>
          {conError > 0 && <p role="alert" className="text-xs text-alerta">{conError} con repeticiones incompletas: abre la lista para corregirlas.</p>}
          {valor.ejercicios.length > 0 && (
            <div>
              <button type="button" aria-expanded={verLista} onClick={() => setVerLista(!verLista)} className={BOTON_SEC}>
                {verLista ? 'Ocultar la lista' : `Ver la lista (${valor.ejercicios.length})`}
              </button>
            </div>
          )}
          {verLista && valor.ejercicios.length > 6 && (
            <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar la lista..." aria-label="Filtrar los ejercicios del perfil" className={CAMPO} />
          )}
          {verLista && (
          <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {valor.ejercicios.filter((x) => coincideNombre(nombres.get(x.exercise_id) ?? '', filtro)).map((x) => {
              const nombre = nombres.get(x.exercise_id) ?? 'Ejercicio no disponible'
              return (
                <li key={x.exercise_id} className="flex shrink-0 flex-col gap-1 rounded-xl bg-hundido p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{nombre}</span>
                    <button type="button" aria-label={`Quitar ${nombre}`} onClick={() => ponerEjercicios(valor.ejercicios.filter((o) => o.exercise_id !== x.exercise_id))}
                      className="min-h-11 min-w-11 text-suave hover:text-alerta">×</button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input inputMode="numeric" value={x.reps_min} onChange={(e) => ponerReps(x.exercise_id, 'reps_min', e.target.value)} placeholder="Reps mín." aria-label={`Repeticiones mínimas de ${nombre}`} className={CAMPO} />
                    <input inputMode="numeric" value={x.reps_max} onChange={(e) => ponerReps(x.exercise_id, 'reps_max', e.target.value)} placeholder="Reps máx." aria-label={`Repeticiones máximas de ${nombre}`} className={CAMPO} />
                  </div>
                  {rangoIncorrecto(x) && <p className="text-xs text-alerta">Completa los dos; el máximo debe ser mayor que el mínimo.</p>}
                </li>
              )
            })}
          </ul>
          )}
          {agregando ? (
            <SelectorEjercicio listaNegra={SIN_LISTA_NEGRA} titulo="Añadir al perfil" textoBoton="Añadir" pregunta="¿Añadirlo de todos modos?"
              elegidos={new Set(valor.ejercicios.map((x) => x.exercise_id))} onElegir={agregar} onCerrar={() => setAgregando(false)} />
          ) : (
            <div><button type="button" onClick={() => setAgregando(true)} className={BOTON_SEC}>+ Añadir ejercicios</button></div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={guardar} disabled={guardando} className={BOTON}>{guardando ? 'Guardando...' : 'Guardar perfil'}</button>
            {valor.id && <button type="button" onClick={eliminar} className={`${BOTON_SEC} text-alerta`}>Eliminar perfil</button>}
          </div>
        </>
      )}
      {mensaje && <p role="status" className="text-sm text-suave">{mensaje}</p>}
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}
