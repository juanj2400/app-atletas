// BotonResumenMensual — deja volver a ver el resumen del mes anterior (por si se cerró sin querer).
// Carga al tocar (con internet) y no cambia el «ya visto» del aviso automático.
import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { BOTON_SEC } from '../lib/estilos'
import { cargarResumenMes } from '../lib/cargarResumenMensual'
import { mesAnterior } from '../lib/resumenMensual'
import { useConexion } from '../lib/useConexion'
import ResumenMensual from './ResumenMensual'

export default function BotonResumenMensual({ hoy }) {
  const { perfil } = useAuth()
  const conectado = useConexion()
  const mes = mesAnterior(hoy)
  const [estado, setEstado] = useState({ fase: 'cerrado' }) // cerrado | cargando | listo | error
  const abrir = async () => {
    setEstado({ fase: 'cargando' })
    try { setEstado({ fase: 'listo', resumen: await cargarResumenMes(perfil.id, mes) }) } catch { setEstado({ fase: 'error' }) }
  }
  return (
    <div>
      <button type="button" className={BOTON_SEC} disabled={!conectado || estado.fase === 'cargando'} onClick={abrir}>
        {estado.fase === 'cargando' ? 'Cargando…' : `Ver mi resumen de ${mes.nombre}`}
      </button>
      {!conectado && <p role="status" className="mt-1 text-xs text-suave">Necesita internet.</p>}
      {estado.fase === 'error' && <p role="alert" className="mt-1 text-sm text-alerta">No se pudo cargar el resumen. Intenta de nuevo.</p>}
      {estado.fase === 'listo' && estado.resumen.suficiente && (
        <ResumenMensual resumen={estado.resumen} nombre={perfil.nombre_completo} onCerrar={() => setEstado({ fase: 'cerrado' })} />
      )}
      {estado.fase === 'listo' && !estado.resumen.suficiente && (
        <p role="status" className="mt-1 text-sm text-suave">
          Aún no hay datos suficientes de {mes.nombre} (se necesitan al menos 3 sesiones y 8 check-ins en el mes).
        </p>
      )}
    </div>
  )
}
