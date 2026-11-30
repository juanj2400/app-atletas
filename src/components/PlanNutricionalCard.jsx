// Tarjeta con el plan nutricional (calorías y macros). Es de PRESENTACIÓN: no
// consulta nada, solo dibuja el plan que recibe. La usan el atleta y el entrenador.
import { fechaCortaDeTimestamp } from '../lib/records'
import { textoEstadoCalorico } from '../lib/opciones'
import {
  ETIQUETA_TIPO_DIA, INTENSIDADES, OBJETIVOS, TIPOS_DIETA,
  diaISO, objetivoDelDia, tablaSemana, tieneDias,
} from '../lib/planNutricional'
import { TARJETA } from '../lib/estilos'

const etiqueta = (lista, valor) => lista.find((o) => o.valor === valor)?.etiqueta

// Semana lunes–domingo con el tipo de cada día y sus kcal/carbohidratos (solo si el plan tiene días configurados).
function SemanaDelPlan({ plan, hoy }) {
  const { dias, promedioKcal, avisos } = tablaSemana(plan)
  const diaHoy = hoy ? diaISO(hoy) : null
  const hayReduccion = dias.some((d) => d.reducido)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">Tu semana</p>
      <ul className="grid grid-cols-7 gap-1 text-center" aria-label="Objetivo por día de la semana">
        {dias.map((d) => (
          <li key={d.valor} className={`rounded-lg p-1 text-xs ${d.valor === diaHoy ? 'border border-primario bg-hundido' : 'bg-hundido'}`}
            title={`${d.etiqueta}: ${ETIQUETA_TIPO_DIA[d.tipo]}`}>
            <p className="font-bold">{d.corto}</p>
            <p className="text-suave">{d.tipo === 'libre' ? 'Libre' : d.tipo === 'entreno_trabajo' ? 'E+T' : d.tipo === 'entreno' ? 'Entr.' : 'Trab.'}</p>
            <p>{d.kcal.toLocaleString('es-CO')}</p>
          </li>
        ))}
      </ul>
      {hayReduccion && (
        <p className="text-xs text-suave">
          Promedio semanal: {promedioKcal.toLocaleString('es-CO')} kcal. Los días libres bajan solo los carbohidratos.
        </p>
      )}
      {avisos.map((a) => <p key={a} className="text-xs text-alerta">{a}</p>)}
    </div>
  )
}

export default function PlanNutricionalCard({ plan, titulo = 'Plan actual', hoy = null }) {
  if (!plan) {
    return (
      <div className={TARJETA}>
        <p className="font-semibold">{titulo}</p>
        <p className="mt-1 text-sm text-suave">Sin plan nutricional vigente.</p>
      </div>
    )
  }

  // Objetivo de HOY (si el atleta lo ve y el plan tiene días configurados): puede ser menor en un día libre.
  const hoyObjetivo = hoy && tieneDias(plan) ? objetivoDelDia(plan, diaISO(hoy)) : null
  const macros = [
    { nombre: 'Proteína', valor: plan.proteina_g },
    { nombre: 'Carbohidratos', valor: plan.carbohidratos_g },
    { nombre: 'Grasas', valor: plan.grasas_g },
  ]

  return (
    <div className={`${TARJETA} flex flex-col gap-3`}>
      <div>
        <p className="text-sm text-suave">{titulo}</p>
        <p className="text-3xl font-bold">
          {plan.calorias_objetivo.toLocaleString('es-CO')}{' '}
          <span className="text-base font-normal text-suave">kcal al día</span>
        </p>
        <p className="text-sm text-suave">
          {plan.objetivo_calorico ? `${textoEstadoCalorico(plan.objetivo_calorico)} · ` : ''}
          desde el {fechaCortaDeTimestamp(plan.vigente_desde)}
        </p>
        {plan.objetivo_fisico && (
          <p className="text-sm text-enlace">
            {[etiqueta(OBJETIVOS, plan.objetivo_fisico), etiqueta(INTENSIDADES, plan.intensidad), etiqueta(TIPOS_DIETA, plan.tipo_dieta)].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>

      {macros.some((m) => m.valor !== null) && (
        <div className="grid grid-cols-3 gap-2">
          {macros.map((m) => (
            <div key={m.nombre} className="rounded-xl bg-hundido p-3 text-center">
              <p className="text-xs text-suave">{m.nombre}</p>
              <p className="text-lg font-bold">{m.valor === null ? '—' : `${m.valor} g`}</p>
            </div>
          ))}
        </div>
      )}

      {hoyObjetivo && (
        <div className="rounded-xl border border-primario bg-hundido p-3">
          <p className="text-sm text-suave">Hoy · {ETIQUETA_TIPO_DIA[hoyObjetivo.tipo]}</p>
          <p className="text-2xl font-bold">
            {hoyObjetivo.kcal.toLocaleString('es-CO')} <span className="text-sm font-normal text-suave">kcal</span>
          </p>
          <p className="text-sm">
            Proteína {hoyObjetivo.proteina} g · Carbohidratos {hoyObjetivo.carbohidratos} g · Grasas {hoyObjetivo.grasas} g
          </p>
          {hoyObjetivo.reducido && (
            <p className="text-xs text-suave">Hoy bajan {hoyObjetivo.reduccionKcal} kcal, solo de carbohidratos.</p>
          )}
        </div>
      )}
      {tieneDias(plan) && <SemanaDelPlan plan={plan} hoy={hoy} />}

      {plan.notas && <p className="text-sm">{plan.notas}</p>}
    </div>
  )
}
