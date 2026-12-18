// Resumen mensual de UN atleta (solo entrenador): el mismo que ve el atleta, para cualquier mes cerrado.
// Solo lee; no guarda nada ni marca nada como visto.
import { useEffect, useState } from 'react'
import { ContenidoResumen } from '../components/ResumenMensual'
import { BOTON_SEC, TARJETA } from '../lib/estilos'
import { fechaLocalISO } from '../lib/fechas'
import { cargarResumenMes } from '../lib/cargarResumenMensual'
import { MIN_CHECKINS, MIN_SESIONES, desplazarMes, mesAnterior } from '../lib/resumenMensual'

export default function ResumenMensualAtleta({ atleta }) {
  const ultimo = mesAnterior(fechaLocalISO())
  const [mes, setMes] = useState(ultimo)
  const [res, setRes] = useState(null) // { clave, resumen } | { clave, error }
  const clave = `${atleta.id}|${mes.clave}`

  useEffect(() => {
    let cancelado = false
    cargarResumenMes(atleta.id, mes)
      .then((resumen) => { if (!cancelado) setRes({ clave, resumen }) })
      .catch(() => { if (!cancelado) setRes({ clave, error: true }) })
    return () => { cancelado = true }
  }, [atleta.id, mes, clave])

  const listo = res?.clave === clave ? res : null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={BOTON_SEC} onClick={() => setMes(desplazarMes(mes, -1))}>Anterior</button>
        <p className="text-center text-sm font-semibold capitalize">{mes.nombre} {mes.anio}</p>
        <button type="button" className={BOTON_SEC} disabled={mes.indice >= ultimo.indice} onClick={() => setMes(desplazarMes(mes, 1))}>Siguiente</button>
      </div>
      {!listo && <p role="status" className="text-sm text-suave">Cargando resumen…</p>}
      {listo?.error && <p role="alert" className="text-sm text-alerta">No se pudo cargar el resumen.</p>}
      {listo?.resumen && !listo.resumen.suficiente && (
        <p className={`${TARJETA} text-sm text-suave`}>
          Sin datos suficientes en {mes.nombre}: {listo.resumen.sesiones} {listo.resumen.sesiones === 1 ? 'sesión' : 'sesiones'} y {listo.resumen.checkIns} check-ins
          (se necesitan al menos {MIN_SESIONES} y {MIN_CHECKINS}). El atleta no ve este resumen.
        </p>
      )}
      {listo?.resumen?.suficiente && <ContenidoResumen resumen={listo.resumen} nombre={atleta.nombre_completo} />}
    </div>
  )
}
