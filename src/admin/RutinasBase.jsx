// =====================================================================
// RutinasBase — «Rutinas base» del Dashboard del entrenador (`/admin/bases`).
// Lista las plantillas (routine_templates, migración 64), a qué atletas se asignó cada una
// (routine_assignments, migración 73) y permite asignarla: abre el asistente del atleta con la base ya cargada
// para ajustarla a esa persona antes de crear su rutina (en borrador). La base nunca cambia por lo que hagas en el atleta.
// Si falta la migración 73 se avisa y la lista de bases sigue funcionando.
// =====================================================================
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import { BOTON, BOTON_SEC, CAMPO, CONTENIDO_ADMIN, TARJETA } from '../lib/estilos'
import { fechaLocalISO, formatearFechaCorta } from '../lib/fechas'
import { OBJETIVOS_PLAN, inicioDeSemana } from '../lib/planLargo'
import AccionesBase from './AccionesBase'

const ESTADOS = { borrador: 'Borrador', activa: 'Activa', archivada: 'Archivada' }

function TarjetaBase({ base, asignadas, atletas, avisoAsignaciones, existentes, onCambio }) {
  const navigate = useNavigate()
  const [atletaId, setAtletaId] = useState('')
  const dias = base.rutina?.dias?.length ?? 0
  return (
    <li className={`${TARJETA} flex flex-col gap-3`}>
      <div>
        <h2 className="font-bold">{base.nombre}</h2>
        <p className="text-sm text-suave">{dias} días{base.rutina?.modo_hibrido ? ' · híbrida' : ''}{base.rutina?.usa_opciones ? ' · con opciones A/B' : ''}</p>
      </div>
      <div>
        <p className="text-sm font-semibold">Asignada a</p>
        {avisoAsignaciones && <p className="text-sm text-alerta">{avisoAsignaciones}</p>}
        {!avisoAsignaciones && asignadas.length === 0 && <p className="text-sm text-suave">Todavía a nadie.</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {asignadas.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <Link to={`/admin/atletas/${a.user_id}`} className="text-enlace">{a.atleta?.nombre_completo || a.atleta?.email || 'Atleta'}</Link>
              <span className="text-suave">
                {a.rutina ? ESTADOS[a.rutina.estado] ?? a.rutina.estado : 'Rutina eliminada'} · {formatearFechaCorta(fechaLocalISO(new Date(a.created_at)))}
                {a.routine_id && <> · <Link to={`/admin/rutinas/${a.routine_id}`} className="text-enlace">Abrir</Link></>}
              </span>
              {a.plan && (
                <details className="basis-full rounded-xl bg-hundido px-3 py-1">
                  <summary className="min-h-11 cursor-pointer py-2 text-enlace">
                    Plan {OBJETIVOS_PLAN.find((o) => o.valor === a.objetivo)?.etiqueta.toLowerCase() ?? ''}: {a.plan.semanas.length} semanas, del {formatearFechaCorta(a.fecha_inicio)} al {formatearFechaCorta(a.fecha_fin)}
                  </summary>
                  <ol className="flex flex-col gap-1 pb-2 text-xs text-suave">
                    {a.plan.semanas.map((w, i) => (
                      <li key={i}>
                        Sem. {i + 1} ({formatearFechaCorta(inicioDeSemana(a.plan, i + 1))}) · {w.fase} · volumen {w.volumen_pct} %{w.intensidad_pct != null ? ` · intensidad ${w.intensidad_pct} %` : ''}{w.descarga ? ' · descarga' : ''}{w.nota ? ` · ${w.nota}` : ''}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={`as-${base.id}`} className="text-xs text-suave">Asignar a un atleta</label>
          <select id={`as-${base.id}`} value={atletaId} onChange={(e) => setAtletaId(e.target.value)} className={CAMPO}>
            <option value="">Elige un atleta...</option>
            {atletas.map((a) => <option key={a.id} value={a.id}>{a.nombre_completo || a.email}</option>)}
          </select>
        </div>
        <button type="button" disabled={!atletaId} onClick={() => navigate(`/admin/atletas/${atletaId}/asistente-rutina?plantilla=${base.id}`)} className={BOTON}>Asignar y ajustar</button>
      </div>
      <AccionesBase tabla="routine_templates" base={base} existentes={existentes} copiar={['rutina']} editarEn={`/admin/bases/nueva?editar=${base.id}`}
        avisoEliminar="Las rutinas de los atletas no cambian, pero se pierde la lista de a quién se asignó." onCambio={onCambio} />
    </li>
  )
}

export default function RutinasBase() {
  const [datos, setDatos] = useState(null) // { bases, asignaciones, atletas, avisoAsignaciones }
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const [bases, atletas, asig] = await Promise.all([
        supabase.from('routine_templates').select('id, nombre, rutina').order('nombre').limit(100),
        supabase.from('profiles').select('id, nombre_completo, email').eq('rol', 'client').eq('activo', true).order('nombre_completo').limit(500),
        supabase.from('routine_assignments')
          .select('id, template_id, user_id, routine_id, created_at, objetivo, fecha_inicio, fecha_fin, plan, atleta:profiles!user_id(nombre_completo, email), rutina:routines(estado)')
          .order('created_at', { ascending: false }).limit(1000),
      ])
      if (cancelado) return
      if (bases.error || atletas.error) return setError('No se pudieron cargar las rutinas base. Revisa que la migración 64 esté aplicada.')
      setDatos({
        bases: bases.data, atletas: atletas.data,
        asignaciones: asig.error ? [] : asig.data,
        avisoAsignaciones: asig.error ? 'No se pudo leer a quién se asignó. Revisa que la migración 73 esté aplicada.' : '',
      })
    }
    cargar()
    return () => { cancelado = true }
  }, [version])

  return (
    <MarcoAdmin>
      <Encabezado titulo="Rutinas base" volverA="/admin" textoVolver="Atletas" />
      <main className={`${CONTENIDO_ADMIN} flex flex-col gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-xl text-sm text-suave">Arma una rutina base una sola vez y asígnala a varios atletas: al asignar se ajusta a cada uno (lista negra, lesiones, equipo) y se crea en borrador. Editar la rutina de un atleta no cambia la base.</p>
          <Link to="/admin/bases/nueva" className="flex min-h-11 items-center rounded-xl bg-primario px-4 text-sm font-semibold text-sobre-primario">Nueva rutina base</Link>
        </div>
        {error && <p role="alert" className="text-alerta">{error}</p>}
        {!error && !datos && <p role="status" className="text-suave">Cargando...</p>}
        {datos?.bases.length === 0 && <p className="text-suave">Aún no tienes rutinas base. Crea una con «Nueva rutina base» y guárdala en «Mis plantillas».</p>}
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 xl:items-start">
          {datos?.bases.map((b) => (
            <TarjetaBase key={b.id} base={b} atletas={datos.atletas} avisoAsignaciones={datos.avisoAsignaciones}
              asignadas={datos.asignaciones.filter((a) => a.template_id === b.id)}
              existentes={datos.bases.map((x) => x.nombre)} onCambio={() => setVersion((v) => v + 1)} />
          ))}
        </ul>
      </main>
    </MarcoAdmin>
  )
}
