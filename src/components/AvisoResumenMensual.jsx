// AvisoResumenMensual — muestra una vez al mes el resumen del mes anterior (ver lib/useResumenMensual.js).
// Se monta en PantallaAtleta solo con el check-in hecho: no estorba la puerta del check-in (invariante 4).
import { useAuth } from '../auth/AuthProvider'
import { useResumenMensual } from '../lib/useResumenMensual'
import ResumenMensual from './ResumenMensual'

export default function AvisoResumenMensual({ hoy, activo }) {
  const { perfil } = useAuth()
  const { resumen, cerrar } = useResumenMensual(perfil.id, hoy, activo)
  if (!resumen) return null
  return <ResumenMensual resumen={resumen} nombre={perfil.nombre_completo} onCerrar={cerrar} />
}
