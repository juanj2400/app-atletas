// Informe de 4 semanas de UN atleta (solo entrenador). Solo lee; no guarda nada.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { traerTodo } from '../lib/cargarAlertas'
import { formatearFechaCorta } from '../lib/fechas'
import { formatearKg } from '../lib/progresion'
import { BOTON_SEC, TARJETA } from '../lib/estilos'
import { DIAS_INFORME, bienestar, fuerzaPorEjercicio, periodoInforme, sumarDias } from '../lib/informe'

async function cargar(userId, p) {
  const tabla = (nombre, columnas) => supabase.from(nombre).select(columnas).eq('user_id', userId)
  const enPeriodo = (nombre, columnas) => traerTodo(() => tabla(nombre, columnas).gte('fecha', p.inicio).lte('fecha', p.fin).order('fecha').order('id'))
  // Margen de un día en cada extremo (UTC); el filtro exacto por día local lo hace fuerzaPorEjercicio
  const [series, dias, checkIns, cierres, rutinas] = await Promise.all([
    traerTodo(() => tabla('routine_logs', 'id, exercise_id, peso_kg, repeticiones, tiempo_seg, en_descarga, realizado_en, exercises ( nombre )')
      .eq('excluir_de_records', false).gte('realizado_en', sumarDias(p.previo, -1)).lt('realizado_en', sumarDias(p.fin, 2)).order('realizado_en').order('id')),
    enPeriodo('routine_day_completions', 'id, fecha, nota'),
    enPeriodo('daily_check_ins', 'id, fecha, horas_sueno, estado_animo, se_siente_recuperado'),
    enPeriodo('exercise_closures', 'id, fecha, nota, exercises ( nombre )'),
    traerTodo(() => tabla('routines', 'id, routine_days ( id )').eq('estado', 'activa').order('id')),
  ])
  return { series, dias, checkIns, cierres, planificados: (rutinas[0]?.routine_days.length ?? 0) * (DIAS_INFORME / 7) }
}

export default function InformeAtleta({ atletaId }) {
  const [atras, setAtras] = useState(0)
  const [res, setRes] = useState(null) // { clave, datos } | { clave, error }
  const p = periodoInforme(atras)
  const clave = `${atletaId}|${p.inicio}`

  useEffect(() => {
    let cancelado = false
    cargar(atletaId, periodoInforme(atras))
      .then((datos) => { if (!cancelado) setRes({ clave, datos }) })
      .catch(() => { if (!cancelado) setRes({ clave, error: true }) })
    return () => { cancelado = true }
  }, [atletaId, atras, clave])

  const listo = res?.clave === clave ? res : null
  const d = listo?.datos
  const fuerza = d ? fuerzaPorEjercicio(d.series, p) : []
  const b = d ? bienestar(d.checkIns) : null
  const notas = d ? [
    ...d.dias.filter((x) => x.nota).map((x) => ({ ...x, titulo: 'Día' })),
    ...d.cierres.map((x) => ({ ...x, id: `c${x.id}`, titulo: x.exercises?.nombre ?? 'Ejercicio' })),
  ].sort((x, y) => x.fecha.localeCompare(y.fecha)) : []
  const nombres = (estado) => fuerza.filter((f) => f.estado === estado).length

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={BOTON_SEC} onClick={() => setAtras(atras + 1)}>Anterior</button>
        <p className="text-center text-sm font-semibold">{formatearFechaCorta(p.inicio)} – {formatearFechaCorta(p.fin)}</p>
        <button type="button" className={BOTON_SEC} disabled={atras === 0} onClick={() => setAtras(atras - 1)}>Siguiente</button>
      </div>
      {!listo && <p role="status" className="text-sm text-suave">Cargando informe…</p>}
      {listo?.error && <p role="alert" className="text-sm text-alerta">No se pudo cargar el informe.</p>}
      {d && (
        <>
          <div className={TARJETA}>
            <p className="font-semibold">Resumen</p>
            <p className="text-sm">Días terminados: {d.dias.length}{d.planificados ? ` de ${d.planificados} (según la rutina actual)` : ''}.</p>
            <p className="text-sm">Ejercicios que mejoraron: {nombres('Mejoró')}. Estancados: {nombres('Estancado')}. Bajaron: {nombres('Bajó')}.</p>
          </div>
          <div className={TARJETA}>
            <p className="font-semibold">Fuerza (1RM estimado)</p>
            {fuerza.length === 0 && <p className="text-sm text-suave">Sin series con peso en este periodo.</p>}
            <ul className="text-sm">
              {fuerza.map((f) => (
                <li key={f.nombre} className="flex justify-between gap-2 border-t border-borde py-1">
                  <span>{f.nombre}</span>
                  <span className="text-right">{f.antes ? `${formatearKg(f.antes)} → ` : ''}{formatearKg(f.ahora)} kg · {f.estado}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className={TARJETA}>
            <p className="font-semibold">Bienestar</p>
            {b.registros === 0 ? <p className="text-sm text-suave">Sin check-ins en este periodo.</p> : (
              <p className="text-sm">
                Check-ins: {b.registros} de {DIAS_INFORME}. Sueño: {b.sueno == null ? 'sin datos' : `${formatearKg(b.sueno)} h`}. Recuperado: {b.recuperadoPct == null ? 'sin datos' : `${b.recuperadoPct} %`}. Ánimo: 😄 {b.animo.bien} · 😐 {b.animo.regular} · 😞 {b.animo.mal}.
              </p>
            )}
          </div>
          <div className={TARJETA}>
            <p className="font-semibold">Notas</p>
            {notas.length === 0 && <p className="text-sm text-suave">Sin notas.</p>}
            <ul className="text-sm">
              {notas.map((n) => <li key={n.id} className="border-t border-borde py-1">{formatearFechaCorta(n.fecha)} · {n.titulo}: {n.nota}</li>)}
            </ul>
          </div>
        </>
      )}
    </div>
  )
}
