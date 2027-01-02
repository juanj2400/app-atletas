// =====================================================================
// FilaPropuesta — un ejercicio de la vista previa del asistente, con «Ajustar» (series, repeticiones,
// descanso, motor de progresión, calibración, peso o % del RM), «Reemplazar» (conserva series, reps y descanso) y «Fijar»
// (la fila no cambia al regenerar). No guarda nada: solo cambia la propuesta antes de crear la rutina.
// =====================================================================
import { useState } from 'react'
import { BOTON_SEC, CAMPO } from '../lib/estilos'
import SelectorEjercicio from './SelectorEjercicio'
import { ESQUEMAS_FUERZA, ORDEN_ESQUEMAS } from '../lib/motores/fuerza'
import { motoresDisponibles } from '../lib/motores/valoresPorMotor'
import { MOTORES_PROPUESTA } from '../lib/ajustesAsistente'
import { SISTEMAS_PROGRESION_ISOMETRICO } from '../lib/isometricos'

function Campo({ id, etiqueta, valor, actual, onCambio }) {
  return (
    <div>
      <label htmlFor={id} className="text-xs text-suave">{etiqueta}</label>
      <input id={id} inputMode="decimal" value={valor ?? ''} placeholder={actual == null ? 'opcional' : String(actual).replace('.', ',')}
        onChange={(e) => onCambio(e.target.value)} className={CAMPO} />
    </div>
  )
}

export default function FilaPropuesta({ id, texto, fila, ajuste, listaNegra, sugeridos, onCambiar, onReemplazarTodas, repetidas = 0, onListaNegra = null, enListaNegra = false, avisoArticular = '', onDeshacer, onQuitar, onMover, onFijar, esHalterofilia = false, puedeSubir = false, puedeBajar = false, esExtra = false, soloIds = null }) {
  const [abierto, setAbierto] = useState(false)
  const [eligiendo, setEligiendo] = useState(false)
  const porcentual = fila.porcentaje_rm != null
  const isometrico = fila.tiempo_seg != null
  const motores = motoresDisponibles({ esHalterofilia }).filter((m) => MOTORES_PROPUESTA.includes(m.valor))
  const fijada = Boolean(ajuste?.fijado)
  const calibrable = ['fuerza', 'halterofilia'].includes(fila.progresion_tipo)

  const [enTodos, setEnTodos] = useState(false) // aplicar el reemplazo en todos los días donde aparece este ejercicio
  const reemplazar = (ejercicioId) => {
    if (enTodos && repetidas > 0) onReemplazarTodas(ejercicioId)
    else onCambiar({ exercise_id: ejercicioId, peso: '', porcentaje: '' })
    setEligiendo(false)
  }

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className={fila.bloque === 'halterofilia' ? 'text-halterofilia' : ''}>
          {texto}{avisoArticular && <span className="text-xs text-alerta"> · ⚠ {avisoArticular}</span>}{esExtra && <span className="text-xs text-enlace"> · añadido</span>}{ajuste && <span className="text-xs text-enlace"> · ajustado</span>}
        </span>
        <div className="flex gap-2">
          <button type="button" aria-pressed={fijada} onClick={onFijar} className={`${BOTON_SEC} ${fijada ? 'border-primario text-enlace' : ''}`}>{fijada ? 'Fijado' : 'Fijar'}</button>
          <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className={BOTON_SEC}>{abierto ? 'Cerrar' : 'Ajustar'}</button>
        </div>
      </div>
      {abierto && (
        <div className="flex flex-col gap-2 rounded-xl bg-hundido p-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BOTON_SEC} disabled={!puedeSubir} onClick={() => onMover(-1)} aria-label="Subir ejercicio">↑ Subir</button>
            <button type="button" className={BOTON_SEC} disabled={!puedeBajar} onClick={() => onMover(1)} aria-label="Bajar ejercicio">↓ Bajar</button>
            <button type="button" className={`${BOTON_SEC} text-alerta`} onClick={onQuitar}>Quitar ejercicio</button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Campo id={`${id}-s`} etiqueta="Series" valor={ajuste?.series} actual={fila.series} onCambio={(v) => onCambiar({ series: v })} />
            {isometrico ? (
              <Campo id={`${id}-t`} etiqueta="Segundos" valor={ajuste?.tiempo} actual={fila.tiempo_seg} onCambio={(v) => onCambiar({ tiempo: v })} />
            ) : (
              <>
                <Campo id={`${id}-min`} etiqueta="Reps mín." valor={ajuste?.reps_min} actual={fila.reps_min} onCambio={(v) => onCambiar({ reps_min: v })} />
                <Campo id={`${id}-max`} etiqueta="Reps máx." valor={ajuste?.reps_max} actual={fila.reps_max} onCambio={(v) => onCambiar({ reps_max: v })} />
              </>
            )}
            <Campo id={`${id}-p`} etiqueta={porcentual ? 'RM (kg)' : isometrico ? 'Peso (kg)' : 'Peso inicial (kg)'} valor={ajuste?.peso}
              actual={porcentual ? fila.rm_referencia_kg : isometrico ? fila.peso_sugerido_kg : fila.peso_inicial_kg} onCambio={(v) => onCambiar({ peso: v })} />
            <Campo id={`${id}-d`} etiqueta="Descanso (s)" valor={ajuste?.descanso} actual={fila.descanso_seg} onCambio={(v) => onCambiar({ descanso: v })} />
            {porcentual && <Campo id={`${id}-pct`} etiqueta="% del RM" valor={ajuste?.porcentaje} actual={fila.porcentaje_rm} onCambio={(v) => onCambiar({ porcentaje: v })} />}
          </div>
          <div>
            <label htmlFor={`${id}-mot`} className="text-xs text-suave">Progresión</label>
            <select id={`${id}-mot`} value={fila.progresion_tipo} onChange={(e) => onCambiar({ progresion: e.target.value })} className={CAMPO}>
              {isometrico
                ? SISTEMAS_PROGRESION_ISOMETRICO.map((s) => <option key={s.valor} value={s.valor}>{s.texto}</option>)
                : motores.map((m) => <option key={m.valor} value={m.valor} disabled={!m.disponible}>{m.titulo}</option>)}
            </select>
          </div>
          {calibrable && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={Boolean(ajuste?.calibrar)} onChange={(e) => onCambiar({ calibrar: e.target.checked })} />
              Calibrar antes de la primera serie (vale para este ejercicio en todo el programa del atleta)
            </label>
          )}
          {fila.progresion_tipo === 'fuerza' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor={`${id}-esq`} className="text-xs text-suave">Esquema de fuerza</label>
                <select id={`${id}-esq`} value={ajuste?.esquema ?? fila.fuerza_esquema ?? 'estandar'} onChange={(e) => onCambiar({ esquema: e.target.value })} className={CAMPO}>
                  {ORDEN_ESQUEMAS.map((k) => <option key={k} value={k}>{ESQUEMAS_FUERZA[k].nombre}</option>)}
                </select>
                <p className="mt-1 text-xs text-suave">{ESQUEMAS_FUERZA[ajuste?.esquema ?? fila.fuerza_esquema ?? 'estandar'].descripcion}</p>
              </div>
              <div>
                <label htmlFor={`${id}-sem`} className="text-xs text-suave">Empieza en la semana</label>
                <select id={`${id}-sem`} value={ajuste?.semana_inicial ?? fila.fuerza_semana_inicial ?? 1} onChange={(e) => onCambiar({ semana_inicial: e.target.value })} className={CAMPO}>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>Semana {n}{n === 4 ? ' (descarga)' : ''}</option>)}
                </select>
              </div>
            </div>
          )}
          {!isometrico && sugeridos.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-suave">Alternativas con el mismo músculo principal, de más a menos parecidas. El efecto es el cambio en series semanales por músculo.</p>
              <ul className="flex flex-col gap-2">
                {sugeridos.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-borde p-2">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">{s.nombre} <span className="font-normal text-enlace">· {s.parecido}% parecido</span></p>
                      {s.motivos?.length > 0 && <p className="text-xs text-suave">{s.motivos.join(' · ')}</p>}
                      <p className="text-xs text-suave">
                        {s.efecto?.length > 0
                          ? s.efecto.slice(0, 4).map((e) => `${e.nombre} ${e.delta > 0 ? '+' : '−'}${String(Math.abs(e.delta)).replace('.', ',')}`).join(' · ')
                          : 'Mismo reparto de series por músculo'}
                      </p>
                    </div>
                    <button type="button" onClick={() => reemplazar(s.id)} className={`${BOTON_SEC} shrink-0`}>Usar</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!isometrico && <p className="text-xs text-suave">{porcentual ? 'En halterofilia, series, repeticiones, %, descanso y plan por semanas se adaptan al ejercicio nuevo.' : 'Al reemplazar se conservan series, repeticiones y descanso.'}</p>}
          {repetidas > 0 && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={enTodos} onChange={(e) => setEnTodos(e.target.checked)} />
              Reemplazar también en los otros {repetidas} {repetidas === 1 ? 'día' : 'días'} donde aparece
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {!isometrico && <button type="button" onClick={() => setEligiendo(true)} className={BOTON_SEC}>Buscar otro ejercicio</button>}
            {ajuste && <button type="button" onClick={onDeshacer} className={BOTON_SEC}>Deshacer cambios</button>}
            {onListaNegra && !enListaNegra && <button type="button" onClick={onListaNegra} className={BOTON_SEC}>No volver a ofrecérselo a este atleta</button>}
          </div>
          {enListaNegra && <p className="text-xs text-alerta">Este ejercicio quedó en la lista negra del atleta: ya no se le ofrece. Reemplázalo en esta propuesta.</p>}
          {eligiendo && (
            <SelectorEjercicio
              listaNegra={listaNegra} soloIds={soloIds} esIsometrico={false} excluirId={fila.exercise_id}
              titulo="Reemplazar por" textoBoton="Usar" pregunta="¿Usarlo de todos modos?"
              onElegir={(ej) => reemplazar(ej.id)}
              onCerrar={() => setEligiendo(false)}
            />
          )}
        </div>
      )}
    </li>
  )
}
