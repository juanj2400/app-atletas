// =====================================================================
// useRegistrosCardio — lo anotado HOY en cada bloque de cardio (guardado + pendiente de subir).
// Si la tabla aún no existe o no hay señal ni copia, devuelve null y la pantalla sigue funcionando.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { cargarConCache } from './cacheOffline'
import { leerCola } from './colaOffline'
import { useCola } from './useCola'
import { fechaLocalISO } from './fechas'

export function useRegistrosCardio(userId, diaId, cardio) {
  const [registros, setRegistros] = useState(null) // { [routine_cardio_id]: fila }
  const { subidos } = useCola(userId)
  const ids = (cardio ?? []).map((c) => c.id).join(',')

  useEffect(() => {
    let cancelado = false
    if (!userId || !ids) return undefined
    async function cargar() {
      const hoy = fechaLocalISO()
      const r = await cargarConCache(userId, `cardio:${diaId}:${ids}:${hoy}`, async () => {
        const res = await supabase.from('cardio_logs').select('id, routine_cardio_id, fecha, minutos_plan, minutos_hechos')
          .eq('user_id', userId).eq('fecha', hoy).in('routine_cardio_id', ids.split(','))
        return res.error ? { error: res.error } : { filas: res.data }
      })
      const pendientes = (await leerCola(userId))
        .filter((i) => i.tipo === 'cardio' && i.estado === 'pendiente' && i.payload.fecha === hoy)
        .map((i) => ({ ...i.payload, pendiente: true }))
      if (cancelado || (r.error && !r.error.sinCache)) return
      const todas = [...(r.filas ?? []), ...pendientes]
      setRegistros(Object.fromEntries(todas.map((f) => [f.routine_cardio_id, f])))
    }
    cargar()
    return () => { cancelado = true }
  }, [userId, diaId, ids, subidos])

  const cambiar = (fila, quitarId) => setRegistros((x) => {
    const copia = { ...x }
    if (fila) copia[fila.routine_cardio_id] = { ...fila, pendiente: !navigator.onLine }
    else delete copia[quitarId]
    return copia
  })

  return [registros, cambiar]
}
