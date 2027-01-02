// =====================================================================
// NutricionAtleta — toda la nutrición del atleta en un solo sitio, en 3 pasos:
//   1. Objetivo (plan nutricional) · 2. Menú (comidas del día) · 3. Seguimiento (lo que hace el atleta).
// Los pasos 1 y 2 no se desmontan al cambiar de paso: el borrador sin guardar no se pierde.
// =====================================================================
import { useState } from 'react'
import { usePlanVigente } from '../lib/usePlanVigente'
import { leerBorradorCopiado } from '../lib/borradorMenuCopiado'
import { BOTON, claseToggle } from '../lib/estilos'
import CaloriasSemana from '../components/CaloriasSemana'
import PlanNutricional from './PlanNutricional'
import PlanComidas from './PlanComidas'
import ReemplazosAtleta from './ReemplazosAtleta'

const PASOS = [
  { id: 'seccion-plan', texto: '1. Objetivo' },
  { id: 'seccion-comidas', texto: '2. Menú' },
  { id: 'seccion-calorias', texto: '3. Seguimiento' },
]

// seccion / salto: enlace desde el panel o las novedades (`salto` cambia en cada clic).
export default function NutricionAtleta({ atleta, seccion, salto = 0, versionPlan, onPlanCambio, onCambiosSinGuardar }) {
  const { plan, cargando } = usePlanVigente(atleta.id, versionPlan)
  const pedido = PASOS.some((p) => p.id === seccion) ? seccion : null
  const [elegido, setElegido] = useState(() => pedido ?? (leerBorradorCopiado(atleta.id) ? 'seccion-comidas' : null))
  const [saltoVisto, setSaltoVisto] = useState(salto)
  if (salto !== saltoVisto) { setSaltoVisto(salto); if (pedido) setElegido(pedido) }

  // Sin elección: quien no tiene plan empieza por el objetivo; quien lo tiene, por el menú.
  const paso = elegido ?? (cargando ? null : plan ? 'seccion-comidas' : 'seccion-plan')
  const ocultar = (id) => (paso === id ? '' : 'hidden')

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Pasos de nutrición" className="grid grid-cols-3 gap-2">
        {PASOS.map((p) => (
          <button key={p.id} type="button" aria-pressed={paso === p.id} onClick={() => setElegido(p.id)} className={`${claseToggle(paso === p.id)} px-1 text-xs sm:text-sm`}>
            {p.texto}
          </button>
        ))}
      </div>
      {!paso && <p role="status" className="text-suave">Cargando...</p>}

      <div id="seccion-plan" className={`scroll-mt-20 ${ocultar('seccion-plan')}`}>
        <PlanNutricional atletaId={atleta.id} fechaNacimiento={atleta.fecha_nacimiento} estaturaCm={atleta.estatura_cm} onCambio={onPlanCambio} />
        {plan && <button type="button" onClick={() => setElegido('seccion-comidas')} className={`${BOTON} mt-3 w-full`}>Siguiente: menú</button>}
      </div>
      <div id="seccion-comidas" className={`scroll-mt-20 ${ocultar('seccion-comidas')}`}>
        <PlanComidas key={atleta.id} atletaId={atleta.id} nombreAtleta={atleta.nombre_completo} versionPlan={versionPlan} onCambiosSinGuardar={onCambiosSinGuardar} />
      </div>
      {paso === 'seccion-calorias' && (
        <div id="seccion-calorias" className="flex scroll-mt-20 flex-col gap-3">
          <CaloriasSemana atletaId={atleta.id} />
          <ReemplazosAtleta atletaId={atleta.id} />
        </div>
      )}
    </div>
  )
}
