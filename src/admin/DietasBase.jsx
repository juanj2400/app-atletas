// =====================================================================
// DietasBase — «Dietas base» del Dashboard (`/admin/dietas`): lista tus dietas base (meal_templates, migración 75),
// a quién se asignó cada una y permite asignarla. Asignar NO escribe el menú del atleta: deja la dieta como borrador en su
// ficha (bandeja temporal, lib/borradorMenuCopiado.js), con los gramos recalculados con SU Plan nutricional; el menú solo
// cambia cuando pulsas «Guardar comidas» allí (y entonces queda registrada la asignación). Si falta la migración 75 se avisa.
// =====================================================================
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import { BOTON, BOTON_SEC, CAMPO, CONTENIDO_ADMIN, TARJETA } from '../lib/estilos'
import { fechaLocalISO, formatearFechaCorta } from '../lib/fechas'
import { guardarBorradorCopiado, leerBorradorCopiado } from '../lib/borradorMenuCopiado'

function TarjetaDieta({ dieta, asignadas, atletas, onEliminar }) {
  const navigate = useNavigate()
  const [atletaId, setAtletaId] = useState('')
  const [error, setError] = useState('')
  const r = dieta.referencia
  const kcal = Math.round(r.proteina_g * 4 + r.carbohidratos_g * 4 + r.grasas_g * 9)

  function asignar() {
    const a = atletas.find((x) => x.id === atletaId)
    if (!a) return
    if (leerBorradorCopiado(a.id) && !window.confirm(`${a.nombre_completo || 'Este atleta'} ya tiene un borrador de comidas sin guardar. ¿Reemplazarlo por esta dieta base?`)) return
    const ok = guardarBorradorCopiado(a.id, { origenNombre: dieta.nombre, borrador: dieta.comidas, plantillaId: dieta.id, ajustar: true })
    if (!ok) return setError('No se pudo preparar la dieta (el navegador bloqueó el almacenamiento temporal).')
    navigate(`/admin/atletas/${a.id}`, { state: { abrir: 'comidas' } })
  }

  return (
    <li className={`${TARJETA} flex flex-col gap-3`}>
      <div>
        <h2 className="font-bold">{dieta.nombre}</h2>
        <p className="text-sm text-suave">{dieta.comidas.length} comidas · referencia {kcal} kcal ({r.proteina_g} P · {r.carbohidratos_g} C · {r.grasas_g} G)</p>
      </div>
      <div>
        <p className="text-sm font-semibold">Asignada a</p>
        {asignadas.length === 0 && <p className="text-sm text-suave">Todavía a nadie (se registra cuando guardas las comidas en la ficha del atleta).</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {asignadas.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <Link to={`/admin/atletas/${a.user_id}`} className="text-enlace">{a.atleta?.nombre_completo || a.atleta?.email || 'Atleta'}</Link>
              <span className="text-suave">{formatearFechaCorta(fechaLocalISO(new Date(a.created_at)))}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={`da-${dieta.id}`} className="text-xs text-suave">Asignar a un atleta</label>
          <select id={`da-${dieta.id}`} value={atletaId} onChange={(e) => { setAtletaId(e.target.value); setError('') }} className={CAMPO}>
            <option value="">Elige un atleta...</option>
            {atletas.map((a) => <option key={a.id} value={a.id}>{a.nombre_completo || a.email}</option>)}
          </select>
        </div>
        <button type="button" disabled={!atletaId} onClick={asignar} className={BOTON}>Asignar y ajustar</button>
      </div>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Link to={`/admin/dietas/${dieta.id}`} className="flex min-h-11 items-center rounded-xl border border-borde px-4 text-sm font-semibold">Editar</Link>
        <button type="button" onClick={() => onEliminar(dieta)} className={BOTON_SEC}>Eliminar</button>
      </div>
    </li>
  )
}

export default function DietasBase() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const [dietas, atletas, asig] = await Promise.all([
        supabase.from('meal_templates').select('id, nombre, comidas, referencia').order('nombre').limit(100),
        supabase.from('profiles').select('id, nombre_completo, email').eq('rol', 'client').eq('activo', true).order('nombre_completo').limit(500),
        supabase.from('meal_template_assignments')
          .select('id, template_id, user_id, created_at, atleta:profiles!user_id(nombre_completo, email)').order('created_at', { ascending: false }).limit(1000),
      ])
      if (cancelado) return
      if (dietas.error || atletas.error) return setError('No se pudieron cargar las dietas base. Revisa que la migración 75 esté aplicada.')
      setDatos({ dietas: dietas.data, atletas: atletas.data, asignaciones: asig.error ? [] : asig.data })
    }
    cargar()
    return () => { cancelado = true }
  }, [version])

  async function eliminar(d) {
    if (!window.confirm(`¿Eliminar la dieta base «${d.nombre}»? Los menús ya guardados de los atletas no cambian.`)) return
    const { data, error: e } = await supabase.from('meal_templates').delete().eq('id', d.id).select('id')
    if (e || !data?.length) return setError('No se pudo eliminar la dieta base.')
    setError('')
    setVersion((v) => v + 1)
  }

  return (
    <MarcoAdmin>
      <Encabezado titulo="Dietas base" volverA="/admin" textoVolver="Atletas" />
      <main className={`${CONTENIDO_ADMIN} flex flex-col gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-xl text-sm text-suave">Arma una dieta una sola vez y asígnala a varios atletas: cada uno la recibe como borrador con los gramos ajustados a sus calorías y macros. No cambia su menú hasta que guardas.</p>
          <Link to="/admin/dietas/nueva" className="flex min-h-11 items-center rounded-xl bg-primario px-4 text-sm font-semibold text-sobre-primario">Nueva dieta base</Link>
        </div>
        {error && <p role="alert" className="text-alerta">{error}</p>}
        {!error && !datos && <p role="status" className="text-suave">Cargando...</p>}
        {datos?.dietas.length === 0 && <p className="text-suave">Aún no tienes dietas base. Crea una con «Nueva dieta base» o guarda un menú de un atleta con «Guardar como base».</p>}
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 xl:items-start">
          {datos?.dietas.map((d) => (
            <TarjetaDieta key={d.id} dieta={d} atletas={datos.atletas} onEliminar={eliminar}
              asignadas={datos.asignaciones.filter((a) => a.template_id === d.id)} />
          ))}
        </ul>
      </main>
    </MarcoAdmin>
  )
}
