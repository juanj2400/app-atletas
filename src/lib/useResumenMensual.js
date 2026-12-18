// =====================================================================
// useResumenMensual — decide si el atleta debe ver el resumen del mes anterior.
//
// - Solo corre con `activo` (check-in hecho) y con internet: no usa la cola ni el caché offline.
// - «Ya visto» se guarda en este dispositivo (localStorage, solo la clave del mes: no es un dato
//   personal y sobrevive al cerrar sesión). Si cambia de celular, se vuelve a mostrar una vez.
// - Si el mes no tiene datos suficientes (atleta nuevo) se marca como visto sin mostrar nada,
//   para no repetir las consultas en cada visita.
// - Si la consulta falla, no se marca nada: se reintenta en la próxima visita.
// =====================================================================
import { useEffect, useState } from 'react'
import { useConexion } from './useConexion'
import { cargarResumenMes } from './cargarResumenMensual'
import { mesAnterior, mesDeClave } from './resumenMensual'

const clavePref = (userId) => `resumen-mensual-visto:${userId}`
const leerVisto = (userId) => { try { return localStorage.getItem(clavePref(userId)) } catch { return null } }
const guardarVisto = (userId, clave) => { try { localStorage.setItem(clavePref(userId), clave) } catch { /* sin almacenamiento: solo dura esta sesión */ } }

export function useResumenMensual(userId, hoy, activo) {
  const claveMes = mesAnterior(hoy).clave
  const conectado = useConexion()
  const [listo, setListo] = useState(null) // { id, resumen }
  const id = `${userId}|${claveMes}`

  useEffect(() => {
    if (!activo || !conectado) return undefined
    const visto = leerVisto(userId)
    if (visto && visto >= claveMes) return undefined
    let cancelado = false
    cargarResumenMes(userId, mesDeClave(claveMes))
      .then((resumen) => {
        if (cancelado) return
        if (resumen.suficiente) setListo({ id, resumen })
        else guardarVisto(userId, claveMes)
      })
      .catch(() => { /* sin resumen por ahora: se reintenta la próxima vez */ })
    return () => { cancelado = true }
  }, [userId, claveMes, activo, conectado, id])

  return {
    resumen: listo?.id === id ? listo.resumen : null,
    cerrar: () => { guardarVisto(userId, claveMes); setListo(null) },
  }
}
