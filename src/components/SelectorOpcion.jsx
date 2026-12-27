// =====================================================================
// SelectorOpcion — botones para elegir la opción A o B de un día (migración 43).
// Lo usan el atleta (elige cuál entrena hoy) y el entrenador (elige cuál edita).
//
//   rutina:    { opcion_a_nombre, opcion_b_nombre } para rotular cada botón
//   opciones:  ['A', 'B'] (o solo las disponibles)
//   valor:     la opción activa
//   onCambio:  (opcion) => void
//   detalles:  { A: '5 ejercicios', B: '4 ejercicios' } (texto pequeño bajo cada botón, opcional)
//   bloqueada: opción en la que ya hay series hoy; la otra se deshabilita (el aviso lo escribe quien lo usa)
// =====================================================================
import { etiquetaOpcion } from '../lib/opcionesRutina'

export default function SelectorOpcion({ rutina, opciones, valor, onCambio, detalles = {}, bloqueada = null, etiquetaGrupo = 'Opción de entrenamiento' }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={etiquetaGrupo}>
      {opciones.map((opcion) => {
        const activa = valor === opcion
        const deshabilitada = Boolean(bloqueada) && bloqueada !== opcion
        return (
          <button
            key={opcion}
            type="button"
            aria-pressed={activa}
            disabled={deshabilitada}
            onClick={() => onCambio(opcion)}
            className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50 ${
              activa ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'
            }`}
          >
            <span>{etiquetaOpcion(rutina, opcion)}</span>
            {detalles[opcion] && <span className={`text-xs font-normal ${activa ? 'text-white/80' : 'text-suave'}`}>{detalles[opcion]}</span>}
          </button>
        )
      })}
    </div>
  )
}
