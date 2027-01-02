// =====================================================================
// CardioPropuesta — cardio de un día en la vista previa del asistente (asignar o crear una base).
// No escribe en la base: `onCambiar` recibe la lista completa del día, que viaja dentro de la propuesta.
// =====================================================================
import { useState } from 'react'
import Plegable from '../components/Plegable'
import { BOTON_SEC } from '../lib/estilos'
import { MAX_CARDIO_POR_DIA, nombreCardio, resumenCardio } from '../lib/cardio'
import { FormCardio } from './BloqueCardio'

export default function CardioPropuesta({ idBase, cardio, opcion, onCambiar }) {
  const [agregando, setAgregando] = useState(false)
  // Posición en la lista completa del día (incluye la otra opción).
  const propios = cardio.map((c, i) => ({ c, i })).filter(({ c }) => (c.opcion ?? 'A') === opcion)

  return (
    <div className="mt-2 flex flex-col gap-2">
      {propios.map(({ c, i }) => (
        // La clave incluye el contenido: si la lista cambia, el formulario se vuelve a cargar.
        <div key={`${i}-${JSON.stringify(c)}`} className="rounded-xl border border-borde p-2">
          <Plegable titulo={`Cardio: ${nombreCardio(c)}`} resumen={resumenCardio(c)}>
            <FormCardio inicial={{ ...c, id: `${idBase}-${i}` }} sinEstimacion textoGuardar="Aplicar cambios"
              onGuardar={(d) => { onCambiar(cardio.map((x, k) => (k === i ? { ...d, opcion } : x))); return true }}
              onQuitar={() => onCambiar(cardio.filter((_, k) => k !== i))} />
          </Plegable>
        </div>
      ))}
      {agregando ? (
        <div className="rounded-xl border border-borde p-2">
          <FormCardio inicial={null} idNuevo={`${idBase}-nuevo`} sinEstimacion textoGuardar="Añadir"
            onGuardar={(d) => { onCambiar([...cardio, { ...d, opcion }]); setAgregando(false); return true }}
            onCancelar={() => setAgregando(false)} />
        </div>
      ) : (
        propios.length < MAX_CARDIO_POR_DIA && <div><button type="button" onClick={() => setAgregando(true)} className={BOTON_SEC}>Añadir cardio</button></div>
      )}
    </div>
  )
}
