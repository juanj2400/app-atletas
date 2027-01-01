// =====================================================================
// CronometroDescanso — barra abajo con la cuenta atrás del descanso entre series.
// Tocar fuera la minimiza. Al llegar a cero vibra (donde se puede) y pita (se puede silenciar).
// Mientras cuenta pide mantener la pantalla encendida, donde el navegador lo permita.
// =====================================================================
import { useEffect, useRef, useState } from 'react'
import { BOTON, BOTON_SEC } from '../lib/estilos'
import { textoSegundos } from '../lib/intervalos'
import { PASO_MAS_SEG, PASO_MENOS_SEG, ajustarDescanso, restanSeg } from '../lib/descansoSeries'
import { pitar } from '../lib/pitido'

const CLAVE_SILENCIO = 'descanso-silencio'
const leerSilencio = () => { try { return localStorage.getItem(CLAVE_SILENCIO) === '1' } catch { return false } }
// Encima de la navegación inferior del atleta en el celular.
const POSICION = 'fixed bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-40 md:bottom-4'

export default function CronometroDescanso({ descanso, onCambio }) {
  const [ahora, setAhora] = useState(() => Date.now())
  const [minimizado, setMinimizado] = useState(false)
  const [silencio, setSilencio] = useState(leerSilencio)
  const barra = useRef(null)
  const avisado = useRef(null)
  const restan = restanSeg(descanso, ahora)
  const terminado = restan === 0

  useEffect(() => {
    if (terminado) return undefined
    const reloj = setInterval(() => setAhora(Date.now()), 250)
    const alVolver = () => setAhora(Date.now())
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', alVolver) }
  }, [terminado, descanso.fin])

  // Un descanso nuevo o ajustado se muestra desde ya con la hora actual.
  useEffect(() => { setAhora(Date.now()) }, [descanso.fin])
  useEffect(() => { setMinimizado(false) }, [descanso.filaId, descanso.siguiente])

  useEffect(() => {
    if (!terminado || avisado.current === descanso.fin) return
    avisado.current = descanso.fin
    setMinimizado(false)
    // Si se vuelve a la app mucho después, se muestra sin sonar.
    if (Date.now() - descanso.fin > 3000) return
    navigator.vibrate?.([300, 100, 300])
    if (!silencio) pitar()
  }, [terminado, descanso.fin, silencio])

  useEffect(() => {
    if (terminado || !navigator.wakeLock) return undefined
    let candado = null
    let cancelado = false
    const pedir = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((c) => { if (cancelado) c.release(); else candado = c }).catch(() => {})
    }
    pedir()
    document.addEventListener('visibilitychange', pedir) // el sistema lo suelta al salir de la app
    return () => { cancelado = true; document.removeEventListener('visibilitychange', pedir); candado?.release().catch(() => {}) }
  }, [terminado])

  useEffect(() => {
    if (minimizado || terminado) return undefined
    const fuera = (e) => { if (!barra.current?.contains(e.target)) setMinimizado(true) }
    document.addEventListener('click', fuera)
    return () => document.removeEventListener('click', fuera)
  }, [minimizado, terminado])

  function alternarSonido() {
    const nuevo = !silencio
    setSilencio(nuevo)
    try { localStorage.setItem(CLAVE_SILENCIO, nuevo ? '1' : '0') } catch { /* solo esta vez */ }
  }
  const ajustar = (delta) => onCambio(ajustarDescanso(descanso, delta, Date.now()))

  if (minimizado && !terminado) {
    return (
      <button type="button" onClick={(e) => { e.stopPropagation(); setMinimizado(false) }} aria-label={`Descanso, quedan ${textoSegundos(restan)}. Mostrar`}
        className={`${POSICION} right-4 min-h-11 rounded-full border border-primario bg-elevada px-4 font-bold tabular-nums shadow-lg`}>
        ⏱ {textoSegundos(restan)}
      </button>
    )
  }
  return (
    <div ref={barra} role="region" aria-label="Descanso entre series"
      className={`${POSICION} inset-x-3 mx-auto flex max-w-md flex-col gap-2 rounded-2xl border bg-elevada p-3 shadow-lg ${terminado ? 'border-exito' : 'border-borde'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className={`text-sm ${terminado ? 'font-semibold text-exito' : 'text-suave'}`}>{terminado ? 'Descanso terminado' : `Descanso · sigue la serie ${descanso.siguiente}`}</p>
        <button type="button" onClick={alternarSonido} aria-pressed={!silencio} className="min-h-11 px-2 text-sm text-enlace">Pitido: {silencio ? 'no' : 'sí'}</button>
      </div>
      <p className="sr-only" aria-live="polite">{terminado ? `Descanso terminado. Vamos con la serie ${descanso.siguiente}.` : ''}</p>
      {terminado ? (
        <>
          <p className="text-2xl font-bold">Vamos con la serie {descanso.siguiente}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => ajustar(PASO_MAS_SEG)} className={`${BOTON_SEC} flex-1`}>+{PASO_MAS_SEG} s</button>
            <button type="button" onClick={() => onCambio(null)} className={`${BOTON} flex-1`}>Listo</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-5xl font-bold tabular-nums" aria-hidden="true">{textoSegundos(restan)}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-hundido">
            <div className="h-full bg-primario" style={{ width: `${Math.min(100, (restan / descanso.total) * 100)}%` }} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => ajustar(-PASO_MENOS_SEG)} className={`${BOTON_SEC} flex-1`}>−{PASO_MENOS_SEG} s</button>
            <button type="button" onClick={() => ajustar(PASO_MAS_SEG)} className={`${BOTON_SEC} flex-1`}>+{PASO_MAS_SEG} s</button>
            <button type="button" onClick={() => onCambio(null)} className={`${BOTON_SEC} flex-1`}>Saltar</button>
          </div>
        </>
      )}
    </div>
  )
}
