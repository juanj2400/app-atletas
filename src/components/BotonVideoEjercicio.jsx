// =====================================================================
// BotonVideoEjercicio — botón compacto «Video» junto al nombre del ejercicio.
// Abre el video demostrativo en otra pestaña (la rutina queda como estaba). Si el ejercicio no tiene
// enlace válido (http/https) no dibuja nada, así no ocupa espacio. Sin emojis: el icono es un SVG
// que hereda el color del texto.
// =====================================================================
import { esEnlaceWeb } from '../lib/enlaces'

export default function BotonVideoEjercicio({ url, nombre }) {
  if (!esEnlaceWeb(url)) return null
  return (
    <a
      href={url.trim()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ver video de ${nombre} (se abre en otra pestaña)`}
      title="Ver video"
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-borde px-2.5 text-sm font-semibold text-enlace transition-colors hover:bg-elevada"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-2 14.5v-9l7 4.5-7 4.5Z" />
      </svg>
      <span className="hidden sm:inline">Video</span>
    </a>
  )
}
