// =====================================================================
// SelectorAlcance — la pregunta «¿Hasta cuándo aplica?» del atleta: «Solo hoy» o «De hoy en adelante».
// La usan Cambiar, Agregar y Quitar alimento (migraciones 41 y 60). Es de PRESENTACIÓN: no guarda nada.
//   valor     'dia' | 'adelante'          onCambio(valor)
//   nombre    nombre único del grupo de opciones (varios paneles pueden estar abiertos a la vez)
//   ayuda     { dia, adelante }: texto que explica la opción elegida
// =====================================================================
import { ALCANCES } from '../lib/reemplazos'

export default function SelectorAlcance({ valor, onCambio, nombre, ayuda }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm text-suave">¿Hasta cuándo aplica?</legend>
      <div className="grid grid-cols-2 gap-2">
        {ALCANCES.map((o) => (
          <label key={o.valor}
            className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-center text-base font-semibold ${valor === o.valor ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`}>
            <input type="radio" name={nombre} value={o.valor} checked={valor === o.valor}
              onChange={() => onCambio(o.valor)} className="sr-only" />
            {o.etiqueta}
          </label>
        ))}
      </div>
      <p className="mt-1 text-xs text-suave">{ayuda[valor]}</p>
    </fieldset>
  )
}
