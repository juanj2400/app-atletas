// =====================================================================
// LesionesAtleta — historial de lesiones del atleta (solo el entrenador escribe).
// Lee y escribe directo en la tabla athlete_injuries (migración 28); la base de datos solo deja
// escribir al admin (RLS) y revisa las fechas (CHECK). Lo activo (sin fecha de recuperación)
// aparece primero, porque es lo que importa al armar la rutina.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useHoy } from '../lib/useHoy'
import { formatearFechaConAnio } from '../lib/fechas'
import { GRAVEDADES, formDeLesion, formLesionVacio, ordenarLesiones, textoGravedad, validarLesion } from '../lib/lesiones'
import { CAMPO, BOTON, BOTON_SEC, TARJETA } from '../lib/estilos'

const COLUMNAS = 'id, zona, gravedad, descripcion, restricciones, fecha_inicio, fecha_fin'

export default function LesionesAtleta({ atletaId }) {
  const hoy = useHoy()
  const [lesiones, setLesiones] = useState([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [version, setVersion] = useState(0)
  const [form, setForm] = useState(null) // null = cerrado; si no, el formulario
  const [editandoId, setEditandoId] = useState(null) // null = nueva
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    supabase.from('athlete_injuries').select(COLUMNAS).eq('user_id', atletaId)
      .order('fecha_inicio', { ascending: false }).limit(100)
      .then(({ data, error: err }) => {
        if (cancelado) return
        if (err) setErrorCarga('No se pudo cargar el historial de lesiones.')
        else { setLesiones(ordenarLesiones(data)); setErrorCarga('') }
        setCargando(false)
      })
    return () => { cancelado = true }
  }, [atletaId, version])

  const abrirNueva = () => { setEditandoId(null); setForm(formLesionVacio(hoy)); setError('') }
  const abrirEditar = (l) => { setEditandoId(l.id); setForm(formDeLesion(l)); setError('') }
  const cerrar = () => { setForm(null); setEditandoId(null); setError('') }
  const cambiar = (campo, valor) => { setForm((f) => ({ ...f, [campo]: valor })); setError('') }

  async function guardar(evento) {
    evento.preventDefault()
    const r = validarLesion(form, hoy)
    if (r.error) return setError(r.error)
    setGuardando(true)
    const consulta = editandoId
      ? supabase.from('athlete_injuries').update(r.datos).eq('id', editandoId).select('id')
      : supabase.from('athlete_injuries').insert({ ...r.datos, user_id: atletaId }).select('id')
    const { data, error: err } = await consulta
    setGuardando(false)
    // RLS no avisa cuando bloquea una modificación: se comprueba que sí se tocó una fila.
    if (err || !data || data.length === 0) return setError('No se pudo guardar la lesión. Inténtalo de nuevo.')
    cerrar()
    setVersion((v) => v + 1)
  }

  async function marcarRecuperada(l) {
    const { data, error: err } = await supabase.from('athlete_injuries')
      .update({ fecha_fin: hoy < l.fecha_inicio ? l.fecha_inicio : hoy }).eq('id', l.id).select('id')
    if (err || !data || data.length === 0) return setErrorCarga('No se pudo marcar como recuperada.')
    setVersion((v) => v + 1)
  }

  async function borrar(l) {
    if (!window.confirm(`¿Borrar «${l.zona}» del historial? Esto no se puede deshacer.`)) return
    const { data, error: err } = await supabase.from('athlete_injuries').delete().eq('id', l.id).select('id')
    if (err || !data || data.length === 0) return setErrorCarga('No se pudo borrar la lesión.')
    setVersion((v) => v + 1)
  }

  const activas = lesiones.filter((l) => l.fecha_fin === null).length

  return (
    <section aria-labelledby="titulo-lesiones" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="titulo-lesiones" className="text-lg font-bold">Historial de lesiones</h3>
          <p className="text-sm text-suave">
            {cargando ? 'Cargando...' : lesiones.length === 0 ? 'Sin lesiones registradas.' : `${activas} ${activas === 1 ? 'activa' : 'activas'} · ${lesiones.length} en total`}
          </p>
        </div>
        {!form && <button type="button" onClick={abrirNueva} className={BOTON_SEC}>+ Agregar lesión</button>}
      </div>

      {errorCarga && <p role="alert" className="text-alerta">{errorCarga}</p>}

      {form && (
        <form onSubmit={guardar} className={`${TARJETA} flex flex-col gap-3`}>
          <h4 className="font-semibold">{editandoId ? 'Editar lesión' : 'Nueva lesión'}</h4>
          <div>
            <label htmlFor="les-zona" className="text-xs text-suave">Zona o lesión</label>
            <input id="les-zona" value={form.zona} maxLength={60} onChange={(e) => cambiar('zona', e.target.value)}
              placeholder="Ej: Rodilla derecha, hernia lumbar" className={CAMPO} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="les-gravedad" className="text-xs text-suave">Gravedad</label>
              <select id="les-gravedad" value={form.gravedad} onChange={(e) => cambiar('gravedad', e.target.value)} className={CAMPO}>
                <option value="">Sin indicar</option>
                {GRAVEDADES.map((g) => <option key={g.valor} value={g.valor}>{g.etiqueta}</option>)}
              </select>
            </div>
            <div />
            <div>
              <label htmlFor="les-inicio" className="text-xs text-suave">Inicio</label>
              <input id="les-inicio" type="date" value={form.fechaInicio} max={hoy} onChange={(e) => cambiar('fechaInicio', e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label htmlFor="les-fin" className="text-xs text-suave">Recuperación (vacío = activa)</label>
              <input id="les-fin" type="date" value={form.fechaFin} max={hoy} onChange={(e) => cambiar('fechaFin', e.target.value)} className={CAMPO} />
            </div>
          </div>
          <div>
            <label htmlFor="les-desc" className="text-xs text-suave">Descripción (opcional)</label>
            <textarea id="les-desc" rows={2} maxLength={500} value={form.descripcion} onChange={(e) => cambiar('descripcion', e.target.value)}
              className="w-full rounded-xl border border-borde-campo bg-fondo p-3" />
          </div>
          <div>
            <label htmlFor="les-restr" className="text-xs text-suave">Restricciones al entrenar (opcional)</label>
            <input id="les-restr" value={form.restricciones} maxLength={300} onChange={(e) => cambiar('restricciones', e.target.value)}
              placeholder="Ej: evitar saltos y sentadilla profunda" className={CAMPO} />
          </div>
          {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={guardando} className={`${BOTON} flex-1`}>{guardando ? 'Guardando...' : 'Guardar lesión'}</button>
            <button type="button" onClick={cerrar} className={BOTON_SEC}>Cancelar</button>
          </div>
        </form>
      )}

      <ul className="grid gap-3 md:grid-cols-2">
        {lesiones.map((l) => (
          <li key={l.id} className={TARJETA}>
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{l.zona}</p>
              <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${l.fecha_fin === null ? 'border-alerta text-alerta' : 'border-borde text-suave'}`}>
                {l.fecha_fin === null ? 'Activa' : 'Recuperada'}
              </span>
            </div>
            <p className="text-sm text-suave">
              {textoGravedad(l.gravedad)} · desde {formatearFechaConAnio(l.fecha_inicio)}
              {l.fecha_fin && ` hasta ${formatearFechaConAnio(l.fecha_fin)}`}
            </p>
            {l.descripcion && <p className="mt-1 text-sm">{l.descripcion}</p>}
            {l.restricciones && <p className="mt-1 text-sm text-alerta">Restricciones: {l.restricciones}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {l.fecha_fin === null && <button type="button" onClick={() => marcarRecuperada(l)} className={BOTON_SEC}>Marcar recuperada</button>}
              <button type="button" onClick={() => abrirEditar(l)} className={BOTON_SEC}>Editar</button>
              <button type="button" onClick={() => borrar(l)} className={`${BOTON_SEC} text-alerta`}>Borrar</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
