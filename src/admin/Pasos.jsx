// Navegación por pasos del asistente. Solo presentación: las respuestas viven en el asistente,
// así que ir y volver no pierde nada.
import { BOTON, BOTON_SEC } from '../lib/estilos'

export function Pasos({ pasos, actual, onCambio }) {
  return (
    <nav aria-label="Pasos">
      <p className="mb-2 text-sm text-suave" aria-live="polite">Paso {actual + 1} de {pasos.length} · <span className="font-semibold">{pasos[actual]}</span></p>
      <ol className="flex flex-wrap gap-1">
        {pasos.map((nombre, i) => (
          <li key={nombre}>
            <button type="button" aria-label={`Paso ${i + 1}: ${nombre}`} title={nombre} aria-current={i === actual ? 'step' : undefined} onClick={() => onCambio(i)}
              className={`min-h-11 min-w-11 rounded-xl border text-sm font-semibold ${i === actual ? 'border-primario bg-primario text-sobre-primario' : 'border-borde text-suave'}`}>{i + 1}</button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function BotonesPaso({ pasos, actual, onCambio }) {
  return (
    <div className="flex justify-between gap-2">
      <button type="button" onClick={() => onCambio(actual - 1)} disabled={actual === 0} className={`${BOTON_SEC} disabled:opacity-50`}>Anterior</button>
      {actual < pasos.length - 1 && <button type="button" onClick={() => onCambio(actual + 1)} className={BOTON}>Siguiente</button>}
    </div>
  )
}
