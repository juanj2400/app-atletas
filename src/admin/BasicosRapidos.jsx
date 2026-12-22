// =====================================================================
// BasicosRapidos — atajo para agregar a un día los ejercicios «básicos» de cada objetivo
// (fuerza, hipertrofia, resistencia; 3 por objetivo). Los marca el entrenador en la biblioteca.
// Se muestra encima del buscador normal; agregar sigue pasando por onElegir (el mismo camino
// que el buscador), así que las advertencias de lista negra se mantienen.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BOTON_SEC, TARJETA } from '../lib/estilos'
import { OBJETIVOS_BASICOS, agruparBasicos } from '../lib/basicos'
import { etiquetaImplemento } from '../lib/implementos'

export default function BasicosRapidos({ listaNegra, onElegir }) {
  const [basicos, setBasicos] = useState(null) // null = cargando
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    supabase
      .from('exercises')
      .select('id, nombre, grupo_muscular, restringido, implemento, basico_de')
      .not('basico_de', 'is', null)
      .eq('eliminado', false)
      .limit(30)
      .then(({ data, error: errorBD }) => {
        if (cancelado) return
        if (errorBD) setError('No se pudieron cargar los básicos.')
        else setBasicos(agruparBasicos(data))
      })
    return () => { cancelado = true }
  }, [])

  function elegir(ejercicio) {
    const aviso = ejercicio.restringido
      ? 'Este ejercicio está marcado como restringido.'
      : listaNegra.has(ejercicio.id) ? 'Este ejercicio está en la lista negra de este atleta.' : null
    if (aviso && !window.confirm(`${aviso} ¿Agregarlo de todos modos?`)) return
    onElegir(ejercicio)
  }

  if (error) return <p role="alert" className="text-sm text-alerta">{error}</p>
  if (basicos === null) return <p role="status" className="text-sm text-suave">Cargando básicos...</p>
  const hayAlguno = OBJETIVOS_BASICOS.some((o) => basicos[o.valor].length > 0)
  if (!hayAlguno) {
    return <p className="text-sm text-suave">Aún no hay ejercicios básicos: márcalos en la Biblioteca de ejercicios.</p>
  }

  return (
    <div className={`${TARJETA} flex flex-col gap-3 bg-hundido`}>
      <h4 className="font-semibold">Básicos</h4>
      {OBJETIVOS_BASICOS.map((o) => (
        basicos[o.valor].length > 0 && (
          <div key={o.valor} className="flex flex-col gap-2">
            <p className="text-sm text-suave">{o.titulo} · reps sugeridas {o.rango.replace('-', '–')}</p>
            <div className="flex flex-wrap gap-2">
              {basicos[o.valor].map((e) => (
                <button key={e.id} type="button" onClick={() => elegir(e)} className={`${BOTON_SEC} text-left`}>
                  {e.nombre}
                  {e.implemento && <span className="ml-1 text-xs text-suave">({etiquetaImplemento(e.implemento)})</span>}
                </button>
              ))}
            </div>
          </div>
        )
      ))}
    </div>
  )
}
