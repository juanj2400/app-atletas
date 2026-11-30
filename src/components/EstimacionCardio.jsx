// =====================================================================
// EstimacionCardio — calorías estimadas de un bloque de cardio (entrenador y atleta).
// Muestra «≈ 310 kcal» (o el rango entre métodos) y, plegable, de dónde sale el número.
// Si falta un dato del atleta (peso, edad, sexo) dice cuál falta en vez de inventar una cifra.
// El cálculo vive en src/lib/cardio.js (puro y probado).
// =====================================================================
import { estimarCalorias, textoKcal, textoSinEstimacion } from '../lib/cardio'

export default function EstimacionCardio({ cardio, datos, cargando = false }) {
  if (cargando) return <p className="text-sm text-suave">Calculando calorías...</p>
  const est = estimarCalorias(cardio, datos)

  if (!est.ok) {
    return <p className="text-sm text-suave">{textoSinEstimacion(est)}</p>
  }

  return (
    <div className="text-sm">
      <p>
        <span className="font-semibold text-exito">{textoKcal(est)}</span>
        <span className="text-suave"> estimadas</span>
      </p>
      <details className="mt-1 text-suave">
        <summary className="cursor-pointer text-enlace">Cómo se calcula</summary>
        <ul className="mt-1 list-disc pl-5">
          {est.metodos.map((m) => <li key={m.id}>{m.etiqueta}: {m.kcal} kcal</li>)}
        </ul>
        {est.metodos.length > 1 && <p className="mt-1">La cifra principal es la de las pulsaciones; el rango muestra la diferencia entre métodos.</p>}
        {est.avisos.map((a) => <p key={a} className="mt-1">{a}</p>)}
        <p className="mt-1">Es una estimación con fórmulas estándar, no una medición.</p>
      </details>
    </div>
  )
}
