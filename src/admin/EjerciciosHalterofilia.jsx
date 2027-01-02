// =====================================================================
// EjerciciosHalterofilia — en el paso «Halterofilia» del asistente: lo que va en cada sesión, con «Cambiar».
// No guarda nada: el cambio es el mismo ajuste que se ve después en la vista previa.
// =====================================================================
import { useState } from 'react'
import { BOTON_SEC } from '../lib/estilos'
import SelectorEjercicio from './SelectorEjercicio'

export default function EjerciciosHalterofilia({ dias, claves, nombres, errores, listaNegra, soloIds, onCambiar }) {
  const [eligiendo, setEligiendo] = useState(null) // clave de la fila que se está cambiando

  const sesiones = dias.map((d, i) => {
    const filas = d.ejercicios.map((x, k) => ({ x, clave: claves[i][k] }))
    if (!filas.some(({ x }) => x.bloque === 'halterofilia')) return null
    // La sentadilla de la sesión va en el bloque de musculación con motor de fuerza.
    return {
      nombre: d.nombre,
      filas: filas.filter(({ x }) => x.bloque === 'halterofilia'
        || (x.progresion_tipo === 'fuerza' && /sentadilla/i.test(nombres.get(x.exercise_id) ?? ''))),
    }
  }).filter(Boolean)

  if (sesiones.length === 0) return null

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-suave">Ejercicios de cada sesión</p>
      {errores.length > 0 && (
        <ul role="alert" className="text-sm text-alerta">{errores.map((t, i) => <li key={i}>{t}</li>)}</ul>
      )}
      {sesiones.map((s) => (
        <div key={s.nombre} className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-suave">{s.nombre}</p>
          <ul className="flex flex-col gap-2">
            {s.filas.map(({ x, clave }) => {
              const nombre = nombres.get(x.exercise_id) ?? 'Ejercicio'
              const reps = x.reps_min === x.reps_max ? x.reps_min : `${x.reps_min}–${x.reps_max}`
              return (
                <li key={clave} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm">{nombre} — {x.series}×{reps}{x.porcentaje_rm != null && ` al ${x.porcentaje_rm} %`}</span>
                    <button type="button" onClick={() => setEligiendo(clave)} aria-label={`Cambiar ${nombre}`} className={`${BOTON_SEC} shrink-0`}>Cambiar</button>
                  </div>
                  {eligiendo === clave && (
                    <SelectorEjercicio
                      listaNegra={listaNegra} soloIds={soloIds} esIsometrico={false} excluirId={x.exercise_id}
                      titulo="Reemplazar por" textoBoton="Usar" pregunta="¿Usarlo de todos modos?"
                      onElegir={(ej) => { onCambiar(x, clave, ej.id); setEligiendo(null) }}
                      onCerrar={() => setEligiendo(null)}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
