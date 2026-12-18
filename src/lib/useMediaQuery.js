// useMediaQuery — true/false según una consulta CSS de pantalla («(min-width: 1280px)») y se actualiza solo al redimensionar.
// Sirve cuando el CAMBIO no se puede hacer solo con clases de Tailwind (por ejemplo, decidir qué se monta).
import { useCallback, useSyncExternalStore } from 'react'

export function useMediaQuery(consulta) {
  const suscribir = useCallback((aviso) => {
    const m = window.matchMedia(consulta)
    m.addEventListener('change', aviso)
    return () => m.removeEventListener('change', aviso)
  }, [consulta])
  return useSyncExternalStore(suscribir, () => window.matchMedia(consulta).matches, () => false)
}
