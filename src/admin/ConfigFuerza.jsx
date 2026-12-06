// =====================================================================
// ConfigFuerza — esquema del ciclo de fuerza y semana en la que empieza (migración 62).
// Es de PRESENTACIÓN: el estado vive en quien lo usa (tarjeta del ejercicio o paso «Agregar»).
//   frecuencia: { rol, posicion, total } si el ejercicio está en varios días de la rutina (lib/motores/frecuenciaFuerza.js)
// El esquema y la semana inicial se aplican a TODOS los días de la rutina donde está el ejercicio.
// =====================================================================
import { useId } from 'react'
import { CAMPO } from '../lib/estilos'
import { ESQUEMAS_FUERZA, ORDEN_ESQUEMAS, ESQUEMA_POR_DEFECTO, SEMANA_INICIAL_POR_DEFECTO, semanasDeEsquema } from '../lib/motores/fuerza'
import { explicarRolFuerza, textoRolFuerza } from '../lib/motores/frecuenciaFuerza'

export default function ConfigFuerza({ esquema, semana, onEsquema, onSemana, frecuencia = null }) {
  const id = useId()
  const clave = esquema || ESQUEMA_POR_DEFECTO
  const planes = semanasDeEsquema(clave)
  const rol = textoRolFuerza(frecuencia)
  const mini = 'text-xs text-suave'
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-primario p-3">
      <p className="text-sm font-semibold">Ciclo de fuerza (4 semanas)</p>
      <div>
        <label className={mini} htmlFor={`${id}-e`}>Esquema</label>
        <select id={`${id}-e`} value={clave} onChange={(e) => onEsquema(e.target.value)} className={CAMPO}>
          {ORDEN_ESQUEMAS.map((k) => <option key={k} value={k}>{ESQUEMAS_FUERZA[k].nombre} · {ESQUEMAS_FUERZA[k].descripcion}</option>)}
        </select>
      </div>
      <div>
        <label className={mini} htmlFor={`${id}-s`}>Empieza en la semana</label>
        <select id={`${id}-s`} value={semana || String(SEMANA_INICIAL_POR_DEFECTO)} onChange={(e) => onSemana(e.target.value)} className={CAMPO}>
          {planes.map((p) => (
            <option key={p.semana} value={String(p.semana)}>
              Semana {p.semana} · {p.pct} % del TM · {p.series} × {p.reps}{p.descarga ? ' (descarga)' : ''}
            </option>
          ))}
        </select>
      </div>
      <p className={mini}>
        El peso sale del Training Max (90 % de su 1RM estimado). Las series y repeticiones las pone el esquema; al empezar el bloque
        de la rutina, el ciclo arranca en la semana elegida y de ahí sigue solo.
      </p>
      {frecuencia && frecuencia.total > 1 && (
        <p role="status" className="text-xs text-enlace">
          Este ejercicio está en {frecuencia.total} días de la rutina; el esquema y la semana inicial valen para todos. {rol}. {explicarRolFuerza(frecuencia)}
        </p>
      )}
    </div>
  )
}
