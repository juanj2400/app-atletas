// Guía para elegir metodología: para quién es cada una y cómo quedarían 6 semanas con las condiciones puestas.
import { useState } from 'react'
import { BOTON_SEC, claseToggle } from '../lib/estilos'
import { CONDICIONES_POR_DEFECTO, GUIA, METODOS, erroresCondiciones, generarPlanMetodo, metodoDe } from '../lib/metodologias'

const SEMANAS_EJEMPLO = 6
const celda = (q) => `${q.series}×${q.reps} · ${q.pct} %`

export default function GuiaMetodos({ elegido, onElegir, condiciones = CONDICIONES_POR_DEFECTO }) {
  const [abierta, setAbierta] = useState(false)
  const [visto, setVisto] = useState(elegido)
  const metodo = metodoDe(visto)
  const guia = GUIA[metodo.clave]
  const validas = erroresCondiciones(condiciones).length ? CONDICIONES_POR_DEFECTO : condiciones
  // El lunes es cualquiera: el ejemplo solo muestra series, repeticiones y %.
  const plan = abierta ? generarPlanMetodo({ metodo: metodo.clave, inicio: '2027-01-04', semanas: SEMANAS_EJEMPLO, condiciones: validas }).plan : null

  return (
    <details className="rounded-xl border border-borde p-3" onToggle={(e) => { setAbierta(e.currentTarget.open); if (e.currentTarget.open) setVisto(elegido) }}>
      <summary className="min-h-11 cursor-pointer text-sm font-semibold">¿Cuál elijo? Ver guía y ejemplos</summary>
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Metodología a consultar">
          {METODOS.map((m) => <button key={m.clave} type="button" aria-pressed={visto === m.clave} onClick={() => setVisto(m.clave)} className={claseToggle(visto === m.clave)}>{m.etiqueta}</button>)}
        </div>
        <p className="text-sm">{metodo.resumen}</p>
        <p className="text-sm"><span className="font-semibold text-exito">Mejor para: </span>{guia.mejor}</p>
        <p className="text-sm"><span className="font-semibold text-alerta">Evítalo si: </span>{guia.evitar}</p>
        <p className="text-sm"><span className="font-semibold">Cada sesión: </span>{guia.sesion}</p>
        {plan && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <caption className="pb-1 text-left text-suave">Ejemplo de {SEMANAS_EJEMPLO} semanas sin competencia (series×repeticiones · % del 1RM)</caption>
              <thead>
                <tr className="text-left text-suave">
                  <th className="py-1 pr-2 font-semibold">Semana</th><th className="py-1 pr-2 font-semibold">Arranque y envión</th><th className="py-1 font-semibold">Sentadilla</th>
                </tr>
              </thead>
              <tbody>
                {plan.semanas.map((sem, i) => (
                  <tr key={i} className="border-t border-borde align-top">
                    <td className="py-1 pr-2">{i + 1}. {sem.fase}</td>
                    <td className="whitespace-nowrap py-1 pr-2">{celda(sem.olimpicos)}</td>
                    <td className="whitespace-nowrap py-1">{celda(sem.sentadilla)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {metodo.clave !== elegido && <button type="button" className={BOTON_SEC} onClick={() => onElegir(metodo.clave)}>Usar {metodo.etiqueta}</button>}
      </div>
    </details>
  )
}
