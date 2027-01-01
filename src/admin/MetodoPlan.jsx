// Elegir el estilo de planificación y las condiciones del entrenador. Solo formulario: lib/metodologias.js calcula.
import { CAMPO, claseToggle } from '../lib/estilos'
import { METODOS, VOLUMENES, metodoDe } from '../lib/metodologias'
import GuiaMetodos from './GuiaMetodos'

const NUMEROS = [
  ['maxRepsOlimpicos', 'Máx. reps en arranque y envión'],
  ['maxIntensidad', '% máximo'],
  ['maxSeries', 'Máx. series por ejercicio'],
  ['maxAccesorios', 'Accesorios: % máximo'],
]

const RANGOS = [
  ['minRepsSentadilla', 'maxRepsSentadilla', 'Reps en sentadilla y peso muerto'],
  ['minRepsTirones', 'maxRepsTirones', 'Reps en tirones'],
]

export default function MetodoPlan({ metodo, onMetodo, condiciones, onCondiciones, id }) {
  const elegido = metodoDe(metodo)
  const cambiar = (clave, v) => onCondiciones({ ...condiciones, [clave]: v })
  return (
    <div className="flex flex-col gap-2">
      <div>
        <label htmlFor={`${id}-metodo`} className="text-xs text-suave">Metodología</label>
        <select id={`${id}-metodo`} value={metodo} onChange={(e) => onMetodo(e.target.value)} className={CAMPO}>
          {METODOS.map((m) => <option key={m.clave} value={m.clave}>{m.etiqueta}</option>)}
        </select>
        <p className={`mt-1 text-xs ${elegido.avanzado ? 'text-alerta' : 'text-suave'}`}>{elegido.resumen}</p>
      </div>
      <GuiaMetodos elegido={metodo} onElegir={onMetodo} condiciones={condiciones} />
      <details className="rounded-xl border border-borde p-3">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold">Mis condiciones (opcional)</summary>
        <div className="mt-2 flex flex-col gap-2">
          {RANGOS.map(([min, max, etiqueta]) => (
            <div key={min} className="flex items-center gap-2" role="group" aria-label={etiqueta}>
              <span className="min-w-0 flex-1 text-sm">{etiqueta}</span>
              <input aria-label={`${etiqueta}, mínimo`} inputMode="numeric" value={condiciones[min] ?? ''} placeholder="Mín" onChange={(e) => cambiar(min, e.target.value.trim())} style={{ width: '4.5rem' }} className={`${CAMPO} text-center`} />
              <span className="text-suave">a</span>
              <input aria-label={`${etiqueta}, máximo`} inputMode="numeric" value={condiciones[max] ?? ''} placeholder="Máx" onChange={(e) => cambiar(max, e.target.value.trim())} style={{ width: '4.5rem' }} className={`${CAMPO} text-center`} />
            </div>
          ))}
          <p className="text-xs text-suave">Rango de fuerza: si cambian las repeticiones, la carga se mueve 2,5 % por cada una.</p>
          <div className="grid grid-cols-2 gap-2">
            {NUMEROS.map(([clave, etiqueta]) => (
              <div key={clave} className="flex flex-col justify-end">
                <label htmlFor={`${id}-${clave}`} className="text-xs text-suave">{etiqueta}</label>
                <input id={`${id}-${clave}`} inputMode="numeric" value={condiciones[clave] ?? ''} placeholder="Sin tope" onChange={(e) => cambiar(clave, e.target.value.trim())} className={CAMPO} />
              </div>
            ))}
          </div>
          <p className="text-xs text-suave">Volumen</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Volumen">
            {VOLUMENES.map((v) => <button key={v.clave} type="button" aria-pressed={condiciones.volumen === v.clave} onClick={() => cambiar('volumen', v.clave)} className={claseToggle(condiciones.volumen === v.clave)}>{v.etiqueta}</button>)}
          </div>
          {metodo !== 'estandar' && (
            <div>
              <label htmlFor={`${id}-descarga`} className="text-xs text-suave">Descarga</label>
              <select id={`${id}-descarga`} value={condiciones.descargaCada} onChange={(e) => cambiar('descargaCada', Number(e.target.value))} className={CAMPO}>
                <option value={3}>Cada 3 semanas</option><option value={4}>Cada 4 semanas</option><option value={5}>Cada 5 semanas</option><option value={0}>Sin descargas</option>
              </select>
            </div>
          )}
        </div>
      </details>
    </div>
  )
}
