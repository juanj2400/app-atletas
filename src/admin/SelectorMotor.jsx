// =====================================================================
// SelectorMotor — lo PRIMERO que se decide de un ejercicio: su sistema de progresión (motor).
// Lo usan el paso «Agregar ejercicio» y la tarjeta del ejercicio en el editor de rutinas.
//   opciones: [{ valor, titulo, descripcion, disponible, motivo }]  (lib/motores/valoresPorMotor.js)
//   valor:    el motor elegido      sugerido: el que se recomienda para el ejercicio (se marca)
// Los motores no disponibles se ven apagados y la razón se escribe debajo (no solo en un tooltip).
// =====================================================================
import { useId } from 'react'

export default function SelectorMotor({ opciones, valor, onCambio, sugerido = null }) {
  const id = useId()
  const elegido = opciones.find((o) => o.valor === valor)
  const apagados = opciones.filter((o) => !o.disponible)
  return (
    <div role="group" aria-labelledby={`${id}-t`} className="flex flex-col gap-2">
      <p id={`${id}-t`} className="text-sm font-semibold">¿Con qué sistema de progresión?</p>
      <div className="grid grid-cols-2 gap-2">
        {opciones.map((o) => {
          const activo = o.valor === valor
          return (
            <button
              key={o.valor}
              type="button"
              aria-pressed={activo}
              disabled={!o.disponible}
              onClick={() => onCambio(o.valor)}
              className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-2 text-sm font-semibold disabled:opacity-40 ${
                activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'
              }`}
            >
              <span>{o.titulo}</span>
              {sugerido === o.valor && <span className={`text-xs font-normal ${activo ? 'text-white/80' : 'text-enlace'}`}>Sugerido</span>}
            </button>
          )
        })}
      </div>
      {elegido && <p role="status" className="text-xs text-suave">{elegido.descripcion}</p>}
      {apagados.map((o) => <p key={o.valor} className="text-xs text-suave">{o.titulo}: {o.motivo}</p>)}
    </div>
  )
}
