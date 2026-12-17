// =====================================================================
// SeccionCardioAtleta — el cardio asignado a un día, para el atleta (solo lectura).
// Va aparte de los ejercicios de fuerza: tiene su propio título y se confirma por minutos (no por series).
// Muestra por bloque: máquina, tiempo, pulsaciones, inclinación/velocidad y las calorías estimadas.
// Si no hay cardio asignado no dibuja nada.
// =====================================================================
import EstimacionCardio from './EstimacionCardio'
import RegistroCardio from './RegistroCardio'
import TemporizadorIntervalos from './TemporizadorIntervalos'
import { tieneIntervalos } from '../lib/intervalos'
import { useRegistrosCardio } from '../lib/useRegistrosCardio'
import { TARJETA } from '../lib/estilos'
import { estimarCalorias, nombreCardio, resumenCardio, totalKcal } from '../lib/cardio'

export default function SeccionCardioAtleta({ cardio, datos, cargando, userId, diaId }) {
  const [registros, cambiarRegistro] = useRegistrosCardio(userId, diaId, cardio)
  const lista = cardio ?? []
  if (lista.length === 0) return null

  const total = totalKcal(lista.map((c) => estimarCalorias(c, datos)))

  return (
    <section className="flex flex-col gap-3" aria-label="Cardio del día">
      <h3 className="border-l-4 border-exito pl-3 text-lg font-bold">
        Cardio
        <span className="ml-2 text-sm font-normal text-suave">
          {lista.length} {lista.length === 1 ? 'bloque' : 'bloques'}
        </span>
      </h3>
      <ul className="grid items-start gap-4 lg:grid-cols-2">
        {lista.map((c) => (
          <li key={c.id} className={`${TARJETA} flex flex-col gap-2`}>
            <p className="font-semibold">{nombreCardio(c)}</p>
            <p className="text-sm text-suave">{resumenCardio(c)}</p>
            {c.notas && <p className="text-sm text-suave">{c.notas}</p>}
            <EstimacionCardio cardio={c} datos={datos} cargando={cargando} />
            {tieneIntervalos(c) && <TemporizadorIntervalos cardio={c} />}
            {registros && <RegistroCardio cardio={c} userId={userId} registro={registros[c.id]} onCambio={cambiarRegistro} />}
          </li>
        ))}
      </ul>
      {!cargando && lista.length > 1 && total.completo && (
        <p className="text-sm text-suave">
          Total estimado del cardio de hoy: <span className="font-semibold text-exito">
            {total.minimo !== total.maximo ? `≈ ${total.minimo}–${total.maximo}` : `≈ ${total.kcal}`} kcal
          </span>
        </p>
      )}
    </section>
  )
}
