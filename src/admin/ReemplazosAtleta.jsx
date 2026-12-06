// =====================================================================
// ReemplazosAtleta — los cambios de alimentos que hizo el atleta en sus comidas (solo lectura).
//
// Desde su pestaña Nutrición, el atleta puede pasar un alimento a cocido, reemplazarlo por otro, AGREGAR un alimento
// extra o QUITAR uno, solo por un día o de hoy en adelante (tabla `meal_swaps`, migraciones 41 y 60). Aquí se ven los
// más recientes para que el entrenador sepa qué está comiendo realmente. Es informativo: no modifica nada. Si la tabla
// aún no existe o la consulta falla, se avisa sin romper el resto.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatearFechaCorta } from '../lib/fechas'
import { textoEstado } from '../lib/alimentos'
import { TARJETA } from '../lib/estilos'

const MAX_FILAS = 30

// «de hoy en adelante desde el 30 nov» / «solo el 30 nov» / «desde el 30 nov hasta el 2 dic»
function textoVigencia(f) {
  if (f.fecha_hasta == null) return `desde el ${formatearFechaCorta(f.fecha_desde)}, sin fecha de fin`
  if (f.fecha_hasta === f.fecha_desde) return `solo el ${formatearFechaCorta(f.fecha_desde)}`
  return `del ${formatearFechaCorta(f.fecha_desde)} al ${formatearFechaCorta(f.fecha_hasta)}`
}

export default function ReemplazosAtleta({ atletaId, version = 0 }) {
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    supabase.from('meal_swaps')
      .select('id, accion, ajuste_id, comida, alimento_original, food_id, alimento, estado, cantidad_g, calorias, fecha_desde, fecha_hasta, creado_en')
      .eq('user_id', atletaId)
      .order('creado_en', { ascending: false })
      .limit(MAX_FILAS)
      .then(({ data, error: errorBD }) => {
        if (cancelado) return
        if (errorBD) { setError('No se pudieron cargar los cambios del atleta.'); setFilas([]) }
        else { setError(''); setFilas(data ?? []) }
        setCargando(false)
      })
    return () => { cancelado = true }
  }, [atletaId, version])

  return (
    <section aria-labelledby={`reemplazos-${atletaId}`} className={`${TARJETA} flex flex-col gap-2`}>
      <h4 id={`reemplazos-${atletaId}`} className="font-semibold">Cambios de alimentos del atleta</h4>
      <p className="text-xs text-suave">
        Lo que cambió desde su vista (pasar a cocido, reemplazar, agregar o quitar alimentos). No modifica tu menú: si quieres que sea permanente, edítalo arriba.
      </p>
      {cargando && <p role="status" className="text-sm text-suave">Cargando cambios...</p>}
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      {!cargando && !error && filas.length === 0 && (
        <p className="text-sm text-suave">Aún no ha cambiado ningún alimento.</p>
      )}
      {filas.length > 0 && (
        <ul className="flex flex-col gap-1">
          {filas.map((f) => (
            <li key={f.id} className="rounded-xl bg-hundido p-3 text-sm">
              <span className="font-semibold">{f.comida}: </span>
              {f.accion === 'agregar' ? (
                <span>
                  agregó «{f.alimento}»{f.estado === 'crudo' || f.estado === 'cocido' ? ` (${textoEstado(f.estado).toLowerCase()})` : ''}
                  {' '}{Number(f.cantidad_g).toLocaleString('es-CO', { maximumFractionDigits: 1 })} g
                  {f.calorias != null && ` · ${Number(f.calorias).toLocaleString('es-CO', { maximumFractionDigits: 1 })} kcal`}
                </span>
              ) : f.accion === 'quitar' ? (
                <span>
                  quitó «{f.alimento_original ?? `${filas.find((x) => x.id === f.ajuste_id)?.alimento ?? 'un alimento'}`}»
                  {f.alimento_original == null && ' (un extra que había agregado)'}
                </span>
              ) : f.food_id == null ? (
                <span>volvió a «{f.alimento_original}»</span>
              ) : (
                <span>
                  «{f.alimento_original}» → «{f.alimento}»{f.estado === 'crudo' || f.estado === 'cocido' ? ` (${textoEstado(f.estado).toLowerCase()})` : ''}
                  {' '}{Number(f.cantidad_g).toLocaleString('es-CO', { maximumFractionDigits: 1 })} g
                  {f.calorias != null && ` · ${Number(f.calorias).toLocaleString('es-CO', { maximumFractionDigits: 1 })} kcal`}
                </span>
              )}
              <span className="block text-xs text-suave">{textoVigencia(f)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
