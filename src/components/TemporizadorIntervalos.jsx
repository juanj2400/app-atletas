// =====================================================================
// TemporizadorIntervalos — guía los intervalos (fuerte / suave) por rondas.
// El tiempo sale del reloj (no de contar ticks), así no se atrasa si el teléfono pausa la pantalla.
// Vibra al cambiar de fase donde el teléfono lo permita.
// =====================================================================
import { useEffect, useState } from 'react'
import { BOTON, BOTON_SEC } from '../lib/estilos'
import { faseEn, textoSegundos } from '../lib/intervalos'

export default function TemporizadorIntervalos({ cardio }) {
  const [inicio, setInicio] = useState(null) // Date.now() «virtual» del arranque; null = detenido
  const [transcurrido, setTranscurrido] = useState(0)

  useEffect(() => {
    if (inicio === null) return undefined
    const reloj = setInterval(() => setTranscurrido(Math.floor((Date.now() - inicio) / 1000)), 250)
    return () => clearInterval(reloj)
  }, [inicio])

  const fase = faseEn(cardio, transcurrido)
  const marca = fase.terminado ? 'fin' : `${fase.ronda}-${fase.fuerte}`

  useEffect(() => {
    if (inicio !== null) navigator.vibrate?.(marca === 'fin' ? [300, 100, 300] : 250)
  }, [marca, inicio])

  const corriendo = inicio !== null && !fase.terminado
  const reiniciar = () => { setInicio(null); setTranscurrido(0) }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-borde bg-hundido p-3">
      {fase.terminado ? (
        <p role="status" className="text-lg font-bold text-exito">Intervalos terminados ✓</p>
      ) : (
        <div role="status">
          <p className={`text-sm font-bold uppercase ${fase.fuerte ? 'text-alerta' : 'text-exito'}`}>
            {fase.fuerte ? 'Fuerte' : 'Suave'} · ronda {fase.ronda} de {cardio.intervalo_rondas}
          </p>
          <p className="text-4xl font-bold tabular-nums" aria-hidden="true">{textoSegundos(fase.restan)}</p>
        </div>
      )}
      <div className="flex gap-2">
        {!fase.terminado && (
          <button type="button" className={BOTON} onClick={() => setInicio(corriendo ? null : Date.now() - transcurrido * 1000)}>
            {corriendo ? 'Pausar' : transcurrido > 0 ? 'Seguir' : 'Empezar'}
          </button>
        )}
        {transcurrido > 0 && <button type="button" className={BOTON_SEC} onClick={reiniciar}>Reiniciar</button>}
      </div>
    </div>
  )
}
