// =====================================================================
// AvisoActualizacion — avisa cuando hay una versión nueva de la app.
//
// Cómo funciona: cada vez que publicas en Cloudflare, el navegador descarga la versión
// nueva en segundo plano pero la deja "en espera". Este aviso le pregunta al atleta
// cuándo quiere cambiarse (así no pierde lo que esté escribiendo en medio de una serie).
// Requiere `registerType: 'prompt'` en vite.config.js.
//
// Por qué busca por su cuenta: una PWA instalada NO se recarga al abrirla desde el icono si el
// celular solo la tenía congelada en segundo plano, y el navegador solo busca versiones nuevas al
// CARGAR la página. Por eso aquí se pregunta al servidor (`registro.update()`) al registrar, cada hora
// y cada vez que la app vuelve a primer plano (visibilidad, pageshow, foco) o regresa la conexión.
// Y «Después» ya no es definitivo: el aviso vuelve a aparecer al regresar a la app pasados unos minutos.
// =====================================================================
import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { BOTON, BOTON_SEC } from '../lib/estilos'

const CADA_CUANTO_MS = 60 * 60 * 1000 // respaldo: cada hora si la app sigue en primer plano
const ENTRE_BUSQUEDAS_MS = 30 * 1000 // volver a la app dispara varios eventos a la vez: no preguntar más de 1 vez cada 30 s
const REAPARECER_MS = 10 * 60 * 1000 // tras «Después», el aviso vuelve al regresar a la app pasados 10 min

export default function AvisoActualizacion() {
  const [registro, setRegistro] = useState(null)
  const [oculto, setOculto] = useState(false) // «Después»: solo oculta el aviso; la versión nueva sigue en espera
  const ultimaBusqueda = useRef(0)
  const ocultoDesde = useRef(0)

  const {
    needRefresh: [hayVersionNueva],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_urlSW, reg) {
      if (reg) setRegistro(reg)
    },
  })

  useEffect(() => {
    if (!registro) return undefined

    const buscar = () => {
      // Sin internet no hay nada que buscar (y evitamos errores en consola).
      if (!navigator.onLine) return
      const ahora = Date.now()
      if (ahora - ultimaBusqueda.current < ENTRE_BUSQUEDAS_MS) return
      ultimaBusqueda.current = ahora
      registro.update().catch(() => {})
    }
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      buscar()
      if (Date.now() - ocultoDesde.current >= REAPARECER_MS) setOculto(false)
    }

    buscar() // al arrancar, por si la app se abrió desde la caché sin recargar la página
    const temporizador = setInterval(buscar, CADA_CUANTO_MS)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('pageshow', alVolver) // iOS: volver desde la caché de páginas no siempre emite visibilitychange
    window.addEventListener('focus', alVolver)
    window.addEventListener('online', buscar)
    return () => {
      clearInterval(temporizador)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('pageshow', alVolver)
      window.removeEventListener('focus', alVolver)
      window.removeEventListener('online', buscar)
    }
  }, [registro])

  if (!hayVersionNueva || oculto) return null

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <div className="flex w-full max-w-md flex-col gap-2 rounded-2xl border border-borde bg-superficie p-3 shadow-lg">
        <div>
          <p className="font-semibold">Hay una versión nueva de MyProgress</p>
          <p className="text-sm text-suave">
            Al actualizar, la app se recarga. Termina de guardar lo que estés escribiendo.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => updateServiceWorker(true)} className={`${BOTON} flex-1`}>
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => { ocultoDesde.current = Date.now(); setOculto(true) }}
            className={BOTON_SEC}
          >
            Después
          </button>
        </div>
      </div>
    </div>
  )
}
